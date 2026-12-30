import express from 'express';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, loadEnv } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{22}$/;
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes server-side cache
const CACHE_MAX = 250;
const responseCache = new Map<string, { data: any; expiresAt: number }>();

const STREAM_INSTANCES: ReadonlyArray<{
  kind: 'piped' | 'invidious';
  baseUrl: string;
  label: string;
}> = [
  { kind: 'piped', baseUrl: 'https://pipedapi.kavin.rocks', label: 'pipedapi.kavin.rocks' },
  { kind: 'piped', baseUrl: 'https://pipedapi-libre.kavin.rocks', label: 'pipedapi-libre.kavin.rocks' },
  { kind: 'piped', baseUrl: 'https://api.piped.private.coffee', label: 'api.piped.private.coffee' },
  { kind: 'piped', baseUrl: 'https://pipedapi.ducks.party', label: 'pipedapi.ducks.party' },
  { kind: 'invidious', baseUrl: 'https://inv.nadeko.net', label: 'inv.nadeko.net' },
  { kind: 'invidious', baseUrl: 'https://yt.chocolatemoo53.com', label: 'yt.chocolatemoo53.com' },
];
const STREAM_INSTANCE_TIMEOUT_MS = 4500;
const STREAM_CACHE_TTL_MS = 4 * 60 * 1000;
const STREAM_BLOCKED_CACHE_TTL_MS = 30 * 1000;
const STREAM_CACHE_MAX = 50;

const SPONSOR_COLORS: Record<string, { label: string; color: string }> = {
  sponsor: { label: 'Sponsor', color: '#22c55e' },
  intro: { label: 'Intro', color: '#06b6d4' },
  outro: { label: 'Outro', color: '#3b82f6' },
  selfpromo: { label: 'Self-Promotion', color: '#eab308' },
  interaction: { label: 'Subscribe Reminder', color: '#d946ef' },
  music_offtopic: { label: 'Non-Music', color: '#f97316' },
  preview: { label: 'Preview', color: '#38bdf8' },
  poi_highlight: { label: 'Highlight', color: '#f43f5e' },
  filler: { label: 'Filler', color: '#a855f7' },
};

const CATEGORY_QUERIES: Record<string, string> = {
  All: 'thịnh hành việt nam mới nhất',
  Trending: 'youtube trending việt nam',
  Music: 'nhạc trẻ chill việt nam mới nhất',
  Gaming: 'gameplay việt nam nổi bật',
  Tech: 'đánh giá công nghệ mới nhất',
  Podcasts: 'podcast việt nam hay nhất',
  Live: 'nhạc lofi live 24/7',
  Design: 'thiết kế đồ họa sáng tạo',
  Coffee: 'pha chế espresso latte art',
  Architecture: 'kiến trúc nhà đẹp hiện đại',
  Engineering: 'khoa học kỹ thuật thú vị',
};

const CATEGORY_VIDEO_IDS: Record<string, string> = {
  Music: '10',
  Gaming: '20',
  Tech: '28',
};

class MissingApiKeyError extends Error {
  constructor() {
    super('Chưa cấu hình biến môi trường VITE_YOUTUBE_API_KEY cho YouTube Data API v3.');
    this.name = 'MissingApiKeyError';
  }
}

function loadServerEnv(): Record<string, string> {
  const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development';
  return loadEnv(mode, process.cwd(), '');
}

const QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // retry exhausted keys after 60m
let activeKeyIndex = 0;
let lastKeyFingerprint = '';
const exhaustedKeys = new Map<string, number>();

function getYouTubeApiKeys(): string[] {
  const fileEnv = loadServerEnv();
  const raw =
    process.env.VITE_YOUTUBE_API_KEY ||
    process.env.YOUTUBE_API_KEY ||
    fileEnv.VITE_YOUTUBE_API_KEY ||
    fileEnv.YOUTUBE_API_KEY ||
    '';
  const keys = Array.from(
    new Set(
      raw
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
    )
  );
  const fp = `${keys.length}:${keys.map((k) => k.length).join('.')}`;
  if (fp !== lastKeyFingerprint) {
    lastKeyFingerprint = fp;
    activeKeyIndex = 0;
    exhaustedKeys.clear();
  }
  return keys;
}

function isQuotaExceededError(status: number, body: any): boolean {
  if (status !== 403 && status !== 429) return false;
  const errors: any[] = Array.isArray(body?.error?.errors) ? body.error.errors : [];
  const reasons = errors.map((e) => String(e?.reason || '').toLowerCase());
  if (
    reasons.some((r) =>
      ['quotaexceeded', 'dailylimitexceeded', 'dailylimitexceededunreg', 'ratelimitexceeded'].includes(r)
    )
  ) {
    return true;
  }
  const msg = String(body?.error?.message || '').toLowerCase();
  return msg.includes('quota') || msg.includes('rate limit');
}

// ---------- YouTube Data API v3 Helpers (Listings, Shorts, Channels, Search, Details) ----------

function cacheGet<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function cacheSet(key: string, data: any): void {
  if (responseCache.size >= CACHE_MAX) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function ytApiGet(endpoint: string, params: Record<string, string>): Promise<any> {
  const keys = getYouTubeApiKeys();
  if (keys.length === 0) throw new MissingApiKeyError();

  const cacheKey = `${endpoint}?${new URLSearchParams(params).toString()}`;
  const cached = cacheGet<any>(cacheKey);
  if (cached) return cached;

  const now = Date.now();
  // Prune expired cooldowns
  for (const [k, ts] of exhaustedKeys) {
    if (now >= ts) exhaustedKeys.delete(k);
  }

  let candidateIndices: number[] = [];
  for (let offset = 0; offset < keys.length; offset++) {
    const idx = (activeKeyIndex + offset) % keys.length;
    if (!exhaustedKeys.has(keys[idx])) candidateIndices.push(idx);
  }
  // If every key is currently marked exhausted, try all once in case daily quota reset
  if (candidateIndices.length === 0) {
    candidateIndices = keys.map((_, idx) => (activeKeyIndex + idx) % keys.length);
  }

  let lastErr: (Error & { status?: number }) | null = null;
  for (const idx of candidateIndices) {
    const apiKey = keys[idx];
    const qs = new URLSearchParams({ ...params, key: apiKey });
    const r = await fetch(`${YT_API_BASE}/${endpoint}?${qs.toString()}`, {
      signal: AbortSignal.timeout(9000),
    });
    const body = (await r.json().catch(() => ({}))) as any;

    if (r.ok) {
      activeKeyIndex = idx;
      exhaustedKeys.delete(apiKey);
      cacheSet(cacheKey, body);
      return body;
    }

    const msg = body?.error?.message || `YouTube Data API HTTP ${r.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = r.status;
    lastErr = err;

    if (isQuotaExceededError(r.status, body)) {
      exhaustedKeys.set(apiKey, Date.now() + QUOTA_COOLDOWN_MS);
      activeKeyIndex = (idx + 1) % keys.length;
      console.warn(
        `[YouTube API] Key slot #${idx + 1}/${keys.length} reached quota limit; switching to backup key.`
      );
      continue;
    }

    // Non-quota errors (e.g., invalid params / 404) should not burn other keys
    throw err;
  }

  if (keys.length > 1 && lastErr) {
    const err = new Error(
      `Tất cả ${keys.length} API key YouTube đều đã hết hạn mức trong ngày. Vui lòng thử lại sau.`
    ) as Error & { status?: number };
    err.status = 429;
    throw err;
  }
  throw lastErr || new Error('YouTube Data API request failed.');
}

function parseIsoDurationToSec(iso?: string): number {
  if (!iso) return 0;
  const m = String(iso).match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const days = Number(m[1] || 0);
  const hours = Number(m[2] || 0);
  const mins = Number(m[3] || 0);
  const secs = Number(m[4] || 0);
  return days * 86400 + hours * 3600 + mins * 60 + secs;
}

function formatCompactCountVi(raw?: string | number): string {
  const n = Number(raw || 0);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.', ',')} T`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} Tr`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.', ',')} N`;
  return String(Math.round(n));
}

function formatRelativeVi(isoDate?: string): string {
  if (!isoDate) return '';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} phút trước`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} giờ trước`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} ngày trước`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month} tháng trước`;
  return `${Math.floor(month / 12)} năm trước`;
}

function pickColor(id: string): string {
  const palette = ['#ff453a', '#0a84ff', '#1fd67a', '#ff7a00', '#8e5cff', '#ff2d87'];
  const idx = Math.abs((id.charCodeAt(0) || 0) + (id.charCodeAt(1) || 0)) % palette.length;
  return palette[idx];
}

function makeFallbackHeatmap(seed = 1): number[] {
  return Array.from({ length: 48 }, (_, i) => {
    const t = i / 47;
    const peak = Math.exp(-Math.pow(t - (0.3 + (seed % 5) * 0.1), 2) * 18) * 0.65;
    return Math.max(0.08, Math.min(1, 0.2 + peak + Math.sin(i * 0.5 + seed) * 0.1));
  });
}

function pickBestThumbnail(thumbs: any, fallback = ''): string {
  if (!thumbs || typeof thumbs !== 'object') return fallback;
  return (
    thumbs.maxres?.url ||
    thumbs.standard?.url ||
    thumbs.high?.url ||
    thumbs.medium?.url ||
    thumbs.default?.url ||
    fallback
  );
}

function pickChannelAvatar(thumbs: any): string {
  if (!thumbs || typeof thumbs !== 'object') return '';
  return thumbs.medium?.url || thumbs.high?.url || thumbs.default?.url || '';
}

interface ChannelSummary {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string;
  bannerUrl: string;
  description: string;
  subscriberCount: string;
  videoCount: string;
  uploadsPlaylistId?: string;
}

async function fetchChannelsMap(channelIds: string[]): Promise<Map<string, ChannelSummary>> {
  const unique = Array.from(new Set(channelIds.filter((id) => CHANNEL_ID_RE.test(id)))).slice(0, 15);
  const map = new Map<string, ChannelSummary>();
  if (unique.length === 0) return map;

  const data = await ytApiGet('channels', {
    part: 'contentDetails,snippet,statistics,brandingSettings',
    id: unique.join(','),
    maxResults: String(unique.length),
  });

  for (const ch of data?.items || []) {
    const id = String(ch.id || '');
    if (!id) continue;
    const sn = ch.snippet || {};
    const st = ch.statistics || {};
    const uploadsPlaylistId = String(ch.contentDetails?.relatedPlaylists?.uploads || '');
    const subs = st.hiddenSubscriberCount
      ? ''
      : `${formatCompactCountVi(st.subscriberCount)} người đăng ký`;
    map.set(id, {
      id,
      name: String(sn.title || 'YouTube Channel'),
      handle: String(sn.customUrl || `@${String(sn.title || 'channel').replace(/\s+/g, '').toLowerCase()}`),
      avatarUrl: pickChannelAvatar(sn.thumbnails),
      bannerUrl: String(ch.brandingSettings?.image?.bannerExternalUrl || ''),
      description: String(sn.description || ''),
      subscriberCount: subs,
      videoCount: String(st.videoCount || '0'),
      uploadsPlaylistId,
    });
  }
  return map;
}

function mapVideoItem(v: any, channelMap: Map<string, ChannelSummary>, category: string) {
  const id = String(v?.id || '');
  if (!VIDEO_ID_RE.test(id)) return null;
  const sn = v.snippet || {};
  const cd = v.contentDetails || {};
  const st = v.statistics || {};

  const title = String(sn.title || '');
  if (!title) return null;

  const channelId = String(sn.channelId || '');
  const ch = channelMap.get(channelId);
  const isLive = sn.liveBroadcastContent === 'live';
  const durationSec = isLive ? 3600 : parseIsoDurationToSec(cd.duration);
  const hasShortTag = /#shorts?\b/i.test(`${title} ${sn.description || ''}`);
  const isShorts = !isLive && durationSec > 0 && (durationSec <= 60 || (durationSec <= 65 && hasShortTag));
  const color = pickColor(channelId || id);
  const thumbnail = pickBestThumbnail(sn.thumbnails, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);

  return {
    id,
    youtubeId: id,
    isRealYouTube: true,
    title,
    author: ch?.name || String(sn.channelTitle || 'YouTube Creator'),
    authorHandle: ch?.handle || `@${String(sn.channelTitle || 'creator').replace(/\s+/g, '').toLowerCase()}`,
    channelId: channelId || `yt-${id}`,
    channelAvatarColor: color,
    // Strictly from channels.snippet.thumbnails — never video thumbnails
    channelAvatarUrl: ch?.avatarUrl || '',
    channelDescription: ch?.description || '',
    subscriberCount: ch?.subscriberCount || '',
    views: isLive ? 'LIVE' : formatCompactCountVi(st.viewCount),
    publishedAgo: isLive ? 'Đang phát trực tiếp' : formatRelativeVi(sn.publishedAt),
    durationSec: durationSec || 0,
    category: isShorts ? 'Shorts' : category,
    thumbnail,
    accentHue: color,
    description: String(sn.description || ''),
    likeCount: Number(st.likeCount) || 0,
    dislikeCount: 0,
    isShorts,
    isLive,
    qualityLabel: isLive ? 'LIVE' : cd.definition === 'hd' ? 'HD' : 'SD',
    synthSeed: id.charCodeAt(0) || 1,
    chapters: [],
    sponsorSegments: [],
    heatmap: makeFallbackHeatmap(id.charCodeAt(2) || 1),
    captions: [],
    comments: [],
  };
}

const PAGE_TOKEN_RE = /^[a-zA-Z0-9_-]{1,200}$/;
const SHORTS_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const SHORTS_CHECK_MAX = 500;
const shortsProbeCache = new Map<string, { isShort: boolean; expiresAt: number }>();

async function isVerticalShortVideo(videoId: string): Promise<boolean> {
  if (!VIDEO_ID_RE.test(videoId)) return false;
  const hit = shortsProbeCache.get(videoId);
  if (hit && Date.now() < hit.expiresAt) return hit.isShort;

  try {
    const r = await fetch(`https://www.youtube.com/shorts/${videoId}`, {
      method: 'HEAD',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(2500),
    });
    // HTTP 200 stays on /shorts/{id} (vertical/square Short); HTTP 303 redirects to /watch?v={id} (16:9 Video)
    const isShort = r.status === 200;
    if (shortsProbeCache.size >= SHORTS_CHECK_MAX) {
      const oldest = shortsProbeCache.keys().next().value;
      if (oldest) shortsProbeCache.delete(oldest);
    }
    shortsProbeCache.set(videoId, { isShort, expiresAt: Date.now() + SHORTS_CHECK_TTL_MS });
    return isShort;
  } catch {
    return false;
  }
}

async function fetchChannelShortsIdSet(channelId: string): Promise<Set<string>> {
  const set = new Set<string>();
  if (!CHANNEL_ID_RE.test(channelId)) return set;
  // YouTube's official Shorts uploads playlist replaces UC prefix with UUSH (1 quota unit for 50 items)
  const shortsPlaylistId = `UUSH${channelId.slice(2)}`;
  try {
    const data = await ytApiGet('playlistItems', {
      part: 'contentDetails',
      playlistId: shortsPlaylistId,
      maxResults: '50',
    });
    for (const it of data?.items || []) {
      const vid = String(it?.contentDetails?.videoId || '');
      if (VIDEO_ID_RE.test(vid)) set.add(vid);
    }
  } catch {
    // Channel may have no Shorts playlist (404) — ignore safely
  }
  return set;
}

async function enrichVideoIds(videoIds: string[], category: string, maxLimit = 15) {
  const unique = Array.from(new Set(videoIds.filter((id) => VIDEO_ID_RE.test(id)))).slice(
    0,
    Math.min(50, Math.max(1, maxLimit))
  );
  if (unique.length === 0) return [];

  const vData = await ytApiGet('videos', {
    part: 'snippet,contentDetails,statistics',
    id: unique.join(','),
    maxResults: String(unique.length),
  });
  const rawVideos: any[] = vData?.items || [];
  const channelIds = rawVideos.map((v) => String(v?.snippet?.channelId || '')).filter(Boolean);
  const channelMap = await fetchChannelsMap(channelIds);

  const orderMap = new Map<string, any>();
  for (const rv of rawVideos) orderMap.set(String(rv.id), rv);

  const items: any[] = [];
  for (const id of unique) {
    const rv = orderMap.get(id);
    if (!rv) continue;
    const mapped = mapVideoItem(rv, channelMap, category);
    if (mapped) items.push(mapped);
  }
  return items;
}

// ---------- Piped / Invidious Public API Direct Stream Resolver (Multi-Instance Fallback) ----------

interface ResolvedStreamFormat {
  itag: number;
  url: string;
  canProxy: boolean;
  mimeType: string;
  qualityLabel: string;
  height: number;
  bitrate: number;
  hasVideo: boolean;
  hasAudio: boolean;
  contentLength: number;
  container: 'mp4' | 'webm' | 'm4a' | 'opus' | 'other';
}

interface StreamAttempt {
  instance: string;
  kind: 'piped' | 'invidious';
  status: 'OK' | 'EMPTY' | 'HTTP_ERROR' | 'TIMEOUT' | 'ERROR';
  reason?: string;
}

interface StreamResolution {
  status: 'ok' | 'blocked';
  instance?: string;
  sourceKind?: 'piped' | 'invidious';
  reason?: string;
  title?: string;
  attempts: StreamAttempt[];
  streams: ResolvedStreamFormat[];
  audioStreams: ResolvedStreamFormat[];
  fetchedAt: number;
}

const streamCache = new Map<string, StreamResolution>();

const ALLOWED_INSTANCE_HOSTS = new Set(
  STREAM_INSTANCES.map((inst) => new URL(inst.baseUrl).hostname.toLowerCase())
);

function isAllowedProxyHost(hostname: string, sourceBaseUrl?: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'googlevideo.com' || h.endsWith('.googlevideo.com')) return true;
  if (ALLOWED_INSTANCE_HOSTS.has(h)) return true;
  if (sourceBaseUrl) {
    try {
      const srcHost = new URL(sourceBaseUrl).hostname.toLowerCase();
      if (h === srcHost) return true;
      // Official Piped stream proxy shares the same base domain (e.g. pipedproxy.kavin.rocks for pipedapi.kavin.rocks)
      const srcRoot = srcHost.replace(/^(pipedapi(-libre)?|api\.piped|piped-api)\./, '');
      if (srcRoot && h.endsWith(`.${srcRoot}`) && h.includes('proxy')) return true;
    } catch {
      // ignore invalid base url
    }
  }
  return false;
}

function validateStreamUrl(raw: string, sourceBaseUrl?: string): { url: string; canProxy: boolean } | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const resolved = raw.startsWith('/') && sourceBaseUrl ? new URL(raw, sourceBaseUrl) : new URL(raw);
    if (resolved.protocol !== 'https:') return null;
    if (resolved.username || resolved.password) return null;
    return {
      url: resolved.toString(),
      canProxy: isAllowedProxyHost(resolved.hostname, sourceBaseUrl),
    };
  } catch {
    return null;
  }
}

function detectContainer(mimeType: string): ResolvedStreamFormat['container'] {
  const m = mimeType.toLowerCase();
  if (m.includes('video/mp4')) return 'mp4';
  if (m.includes('audio/mp4')) return 'm4a';
  if (m.includes('audio/webm') || m.includes('opus')) return 'opus';
  if (m.includes('video/webm')) return 'webm';
  return 'other';
}

function parseHeight(label?: string | number): number {
  if (typeof label === 'number' && Number.isFinite(label)) return label;
  const m = String(label || '').match(/(\d{3,4})p/i);
  return m ? Number(m[1]) : 0;
}

function safeFilename(base: string, ext: string): string {
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${cleaned || 'meetube-media'}.${ext}`;
}

function cacheStreamResult(videoId: string, result: StreamResolution): void {
  if (streamCache.size >= STREAM_CACHE_MAX) {
    const oldestKey = streamCache.keys().next().value;
    if (oldestKey) streamCache.delete(oldestKey);
  }
  streamCache.set(videoId, result);
}

function parsePipedStreams(
  data: any,
  baseUrl: string
): { title: string; streams: ResolvedStreamFormat[]; audioStreams: ResolvedStreamFormat[] } {
  const title = String(data?.title || '');
  const rawVideos: any[] = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
  const rawAudios: any[] = Array.isArray(data?.audioStreams) ? data.audioStreams : [];

  const streams: ResolvedStreamFormat[] = [];
  rawVideos.forEach((f, idx) => {
    const validated = validateStreamUrl(f?.url, baseUrl);
    if (!validated) return;
    const isVideoOnly = Boolean(f?.videoOnly);
    const mimeType = String(f?.mimeType || 'video/mp4');
    const height = Number(f?.height) || parseHeight(f?.quality);
    const itagNum = Number(f?.itag);
    streams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 1000 + idx,
      url: validated.url,
      canProxy: validated.canProxy,
      mimeType,
      qualityLabel: String(f?.quality || (height > 0 ? `${height}p` : 'auto')),
      height,
      bitrate: Number(f?.bitrate) || 0,
      hasVideo: true,
      hasAudio: !isVideoOnly,
      contentLength: Number(f?.contentLength) || 0,
      container: detectContainer(mimeType),
    });
  });

  // Prefer muxed (hasAudio=true) first, then highest height/bitrate
  streams.sort(
    (a, b) => Number(b.hasAudio) - Number(a.hasAudio) || b.height - a.height || b.bitrate - a.bitrate
  );

  const audioStreams: ResolvedStreamFormat[] = [];
  rawAudios.forEach((f, idx) => {
    const validated = validateStreamUrl(f?.url, baseUrl);
    if (!validated) return;
    const mimeType = String(f?.mimeType || 'audio/mp4');
    const bitrate = Number(f?.bitrate) || 0;
    const itagNum = Number(f?.itag);
    audioStreams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 2000 + idx,
      url: validated.url,
      canProxy: validated.canProxy,
      mimeType,
      qualityLabel: String(f?.quality || (bitrate > 0 ? `${Math.round(bitrate / 1000)}kbps` : 'audio')),
      height: 0,
      bitrate,
      hasVideo: false,
      hasAudio: true,
      contentLength: Number(f?.contentLength) || 0,
      container: detectContainer(mimeType),
    });
  });
  audioStreams.sort((a, b) => b.bitrate - a.bitrate);

  return { title, streams, audioStreams };
}

function parseInvidiousStreams(
  data: any,
  baseUrl: string
): { title: string; streams: ResolvedStreamFormat[]; audioStreams: ResolvedStreamFormat[] } {
  const title = String(data?.title || '');
  const rawFormatStreams: any[] = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
  const rawAdaptive: any[] = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];

  const streams: ResolvedStreamFormat[] = [];
  rawFormatStreams.forEach((f, idx) => {
    const validated = validateStreamUrl(f?.url, baseUrl);
    if (!validated) return;
    const mimeType = String(f?.type || 'video/mp4');
    const height = parseHeight(f?.qualityLabel || f?.resolution);
    const itagNum = Number(f?.itag);
    streams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 3000 + idx,
      url: validated.url,
      canProxy: validated.canProxy,
      mimeType,
      qualityLabel: String(f?.qualityLabel || f?.resolution || (height > 0 ? `${height}p` : 'auto')),
      height,
      bitrate: Number(f?.bitrate) || 0,
      hasVideo: true,
      hasAudio: true,
      contentLength: Number(f?.clen) || 0,
      container: detectContainer(mimeType),
    });
  });
  streams.sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);

  const audioStreams: ResolvedStreamFormat[] = [];
  rawAdaptive.forEach((f, idx) => {
    const mimeType = String(f?.type || '');
    if (!mimeType.toLowerCase().startsWith('audio/')) return;
    const validated = validateStreamUrl(f?.url, baseUrl);
    if (!validated) return;
    const bitrate = Number(f?.bitrate) || 0;
    const itagNum = Number(f?.itag);
    audioStreams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 4000 + idx,
      url: validated.url,
      canProxy: validated.canProxy,
      mimeType,
      qualityLabel: bitrate > 0 ? `${Math.round(bitrate / 1000)}kbps` : 'audio',
      height: 0,
      bitrate,
      hasVideo: false,
      hasAudio: true,
      contentLength: Number(f?.clen) || 0,
      container: detectContainer(mimeType),
    });
  });
  audioStreams.sort((a, b) => b.bitrate - a.bitrate);

  return { title, streams, audioStreams };
}

async function resolveStreamsWithPipedOrInvidious(videoId: string): Promise<StreamResolution> {
  const cached = streamCache.get(videoId);
  if (cached) {
    const ttl = cached.status === 'ok' ? STREAM_CACHE_TTL_MS : STREAM_BLOCKED_CACHE_TTL_MS;
    if (Date.now() - cached.fetchedAt < ttl) return cached;
  }

  const attempts: StreamAttempt[] = [];
  let title = '';
  let lastReason = 'Tất cả máy chủ Piped/Invidious dự phòng đều không trả về luồng phát.';

  for (const inst of STREAM_INSTANCES) {
    const endpoint =
      inst.kind === 'piped'
        ? `${inst.baseUrl}/streams/${encodeURIComponent(videoId)}`
        : `${inst.baseUrl}/api/v1/videos/${encodeURIComponent(videoId)}`;

    try {
      const r = await fetch(endpoint, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MeeTube/1.0',
        },
        signal: AbortSignal.timeout(STREAM_INSTANCE_TIMEOUT_MS),
      });

      const contentType = r.headers.get('content-type') || '';
      if (!r.ok) {
        let detail = `HTTP ${r.status}`;
        if (contentType.includes('json')) {
          const errJson = (await r.json().catch(() => ({}))) as any;
          const msg = String(errJson?.message || errJson?.error || '').trim();
          if (msg) {
            detail = msg.includes('SignInConfirmNotBot')
              ? 'YouTube yêu cầu xác minh không phải robot'
              : msg.split('\n')[0].slice(0, 140);
          }
        }
        lastReason = detail;
        attempts.push({ instance: inst.label, kind: inst.kind, status: 'HTTP_ERROR', reason: detail });
        continue;
      }

      if (!contentType.includes('json')) {
        lastReason = 'Máy chủ trả về phản hồi không phải JSON';
        attempts.push({
          instance: inst.label,
          kind: inst.kind,
          status: 'ERROR',
          reason: lastReason,
        });
        continue;
      }

      const data = await r.json();
      const parsed =
        inst.kind === 'piped'
          ? parsePipedStreams(data, inst.baseUrl)
          : parseInvidiousStreams(data, inst.baseUrl);
      if (parsed.title) title = parsed.title;

      // Require at least one muxed video stream OR audio stream to count as usable
      const playableVideos = parsed.streams.filter((s) => s.hasAudio);
      const finalVideos = playableVideos.length > 0 ? playableVideos : parsed.streams;

      if (finalVideos.length > 0 || parsed.audioStreams.length > 0) {
        attempts.push({ instance: inst.label, kind: inst.kind, status: 'OK' });
        const result: StreamResolution = {
          status: 'ok',
          instance: inst.label,
          sourceKind: inst.kind,
          title,
          attempts,
          streams: finalVideos,
          audioStreams: parsed.audioStreams,
          fetchedAt: Date.now(),
        };
        cacheStreamResult(videoId, result);
        return result;
      }

      attempts.push({
        instance: inst.label,
        kind: inst.kind,
        status: 'EMPTY',
        reason: 'Không có videoStreams/audioStreams hợp lệ',
      });
    } catch (err) {
      const msg = (err as Error)?.name === 'TimeoutError' || /timeout|aborted/i.test((err as Error)?.message || '')
        ? `Hết thời gian chờ (${STREAM_INSTANCE_TIMEOUT_MS / 1000}s)`
        : (err as Error)?.message || 'Lỗi kết nối';
      lastReason = msg;
      attempts.push({
        instance: inst.label,
        kind: inst.kind,
        status: msg.startsWith('Hết thời gian') ? 'TIMEOUT' : 'ERROR',
        reason: msg,
      });
    }
  }

  const botReason = attempts.find((a) => a.reason?.includes('không phải robot'))?.reason;
  const blocked: StreamResolution = {
    status: 'blocked',
    reason:
      botReason ||
      `Đã thử ${STREAM_INSTANCES.length} máy chủ Piped/Invidious dự phòng nhưng hiện chưa lấy được luồng phát (${lastReason}).`,
    title,
    attempts,
    streams: [],
    audioStreams: [],
    fetchedAt: Date.now(),
  };
  cacheStreamResult(videoId, blocked);
  return blocked;
}

// ---------- SponsorBlock & Return YouTube Dislike ----------

async function fetchSponsorBlock(videoId: string) {
  try {
    const cats = JSON.stringify([
      'sponsor',
      'intro',
      'outro',
      'selfpromo',
      'interaction',
      'music_offtopic',
      'preview',
      'poi_highlight',
      'filler',
    ]);
    const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(cats)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!r.ok) return [];
    const arr = (await r.json()) as any[];
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((s) => Array.isArray(s.segment) && s.segment.length === 2)
      .map((s) => {
        const meta = SPONSOR_COLORS[s.category] || { label: s.category, color: '#22c55e' };
        return {
          id: String(s.UUID || `${s.category}-${s.segment[0]}`),
          category: s.category,
          startSec: Number(s.segment[0]),
          endSec: Number(s.segment[1]),
          label: meta.label,
          color: meta.color,
        };
      });
  } catch {
    return [];
  }
}

async function fetchReturnDislike(videoId: string) {
  try {
    const r = await fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as any;
    return {
      likes: Number(d.likes) || 0,
      dislikes: Number(d.dislikes) || 0,
      viewCount: Number(d.viewCount) || 0,
    };
  } catch {
    return null;
  }
}

function handleApiError(res: express.Response, err: unknown, fallbackMsg: string) {
  if (err instanceof MissingApiKeyError) {
    res.status(503).json({
      error: err.message,
      missingKey: true,
    });
    return;
  }
  const status = (err as { status?: number })?.status;
  res.status(status && status >= 400 && status < 500 ? status : 502).json({
    error: (err as Error)?.message || fallbackMsg,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/yt/status', (_req, res) => {
    const keys = getYouTubeApiKeys();
    res.json({
      configured: keys.length > 0,
      apiKeyCount: keys.length,
      activeApiKeySlot: keys.length > 0 ? activeKeyIndex + 1 : 0,
      cacheTtlMinutes: Math.round(CACHE_TTL_MS / 60000),
      metadataSource: 'youtube-data-api-v3',
      streamSource: 'piped-invidious',
      streamInstances: STREAM_INSTANCES.map((i) => ({ label: i.label, kind: i.kind })),
    });
  });

  // 1. Home Feed (YouTube Data API v3)
  app.get('/api/yt/feed', async (req, res) => {
    try {
      const categoryRaw = String(req.query.category || 'All').slice(0, 40);
      const category = Object.prototype.hasOwnProperty.call(CATEGORY_QUERIES, categoryRaw) ? categoryRaw : 'All';

      if (category === 'All' || category === 'Trending' || CATEGORY_VIDEO_IDS[category]) {
        const params: Record<string, string> = {
          part: 'snippet,contentDetails,statistics',
          chart: 'mostPopular',
          regionCode: 'VN',
          maxResults: '15',
        };
        if (CATEGORY_VIDEO_IDS[category]) {
          params.videoCategoryId = CATEGORY_VIDEO_IDS[category];
        }
        const vData = await ytApiGet('videos', params);
        const rawVideos: any[] = vData?.items || [];
        const channelMap = await fetchChannelsMap(
          rawVideos.map((v) => String(v?.snippet?.channelId || '')).filter(Boolean)
        );
        const items = rawVideos.map((rv) => mapVideoItem(rv, channelMap, category)).filter(Boolean);
        res.json({ items, category, source: 'youtube-data-api-v3' });
        return;
      }

      const searchParams: Record<string, string> = {
        part: 'snippet',
        type: 'video',
        q: CATEGORY_QUERIES[category],
        regionCode: 'VN',
        relevanceLanguage: 'vi',
        maxResults: '12',
      };
      if (category === 'Live') searchParams.eventType = 'live';

      const sData = await ytApiGet('search', searchParams);
      const ids = (sData?.items || []).map((it: any) => String(it?.id?.videoId || '')).filter(Boolean);
      const items = await enrichVideoIds(ids, category);
      res.json({ items, category, source: 'youtube-data-api-v3' });
    } catch (err) {
      handleApiError(res, err, 'Không thể tải bảng tin từ YouTube Data API v3.');
    }
  });

  // 2. Shorts Feed (YouTube Data API v3, videoDuration=short + <=60s check)
  app.get('/api/yt/shorts', async (req, res) => {
    try {
      const q = String(req.query.q || 'shorts việt nam').trim().slice(0, 100);
      const query = q.toLowerCase().includes('#short') ? q : `${q} #shorts`;
      const sData = await ytApiGet('search', {
        part: 'snippet',
        type: 'video',
        q: query,
        videoDuration: 'short',
        regionCode: 'VN',
        relevanceLanguage: 'vi',
        maxResults: '15',
      });
      const ids = (sData?.items || []).map((it: any) => String(it?.id?.videoId || '')).filter(Boolean);
      const enriched = await enrichVideoIds(ids, 'Shorts');
      const strictShorts = enriched.filter((v) => !v.isLive && v.durationSec > 0 && v.durationSec <= 60);
      const items = (strictShorts.length >= 4 ? strictShorts : enriched.filter((v) => v.durationSec <= 65)).map(
        (v) => ({ ...v, isShorts: true, category: 'Shorts' })
      );
      res.json({ items, source: 'youtube-data-api-v3' });
    } catch (err) {
      handleApiError(res, err, 'Không thể tải Shorts từ YouTube Data API v3.');
    }
  });

  // 3. Search (YouTube Data API v3)
  app.get('/api/yt/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 200);
      if (!q) {
        res.json({ items: [] });
        return;
      }
      const filter = String(req.query.filter || 'All');
      const params: Record<string, string> = {
        part: 'snippet',
        type: 'video',
        q: filter === 'Shorts' && !/#short/i.test(q) ? `${q} #shorts` : q,
        regionCode: 'VN',
        relevanceLanguage: 'vi',
        maxResults: '12',
      };
      if (filter === 'Shorts') params.videoDuration = 'short';
      else if (filter === 'Live') params.eventType = 'live';
      else if (filter === 'Recently uploaded') params.order = 'date';

      const sData = await ytApiGet('search', params);
      const ids = (sData?.items || []).map((it: any) => String(it?.id?.videoId || '')).filter(Boolean);
      let items = await enrichVideoIds(ids, filter === 'Shorts' ? 'Shorts' : 'YouTube');
      if (filter === 'Shorts') {
        const under60 = items.filter((v) => !v.isLive && v.durationSec > 0 && v.durationSec <= 60);
        if (under60.length > 0) items = under60.map((v) => ({ ...v, isShorts: true, category: 'Shorts' }));
      }
      res.json({ items, source: 'youtube-data-api-v3' });
    } catch (err) {
      handleApiError(res, err, 'Lỗi tìm kiếm trên YouTube Data API v3.');
    }
  });

  // 4. Autocomplete Suggestions
  app.get('/api/yt/suggest', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 100);
      if (!q) {
        res.json({ suggestions: [] });
        return;
      }
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&q=${encodeURIComponent(q)}`;
      const r = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(3500),
      });
      if (!r.ok) {
        res.json({ suggestions: [] });
        return;
      }
      const data = (await r.json()) as [string, string[]];
      res.json({ suggestions: Array.isArray(data?.[1]) ? data[1].slice(0, 8) : [] });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  // 5. Video Details + Channel Avatar/Description + Related + SponsorBlock + RYD (YouTube Data API v3)
  app.get('/api/yt/video/:videoId', async (req, res) => {
    const { videoId } = req.params;
    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid YouTube video ID' });
      return;
    }

    try {
      const [vData, sponsorSegments, ryd] = await Promise.all([
        ytApiGet('videos', {
          part: 'snippet,contentDetails,statistics',
          id: videoId,
        }),
        fetchSponsorBlock(videoId),
        fetchReturnDislike(videoId),
      ]);

      const raw = vData?.items?.[0];
      if (!raw) {
        res.status(404).json({ error: 'Không tìm thấy video.' });
        return;
      }

      const channelId = String(raw.snippet?.channelId || '');
      const channelMap = await fetchChannelsMap(channelId ? [channelId] : []);
      const video = mapVideoItem(raw, channelMap, 'YouTube');
      const ch = channelMap.get(channelId);

      let relatedVideos: any[] = [];
      try {
        const keywords = String(raw.snippet?.title || '')
          .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 2)
          .slice(0, 5)
          .join(' ');
        if (keywords) {
          const rs = await ytApiGet('search', {
            part: 'snippet',
            type: 'video',
            q: keywords,
            regionCode: 'VN',
            maxResults: '10',
          });
          const relIds = (rs?.items || [])
            .map((it: any) => String(it?.id?.videoId || ''))
            .filter((id: string) => id && id !== videoId);
          relatedVideos = await enrichVideoIds(relIds, 'YouTube');
        }
      } catch {
        // Ignore related search failure so main video details still succeed
      }

      res.json({
        videoId,
        title: video?.title || '',
        author: ch?.name || video?.author || '',
        authorHandle: ch?.handle || video?.authorHandle || '',
        channelId: ch?.id || channelId,
        channelAvatarUrl: ch?.avatarUrl || '',
        channelDescription: ch?.description || '',
        subscriberCount: ch?.subscriberCount || '',
        description: video?.description || '',
        views: video?.views || '0',
        durationSec: video?.durationSec || 0,
        relatedVideos,
        sponsorSegments,
        likes: video?.likeCount || ryd?.likes || 0,
        dislikes: ryd?.dislikes ?? 0,
        viewCount: Number(raw.statistics?.viewCount) || ryd?.viewCount || 0,
        source: 'youtube-data-api-v3',
      });
    } catch (err) {
      handleApiError(res, err, 'Không thể tải thông tin chi tiết video.');
    }
  });

  // 6. Channel Profile & Full Uploads Playlist (channels -> playlistItems -> videos, NO search endpoint)
  app.get('/api/yt/channel/:channelId', async (req, res) => {
    const { channelId } = req.params;
    const pageTokenRaw = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';
    if (!CHANNEL_ID_RE.test(channelId)) {
      res.status(400).json({ error: 'Invalid YouTube channel ID' });
      return;
    }
    if (pageTokenRaw && !PAGE_TOKEN_RE.test(pageTokenRaw)) {
      res.status(400).json({ error: 'Invalid pageToken' });
      return;
    }

    try {
      const channelMap = await fetchChannelsMap([channelId]);
      const channel = channelMap.get(channelId);
      if (!channel) {
        res.status(404).json({ error: 'Không tìm thấy kênh YouTube.' });
        return;
      }

      const uploadsPlaylistId =
        channel.uploadsPlaylistId && /^UU[a-zA-Z0-9_-]{22}$/.test(channel.uploadsPlaylistId)
          ? channel.uploadsPlaylistId
          : `UU${channelId.slice(2)}`;

      const plParams: Record<string, string> = {
        part: 'snippet,contentDetails',
        playlistId: uploadsPlaylistId,
        maxResults: '50',
      };
      if (pageTokenRaw) plParams.pageToken = pageTokenRaw;

      const [plData, shortsIdSet] = await Promise.all([
        ytApiGet('playlistItems', plParams),
        fetchChannelShortsIdSet(channelId),
      ]);

      const ids = (plData?.items || [])
        .map((it: any) => String(it?.contentDetails?.videoId || it?.snippet?.resourceId?.videoId || ''))
        .filter((id: string) => VIDEO_ID_RE.test(id));

      const enriched = await enrichVideoIds(ids, 'YouTube', 50);

      // Classify Videos vs Shorts accurately:
      // Short if (!isLive && duration <= 180s) AND (#shorts tag OR in UUSH Shorts playlist OR vertical/square aspect)
      const ambiguous = enriched.filter((v) => {
        if (v.isLive || v.durationSec <= 0 || v.durationSec > 180) return false;
        const hasTag = /#shorts?\b/i.test(`${v.title} ${v.description || ''}`);
        return !hasTag && !shortsIdSet.has(v.id);
      });

      const verticalResults = new Map<string, boolean>();
      const batchSize = 8;
      for (let i = 0; i < ambiguous.length; i += batchSize) {
        const chunk = ambiguous.slice(i, i + batchSize);
        const checks = await Promise.all(
          chunk.map(async (v) => [v.id, await isVerticalShortVideo(v.id)] as const)
        );
        for (const [id, isVert] of checks) verticalResults.set(id, isVert);
      }

      const classified = enriched.map((v) => {
        const hasShortTag = /#shorts?\b/i.test(`${v.title} ${v.description || ''}`);
        const isShort =
          !v.isLive &&
          v.durationSec > 0 &&
          v.durationSec <= 180 &&
          (hasShortTag || shortsIdSet.has(v.id) || Boolean(verticalResults.get(v.id)));
        return {
          ...v,
          isShorts: isShort,
          category: isShort ? 'Shorts' : v.category === 'Shorts' ? 'YouTube' : v.category,
        };
      });

      res.json({
        channel,
        videos: classified.filter((v) => !v.isShorts),
        shorts: classified.filter((v) => v.isShorts),
        nextPageToken: plData?.nextPageToken ? String(plData.nextPageToken) : null,
        totalResults: Number(plData?.pageInfo?.totalResults) || Number(channel.videoCount) || classified.length,
        uploadsPlaylistId,
        source: 'youtube-data-api-v3',
      });
    } catch (err) {
      handleApiError(res, err, 'Không thể tải danh sách video của kênh.');
    }
  });

  // 7. Direct Stream Metadata Extraction via Piped / Invidious multi-instance fallback
  app.get('/api/yt/streams/:videoId', async (req, res) => {
    const { videoId } = req.params;
    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: 'Mã video YouTube không hợp lệ.' });
      return;
    }
    try {
      const resolved = await resolveStreamsWithPipedOrInvidious(videoId);
      if (resolved.status !== 'ok') {
        res.json({
          status: 'blocked',
          videoId,
          reason: resolved.reason,
          attempts: resolved.attempts,
          streams: [],
          audioStreams: [],
          source: 'piped-invidious',
        });
        return;
      }

      res.json({
        status: 'ok',
        videoId,
        instance: resolved.instance,
        client: resolved.instance,
        source: resolved.sourceKind || 'piped-invidious',
        attempts: resolved.attempts,
        streams: resolved.streams.map((s) => ({
          itag: s.itag,
          url: s.url,
          proxyUrl: s.canProxy ? `/api/yt/stream/${videoId}?itag=${s.itag}` : s.url,
          mimeType: s.mimeType,
          qualityLabel: s.qualityLabel,
          height: s.height,
          bitrate: s.bitrate,
          contentLength: s.contentLength,
          container: s.container,
        })),
        audioStreams: resolved.audioStreams.map((s) => ({
          itag: s.itag,
          url: s.url,
          proxyUrl: s.canProxy ? `/api/yt/stream/${videoId}?itag=${s.itag}` : s.url,
          mimeType: s.mimeType,
          qualityLabel: s.qualityLabel,
          bitrate: s.bitrate,
          contentLength: s.contentLength,
          container: s.container,
        })),
      });
    } catch (err) {
      res.status(502).json({
        status: 'blocked',
        videoId,
        reason: (err as Error).message,
        streams: [],
        audioStreams: [],
        source: 'piped-invidious',
      });
    }
  });

  // 8. Same-origin Stream Proxy (strictly videoId + itag -> allowlisted googlevideo/Piped/Invidious HTTPS only)
  app.get('/api/yt/stream/:videoId', async (req, res) => {
    const { videoId } = req.params;
    const itag = Number(req.query.itag);
    const asDownload = req.query.download === '1';

    if (!VIDEO_ID_RE.test(videoId) || !Number.isInteger(itag) || itag <= 0) {
      res.status(400).json({ error: 'Tham số luồng phát không hợp lệ.' });
      return;
    }

    try {
      const resolved = await resolveStreamsWithPipedOrInvidious(videoId);
      if (resolved.status !== 'ok') {
        res.status(503).json({
          error: 'Chưa lấy được luồng phát từ các máy chủ Piped/Invidious dự phòng.',
          reason: resolved.reason,
        });
        return;
      }

      const chosen =
        resolved.streams.find((s) => s.itag === itag) ||
        resolved.audioStreams.find((s) => s.itag === itag);
      if (!chosen) {
        res.status(404).json({ error: 'Không tìm thấy định dạng itag yêu cầu.' });
        return;
      }

      const sourceInst = STREAM_INSTANCES.find((i) => i.label === resolved.instance);
      const checked = validateStreamUrl(chosen.url, sourceInst?.baseUrl);
      if (!checked || !checked.canProxy) {
        res.status(502).json({ error: 'URL luồng phát không thuộc danh sách miền được phép proxy.' });
        return;
      }

      const upstreamHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      };
      if (typeof req.headers.range === 'string') {
        upstreamHeaders.Range = req.headers.range;
      }

      const upstream = await fetch(checked.url, {
        headers: upstreamHeaders,
        signal: AbortSignal.timeout(25000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status === 403 ? 403 : 502).json({
          error: `Không thể đọc luồng phát (${upstream.status}).`,
        });
        return;
      }

      const ext =
        chosen.container === 'm4a'
          ? 'm4a'
          : chosen.container === 'opus'
          ? 'webm'
          : chosen.container === 'webm'
          ? 'webm'
          : 'mp4';
      const contentType = upstream.headers.get('content-type') || chosen.mimeType.split(';')[0] || 'video/mp4';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentLen = upstream.headers.get('content-length');
      if (contentLen) res.setHeader('Content-Length', contentLen);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (asDownload) {
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeFilename(resolved.title || `meetube-${videoId}`, ext)}"`
        );
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as any);
        req.on('close', () => nodeStream.destroy());
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Lỗi proxy luồng phát.', details: (err as Error).message });
      }
    }
  });

  // 9. Direct Download Resolver via Piped/Invidious (with honest yt-dlp handoff if all instances fail)
  app.post('/api/yt/download', async (req, res) => {
    const videoId = String(req.body?.videoId || '').trim();
    const format = req.body?.format === 'mp3' ? 'mp3' : 'mp4';
    const qualityRaw = String(req.body?.quality || '720');
    const targetHeight = ['360', '480', '720', '1080', '1440', '2160'].includes(qualityRaw)
      ? Number(qualityRaw)
      : 720;

    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: 'Mã video YouTube không hợp lệ.' });
      return;
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

    try {
      const resolved = await resolveStreamsWithPipedOrInvidious(videoId);
      if (resolved.status === 'ok') {
        if (format === 'mp3') {
          const audio = resolved.audioStreams.find((s) => s.container === 'm4a') || resolved.audioStreams[0];
          if (audio) {
            const ext = audio.container === 'm4a' ? 'm4a' : 'webm';
            res.json({
              status: 'direct',
              url: audio.canProxy ? `/api/yt/stream/${videoId}?itag=${audio.itag}&download=1` : audio.url,
              filename: safeFilename(resolved.title || `meetube-${videoId}`, ext),
              qualityLabel: audio.qualityLabel,
              mimeType: audio.mimeType,
              sizeBytes: audio.contentLength,
              source: resolved.sourceKind || 'piped-invidious',
            });
            return;
          }
        } else {
          const candidates = resolved.streams.filter((s) => s.container === 'mp4');
          const list = candidates.length > 0 ? candidates : resolved.streams;
          const exactOrUnder = list.find((s) => s.height <= targetHeight) || list[0];
          if (exactOrUnder) {
            const ext = exactOrUnder.container === 'webm' ? 'webm' : 'mp4';
            res.json({
              status: 'direct',
              url: exactOrUnder.canProxy
                ? `/api/yt/stream/${videoId}?itag=${exactOrUnder.itag}&download=1`
                : exactOrUnder.url,
              filename: safeFilename(resolved.title || `meetube-${videoId}`, ext),
              qualityLabel: exactOrUnder.qualityLabel,
              mimeType: exactOrUnder.mimeType,
              sizeBytes: exactOrUnder.contentLength,
              source: resolved.sourceKind || 'piped-invidious',
            });
            return;
          }
        }
      }

      const ytdlpVideoCmd = `yt-dlp -f "bestvideo[height<=${targetHeight}]+bestaudio/best[height<=${targetHeight}]" --merge-output-format mp4 "${watchUrl}"`;
      const ytdlpAudioCmd = `yt-dlp -x --audio-format mp3 --audio-quality 0 "${watchUrl}"`;

      res.json({
        status: 'handoff',
        videoId,
        watchUrl,
        ytdlpCmd: format === 'mp3' ? ytdlpAudioCmd : ytdlpVideoCmd,
        ytdlpVideoCmd,
        ytdlpAudioCmd,
        reason: resolved.reason || 'Các máy chủ Piped/Invidious công cộng hiện không khả dụng.',
        attempts: resolved.attempts,
        source: 'piped-invidious',
        message:
          'Đã thử lần lượt danh sách máy chủ Piped và Invidious công cộng nhưng hiện chưa lấy được luồng tải trực tiếp. Bạn có thể bấm thử lại sau hoặc sao chép lệnh yt-dlp bên dưới để tải tệp gốc.',
      });
    } catch (err) {
      res.status(502).json({
        error: 'Không thể xử lý tải xuống qua Piped/Invidious.',
        details: (err as Error).message,
      });
    }
  });

  // Mount Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `MeeTube hybrid server (Data API v3 keys: ${getYouTubeApiKeys().length} + Piped/Invidious fallback) listening on http://${HOST}:${PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
