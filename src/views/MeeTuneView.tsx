import {
  ChevronDown,
  Disc3,
  Download,
  FolderOpen,
  Gamepad2,
  Heart,
  ListMusic,
  Pause,
  Play,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { DownloadModal } from '../components/DownloadModal';
import { MiniGamesModal } from '../components/MiniGamesModal';
import { formatDuration, MOOD_CHIPS } from '../data/constants';
import { searchRealYouTube } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';
import type { TunePlayerStyle, VideoItem } from '../types';

export function MeeTuneView() {
  const {
    allSongs,
    tuneTab,
    setTuneTab,
    activeSong,
    songOpen,
    setSongOpen,
    songPlaying,
    songTime,
    playSong,
    toggleSongPlay,
    seekSong,
    nextSong,
    prevSong,
    likedIds,
    toggleLike,
    musicHistory,
    setEqOpen,
    eq,
    updateEq,
    settings,
    updateSettings,
    openLocalFile,
    playlists,
    setMode,
    openVideo,
    showToast,
  } = useApp();

  const [mood, setMood] = useState('All');
  const [musicSearch, setMusicSearch] = useState('');
  const [ytMusicResults, setYtMusicResults] = useState<VideoItem[]>([]);
  const [ytMusicLoading, setYtMusicLoading] = useState(false);
  const [showLyrics, setShowLyrics] = useState(true);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [reelIdx, setReelIdx] = useState(0);
  const [reelFlipped, setReelFlipped] = useState(false);
  const [bars, setBars] = useState<number[]>(new Array(10).fill(0.18));
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!songPlaying) return;
    const t = window.setInterval(() => {
      const bins = audioEngine.getBands(10);
      setBars(bins.map((b, i) => Math.max(0.1, b || 0.2 + Math.abs(Math.sin(Date.now() / 240 + i * 0.7)) * 0.5)));
    }, 90);
    return () => window.clearInterval(t);
  }, [songPlaying]);

  const filteredSongs = useMemo(() => {
    let list = allSongs;
    if (mood !== 'All') list = list.filter((s) => s.category === mood);
    if (musicSearch.trim()) {
      const q = musicSearch.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.author.toLowerCase().includes(q) ||
          (s.album ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [allSongs, mood, musicSearch]);

  const activeLyricIndex = useMemo(() => {
    if (!activeSong?.captions.length) return 0;
    let idx = 0;
    for (let i = 0; i < activeSong.captions.length; i++) {
      if (activeSong.captions[i].timeSec <= songTime) idx = i;
    }
    return idx;
  }, [activeSong, songTime]);

  const currentLyricText = activeSong?.captions[activeLyricIndex]?.text ?? '';

  const playerStyleClasses: Record<TunePlayerStyle, string> = {
    meetune: 'bg-[#09090b] text-white',
    glacier: 'bg-gradient-to-b from-slate-900 via-slate-950 to-black text-white',
    glastic: 'bg-gradient-to-br from-zinc-900/95 via-zinc-950/95 to-black text-white backdrop-blur-3xl',
  };

  const reelSong = allSongs[reelIdx % allSongs.length] ?? allSongs[0];

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-36 lg:px-8">
      {/* Sub-navigation for MeeTune */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-zinc-200/75 p-1 dark:bg-zinc-900">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'explore', label: 'Explore' },
              { id: 'reels', label: 'Reels' },
              { id: 'library', label: 'Library' },
              { id: 'search', label: 'Search' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTuneTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                tuneTab === t.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) openLocalFile(f, 'music');
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Phone music
          </button>
          <button
            type="button"
            onClick={() => setEqOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-zinc-200/80 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-start)]" />
            Equalizer
          </button>
        </div>
      </div>

      {/* Mood chips */}
      {(tuneTab === 'home' || tuneTab === 'explore') && (
        <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
          {['All', ...MOOD_CHIPS].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setMood(chip)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mood === chip
                  ? 'accent-gradient-bg text-white'
                  : 'bg-zinc-200/75 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {tuneTab === 'search' && (
        <div className="mb-6 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const q = musicSearch.trim();
              if (!q) return;
              setYtMusicLoading(true);
              try {
                const items = await searchRealYouTube(`${q} audio`, 'All');
                setYtMusicResults(items.slice(0, 8));
              } catch {
                showToast('Không thể tìm nhạc trên YouTube');
              } finally {
                setYtMusicLoading(false);
              }
            }}
            className="flex items-center gap-2 rounded-2xl border border-zinc-300 bg-white px-4 py-2.5 dark:border-white/10 dark:bg-zinc-900"
          >
            <Search className="h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={musicSearch}
              onChange={(e) => setMusicSearch(e.target.value)}
              placeholder="Tìm bài hát, ca sĩ trên YouTube…"
              className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-white"
            />
            {musicSearch && (
              <button
                type="button"
                onClick={() => {
                  setMusicSearch('');
                  setYtMusicResults([]);
                }}
                className="text-zinc-400 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={ytMusicLoading}
              className="accent-gradient-bg shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {ytMusicLoading ? 'Đang tìm…' : 'Tìm YT'}
            </button>
          </form>

          {ytMusicResults.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Kết quả nhạc thật từ YouTube ({ytMusicResults.length})
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {ytMusicResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      openVideo({ ...item, isMusic: true, category: 'Music' }, 0);
                    }}
                    className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2 text-left transition-colors hover:border-[var(--accent-start)]/60 dark:border-white/10 dark:bg-zinc-900/70"
                  >
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-12 w-16 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="line-clamp-1 text-xs font-semibold text-zinc-900 dark:text-white">{item.title}</p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{item.author}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* REELS SWIPE FEED */}
      {tuneTab === 'reels' ? (
        <div className="flex flex-col items-center justify-center py-4">
          <div className="relative aspect-[9/14] w-full max-w-[360px] overflow-hidden rounded-3xl border border-white/10 bg-zinc-950 shadow-2xl">
            {!reelFlipped ? (
              <>
                <img src={reelSong.thumbnail} alt={reelSong.title} className="h-full w-full object-cover" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/30" />
                <div className="absolute right-5 bottom-6 left-5 text-white">
                  <p className="text-xs font-medium text-white/70">{reelSong.album}</p>
                  <h2 className="font-display mt-1 text-2xl font-bold">{reelSong.title}</h2>
                  <p className="text-sm text-white/80">{reelSong.author}</p>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playSong(reelSong, reelSong.bestPartSec ?? 0);
                        setSongOpen(true);
                      }}
                      className="accent-gradient-bg flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Play from hook
                    </button>
                    <button
                      type="button"
                      onClick={() => setReelFlipped(true)}
                      className="liquid-glass flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-medium text-white"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      Lyrics
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex h-full flex-col justify-between bg-zinc-950 p-6 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">{reelSong.title}</p>
                    <p className="text-xs text-zinc-400">{reelSong.author}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReelFlipped(false)}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium"
                  >
                    Cover
                  </button>
                </div>
                <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
                  {reelSong.captions.map((l, idx) => (
                    <p key={idx} className="font-display text-lg font-medium leading-snug text-white/85">
                      {l.text}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setReelFlipped(false);
                setReelIdx((i) => (i - 1 + allSongs.length) % allSongs.length);
              }}
              className="rounded-full bg-zinc-200 px-5 py-2 text-xs font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-white"
            >
              Previous reel
            </button>
            <button
              type="button"
              onClick={() => toggleLike(reelSong.id)}
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                likedIds.includes(reelSong.id) ? 'accent-gradient-bg text-white' : 'bg-zinc-200 dark:bg-zinc-900'
              }`}
              aria-label="Like song"
            >
              <Heart className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setReelFlipped(false);
                setReelIdx((i) => (i + 1) % allSongs.length);
              }}
              className="rounded-full bg-zinc-200 px-5 py-2 text-xs font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-white"
            >
              Next reel
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Listening Spotlight on Home */}
          {tuneTab === 'home' && allSongs[0] && (
            <section className="relative mb-8 overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-950 p-6 text-white sm:p-8 dark:border-white/10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-40 blur-3xl"
                style={{ background: allSongs[0].accentHue }}
              />
              <div className="relative grid items-center gap-6 md:grid-cols-[200px_1fr]">
                <img
                  src={allSongs[0].thumbnail}
                  alt={allSongs[0].title}
                  className="aspect-square w-full max-w-[200px] rounded-2xl object-cover shadow-2xl"
                />
                <div>
                  <p className="text-xs font-medium text-white/65">
                    {allSongs[0].audioFormat} · Because you played recent ambient mixes
                  </p>
                  <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                    {allSongs[0].title}
                  </h1>
                  <p className="mt-1 text-sm text-white/75">
                    {allSongs[0].author} · {allSongs[0].album}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playSong(allSongs[0], 0);
                        setSongOpen(true);
                      }}
                      className="accent-gradient-bg flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Listen now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playSong(allSongs[0], allSongs[0].bestPartSec ?? 0);
                        setSongOpen(true);
                      }}
                      className="liquid-glass flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Best part ({formatDuration(allSongs[0].bestPartSec ?? 0)})
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Library section playlists */}
          {tuneTab === 'library' && (
            <section className="mb-8">
              <h2 className="font-display mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Your Music Library
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {playlists.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-900/70"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-white">
                        <ListMusic className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">{pl.title}</p>
                        <p className="text-xs text-zinc-500 tabular-nums">{pl.videoIds.length} items</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Track Grid */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {tuneTab === 'library' ? 'Recent Listening History' : 'Curated Audio Tracks'}
              </h2>
              <span className="text-xs text-zinc-500 tabular-nums">
                {filteredSongs.length} tracks
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {(tuneTab === 'library'
                ? musicHistory.map((id) => allSongs.find((s) => s.id === id)).filter(Boolean) as typeof allSongs
                : filteredSongs
              ).map((song) => {
                const isCurrent = activeSong?.id === song.id;
                return (
                  <article
                    key={song.id}
                    className="group flex flex-col rounded-2xl border border-zinc-200 bg-white p-3 transition-colors hover:border-[var(--accent-start)]/60 dark:border-white/5 dark:bg-zinc-900/60"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        playSong(song, 0);
                        setSongOpen(true);
                      }}
                      className="relative aspect-square w-full overflow-hidden rounded-xl bg-zinc-900"
                    >
                      <img
                        src={song.thumbnail}
                        alt={song.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span
                        className={`liquid-glass absolute right-2.5 bottom-2.5 flex h-10 w-10 items-center justify-center rounded-full text-white shadow-lg transition-transform ${
                          isCurrent && songPlaying ? 'accent-gradient-bg scale-100' : 'bg-black/60 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isCurrent && songPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                      </span>
                    </button>

                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            playSong(song, 0);
                            setSongOpen(true);
                          }}
                          className="truncate block text-sm font-semibold text-zinc-900 hover:text-[var(--accent-start)] dark:text-zinc-100"
                        >
                          {song.title}
                        </button>
                        <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {song.author} · {song.album ?? 'Single'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleLike(song.id)}
                        className={`shrink-0 p-1.5 ${
                          likedIds.includes(song.id) ? 'text-[var(--accent-start)]' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                        aria-label="Like track"
                      >
                        <Heart className={`h-4 w-4 ${likedIds.includes(song.id) ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Persistent Mini Pill (mirrors MeeTuneMiniPill.java) */}
      {activeSong && !songOpen && (
        <div className="liquid-glass-heavy fixed right-4 bottom-20 left-4 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-full border border-zinc-200 bg-white/90 px-3 py-2 shadow-2xl md:bottom-6 dark:border-white/15 dark:bg-zinc-900/90">
          <button type="button" onClick={() => setSongOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <img
              src={activeSong.thumbnail}
              alt={activeSong.title}
              className={`h-10 w-10 rounded-full object-cover ${songPlaying ? 'animate-spin' : ''}`}
              style={{ animationDuration: '12s' }}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{activeSong.title}</p>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{activeSong.author}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={toggleSongPlay}
            className="accent-gradient-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
            aria-label={songPlaying ? 'Pause' : 'Play'}
          >
            {songPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={nextSong}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            aria-label="Next song"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Full-Screen MeeTune Player (3 styles: MeeTune, Glacier, Glastic Glacier) */}
      {songOpen && activeSong && (
        <div className={`fixed inset-0 z-50 overflow-y-auto ${playerStyleClasses[settings.tunePlayerStyle]}`}>
          {settings.ambientGlow && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 opacity-35 blur-3xl animate-ambient-drift"
              style={{
                background: `radial-gradient(circle at 30% 35%, ${activeSong.accentHue}, transparent 55%), radial-gradient(circle at 75% 70%, var(--accent-end), transparent 55%)`,
              }}
            />
          )}

          <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-4 sm:px-8">
            {/* Player Header */}
            <header className="flex items-center justify-between gap-4 py-2">
              <button
                type="button"
                onClick={() => setSongOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"
                aria-label="Minimize music player"
              >
                <ChevronDown className="h-5 w-5" />
              </button>

              {/* Player style switcher */}
              <div className="flex gap-1 rounded-full bg-white/10 p-1 text-xs">
                {(
                  [
                    { id: 'meetune', label: 'MeeTune' },
                    { id: 'glacier', label: 'Glacier' },
                    { id: 'glastic', label: 'Glastic Glacier' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updateSettings({ tunePlayerStyle: st.id })}
                    className={`rounded-full px-3 py-1 font-medium whitespace-nowrap transition-colors ${
                      settings.tunePlayerStyle === st.id ? 'bg-white text-zinc-950' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setGamesOpen(true)}
                className="flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <Gamepad2 className="h-4 w-4" />
                <span className="hidden sm:inline">Games</span>
              </button>
            </header>

            {/* Body: Cover & Controls | Live Synced Lyrics */}
            <div className="my-auto grid flex-1 items-center gap-10 py-6 lg:grid-cols-[440px_1fr]">
              <div>
                <div className="relative mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/15">
                  <img src={activeSong.thumbnail} alt={activeSong.title} className="h-full w-full object-cover" />
                  {/* Live 10-band visualizer overlay */}
                  <div className="pointer-events-none absolute inset-x-6 bottom-5 flex h-12 items-end justify-between gap-1.5">
                    {bars.map((v, i) => (
                      <span
                        key={i}
                        className="w-full rounded-full bg-white/85 transition-[height] duration-100"
                        style={{ height: `${Math.max(12, v * 100)}%` }}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold tracking-tight">{activeSong.title}</h2>
                    <p className="mt-0.5 text-sm text-white/70">
                      {activeSong.author} · {activeSong.album ?? 'Single'}
                    </p>
                    <p className="font-mono-num mt-1 text-[11px] text-white/50">
                      {activeSong.audioFormat ?? 'FLAC · 48kHz'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLike(activeSong.id)}
                    className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/10 ${
                      likedIds.includes(activeSong.id) ? 'text-[var(--accent-start)]' : 'text-white'
                    }`}
                  >
                    <Heart className={`h-5 w-5 ${likedIds.includes(activeSong.id) ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Progress Scrubber */}
                <div className="mt-5">
                  <input
                    type="range"
                    min={0}
                    max={activeSong.durationSec}
                    step={0.5}
                    value={songTime}
                    onChange={(e) => seekSong(Number(e.target.value))}
                    className="mt-slider h-1.5 w-full rounded-full bg-white/25"
                  />
                  <div className="font-mono-num mt-1.5 flex justify-between text-xs text-white/60">
                    <span>{formatDuration(songTime)}</span>
                    <span>{formatDuration(activeSong.durationSec)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      updateEq({
                        effectMode:
                          eq.effectMode === 'normal' ? 'slowed' : eq.effectMode === 'slowed' ? 'nightcore' : 'normal',
                      });
                    }}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/20"
                  >
                    {eq.effectMode === 'normal' ? 'Original' : eq.effectMode === 'slowed' ? 'Slowed + Rev' : 'Nightcore'}
                  </button>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={prevSong}
                      className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
                      aria-label="Previous"
                    >
                      <SkipBack className="h-6 w-6 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleSongPlay}
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-zinc-950 shadow-xl transition-transform hover:scale-105"
                      aria-label={songPlaying ? 'Pause' : 'Play'}
                    >
                      {songPlaying ? <Pause className="h-7 w-7 fill-current" /> : <Play className="ml-1 h-7 w-7 fill-current" />}
                    </button>
                    <button
                      type="button"
                      onClick={nextSong}
                      className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
                      aria-label="Next"
                    >
                      <SkipForward className="h-6 w-6 fill-current" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEqOpen(true)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                    aria-label="Open equalizer"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                </div>

                {/* Extra quick actions */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
                  {activeSong.bestPartSec !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        seekSong(activeSong.bestPartSec!);
                        showToast('Jumped to Best Part');
                      }}
                      className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Best part
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSongOpen(false);
                      setMode('meetube');
                      openVideo(activeSong, songTime);
                    }}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20"
                  >
                    <Tv className="h-3.5 w-3.5" /> Music video
                  </button>
                  <button
                    type="button"
                    onClick={() => setDownloadOpen(true)}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải xuống
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLyrics((l) => !l)}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20"
                  >
                    <Disc3 className="h-3.5 w-3.5" /> {showLyrics ? 'Hide lyrics' : 'Show lyrics'}
                  </button>
                </div>

                {/* Independent Music Speed control (0.25x to 4x in 0.01 steps) */}
                <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-2.5 text-xs">
                  <span className="text-white/60">Song speed</span>
                  <input
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.01}
                    value={settings.musicSpeed}
                    onChange={(e) => updateSettings({ musicSpeed: Number(e.target.value) })}
                    className="mt-slider h-1 flex-1 rounded-full bg-white/25"
                  />
                  <span className="font-mono-num w-12 text-right font-semibold">{settings.musicSpeed.toFixed(2)}x</span>
                </div>
              </div>

              {/* Synced Word-by-Word Lyrics Panel */}
              {showLyrics && (
                <div className="max-h-[66vh] space-y-5 overflow-y-auto pr-2">
                  {activeSong.captions.length === 0 ? (
                    <p className="text-center text-white/50">No synced lyrics for this track.</p>
                  ) : (
                    activeSong.captions.map((line, i) => {
                      const isActive = i === activeLyricIndex;
                      const isPast = i < activeLyricIndex;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => seekSong(line.timeSec)}
                          className={`block w-full text-left font-display transition-all duration-300 ${
                            isActive
                              ? 'scale-[1.02] text-3xl font-bold text-white sm:text-4xl'
                              : isPast
                              ? 'text-xl font-medium text-white/40 hover:text-white/75'
                              : 'text-xl font-medium text-white/55 hover:text-white/85'
                          }`}
                        >
                          {line.text}
                          {settings.dualCaptions && line.translation && (
                            <span className="mt-1 block font-sans text-sm font-normal text-white/55">
                              {line.translation}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          <MiniGamesModal
            open={gamesOpen}
            onClose={() => setGamesOpen(false)}
            lyricLine={currentLyricText}
            accentColor={activeSong.accentHue}
          />
          {downloadOpen && (
            <DownloadModal video={activeSong} open={downloadOpen} onClose={() => setDownloadOpen(false)} />
          )}
        </div>
      )}
    </div>
  );
}
