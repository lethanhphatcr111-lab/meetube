import {
  Bell,
  Download,
  FolderOpen,
  Link2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MediaCard } from '../components/MediaCard';
import { CHANNELS, extractYouTubeId } from '../data/catalog';
import { formatDuration, SEARCH_CHIPS } from '../data/constants';
import { fetchSearchSuggestions, searchRealYouTube } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';
import type { VideoItem } from '../types';

export function SubscriptionsView() {
  const { subscribedIds, allVideos, openChannel } = useApp();
  const [pickedChannel, setPickedChannel] = useState<string>('all');
  const subsChannels = CHANNELS.filter((c) => subscribedIds.includes(c.id));

  const videos = useMemo(
    () =>
      allVideos.filter(
        (v) =>
          !v.isShorts &&
          subscribedIds.includes(v.channelId) &&
          (pickedChannel === 'all' || v.channelId === pickedChannel)
      ),
    [allVideos, subscribedIds, pickedChannel]
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-28 lg:px-8">
      <div className="no-scrollbar mb-6 flex items-center gap-3 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setPickedChannel('all')}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${
            pickedChannel === 'all' ? 'accent-gradient-bg text-white' : 'bg-zinc-200 dark:bg-zinc-900'
          }`}
        >
          All channels
        </button>
        {subsChannels.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => setPickedChannel(ch.id)}
            onDoubleClick={() => openChannel(ch.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full border py-1 pr-3.5 pl-1.5 text-xs font-medium transition-colors ${
              pickedChannel === ch.id
                ? 'border-[var(--accent-start)] bg-[var(--accent-start)]/12 text-zinc-950 dark:text-white'
                : 'border-zinc-200 bg-white text-zinc-700 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white"
              style={{ backgroundColor: ch.avatarColor }}
            >
              {ch.name.slice(0, 1)}
            </span>
            {ch.name}
          </button>
        ))}
      </div>

      {videos.length === 0 ? (
        <p className="py-16 text-center text-sm text-zinc-500">Subscribe to channels to fill this feed.</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <MediaCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </div>
  );
}

export function DownloadsView() {
  const { downloads, removeDownload, allVideos, allSongs, openVideo, playSong, setSongOpen, setMode, openLocalFile, settings, updateSettings } =
    useApp();
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-28 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">Downloads</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Offline videos, music, and Smart Offline batch queue
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) openLocalFile(f, f.type.startsWith('audio') ? 'music' : 'video');
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-white"
          >
            <FolderOpen className="h-4 w-4" />
            Open local file
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ smartOffline: !settings.smartOffline })}
            className={`rounded-full px-4 py-2 text-xs font-semibold ${
              settings.smartOffline ? 'accent-gradient-bg text-white' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            Smart Offline: {settings.smartOffline ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {downloads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 py-14 text-center text-sm text-zinc-500 dark:border-white/15">
            No saved downloads yet. Use the download menu on any video or track.
          </div>
        ) : (
          downloads.map((dl) => {
            const media = allVideos.find((v) => v.id === dl.videoId) ?? allSongs.find((s) => s.id === dl.videoId);
            if (!media) return null;
            return (
              <div
                key={dl.id}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-white/10 dark:bg-zinc-900/70"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (media.isMusic) {
                      setMode('meetune');
                      playSong(media, 0);
                      setSongOpen(true);
                    } else {
                      openVideo(media, 0);
                    }
                  }}
                  className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl bg-zinc-900"
                >
                  <img src={media.thumbnail} alt={media.title} className="h-full w-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition-opacity hover:opacity-100">
                    <Play className="h-6 w-6 fill-current" />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{media.title}</p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {media.author} · {dl.quality} · {dl.format} · {dl.sizeMb > 0 ? `${dl.sizeMb} MB` : 'Tệp cục bộ'} · {dl.savedAt}
                  </p>
                  {dl.status === 'downloading' && (
                    <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div className="accent-gradient-bg h-full transition-all" style={{ width: `${dl.progress}%` }} />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeDownload(dl.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 hover:text-red-500 dark:hover:bg-white/10"
                  aria-label="Delete download"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function YouView() {
  const {
    activeAccount,
    accounts,
    setActiveAccountId,
    playlists,
    createPlaylist,
    watchHistory,
    allVideos,
    setRecapOpen,
    setSettingsOpen,
    setTubeTab,
  } = useApp();
  const [newPl, setNewPl] = useState('');

  const historyItems = watchHistory.map((id) => allVideos.find((v) => v.id === id)).filter(Boolean) as typeof allVideos;

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-4 pb-28 lg:px-8">
      {/* Account header with Recap pill */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-6 dark:border-white/10 dark:bg-zinc-900/70">
        <div className="flex items-center gap-4">
          <span
            className="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold text-white"
            style={{ backgroundColor: activeAccount.avatarColor }}
          >
            {activeAccount.name.slice(0, 1)}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">{activeAccount.name}</h1>
              <button
                type="button"
                onClick={() => setRecapOpen(true)}
                className="accent-gradient-bg flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Your Recap
              </button>
            </div>
            <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
              {activeAccount.handle} · {activeAccount.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setActiveAccountId(acc.id)}
              className={`rounded-full px-3.5 py-2 text-xs font-medium ${
                acc.id === activeAccount.id
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                  : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {acc.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-full border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-white/15"
          >
            Preferences
          </button>
        </div>
      </section>

      {/* Playlists */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">Playlists</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPlaylist(newPl);
              setNewPl('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newPl}
              onChange={(e) => setNewPl(e.target.value)}
              placeholder="New playlist name…"
              className="rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs outline-none dark:border-white/10 dark:bg-zinc-900 dark:text-white"
            />
            <button
              type="submit"
              className="accent-gradient-bg flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
          </form>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {playlists.map((pl) => (
            <div
              key={pl.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900/70"
            >
              <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white">{pl.title}</p>
              <p className="mt-1 text-xs text-zinc-500">{pl.description}</p>
              <p className="font-mono-num mt-3 text-xs font-medium text-[var(--accent-start)]">
                {pl.videoIds.length} saved
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick History */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">History</h2>
          <button
            type="button"
            onClick={() => setTubeTab('downloads')}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-start)] hover:underline"
          >
            <Download className="h-3.5 w-3.5" /> Open Downloads
          </button>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {historyItems.slice(0, 6).map((v) => (
            <MediaCard key={v.id} video={v} />
          ))}
        </div>
      </section>
    </div>
  );
}

export function SearchView() {
  const { searchQuery, setSearchQuery, allVideos, openVideo } = useApp();
  const [chip, setChip] = useState('All');
  const [realResults, setRealResults] = useState<VideoItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [lastSearched, setLastSearched] = useState('');

  const pastedVideoId = useMemo(() => extractYouTubeId(searchQuery), [searchQuery]);

  const runSearch = useCallback(async (rawQuery: string, filterChip: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setRealResults(null);
      setError(null);
      setLastSearched('');
      return;
    }
    setSuggestOpen(false);
    setLoading(true);
    setError(null);
    setLastSearched(q);
    try {
      const items = await searchRealYouTube(q, filterChip);
      setRealResults(items);
    } catch (err) {
      setError((err as Error).message || 'Không thể tìm kiếm YouTube.');
    } finally {
      setLoading(false);
    }
  }, []);

  const openByYouTubeId = useCallback(
    (id: string) => {
      setSuggestOpen(false);
      openVideo(
        {
          id,
          youtubeId: id,
          isRealYouTube: true,
          title: `YouTube Video (${id})`,
          author: 'YouTube',
          authorHandle: '@youtube',
          channelId: `yt-${id}`,
          channelAvatarColor: '#ff453a',
          subscriberCount: '',
          views: '—',
          publishedAgo: '',
          durationSec: 180,
          category: 'YouTube',
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          accentHue: '#ff453a',
          description: '',
          likeCount: 0,
          dislikeCount: 0,
          qualityLabel: 'HD',
          synthSeed: 1,
          chapters: [],
          sponsorSegments: [],
          heatmap: Array.from({ length: 48 }, () => 0.25),
          captions: [],
          comments: [],
        },
        0
      );
    },
    [openVideo]
  );

  // Debounced live autocomplete suggestions
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || pastedVideoId) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const list = await fetchSearchSuggestions(q).catch(() => []);
      setSuggestions(list);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, pastedVideoId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pastedVideoId) {
      openByYouTubeId(pastedVideoId);
      return;
    }
    void runSearch(searchQuery, chip);
  };

  const fallbackLocal = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allVideos.filter((v) => {
      if (chip === 'Shorts' && !v.isShorts) return false;
      if (chip === 'Videos' && (v.isShorts || v.isLive)) return false;
      if (chip === 'Live' && !v.isLive) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.author.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
      );
    });
  }, [allVideos, searchQuery, chip]);

  const displayResults = realResults !== null ? realResults : fallbackLocal;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-28 lg:px-8">
      <div className="relative mb-4 max-w-2xl">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-4 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSuggestOpen(true)}
              onBlur={() => window.setTimeout(() => setSuggestOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSuggestOpen(true);
              }}
              placeholder="Tìm video YouTube thật hoặc dán link YouTube…"
              className="w-full rounded-full border border-zinc-300 bg-white py-2.5 pr-10 pl-10 text-sm outline-none focus:border-[var(--accent-start)] dark:border-white/15 dark:bg-zinc-900 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRealResults(null);
                  setSuggestions([]);
                  setLastSearched('');
                  setError(null);
                }}
                className="absolute right-3 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="accent-gradient-bg flex shrink-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : pastedVideoId ? <Play className="h-3.5 w-3.5 fill-current" /> : <Search className="h-3.5 w-3.5" />}
            {pastedVideoId ? 'Phát ngay' : 'Tìm'}
          </button>
        </form>

        {suggestOpen && suggestions.length > 0 && (
          <div className="liquid-glass-heavy absolute right-14 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-zinc-200 bg-white/95 py-1 shadow-xl dark:border-white/10 dark:bg-zinc-900/95">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setSearchQuery(s);
                  void runSearch(s, chip);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">{s}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {pastedVideoId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-start)]/40 bg-[var(--accent-start)]/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-zinc-900 dark:text-white">
            <Link2 className="h-4 w-4 text-[var(--accent-start)]" />
            <span>
              Đã nhận diện liên kết YouTube: <span className="font-mono-num font-semibold">{pastedVideoId}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => openByYouTubeId(pastedVideoId)}
            className="accent-gradient-bg flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold text-white"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Mở xem & tải
          </button>
        </div>
      )}

      <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
        {SEARCH_CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setChip(c);
              if (searchQuery.trim() && !pastedVideoId) {
                void runSearch(searchQuery, c);
              }
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              chip === c ? 'accent-gradient-bg text-white' : 'bg-zinc-200/80 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void runSearch(searchQuery, chip)}
            className="flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-1 font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="animate-pulse space-y-3">
              <div className="aspect-video w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800/80" />
              <div className="h-4 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800/80" />
              <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800/80" />
            </div>
          ))}
        </div>
      ) : displayResults.length === 0 ? (
        <p className="py-16 text-center text-sm text-zinc-500">
          Không tìm thấy video phù hợp cho “{lastSearched || searchQuery}”.
        </p>
      ) : (
        <>
          {realResults !== null && lastSearched && (
            <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
              Kết quả trực tiếp từ YouTube cho “{lastSearched}” ({realResults.length} video)
            </p>
          )}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {displayResults.map((v) => (
              <MediaCard key={v.id} video={v} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function NotificationsView() {
  const { notifications, markAllNotificationsRead, allVideos, openVideo } = useApp();
  const [filter, setFilter] = useState<'all' | 'comment' | 'mention'>('all');

  const list = notifications.filter((n) => filter === 'all' || n.kind === filter);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 pb-28 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[var(--accent-start)]" />
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">Notifications</h1>
        </div>
        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="text-xs font-medium text-[var(--accent-start)] hover:underline"
        >
          Mark all read
        </button>
      </div>

      <div className="mb-5 flex gap-1 rounded-xl bg-zinc-200/80 p-1 w-fit dark:bg-zinc-900">
        {(['all', 'comment', 'mention'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize ${
              filter === f ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'
            }`}
          >
            {f === 'all' ? 'All' : f === 'comment' ? 'Comments' : 'Mentions'}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {list.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => {
              const v = allVideos.find((x) => x.id === n.videoId);
              if (v) openVideo(v, 0);
            }}
            className={`flex w-full items-start justify-between gap-4 rounded-2xl border p-4 text-left transition-colors ${
              n.read
                ? 'border-zinc-200 bg-white dark:border-white/5 dark:bg-zinc-900/40'
                : 'border-[var(--accent-start)]/40 bg-[var(--accent-start)]/5'
            }`}
          >
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">{n.title}</p>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{n.subtitle}</p>
            </div>
            <span className="shrink-0 text-xs text-zinc-500">{n.timeAgo}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function WatchPartyView() {
  const { allVideos, partyMessages, sendPartyMessage, openVideo } = useApp();
  const [input, setInput] = useState('');
  const [roomCode] = useState('MT-4829');
  const featured = allVideos[0];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendPartyMessage(input);
    setInput('');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-28 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">Watch Party</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Room <span className="font-mono-num font-semibold text-[var(--accent-start)]">{roomCode}</span> · Same video, same second, chat and react live
          </p>
        </div>
        <button
          type="button"
          onClick={() => openVideo(featured, 0)}
          className="accent-gradient-bg flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Sync video playback
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-950 text-white dark:border-white/10">
          <div className="relative aspect-video">
            <img src={featured.thumbnail} alt={featured.title} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <div className="absolute right-6 bottom-5 left-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs text-white/70">Up now in room · {formatDuration(featured.durationSec)}</p>
                <h2 className="font-display mt-1 text-xl font-bold">{featured.title}</h2>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium">
                <Users className="h-3.5 w-3.5" /> 3 watching
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-4">
            {['🔥', '👏', '😂', '🎧', '❤️'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => sendPartyMessage('', emoji)}
                className="rounded-full bg-white/10 px-3.5 py-1.5 text-sm transition-transform hover:scale-105 hover:bg-white/20"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="flex h-[460px] flex-col rounded-3xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900/70">
          <h3 className="font-display mb-3 text-sm font-semibold text-zinc-900 dark:text-white">Party Chat</h3>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {partyMessages.map((m) => (
              <div key={m.id} className="flex items-start gap-2.5 text-xs">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-white"
                  style={{ backgroundColor: m.color }}
                >
                  {m.author.slice(0, 1)}
                </span>
                <div>
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    <span className="font-semibold text-zinc-900 dark:text-white">{m.author}</span>
                    <span>{m.time}</span>
                  </div>
                  <p className={`mt-0.5 ${m.reaction ? 'text-2xl' : 'text-zinc-800 dark:text-zinc-200'}`}>
                    {m.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleSend} className="mt-3 flex gap-2 border-t border-zinc-200 pt-3 dark:border-white/10">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Send a reaction or note…"
              className="flex-1 rounded-full bg-zinc-100 px-3.5 py-2 text-xs text-zinc-900 outline-none dark:bg-zinc-800 dark:text-white"
            />
            <button
              type="submit"
              className="accent-gradient-bg flex h-9 w-9 items-center justify-center rounded-full text-white"
              aria-label="Send chat message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
