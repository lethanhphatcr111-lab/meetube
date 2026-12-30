import {
  AlertCircle,
  Bookmark,
  ChevronDown,
  Download,
  ExternalLink,
  FolderOpen,
  Headphones,
  Heart,
  Loader2,
  Maximize2,
  MessageSquare,
  Music,
  Pause,
  Play,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatCompactCount, formatDuration } from '../data/constants';
import { useMediaSession } from '../hooks/useMediaSession';
import { fetchDirectStreams, type StreamAttempt, type StreamFormat } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';
import { DownloadModal } from './DownloadModal';
import { MediaCard } from './MediaCard';

export function VideoPlayerModal() {
  const {
    activeVideo,
    videoOpen,
    videoMinimized,
    videoPlaying,
    videoTime,
    videoDetailsLoading,
    minimizeVideo,
    restoreVideo,
    closeVideo,
    openVideo,
    toggleVideoPlay,
    seekVideo,
    syncVideoTimeFromEmbed,
    seekRequestSeq,
    seekRequestSec,
    openVideoInMeeTune,
    openLocalFile,
    openChannel,
    settings,
    updateSettings,
    likedIds,
    dislikedIds,
    toggleLike,
    toggleDislike,
    subscribedIds,
    toggleSubscribe,
    toggleSaveToPlaylist,
    customComments,
    addComment,
    deleteComment,
    setEqOpen,
    showToast,
    setTubeTab,
    allVideos,
  } = useApp();

  const [panelTab, setPanelTab] = useState<'comments' | 'sponsor' | 'upnext'>('upnext');
  const [commentInput, setCommentInput] = useState('');
  const [pinTimestamp, setPinTimestamp] = useState(true);
  const [downloadOpen, setDownloadOpen] = useState(false);

  // Play immediately on open; user can optionally toggle HTML5 direct-stream mode (Invidious -> Piped)
  const [mediaKind, setMediaKind] = useState<'video' | 'audio'>('video');
  const [streamStatus, setStreamStatus] = useState<'idle' | 'loading' | 'ready' | 'blocked'>('idle');
  const [videoStreams, setVideoStreams] = useState<StreamFormat[]>([]);
  const [audioStreams, setAudioStreams] = useState<StreamFormat[]>([]);
  const [selectedItag, setSelectedItag] = useState<number | null>(null);
  const [streamInstance, setStreamInstance] = useState<string | null>(null);
  const [streamAttempts, setStreamAttempts] = useState<StreamAttempt[]>([]);
  const [useProxyFallback, setUseProxyFallback] = useState(false);
  const [alternativePlayer, setAlternativePlayer] = useState(true);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localFileRef = useRef<HTMLInputElement | null>(null);
  const lastHandledSeekSeq = useRef(0);

  const activeList = mediaKind === 'audio' && audioStreams.length > 0 ? audioStreams : videoStreams;
  const activeStream = useMemo(
    () => activeList.find((s) => s.itag === selectedItag) || activeList[0] || null,
    [activeList, selectedItag]
  );
  const activeMediaSrc = useMemo(() => {
    if (!activeStream) return '';
    if (useProxyFallback && activeStream.proxyUrl) return activeStream.proxyUrl;
    return activeStream.url || activeStream.proxyUrl;
  }, [activeStream, useProxyFallback]);

  const currentMediaEl = (): HTMLMediaElement | null => {
    if (activeVideo?.externalVideoUrl) return videoRef.current;
    return mediaKind === 'audio' && audioStreams.length > 0 ? audioRef.current : videoRef.current;
  };

  const loadStreams = useCallback(async (videoId: string, forceRefresh = false) => {
    setStreamStatus('loading');
    setVideoStreams([]);
    setAudioStreams([]);
    setSelectedItag(null);
    setStreamInstance(null);
    setStreamAttempts([]);
    setUseProxyFallback(false);
    setAlternativePlayer(false);
    setMediaKind('audio');
    setBlockReason(null);
    try {
      const res = await fetchDirectStreams(videoId, { forceRefreshInstances: forceRefresh });
      setStreamAttempts(Array.isArray(res.attempts) ? res.attempts : []);
      if (res.status === 'ok' && (res.audioStreams.length > 0 || res.streams.length > 0)) {
        setVideoStreams(res.streams);
        setAudioStreams(res.audioStreams);
        setStreamInstance(res.instance || res.client || null);
        // Always prioritize audioStreams in Background (Nền) mode for HTML5 <audio> + Media Session API
        if (res.audioStreams.length > 0) {
          setMediaKind('audio');
          setSelectedItag(res.audioStreams[0].itag);
        } else {
          setMediaKind('video');
          setSelectedItag(res.streams[0].itag);
        }
        setStreamStatus('ready');
      } else {
        setBlockReason(
          res.reason ||
            'Chưa lấy được luồng âm thanh nền từ Invidious/Piped. Bạn có thể chuyển sang nút Video để xem ngay.'
        );
        setStreamStatus('blocked');
      }
    } catch {
      setBlockReason('Không thể kết nối máy chủ Invidious/Piped để lấy luồng âm thanh nền.');
      setStreamStatus('blocked');
    }
  }, []);

  // Home/Search default to instant Video playback; Music tab items auto-fetch background audioStreams
  useEffect(() => {
    if (!videoOpen || !activeVideo?.youtubeId) {
      setStreamStatus('idle');
      setAlternativePlayer(true);
      return;
    }
    if (activeVideo.isMusic) {
      void loadStreams(activeVideo.youtubeId, false);
    } else {
      setStreamStatus('idle');
      setVideoStreams([]);
      setAudioStreams([]);
      setSelectedItag(null);
      setStreamInstance(null);
      setStreamAttempts([]);
      setUseProxyFallback(false);
      setBlockReason(null);
      setMediaKind('video');
      setAlternativePlayer(true);
    }
  }, [videoOpen, activeVideo?.youtubeId, activeVideo?.isMusic, loadStreams]);

  // Execute seeks requested by SponsorBlock auto-skip / comments / Media Session
  useEffect(() => {
    if (seekRequestSeq === lastHandledSeekSeq.current) return;
    lastHandledSeekSeq.current = seekRequestSeq;
    const el = currentMediaEl();
    if (el) {
      try {
        el.currentTime = seekRequestSec;
      } catch {
        // ignore while metadata loading
      }
    }
  }, [seekRequestSeq, seekRequestSec]);

  // Sync playback speed to active native HTML5 element
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = settings.playbackSpeed;
    if (audioRef.current) audioRef.current.playbackRate = settings.playbackSpeed;
  }, [settings.playbackSpeed, mediaKind, activeStream?.itag, activeVideo?.externalVideoUrl]);

  const upNext = useMemo(() => {
    if (activeVideo?.relatedVideos && activeVideo.relatedVideos.length > 0) {
      return activeVideo.relatedVideos;
    }
    return allVideos.filter((v) => !v.isShorts && v.id !== activeVideo?.id).slice(0, 8);
  }, [activeVideo?.relatedVideos, activeVideo?.id, allVideos]);

  const allComments = useMemo(() => {
    if (!activeVideo) return [];
    return [...(customComments[activeVideo.id] ?? []), ...activeVideo.comments];
  }, [activeVideo, customComments]);

  const effectiveDuration = durationSec || activeVideo?.durationSec || 0;

  // Media Session API for lock-screen & background playback controls
  useMediaSession({
    active: Boolean(videoOpen && activeVideo && (activeStream || activeVideo.externalVideoUrl)),
    title: activeVideo?.title,
    artist: activeVideo?.author,
    album: mediaKind === 'audio' ? 'MeeTube Audio nền' : 'MeeTube',
    artworkUrl: activeVideo?.thumbnail,
    playing: videoPlaying,
    currentTime: videoTime,
    duration: effectiveDuration,
    playbackRate: settings.playbackSpeed,
    onPlay: () => {
      currentMediaEl()?.play().catch(() => undefined);
    },
    onPause: () => {
      currentMediaEl()?.pause();
    },
    onSeekTo: (sec) => seekVideo(sec),
    onSeekBy: (delta) => seekVideo(Math.max(0, videoTime + delta)),
    onNext: upNext[0] ? () => openVideo(upNext[0], 0) : undefined,
  });

  if (!videoOpen || !activeVideo) return null;

  const displayTitle =
    settings.deArrowEnabled && activeVideo.deArrowTitle ? activeVideo.deArrowTitle : activeVideo.title;
  const isLiked = likedIds.includes(activeVideo.id);
  const isDisliked = dislikedIds.includes(activeVideo.id);
  const isSubbed = subscribedIds.includes(activeVideo.channelId);
  const progress = (videoTime / Math.max(1, effectiveDuration)) * 100;

  const handleTogglePlay = () => {
    const el = currentMediaEl();
    if (el && (activeStream || activeVideo.externalVideoUrl)) {
      if (el.paused) el.play().catch(() => undefined);
      else el.pause();
    } else {
      toggleVideoPlay();
    }
  };

  const handleSwitchKind = (nextKind: 'video' | 'audio') => {
    if (nextKind === mediaKind) return;
    const savedTime = currentMediaEl()?.currentTime || videoTime || 0;
    const nextList = nextKind === 'audio' ? audioStreams : videoStreams;
    setMediaKind(nextKind);
    if (nextList.length > 0) setSelectedItag(nextList[0].itag);
    window.setTimeout(() => {
      const target = nextKind === 'audio' ? audioRef.current : videoRef.current;
      if (target) {
        target.currentTime = savedTime;
        target.play().catch(() => undefined);
      }
    }, 80);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    addComment(activeVideo.id, commentInput, pinTimestamp ? Math.floor(videoTime) : undefined);
    setCommentInput('');
  };

  return (
    <div
      className={
        videoMinimized
          ? 'liquid-glass-heavy fixed right-4 bottom-20 z-50 w-[330px] overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 shadow-2xl md:right-6 md:bottom-6 md:w-[360px] dark:border-white/15 dark:bg-zinc-900/95'
          : 'fixed inset-0 z-50 overflow-y-auto bg-zinc-50 dark:bg-[#09090b]'
      }
    >
      <input
        ref={localFileRef}
        type="file"
        accept="video/*,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) openLocalFile(f, f.type.startsWith('audio') ? 'music' : 'video');
        }}
      />

      {/* Full-screen Header */}
      {!videoMinimized && (
        <div className="liquid-glass sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-zinc-50/85 px-4 lg:px-8 dark:border-white/5 dark:bg-[#09090b]/85">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={minimizeVideo}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
              aria-label="Minimize"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
            <span className="hidden max-w-md truncate text-sm font-medium text-zinc-600 sm:block dark:text-zinc-400">
              {displayTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeVideo.youtubeId && (
              <div className="flex rounded-full border border-zinc-300/70 bg-zinc-200/80 p-0.5 text-xs dark:border-white/10 dark:bg-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setAlternativePlayer(true);
                    setMediaKind('video');
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition-all whitespace-nowrap ${
                    alternativePlayer
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-700 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white'
                  }`}
                  title="Phát video đầy đủ hình ảnh ngay lập tức"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (audioStreams.length > 0 && streamStatus === 'ready') {
                      setAlternativePlayer(false);
                      handleSwitchKind('audio');
                    } else {
                      void loadStreams(activeVideo.youtubeId!, false);
                    }
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition-all whitespace-nowrap ${
                    !alternativePlayer
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-700 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white'
                  }`}
                  title="Lấy luồng âm thanh nền trực tiếp (Invidious/Piped + Media Session API)"
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>Nền</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => openVideoInMeeTune(activeVideo)}
              className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3.5 py-2 text-xs font-semibold text-zinc-900 whitespace-nowrap hover:bg-zinc-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              <Music className="h-3.5 w-3.5 text-[var(--accent-start)]" />
              MeeTune
            </button>
            <button
              type="button"
              onClick={() => {
                minimizeVideo();
                setTubeTab('party');
              }}
              className="hidden h-9 items-center gap-1.5 rounded-full bg-zinc-200/80 px-3 text-xs font-medium text-zinc-800 whitespace-nowrap hover:bg-zinc-300 sm:flex dark:bg-white/10 dark:text-zinc-100"
            >
              <Users className="h-3.5 w-3.5" />
              Party
            </button>
            <button
              type="button"
              onClick={closeVideo}
              className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Content Grid — Keeps native <video>/<audio> mounted when minimized for uninterrupted background playback */}
      <div
        className={
          videoMinimized
            ? 'flex flex-col'
            : 'mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-5 lg:grid-cols-[1fr_380px] lg:px-8'
        }
      >
        <div>
          {/* Pure Native HTML5 Media Stage (NO IFrame) */}
          <div
            className={
              videoMinimized
                ? 'relative aspect-video w-full overflow-hidden bg-black'
                : 'relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl'
            }
          >
            {activeVideo.externalVideoUrl ? (
              <video
                ref={videoRef}
                src={activeVideo.externalVideoUrl}
                poster={activeVideo.thumbnail}
                className="h-full w-full bg-black object-contain"
                controls={!videoMinimized}
                autoPlay
                playsInline
                onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
                onPlay={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, true)}
                onPause={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, false)}
                onTimeUpdate={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime)}
              />
            ) : activeVideo.youtubeId ? (
              alternativePlayer && /^[a-zA-Z0-9_-]{11}$/.test(activeVideo.youtubeId) ? (
                <iframe
                  key={`embed-${activeVideo.youtubeId}`}
                  src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                  title={displayTitle}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : streamStatus === 'loading' ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-zinc-950 text-white/85">
                  <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-start)]" />
                  <p className="text-xs">Đang dò luồng trực tiếp bằng mạng của bạn (Invidious → Piped)…</p>
                </div>
              ) : streamStatus === 'ready' && activeStream && activeMediaSrc ? (
                mediaKind === 'audio' && audioStreams.length > 0 ? (
                  <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-zinc-950 p-6 text-white">
                    <img
                      src={activeVideo.thumbnail}
                      alt={displayTitle}
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-2xl"
                    />
                    <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-4 text-center">
                      <img
                        src={activeVideo.thumbnail}
                        alt={displayTitle}
                        referrerPolicy="no-referrer"
                        className="h-28 w-28 rounded-2xl object-cover shadow-2xl ring-1 ring-white/20"
                      />
                      {!videoMinimized && (
                        <div>
                          <p className="text-xs font-medium text-emerald-400">
                            Chế độ âm thanh nền · Media Session API{streamInstance ? ` · ${streamInstance}` : ''}
                          </p>
                          <p className="mt-1 line-clamp-1 text-sm font-semibold">{displayTitle}</p>
                        </div>
                      )}
                      <audio
                        ref={audioRef}
                        key={`aud-${activeVideo.youtubeId}-${activeStream.itag}-${useProxyFallback ? 'p' : 'd'}`}
                        src={activeMediaSrc}
                        className="w-full"
                        controls={!videoMinimized}
                        autoPlay
                        onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
                        onPlay={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, true)}
                        onPause={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, false)}
                        onTimeUpdate={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime)}
                        onError={() => {
                          if (!useProxyFallback && activeStream.proxyUrl && activeStream.proxyUrl !== activeStream.url) {
                            setUseProxyFallback(true);
                          } else {
                            setBlockReason('Luồng âm thanh trực tiếp bị gián đoạn hoặc hết hạn.');
                            setStreamStatus('blocked');
                          }
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    key={`vid-${activeVideo.youtubeId}-${activeStream.itag}-${useProxyFallback ? 'p' : 'd'}`}
                    src={activeMediaSrc}
                    poster={activeVideo.thumbnail}
                    className="h-full w-full bg-black object-contain"
                    controls={!videoMinimized}
                    autoPlay
                    playsInline
                    onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
                    onPlay={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, true)}
                    onPause={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime, false)}
                    onTimeUpdate={(e) => syncVideoTimeFromEmbed(e.currentTarget.currentTime)}
                    onError={() => {
                      if (!useProxyFallback && activeStream.proxyUrl && activeStream.proxyUrl !== activeStream.url) {
                        setUseProxyFallback(true);
                      } else {
                        setBlockReason('Luồng video HTML5 trực tiếp bị gián đoạn hoặc hết hạn.');
                        setStreamStatus('blocked');
                      }
                    }}
                  />
                )
              ) : (
                <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-950 p-5 text-white">
                  <img
                    src={activeVideo.thumbnail}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-sm"
                  />
                  <div className="relative z-10 max-w-md space-y-3 rounded-2xl border border-white/15 bg-black/75 p-5 text-center backdrop-blur-md">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-semibold">Chưa lấy được luồng phát trực tiếp</h3>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {blockReason || 'Các máy chủ Invidious/Piped động hiện chưa trả về luồng phát.'}
                    </p>
                    {!videoMinimized && streamAttempts.length > 0 && (
                      <div className="max-h-24 overflow-y-auto rounded-lg bg-white/5 px-2.5 py-1.5 text-left font-mono text-[10px] text-zinc-400">
                        {streamAttempts.map((a) => (
                          <div key={`${a.kind}-${a.instance}`} className="truncate">
                            [{a.kind}] {a.instance}: {a.status}
                            {a.reason ? ` — ${a.reason}` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                    {!videoMinimized && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setAlternativePlayer(true)}
                          className="accent-gradient-bg inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold text-white"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" /> Trình phát thay thế
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadStreams(activeVideo.youtubeId!, true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 font-medium text-white hover:bg-white/25"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
                        </button>
                        <button
                          type="button"
                          onClick={() => setDownloadOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 font-medium text-white hover:bg-white/25"
                        >
                          <Download className="h-3.5 w-3.5" /> Tải yt-dlp
                        </button>
                        <button
                          type="button"
                          onClick={() => localFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 font-medium text-white hover:bg-white/25"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> Phát file máy
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            ) : (
              <div className="relative h-full w-full">
                <img src={activeVideo.thumbnail} alt={displayTitle} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="liquid-glass absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
                >
                  {videoPlaying ? <Pause className="h-7 w-7" /> : <Play className="ml-1 h-7 w-7 fill-current" />}
                </button>
              </div>
            )}
          </div>

          {/* Mini-player bar when minimized */}
          {videoMinimized && (
            <>
              <div className="flex items-center gap-2.5 p-2.5">
                <button type="button" onClick={restoreVideo} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{displayTitle}</p>
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {activeVideo.author} · {mediaKind === 'audio' ? 'Âm thanh nền' : 'HTML5'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-800 hover:bg-zinc-200 dark:text-white dark:hover:bg-white/10"
                  aria-label="Play or pause"
                >
                  {videoPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                </button>
                <button
                  type="button"
                  onClick={restoreVideo}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10"
                  aria-label="Expand"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={closeVideo}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/10"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="h-0.5 w-full bg-zinc-300 dark:bg-white/10">
                <div className="accent-gradient-bg h-full" style={{ width: `${Math.min(100, progress)}%` }} />
              </div>
            </>
          )}

          {/* Details & controls when expanded */}
          {!videoMinimized && (
            <>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs dark:border-white/5 dark:bg-zinc-900/60">
                <div className="flex flex-wrap items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {streamStatus === 'ready' ? 'HTML5 Direct · Media Session' : 'SponsorBlock'}
                  </span>
                  {videoDetailsLoading ? (
                    <span className="inline-flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> Đang tải metadata & SponsorBlock…
                    </span>
                  ) : activeVideo.sponsorSegments.length > 0 ? (
                    activeVideo.sponsorSegments.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => seekVideo(seg.endSec)}
                        className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono-num text-[11px] hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
                        Bỏ qua {seg.label} ({formatDuration(seg.startSec)}–{formatDuration(seg.endSec)})
                      </button>
                    ))
                  ) : (
                    <span>Không quảng cáo nhúng · hỗ trợ khóa màn hình & chạy nền</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {streamStatus === 'ready' && activeList.length > 1 && (
                    <select
                      value={activeStream?.itag ?? ''}
                      onChange={(e) => setSelectedItag(Number(e.target.value))}
                      className="font-mono-num rounded-md bg-zinc-200 px-2 py-0.5 text-[11px] font-semibold text-zinc-800 outline-none dark:bg-zinc-800 dark:text-zinc-200"
                      aria-label="Stream quality"
                    >
                      {activeList.map((s) => (
                        <option key={s.itag} value={s.itag}>
                          {s.qualityLabel} ({s.container.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const speeds = [0.75, 1, 1.25, 1.5, 2];
                      const next = speeds[(speeds.indexOf(settings.playbackSpeed) + 1) % speeds.length];
                      updateSettings({ playbackSpeed: next });
                      showToast(`Tốc độ ${next}x`);
                    }}
                    className="font-mono-num rounded-md bg-zinc-200 px-2 py-0.5 font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    {settings.playbackSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={() => setEqOpen(true)}
                    className="rounded-md bg-zinc-200 p-1 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                    title="Equalizer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Title & Metadata (from YouTube Data API v3) */}
              <div className="mt-4">
                <h1 className="font-display text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-50">
                  {displayTitle}
                </h1>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="tabular-nums">{activeVideo.views} lượt xem</span>
                  {activeVideo.publishedAgo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeVideo.publishedAgo}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{activeVideo.qualityLabel}</span>
                </div>

                {/* Channel (exact avatar from channels API) & Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openChannel(activeVideo.channelId)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-white"
                      style={{ backgroundColor: activeVideo.channelAvatarColor }}
                    >
                      {activeVideo.channelAvatarUrl ? (
                        <img
                          src={activeVideo.channelAvatarUrl}
                          alt={activeVideo.author}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        activeVideo.author.slice(0, 1)
                      )}
                    </button>
                    <div>
                      <button
                        type="button"
                        onClick={() => openChannel(activeVideo.channelId)}
                        className="block text-sm font-semibold text-zinc-900 hover:underline dark:text-zinc-100"
                      >
                        {activeVideo.author}
                      </button>
                      {activeVideo.subscriberCount && (
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">{activeVideo.subscriberCount}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSubscribe(activeVideo.channelId)}
                      className={`ml-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                        isSubbed
                          ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                          : 'accent-gradient-bg text-white'
                      }`}
                    >
                      {isSubbed ? 'Đã đăng ký' : 'Đăng ký'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => toggleLike(activeVideo.id)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium hover:bg-zinc-300/70 dark:hover:bg-white/10 ${
                          isLiked ? 'text-[var(--accent-start)]' : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        <ThumbsUp className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">
                          {activeVideo.likeCount > 0 || isLiked
                            ? formatCompactCount(activeVideo.likeCount + (isLiked ? 1 : 0))
                            : 'Thích'}
                        </span>
                      </button>
                      <span className="h-5 w-px bg-zinc-300 dark:bg-white/10" />
                      <button
                        type="button"
                        onClick={() => toggleDislike(activeVideo.id)}
                        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium hover:bg-zinc-300/70 dark:hover:bg-white/10 ${
                          isDisliked ? 'text-red-500' : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        <ThumbsDown className={`h-4 w-4 ${isDisliked ? 'fill-current' : ''}`} />
                        {settings.showDislikes && activeVideo.dislikeCount > 0 && (
                          <span className="tabular-nums">
                            {formatCompactCount(activeVideo.dislikeCount + (isDisliked ? 1 : 0))}
                          </span>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDownloadOpen(true)}
                      className="accent-gradient-bg flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                    >
                      <Download className="h-4 w-4" />
                      Tải xuống
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSaveToPlaylist('WL', activeVideo.id)}
                      className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-300/70 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10"
                    >
                      <Bookmark className="h-4 w-4" />
                      Lưu
                    </button>

                    {activeVideo.youtubeId && (
                      <a
                        href={`https://www.youtube.com/watch?v=${activeVideo.youtubeId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-300/70 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Gốc
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const url = activeVideo.youtubeId
                          ? `https://youtu.be/${activeVideo.youtubeId}`
                          : window.location.href;
                        navigator.clipboard?.writeText(url).catch(() => undefined);
                        showToast('Đã sao chép liên kết video');
                      }}
                      className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-300/70 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10"
                      aria-label="Share"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {activeVideo.description && (
                  <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700 dark:border-white/5 dark:bg-zinc-900/60 dark:text-zinc-300">
                    <p className="line-clamp-6 whitespace-pre-line leading-relaxed">{activeVideo.description}</p>
                  </div>
                )}

                {activeVideo.channelDescription && (
                  <div className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-100/70 p-3.5 text-xs text-zinc-600 dark:border-white/5 dark:bg-zinc-900/40 dark:text-zinc-400">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      Giới thiệu kênh {activeVideo.author}:
                    </span>{' '}
                    <span className="line-clamp-3">{activeVideo.channelDescription}</span>
                  </div>
                )}

                <p className="mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Dữ liệu & avatar lấy từ <span className="font-medium">YouTube Data API v3</span> (cache 60 phút). Chế độ <span className="font-medium">Video</span> phát hình ngay tức thì; chế độ <span className="font-medium">Nền</span> lấy luồng âm thanh trực tiếp qua <span className="font-medium">Invidious/Piped</span> kèm <span className="font-medium">Media Session API</span> để nghe tắt màn hình.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Right Rail: Up Next / Notes / SponsorBlock */}
        {!videoMinimized && (
          <aside className="flex flex-col gap-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900/70">
              <div className="mb-4 flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-950/70">
                {[
                  { id: 'upnext', label: 'Tiếp theo' },
                  { id: 'comments', label: 'Ghi chú / BL' },
                  { id: 'sponsor', label: 'SponsorBlock' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPanelTab(t.id as typeof panelTab)}
                    className={`flex-1 rounded-lg py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      panelTab === t.id
                        ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {panelTab === 'upnext' && (
                <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
                  {upNext.map((v) => (
                    <MediaCard key={v.id} video={v} layout="list" compact />
                  ))}
                </div>
              )}

              {panelTab === 'comments' && (
                <div>
                  <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{allComments.length} ghi chú tại video này</span>
                  </div>
                  <form onSubmit={handleSubmitComment} className="mb-4 space-y-2">
                    <input
                      type="text"
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      placeholder="Viết bình luận / ghi chú theo thời gian…"
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[var(--accent-start)] dark:border-white/10 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <div className="flex items-center justify-between">
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-500">
                        <input
                          type="checkbox"
                          checked={pinTimestamp}
                          onChange={(e) => setPinTimestamp(e.target.checked)}
                          className="accent-[var(--accent-start)]"
                        />
                        Ghim tại <span className="font-mono-num">{formatDuration(videoTime)}</span>
                      </label>
                      <button type="submit" className="accent-gradient-bg rounded-full px-3.5 py-1.5 text-xs font-semibold text-white">
                        Đăng
                      </button>
                    </div>
                  </form>

                  <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                    {allComments.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-500">Chưa có ghi chú nào.</p>
                    ) : (
                      allComments.map((c) => (
                        <div key={c.id} className="flex gap-2.5 text-xs">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-white"
                            style={{ backgroundColor: c.avatarColor }}
                          >
                            {c.author.slice(0, 1)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-zinc-500">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">{c.author}</span>
                              {c.timestampSec !== undefined && (
                                <button
                                  type="button"
                                  onClick={() => seekVideo(c.timestampSec!)}
                                  className="font-mono-num font-semibold text-[var(--accent-start)] hover:underline"
                                >
                                  {formatDuration(c.timestampSec)}
                                </button>
                              )}
                            </div>
                            <p className="mt-0.5 text-zinc-800 dark:text-zinc-200">{c.text}</p>
                            <div className="mt-1 flex items-center gap-3 text-zinc-500">
                              <span className="flex items-center gap-1">
                                <Heart className="h-3 w-3" /> {c.likes}
                              </span>
                              {c.isOwn && (
                                <button
                                  type="button"
                                  onClick={() => deleteComment(activeVideo.id, c.id)}
                                  className="flex items-center gap-1 text-red-500 hover:underline"
                                >
                                  <Trash2 className="h-3 w-3" /> Xóa
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {panelTab === 'sponsor' && (
                <div className="space-y-2.5 text-xs">
                  {activeVideo.sponsorSegments.length === 0 ? (
                    <p className="py-8 text-center text-zinc-500">
                      SponsorBlock chưa có đoạn quảng cáo/intro nào được đánh dấu cho video này.
                    </p>
                  ) : (
                    activeVideo.sponsorSegments.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => seekVideo(seg.endSec)}
                        className="flex w-full items-center justify-between rounded-xl border border-zinc-200 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent-start)] dark:border-white/10"
                      >
                        <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-white">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                          {seg.label}
                        </span>
                        <span className="font-mono-num text-zinc-500">
                          {formatDuration(seg.startSec)} → {formatDuration(seg.endSec)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      <DownloadModal video={activeVideo} open={downloadOpen} onClose={() => setDownloadOpen(false)} />
    </div>
  );
}
