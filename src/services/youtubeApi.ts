import type { SponsorSegment, VideoItem } from '../types';
import { resolveStreamsClientSide } from './streamResolver';

export interface YouTubeVideoDetails {
  videoId: string;
  title: string;
  author: string;
  authorHandle?: string;
  channelId: string;
  channelAvatarUrl?: string;
  channelDescription?: string;
  subscriberCount: string;
  description: string;
  views?: string;
  durationSec?: number;
  relatedVideos: VideoItem[];
  sponsorSegments: SponsorSegment[];
  likes: number;
  dislikes: number;
  viewCount: number;
  source?: string;
}

export interface RealChannelProfile {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string;
  bannerUrl: string;
  description: string;
  subscriberCount: string;
  videoCount: string;
}

export interface ChannelResponse {
  channel: RealChannelProfile;
  videos: VideoItem[];
  shorts: VideoItem[];
  nextPageToken?: string | null;
  totalResults?: number;
  uploadsPlaylistId?: string;
}

export interface StreamFormat {
  itag: number;
  url?: string;
  proxyUrl: string;
  mimeType: string;
  qualityLabel: string;
  height?: number;
  bitrate: number;
  contentLength: number;
  container: 'mp4' | 'webm' | 'm4a' | 'opus' | 'other';
}

export interface StreamAttempt {
  instance: string;
  kind: 'piped' | 'invidious';
  status: string;
  reason?: string;
}

export interface StreamsResponse {
  status: 'ok' | 'blocked';
  videoId: string;
  instance?: string;
  client?: string;
  playabilityStatus?: string;
  reason?: string;
  attempts?: StreamAttempt[];
  streams: StreamFormat[];
  audioStreams: StreamFormat[];
  source?: string;
}

export interface DownloadResult {
  status: 'direct' | 'handoff';
  url?: string;
  filename?: string;
  qualityLabel?: string;
  mimeType?: string;
  sizeBytes?: number;
  watchUrl?: string;
  ytdlpCmd?: string;
  ytdlpVideoCmd?: string;
  ytdlpAudioCmd?: string;
  reason?: string;
  source?: string;
  message?: string;
}

const YT_CACHE_PREFIX = 'meetube_yt_cache_v1:';
const YT_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const YT_CACHE_MAX_ENTRIES = 60;

interface CacheEnvelope<T> {
  expiresAt: number;
  savedAt: number;
  data: T;
}

function readLocalCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(YT_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      window.localStorage.removeItem(YT_CACHE_PREFIX + key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function pruneLocalCache(forceRemoveCount = 0): void {
  try {
    const now = Date.now();
    const entries: Array<{ key: string; savedAt: number; expired: boolean }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(YT_CACHE_PREFIX)) continue;
      let savedAt = 0;
      let expired = false;
      try {
        const parsed = JSON.parse(window.localStorage.getItem(k) || '{}') as Partial<CacheEnvelope<unknown>>;
        savedAt = Number(parsed.savedAt) || 0;
        expired = !parsed.expiresAt || now > parsed.expiresAt;
      } catch {
        expired = true;
      }
      entries.push({ key: k, savedAt, expired });
    }
    for (const e of entries) {
      if (e.expired) window.localStorage.removeItem(e.key);
    }
    const remaining = entries.filter((e) => !e.expired).sort((a, b) => a.savedAt - b.savedAt);
    const excess = Math.max(remaining.length - YT_CACHE_MAX_ENTRIES, forceRemoveCount);
    for (let i = 0; i < excess && i < remaining.length; i++) {
      window.localStorage.removeItem(remaining[i].key);
    }
  } catch {
    // ignore storage errors
  }
}

function writeLocalCache<T>(key: string, data: T): void {
  const payload: CacheEnvelope<T> = {
    savedAt: Date.now(),
    expiresAt: Date.now() + YT_CACHE_TTL_MS,
    data,
  };
  try {
    pruneLocalCache(0);
    window.localStorage.setItem(YT_CACHE_PREFIX + key, JSON.stringify(payload));
  } catch {
    // Retry once after evicting oldest cached responses
    try {
      pruneLocalCache(15);
      window.localStorage.setItem(YT_CACHE_PREFIX + key, JSON.stringify(payload));
    } catch {
      // ignore if storage completely unavailable/full
    }
  }
}

async function readErrorMessage(r: Response, fallback: string): Promise<string> {
  const data = (await r.json().catch(() => ({}))) as { error?: string };
  return data?.error || fallback;
}

export async function fetchRealFeed(category = 'All'): Promise<VideoItem[]> {
  const cacheKey = `feed:${category.trim().toLowerCase()}`;
  const cached = readLocalCache<VideoItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const r = await fetch(`/api/yt/feed?category=${encodeURIComponent(category)}`);
  if (!r.ok) throw new Error(await readErrorMessage(r, 'Không thể tải bảng tin YouTube.'));
  const d = await r.json();
  const items = Array.isArray(d.items) ? (d.items as VideoItem[]) : [];
  if (items.length > 0) writeLocalCache(cacheKey, items);
  return items;
}

export async function fetchRealShorts(q?: string): Promise<VideoItem[]> {
  const norm = (q || '').trim().toLowerCase();
  const cacheKey = `shorts:${norm || 'default'}`;
  const cached = readLocalCache<VideoItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const url = q ? `/api/yt/shorts?q=${encodeURIComponent(q)}` : '/api/yt/shorts';
  const r = await fetch(url);
  if (!r.ok) throw new Error(await readErrorMessage(r, 'Không thể tải danh sách Shorts.'));
  const d = await r.json();
  const items = Array.isArray(d.items) ? (d.items as VideoItem[]) : [];
  if (items.length > 0) writeLocalCache(cacheKey, items);
  return items;
}

export async function searchRealYouTube(query: string, filter = 'All'): Promise<VideoItem[]> {
  const normQ = query.trim().toLowerCase();
  if (!normQ) return [];
  const cacheKey = `search:${filter.toLowerCase()}:${normQ}`;
  const cached = readLocalCache<VideoItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const r = await fetch(
    `/api/yt/search?q=${encodeURIComponent(query)}&filter=${encodeURIComponent(filter)}`
  );
  if (!r.ok) throw new Error(await readErrorMessage(r, 'Lỗi tìm kiếm YouTube.'));
  const d = await r.json();
  const items = Array.isArray(d.items) ? (d.items as VideoItem[]) : [];
  if (items.length > 0) writeLocalCache(cacheKey, items);
  return items;
}

export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  if (!query.trim()) return [];
  const r = await fetch(`/api/yt/suggest?q=${encodeURIComponent(query)}`);
  if (!r.ok) return [];
  const d = await r.json();
  return Array.isArray(d.suggestions) ? d.suggestions : [];
}

export async function fetchRealVideoDetails(videoId: string): Promise<YouTubeVideoDetails | null> {
  const cacheKey = `video:${videoId}`;
  const cached = readLocalCache<YouTubeVideoDetails>(cacheKey);
  if (cached) return cached;

  const r = await fetch(`/api/yt/video/${encodeURIComponent(videoId)}`);
  if (!r.ok) return null;
  const data = (await r.json()) as YouTubeVideoDetails;
  if (data?.videoId) writeLocalCache(cacheKey, data);
  return data;
}

export async function fetchChannelInfo(
  channelId: string,
  pageToken?: string | null
): Promise<ChannelResponse | null> {
  const tokenPart = pageToken ? pageToken.trim() : '';
  const cacheKey = `channel_v2:${channelId}:${tokenPart || 'first'}`;
  const cached = readLocalCache<ChannelResponse>(cacheKey);
  if (cached) return cached;

  const qs = tokenPart ? `?pageToken=${encodeURIComponent(tokenPart)}` : '';
  const r = await fetch(`/api/yt/channel/${encodeURIComponent(channelId)}${qs}`);
  if (!r.ok) return null;
  const data = (await r.json()) as ChannelResponse;
  if (data?.channel?.id) writeLocalCache(cacheKey, data);
  return data;
}

export async function fetchDirectStreams(
  videoId: string,
  options?: { forceRefreshInstances?: boolean }
): Promise<StreamsResponse> {
  return resolveStreamsClientSide(videoId, options);
}

export async function requestRealDownload(
  videoId: string,
  format: 'mp4' | 'mp3',
  quality: string
): Promise<DownloadResult> {
  const r = await fetch('/api/yt/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoId, format, quality }),
  });
  if (!r.ok) {
    throw new Error(await readErrorMessage(r, 'Download request failed'));
  }
  return (await r.json()) as DownloadResult;
}
