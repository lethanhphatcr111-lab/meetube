import type { StreamAttempt, StreamFormat, StreamsResponse } from './youtubeApi';

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const INVIDIOUS_REGISTRY_URL = 'https://api.invidious.io/instances.json?sort_by=type,users';
const PIPED_REGISTRY_URL = 'https://piped-instances.kavin.rocks/';
const PIPED_DOCS_FALLBACK_URL =
  'https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md';

const INSTANCES_CACHE_KEY = 'meetube_dynamic_instances_v1';
const INSTANCES_TTL_MS = 30 * 60 * 1000; // 30 minutes
const STREAM_TIMEOUT_MS = 4500;
const STREAM_CACHE_TTL_MS = 4 * 60 * 1000;
const MAX_INVIDIOUS_TRY = 6;
const MAX_PIPED_TRY = 6;

interface DynamicInstance {
  kind: 'invidious' | 'piped';
  baseUrl: string;
  label: string;
}

interface InstancesCache {
  expiresAt: number;
  invidious: DynamicInstance[];
  piped: DynamicInstance[];
}

const memStreamCache = new Map<string, { expiresAt: number; res: StreamsResponse }>();

function sanitizeHttpsOrigin(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    // Skip darknet/mesh hostnames that browsers cannot fetch directly
    if (host.endsWith('.onion') || host.endsWith('.i2p') || host.endsWith('.ygg')) return null;
    return u.origin;
  } catch {
    return null;
  }
}

function validateStreamUrl(raw: unknown, baseUrl: string): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const u = raw.startsWith('/') ? new URL(raw, baseUrl) : new URL(raw);
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function detectContainer(mimeType: string): StreamFormat['container'] {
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

function readInstancesCache(): InstancesCache | null {
  try {
    const raw = window.localStorage.getItem(INSTANCES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InstancesCache;
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      window.localStorage.removeItem(INSTANCES_CACHE_KEY);
      return null;
    }
    if (!Array.isArray(parsed.invidious) || !Array.isArray(parsed.piped)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeInstancesCache(data: Omit<InstancesCache, 'expiresAt'>): void {
  try {
    const payload: InstancesCache = {
      expiresAt: Date.now() + INSTANCES_TTL_MS,
      invidious: data.invidious,
      piped: data.piped,
    };
    window.localStorage.setItem(INSTANCES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchDynamicInvidiousInstances(): Promise<DynamicInstance[]> {
  try {
    const r = await fetch(INVIDIOUS_REGISTRY_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return [];
    const list = (await r.json()) as Array<[string, any]>;
    if (!Array.isArray(list)) return [];

    const ranked: Array<DynamicInstance & { score: number }> = [];
    const seen = new Set<string>();

    for (const entry of list) {
      const meta = entry?.[1];
      if (!meta || meta.type !== 'https') continue;
      const origin = sanitizeHttpsOrigin(String(meta.uri || `https://${entry?.[0] || ''}`));
      if (!origin || seen.has(origin)) continue;
      seen.add(origin);

      const apiEnabled = meta.api === true ? 1000 : meta.api === false ? -500 : 0;
      const uptime = Number(meta.monitor?.uptime) || 0;
      ranked.push({
        kind: 'invidious',
        baseUrl: origin,
        label: new URL(origin).hostname,
        score: apiEnabled + uptime,
      });
    }

    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, MAX_INVIDIOUS_TRY).map(({ kind, baseUrl, label }) => ({ kind, baseUrl, label }));
  } catch {
    return [];
  }
}

async function fetchDynamicPipedInstances(): Promise<DynamicInstance[]> {
  // 1) Try official live JSON API on kavin.rocks first
  try {
    const r = await fetch(PIPED_REGISTRY_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (r.ok) {
      const arr = (await r.json()) as any[];
      if (Array.isArray(arr)) {
        const seen = new Set<string>();
        const results: DynamicInstance[] = [];
        for (const item of arr) {
          const origin = sanitizeHttpsOrigin(String(item?.api_url || ''));
          if (!origin || seen.has(origin)) continue;
          seen.add(origin);
          results.push({
            kind: 'piped',
            baseUrl: origin,
            label: new URL(origin).hostname,
          });
          if (results.length >= MAX_PIPED_TRY) break;
        }
        if (results.length > 0) return results;
      }
    }
  } catch {
    // Fall through to official TeamPiped instances markdown table
  }

  // 2) Fallback to official TeamPiped public instances list on GitHub (CORS *)
  try {
    const r = await fetch(PIPED_DOCS_FALLBACK_URL, {
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return [];
    const md = await r.text();
    const seen = new Set<string>();
    const results: DynamicInstance[] = [];
    for (const line of md.split('\n')) {
      const m = line.match(/^[^|]+\|\s*(https:\/\/[^\s|]+)\s*\|/);
      if (!m) continue;
      const origin = sanitizeHttpsOrigin(m[1]);
      if (!origin || seen.has(origin)) continue;
      seen.add(origin);
      results.push({
        kind: 'piped',
        baseUrl: origin,
        label: new URL(origin).hostname,
      });
      if (results.length >= MAX_PIPED_TRY) break;
    }
    return results;
  } catch {
    return [];
  }
}

export async function getDynamicStreamInstances(forceRefresh = false): Promise<DynamicInstance[]> {
  if (!forceRefresh) {
    const cached = readInstancesCache();
    if (cached && (cached.invidious.length > 0 || cached.piped.length > 0)) {
      return [...cached.invidious, ...cached.piped];
    }
  }

  const [invidious, piped] = await Promise.all([
    fetchDynamicInvidiousInstances(),
    fetchDynamicPipedInstances(),
  ]);

  if (invidious.length > 0 || piped.length > 0) {
    writeInstancesCache({ invidious, piped });
  }
  // Always prioritize Invidious first, then Piped
  return [...invidious, ...piped];
}

function parseInvidiousResponse(
  data: any,
  baseUrl: string
): { streams: StreamFormat[]; audioStreams: StreamFormat[] } {
  const rawFormatStreams: any[] = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
  const rawAdaptive: any[] = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];

  const streams: StreamFormat[] = [];
  rawFormatStreams.forEach((f, idx) => {
    const url = validateStreamUrl(f?.url, baseUrl);
    if (!url) return;
    const mimeType = String(f?.type || 'video/mp4');
    const height = parseHeight(f?.qualityLabel || f?.resolution);
    const itagNum = Number(f?.itag);
    streams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 3000 + idx,
      url,
      proxyUrl: url,
      mimeType,
      qualityLabel: String(f?.qualityLabel || f?.resolution || (height > 0 ? `${height}p` : 'auto')),
      height,
      bitrate: Number(f?.bitrate) || 0,
      contentLength: Number(f?.clen) || 0,
      container: detectContainer(mimeType),
    });
  });

  // Prioritize 720p/360p muxed streams with audio+video ready
  streams.sort((a, b) => (b.height || 0) - (a.height || 0) || b.bitrate - a.bitrate);

  const audioStreams: StreamFormat[] = [];
  rawAdaptive.forEach((f, idx) => {
    const mimeType = String(f?.type || '');
    if (!mimeType.toLowerCase().startsWith('audio/')) return;
    const url = validateStreamUrl(f?.url, baseUrl);
    if (!url) return;
    const bitrate = Number(f?.bitrate) || 0;
    const itagNum = Number(f?.itag);
    audioStreams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 4000 + idx,
      url,
      proxyUrl: url,
      mimeType,
      qualityLabel: bitrate > 0 ? `${Math.round(bitrate / 1000)}kbps` : 'audio',
      height: 0,
      bitrate,
      contentLength: Number(f?.clen) || 0,
      container: detectContainer(mimeType),
    });
  });
  audioStreams.sort((a, b) => b.bitrate - a.bitrate);

  return { streams, audioStreams };
}

function parsePipedResponse(
  data: any,
  baseUrl: string
): { streams: StreamFormat[]; audioStreams: StreamFormat[] } {
  const rawVideos: any[] = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
  const rawAudios: any[] = Array.isArray(data?.audioStreams) ? data.audioStreams : [];

  const muxedVideos: StreamFormat[] = [];
  const fallbackVideos: StreamFormat[] = [];

  rawVideos.forEach((f, idx) => {
    const url = validateStreamUrl(f?.url, baseUrl);
    if (!url) return;
    const mimeType = String(f?.mimeType || 'video/mp4');
    const height = Number(f?.height) || parseHeight(f?.quality);
    const itagNum = Number(f?.itag);
    const item: StreamFormat = {
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 1000 + idx,
      url,
      proxyUrl: url,
      mimeType,
      qualityLabel: String(f?.quality || (height > 0 ? `${height}p` : 'auto')),
      height,
      bitrate: Number(f?.bitrate) || 0,
      contentLength: Number(f?.contentLength) || 0,
      container: detectContainer(mimeType),
    };
    if (!f?.videoOnly) muxedVideos.push(item);
    else fallbackVideos.push(item);
  });

  const streams = (muxedVideos.length > 0 ? muxedVideos : fallbackVideos).sort(
    (a, b) => (b.height || 0) - (a.height || 0) || b.bitrate - a.bitrate
  );

  const audioStreams: StreamFormat[] = [];
  rawAudios.forEach((f, idx) => {
    const url = validateStreamUrl(f?.url, baseUrl);
    if (!url) return;
    const mimeType = String(f?.mimeType || 'audio/mp4');
    const bitrate = Number(f?.bitrate) || 0;
    const itagNum = Number(f?.itag);
    audioStreams.push({
      itag: Number.isInteger(itagNum) && itagNum > 0 ? itagNum : 2000 + idx,
      url,
      proxyUrl: url,
      mimeType,
      qualityLabel: String(f?.quality || (bitrate > 0 ? `${Math.round(bitrate / 1000)}kbps` : 'audio')),
      height: 0,
      bitrate,
      contentLength: Number(f?.contentLength) || 0,
      container: detectContainer(mimeType),
    });
  });
  audioStreams.sort((a, b) => b.bitrate - a.bitrate);

  return { streams, audioStreams };
}

export async function resolveStreamsClientSide(
  videoId: string,
  options?: { forceRefreshInstances?: boolean }
): Promise<StreamsResponse> {
  if (!VIDEO_ID_RE.test(videoId)) {
    return {
      status: 'blocked',
      videoId,
      reason: 'Mã video YouTube không hợp lệ.',
      attempts: [],
      streams: [],
      audioStreams: [],
      source: 'client-dynamic',
    };
  }

  if (!options?.forceRefreshInstances) {
    const cached = memStreamCache.get(videoId);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.res;
    }
  }

  const instances = await getDynamicStreamInstances(Boolean(options?.forceRefreshInstances));
  const attempts: StreamAttempt[] = [];

  if (instances.length === 0) {
    return {
      status: 'blocked',
      videoId,
      reason: 'Không tải được danh sách máy chủ Invidious/Piped đang hoạt động.',
      attempts: [],
      streams: [],
      audioStreams: [],
      source: 'client-dynamic',
    };
  }

  for (const inst of instances) {
    const endpoint =
      inst.kind === 'invidious'
        ? `${inst.baseUrl}/api/v1/videos/${encodeURIComponent(videoId)}`
        : `${inst.baseUrl}/streams/${encodeURIComponent(videoId)}`;

    try {
      const r = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(STREAM_TIMEOUT_MS),
      });

      if (!r.ok) {
        attempts.push({
          instance: inst.label,
          kind: inst.kind,
          status: 'HTTP_ERROR',
          reason: `HTTP ${r.status}`,
        });
        continue;
      }

      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        attempts.push({
          instance: inst.label,
          kind: inst.kind,
          status: 'ERROR',
          reason: 'Phản hồi không phải JSON',
        });
        continue;
      }

      const data = await r.json();
      const parsed =
        inst.kind === 'invidious'
          ? parseInvidiousResponse(data, inst.baseUrl)
          : parsePipedResponse(data, inst.baseUrl);

      if (parsed.streams.length > 0 || parsed.audioStreams.length > 0) {
        attempts.push({ instance: inst.label, kind: inst.kind, status: 'OK' });
        const okRes: StreamsResponse = {
          status: 'ok',
          videoId,
          instance: inst.label,
          client: `${inst.kind}:${inst.label}`,
          attempts,
          streams: parsed.streams,
          audioStreams: parsed.audioStreams,
          source: inst.kind,
        };
        memStreamCache.set(videoId, { expiresAt: Date.now() + STREAM_CACHE_TTL_MS, res: okRes });
        return okRes;
      }

      attempts.push({
        instance: inst.label,
        kind: inst.kind,
        status: 'EMPTY',
        reason: 'Không có formatStreams / videoStreams hợp lệ',
      });
    } catch (err) {
      const msg = (err as Error)?.name === 'TimeoutError'
        ? `Hết thời gian chờ (${STREAM_TIMEOUT_MS / 1000}s)`
        : 'Lỗi kết nối hoặc CORS';
      attempts.push({
        instance: inst.label,
        kind: inst.kind,
        status: msg.startsWith('Hết thời gian') ? 'TIMEOUT' : 'ERROR',
        reason: msg,
      });
    }
  }

  return {
    status: 'blocked',
    videoId,
    reason: `Đã thử ${instances.length} máy chủ động (Invidious ưu tiên → Piped) bằng mạng của bạn nhưng chưa lấy được luồng trực tiếp. Bạn có thể chuyển sang Trình phát thay thế để xem ngay.`,
    attempts,
    streams: [],
    audioStreams: [],
    source: 'client-dynamic',
  };
}
