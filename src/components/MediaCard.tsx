import { Bookmark, Download, Music, MoreVertical, Play } from 'lucide-react';
import { useState } from 'react';
import { formatDuration } from '../data/constants';
import { useApp } from '../store/AppContext';
import { DownloadModal } from './DownloadModal';
import type { VideoItem, VideoLayoutMode } from '../types';

interface Props {
  video: VideoItem;
  layout?: VideoLayoutMode;
  compact?: boolean;
}

export function MediaCard({ video, layout = 'cards', compact = false }: Props) {
  const {
    openVideo,
    openChannel,
    settings,
    progressMap,
    toggleSaveToPlaylist,
    openVideoInMeeTune,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const displayTitle = settings.deArrowEnabled && video.deArrowTitle ? video.deArrowTitle : video.title;
  const progress = progressMap[video.id] ?? 0;

  if (layout === 'list' || compact) {
    return (
      <div className="group relative flex gap-3 rounded-xl p-2 transition-colors hover:bg-zinc-200/60 dark:hover:bg-zinc-900/80">
        <button
          type="button"
          onClick={() => openVideo(video)}
          className="relative aspect-video w-40 shrink-0 overflow-hidden bg-zinc-900 focus-visible:outline-2 focus-visible:outline-[var(--accent-start)]"
          style={{ borderRadius: Math.max(8, settings.cardRadius - 4) }}
        >
          <img
            src={video.thumbnail}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="font-mono-num absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
            {video.isLive ? 'LIVE' : formatDuration(video.durationSec)}
          </span>
          {progress > 0.02 && !video.isLive && (
            <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/25">
              <div className="accent-gradient-bg h-full" style={{ width: `${Math.min(100, progress * 100)}%` }} />
            </div>
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div>
            <button
              type="button"
              onClick={() => openVideo(video)}
              className="line-clamp-2 text-left text-sm font-semibold leading-snug text-zinc-900 transition-colors hover:text-[var(--accent-start)] dark:text-zinc-100"
            >
              {displayTitle}
            </button>
            <button
              type="button"
              onClick={() => openChannel(video.channelId)}
              className="mt-1 block text-xs text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              {video.author}
            </button>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{video.views} views</span>
              <span aria-hidden="true">·</span>
              <span>{video.publishedAgo}</span>
              <span aria-hidden="true">·</span>
              <span>{video.qualityLabel}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="group relative flex flex-col">
      <button
        type="button"
        onClick={() => openVideo(video)}
        className="relative aspect-video w-full overflow-hidden bg-zinc-200 text-left focus-visible:outline-2 focus-visible:outline-[var(--accent-start)] dark:bg-zinc-900"
        style={{ borderRadius: settings.cardRadius }}
      >
        <img
          src={video.thumbnail}
          alt={displayTitle}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        <span
          className={`font-mono-num absolute right-2.5 bottom-2.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-white ${
            video.isLive ? 'bg-red-600' : 'bg-black/75'
          }`}
        >
          {video.isLive ? 'LIVE' : formatDuration(video.durationSec)}
        </span>

        {progress > 0.02 && !video.isLive && (
          <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/25">
            <div className="accent-gradient-bg h-full" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        )}
      </button>

      <div className="mt-3 flex items-start gap-3">
        <button
          type="button"
          onClick={() => openChannel(video.channelId)}
          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white transition-transform hover:scale-105"
          style={{ backgroundColor: video.channelAvatarColor }}
          title={video.author}
        >
          {video.channelAvatarUrl ? (
            <img
              src={video.channelAvatarUrl}
              alt={video.author}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            video.author.slice(0, 1).toUpperCase()
          )}
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => openVideo(video)}
            className="line-clamp-2 text-left text-[15px] font-semibold leading-snug text-zinc-900 transition-colors hover:text-[var(--accent-start)] dark:text-zinc-100"
          >
            {displayTitle}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => openChannel(video.channelId)}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {video.author}
            </button>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{video.views} views</span>
            <span aria-hidden="true">·</span>
            <span>{video.publishedAgo}</span>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="Video actions"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
              <div className="liquid-glass-heavy absolute right-0 bottom-10 z-40 w-48 overflow-hidden rounded-xl border border-zinc-200 bg-white/95 py-1 shadow-xl dark:border-white/10 dark:bg-zinc-900/95">
                <button
                  type="button"
                  onClick={() => {
                    toggleSaveToPlaylist('WL', video.id);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <Bookmark className="h-4 w-4" />
                  Save to Watch Later
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setDownloadOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <Download className="h-4 w-4" />
                  Tải xuống (MP4 / MP3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openVideoInMeeTune(video);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <Music className="h-4 w-4" />
                  Open in MeeTune
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {downloadOpen && (
        <DownloadModal video={video} open={downloadOpen} onClose={() => setDownloadOpen(false)} />
      )}
    </article>
  );
}
