import { AlertCircle, Bookmark, ChevronDown, ChevronUp, Download, Heart, Loader2, Play, RefreshCw, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DownloadModal } from '../components/DownloadModal';
import { formatDuration } from '../data/constants';
import { useMediaSession } from '../hooks/useMediaSession';
import { fetchDirectStreams } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';

export function ShortsView() {
  const { realShorts, allVideos, likedIds, toggleLike, toggleSaveToPlaylist, openChannel, showToast } = useApp();
  const shorts = useMemo(
    () => (realShorts.length > 0 ? realShorts : allVideos.filter((v) => v.isShorts)),
    [realShorts, allVideos]
  );
  const [index, setIndex] = useState(0);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [streamStatus, setStreamStatus] = useState<'idle' | 'loading' | 'ready' | 'blocked'>('idle');
  const [directUrl, setDirectUrl] = useState<string | null>(null);
  const [fallbackProxyUrl, setFallbackProxyUrl] = useState<string | null>(null);
  const [alternativePlayer, setAlternativePlayer] = useState(true);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const current = shorts[index] ?? shorts[0];

  const loadShortStream = useCallback(async (videoId: string, forceRefresh = false) => {
    setStreamStatus('loading');
    setDirectUrl(null);
    setFallbackProxyUrl(null);
    setAlternativePlayer(false);
    setBlockReason(null);
    setPlaying(false);
    setCurrentTime(0);
    try {
      const res = await fetchDirectStreams(videoId, { forceRefreshInstances: forceRefresh });
      if (res.status === 'ok' && res.streams.length > 0) {
        const first = res.streams[0];
        const primary = first.url || first.proxyUrl;
        setDirectUrl(primary);
        setFallbackProxyUrl(first.proxyUrl && first.proxyUrl !== primary ? first.proxyUrl : null);
        setStreamStatus('ready');
      } else {
        setBlockReason(res.reason || 'Chưa lấy được luồng phát từ các máy chủ Invidious/Piped động.');
        setStreamStatus('blocked');
      }
    } catch {
      setBlockReason('Không thể lấy luồng phát trực tiếp.');
      setStreamStatus('blocked');
    }
  }, []);

  useEffect(() => {
    setDirectUrl(null);
    setFallbackProxyUrl(null);
    setBlockReason(null);
    setPlaying(false);
    setCurrentTime(0);
    setAlternativePlayer(true);
    setStreamStatus(current?.youtubeId ? 'idle' : 'blocked');
  }, [current?.youtubeId]);

  const goPrev = useCallback(() => setIndex((i) => (i - 1 + shorts.length) % Math.max(1, shorts.length)), [shorts.length]);
  const goNext = useCallback(() => setIndex((i) => (i + 1) % Math.max(1, shorts.length)), [shorts.length]);

  useMediaSession({
    active: Boolean(current && directUrl),
    title: current?.title,
    artist: current?.author,
    album: 'MeeTube Shorts',
    artworkUrl: current?.thumbnail,
    playing,
    currentTime,
    duration: duration || current?.durationSec || 0,
    playbackRate: 1,
    onPlay: () => videoRef.current?.play().catch(() => undefined),
    onPause: () => videoRef.current?.pause(),
    onPrev: goPrev,
    onNext: goNext,
  });

  if (!current) {
    return (
      <p className="py-20 text-center text-sm text-zinc-500">
        Chưa có Shorts. Hãy kiểm tra biến môi trường VITE_YOUTUBE_API_KEY để tải danh sách Shorts dưới 60 giây.
      </p>
    );
  }

  const isLiked = likedIds.includes(current.id);

  return (
    <div className="relative flex min-h-[calc(100vh-140px)] items-center justify-center px-4 py-4">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 opacity-30 blur-3xl transition-colors duration-500"
        style={{ background: `radial-gradient(circle at 50% 45%, ${current.accentHue}, transparent 60%)` }}
      />

      <div className="flex items-center gap-4">
        <div className="relative aspect-[9/16] h-[74vh] max-h-[700px] overflow-hidden rounded-3xl bg-black shadow-2xl ring-1 ring-white/10">
          {alternativePlayer && current.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(current.youtubeId) ? (
            <div className="relative h-full w-full bg-black">
              <iframe
                key={`short-${current.youtubeId}`}
                src={`https://www.youtube-nocookie.com/embed/${current.youtubeId}?autoplay=1&loop=1&playlist=${current.youtubeId}&rel=0&modestbranding=1&playsinline=1`}
                title={current.title}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
              <button
                type="button"
                onClick={() => void loadShortStream(current.youtubeId!, false)}
                className="liquid-glass absolute top-3 right-3 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white/90 hover:bg-black/80"
                title="Thử luồng HTML5 trực tiếp (Invidious/Piped)"
              >
                HTML5
              </button>
            </div>
          ) : streamStatus === 'ready' && directUrl ? (
            <video
              ref={videoRef}
              key={directUrl}
              src={directUrl}
              poster={current.thumbnail}
              className="h-full w-full object-cover"
              autoPlay
              loop
              playsInline
              controls
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onError={() => {
                if (fallbackProxyUrl) {
                  setDirectUrl(fallbackProxyUrl);
                  setFallbackProxyUrl(null);
                } else {
                  setBlockReason('Luồng video bị gián đoạn.');
                  setStreamStatus('blocked');
                }
              }}
            />
          ) : (
            <div className="relative flex h-full w-full items-center justify-center bg-zinc-950">
              <img
                src={current.thumbnail}
                alt={current.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-45"
              />
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-black/75 p-4 text-center text-white backdrop-blur-md">
                {streamStatus === 'loading' ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-start)]" />
                    <p className="text-xs">Đang dò luồng trực tiếp (Invidious → Piped)…</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <AlertCircle className="mx-auto h-5 w-5 text-amber-400" />
                    <p className="text-xs leading-relaxed text-zinc-200">{blockReason}</p>
                    {current.youtubeId && (
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAlternativePlayer(true)}
                          className="accent-gradient-bg inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <Play className="h-3 w-3 fill-current" /> Trình phát thay thế
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadShortStream(current.youtubeId!, true)}
                          className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-medium text-white"
                        >
                          <RefreshCw className="h-3 w-3" /> Thử lại
                        </button>
                        <button
                          type="button"
                          onClick={() => setDownloadOpen(true)}
                          className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-medium text-white"
                        >
                          <Download className="h-3 w-3" /> yt-dlp
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom channel & caption strip (YouTube Data API v3 channel avatar) */}
          <div className="pointer-events-none absolute right-14 bottom-4 left-3.5 text-white drop-shadow">
            <button
              type="button"
              onClick={() => openChannel(current.channelId)}
              className="pointer-events-auto flex items-center gap-2 text-left"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white ring-1 ring-white/40"
                style={{ backgroundColor: current.channelAvatarColor }}
              >
                {current.channelAvatarUrl ? (
                  <img
                    src={current.channelAvatarUrl}
                    alt={current.author}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  current.author.slice(0, 1).toUpperCase()
                )}
              </span>
              <span className="truncate text-xs font-semibold">{current.author}</span>
            </button>
            <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-white/95">
              {current.title}
            </p>
            <p className="mt-0.5 font-mono-num text-[11px] text-white/75">
              {current.views} lượt xem{current.durationSec > 0 ? ` · ${formatDuration(current.durationSec)}` : ''}
            </p>
          </div>

          {/* Side glass actions */}
          <div className="absolute right-2.5 bottom-20 flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleLike(current.id)}
              className={`liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white ${
                isLiked ? 'accent-gradient-bg' : 'bg-black/55'
              }`}
              aria-label="Like"
            >
              <Heart className={`h-5 w-5 ${isLiked ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white"
              aria-label="Download"
            >
              <Download className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => toggleSaveToPlaylist('WL', current.id)}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white"
              aria-label="Save"
            >
              <Bookmark className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (current.youtubeId) {
                  navigator.clipboard?.writeText(`https://youtube.com/shorts/${current.youtubeId}`).catch(() => undefined);
                }
                showToast('Đã sao chép link Short');
              }}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white"
              aria-label="Share"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={goPrev}
            className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-zinc-300 bg-white/80 text-zinc-800 shadow-sm sm:h-12 sm:w-12 dark:border-white/15 dark:bg-zinc-900/80 dark:text-white"
            aria-label="Previous Short"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
          <span className="font-mono-num text-center text-xs text-zinc-500">
            {index + 1}/{shorts.length}
          </span>
          <button
            type="button"
            onClick={goNext}
            className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full border border-zinc-300 bg-white/80 text-zinc-800 shadow-sm sm:h-12 sm:w-12 dark:border-white/15 dark:bg-zinc-900/80 dark:text-white"
            aria-label="Next Short"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </div>
      </div>

      <DownloadModal video={current} open={downloadOpen} onClose={() => setDownloadOpen(false)} />
    </div>
  );
}
