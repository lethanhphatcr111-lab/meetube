import { AlertCircle, RefreshCw } from 'lucide-react';
import { MediaCard } from '../components/MediaCard';
import { FEED_CHIPS } from '../data/constants';
import { useApp } from '../store/AppContext';

export function HomeFeedView() {
  const {
    allVideos,
    realVideos,
    realShorts,
    feedLoading,
    feedError,
    activeCategory,
    loadRealFeed,
    settings,
    blockedChannelIds,
    setTubeTab,
  } = useApp();

  const listSource = realVideos.length > 0 ? realVideos : allVideos.filter((v) => !v.isShorts);
  const regularVideos = listSource.filter((v) => !v.isShorts && !blockedChannelIds.includes(v.channelId));
  const shorts = (realShorts.length > 0 ? realShorts : allVideos.filter((v) => v.isShorts)).filter(
    (v) => !blockedChannelIds.includes(v.channelId)
  );

  const gridClass =
    settings.videoLayout === 'list'
      ? 'flex flex-col gap-3 max-w-4xl'
      : settings.videoLayout === 'grid'
      ? 'grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4'
      : 'grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-3 pb-28 lg:px-8">
      {/* Category Chip Bar + Refresh */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto pb-1">
          {FEED_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => loadRealFeed(c)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeCategory === c
                  ? 'accent-gradient-bg text-white shadow-sm'
                  : 'bg-zinc-200/75 text-zinc-700 hover:bg-zinc-300/80 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => loadRealFeed(activeCategory)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-200/75 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Tải lại video mới từ YouTube"
          aria-label="Refresh feed"
        >
          <RefreshCw className={`h-4 w-4 ${feedLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {feedError && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{feedError}</p>
              {feedError.includes('VITE_YOUTUBE_API_KEY') && (
                <p className="mt-0.5 opacity-85">
                  Hãy thêm biến môi trường <span className="font-mono-num font-semibold">VITE_YOUTUBE_API_KEY</span> trong file <span className="font-mono-num">.env</span> hoặc Secrets của môi trường chạy, sau đó tải lại trang.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadRealFeed(activeCategory)}
            className="shrink-0 font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Main Real Video Feed */}
      <section>
        {feedLoading ? (
          <div className={gridClass}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="animate-pulse">
                <div
                  className="aspect-video w-full bg-zinc-200 dark:bg-zinc-800/80"
                  style={{ borderRadius: settings.cardRadius }}
                />
                <div className="mt-3 flex gap-3">
                  <div className="h-9 w-9 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : regularVideos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 py-16 text-center text-sm text-zinc-500 dark:border-white/15">
            Không tìm thấy video phù hợp.
          </div>
        ) : (
          <div className={gridClass}>
            {regularVideos.map((v) => (
              <MediaCard key={v.id} video={v} layout={settings.videoLayout} />
            ))}
          </div>
        )}
      </section>

      {/* Real YouTube Shorts Shelf */}
      {settings.showShortsShelf && shorts.length > 0 && activeCategory === 'All' && (
        <section className="mt-10 border-t border-zinc-200 pt-7 dark:border-white/10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">Shorts</h2>
            <button
              type="button"
              onClick={() => setTubeTab('shorts')}
              className="text-xs font-semibold text-[var(--accent-start)] hover:underline"
            >
              Mở trình phát Shorts
            </button>
          </div>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {shorts.slice(0, 10).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setTubeTab('shorts')}
                className="group relative aspect-[9/16] w-44 shrink-0 overflow-hidden bg-zinc-900 text-left sm:w-52"
                style={{ borderRadius: settings.cardRadius }}
              >
                <img
                  src={s.thumbnail}
                  alt={s.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute right-3 bottom-3 left-3 text-white">
                  <p className="line-clamp-2 text-xs font-semibold leading-snug">{s.title}</p>
                  <p className="mt-0.5 text-[11px] text-white/70">{s.views}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
