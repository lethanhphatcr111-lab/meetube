import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import {
  CHANNELS,
  INITIAL_ACCOUNTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PLAYLISTS,
  MUSIC_TRACKS,
  VIDEOS,
} from '../data/catalog';
import { ACCENT_PALETTES, DEFAULT_EQ, DEFAULT_SETTINGS } from '../data/constants';
import { fetchRealFeed, fetchRealShorts, fetchRealVideoDetails } from '../services/youtubeApi';
import type {
  AccountProfile,
  AppMode,
  AppSettings,
  DownloadEntry,
  EqSettings,
  NotificationItem,
  TubeTab,
  TuneTab,
  UserPlaylist,
  VideoComment,
  VideoItem,
  WatchPartyMessage,
} from '../types';

const STORAGE_KEY = 'meetube_web_state_v1';

interface StoredState {
  settings: AppSettings;
  eq: EqSettings;
  subscribedIds: string[];
  likedIds: string[];
  dislikedIds: string[];
  watchHistory: string[];
  musicHistory: string[];
  progressMap: Record<string, number>;
  playlists: UserPlaylist[];
  downloads: DownloadEntry[];
  customComments: Record<string, VideoComment[]>;
  activeAccountId: string;
  blockedChannelIds: string[];
  notifications: NotificationItem[];
}

function loadStored(): Partial<StoredState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

interface AppContextValue {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  tubeTab: TubeTab;
  setTubeTab: (tab: TubeTab) => void;
  tuneTab: TuneTab;
  setTuneTab: (tab: TuneTab) => void;
  selectedChannelId: string | null;
  openChannel: (channelId: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Real YouTube feed state
  activeCategory: string;
  loadRealFeed: (category: string) => Promise<void>;
  realVideos: VideoItem[];
  realShorts: VideoItem[];
  feedLoading: boolean;
  feedError: string | null;
  videoDetailsLoading: boolean;

  // Settings & EQ
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  eq: EqSettings;
  updateEq: (patch: Partial<EqSettings>) => void;

  // Media Player State
  activeVideo: VideoItem | null;
  videoOpen: boolean;
  videoMinimized: boolean;
  videoPlaying: boolean;
  videoTime: number;
  openVideo: (video: VideoItem, startSec?: number) => void;
  minimizeVideo: () => void;
  restoreVideo: () => void;
  closeVideo: () => void;
  toggleVideoPlay: () => void;
  seekVideo: (sec: number) => void;
  syncVideoTimeFromEmbed: (sec: number, playing?: boolean) => void;
  seekRequestSeq: number;
  seekRequestSec: number;

  activeSong: VideoItem | null;
  songOpen: boolean;
  songPlaying: boolean;
  songTime: number;
  playSong: (song: VideoItem, startSec?: number) => void;
  setSongOpen: (open: boolean) => void;
  toggleSongPlay: () => void;
  seekSong: (sec: number) => void;
  nextSong: () => void;
  prevSong: () => void;
  openVideoInMeeTune: (video: VideoItem) => void;
  openLocalFile: (file: File, kind: 'video' | 'music') => void;

  // User Actions
  subscribedIds: string[];
  toggleSubscribe: (channelId: string) => void;
  likedIds: string[];
  dislikedIds: string[];
  toggleLike: (id: string) => void;
  toggleDislike: (id: string) => void;
  watchHistory: string[];
  musicHistory: string[];
  progressMap: Record<string, number>;
  playlists: UserPlaylist[];
  toggleSaveToPlaylist: (playlistId: string, videoId: string) => void;
  createPlaylist: (title: string, isMusic?: boolean) => void;
  downloads: DownloadEntry[];
  addLocalDownloadRecord: (entry: DownloadEntry) => void;
  removeDownload: (id: string) => void;
  customComments: Record<string, VideoComment[]>;
  addComment: (videoId: string, text: string, timestampSec?: number) => void;
  editComment: (videoId: string, commentId: string, text: string) => void;
  deleteComment: (videoId: string, commentId: string) => void;
  blockedChannelIds: string[];
  toggleBlockChannel: (channelId: string) => void;
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;

  // Accounts
  accounts: AccountProfile[];
  activeAccount: AccountProfile;
  setActiveAccountId: (id: string) => void;

  // Modals & Overlays
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  eqOpen: boolean;
  setEqOpen: (open: boolean) => void;
  recapOpen: boolean;
  setRecapOpen: (open: boolean) => void;
  toast: string | null;
  showToast: (msg: string) => void;

  // Watch Party
  partyMessages: WatchPartyMessage[];
  sendPartyMessage: (text: string, reaction?: string) => void;
  allVideos: VideoItem[];
  allSongs: VideoItem[];
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadStored(), []);

  const [mode, setMode] = useState<AppMode>('meetube');
  const [tubeTab, setTubeTab] = useState<TubeTab>('home');
  const [tuneTab, setTuneTab] = useState<TuneTab>('home');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(CHANNELS[0].id);
  const [searchQuery, setSearchQuery] = useState('');

  const [activeCategory, setActiveCategory] = useState('All');
  const [realVideos, setRealVideos] = useState<VideoItem[]>([]);
  const [realShorts, setRealShorts] = useState<VideoItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [videoDetailsLoading, setVideoDetailsLoading] = useState(false);

  const [settings, setSettings] = useState<AppSettings>({
    ...DEFAULT_SETTINGS,
    ...(initial.settings ?? {}),
    sponsorAutoSkip: {
      ...DEFAULT_SETTINGS.sponsorAutoSkip,
      ...(initial.settings?.sponsorAutoSkip ?? {}),
    },
  });
  const [eq, setEq] = useState<EqSettings>({ ...DEFAULT_EQ, ...(initial.eq ?? {}) });

  const [localVideos, setLocalVideos] = useState<VideoItem[]>([]);
  const [localSongs, setLocalSongs] = useState<VideoItem[]>([]);
  const [knownVideosMap, setKnownVideosMap] = useState<Record<string, VideoItem>>({});

  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoMinimized, setVideoMinimized] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [seekRequestSeq, setSeekRequestSeq] = useState(0);
  const [seekRequestSec, setSeekRequestSec] = useState(0);

  const [activeSong, setActiveSong] = useState<VideoItem | null>(MUSIC_TRACKS[0]);
  const [songOpen, setSongOpen] = useState(false);
  const [songPlaying, setSongPlaying] = useState(false);
  const [songTime, setSongTime] = useState(0);

  const [subscribedIds, setSubscribedIds] = useState<string[]>(
    initial.subscribedIds ?? ['ch-nightframe', 'ch-signalpath']
  );
  const [likedIds, setLikedIds] = useState<string[]>(initial.likedIds ?? []);
  const [dislikedIds, setDislikedIds] = useState<string[]>(initial.dislikedIds ?? []);
  const [watchHistory, setWatchHistory] = useState<string[]>(initial.watchHistory ?? []);
  const [musicHistory, setMusicHistory] = useState<string[]>(initial.musicHistory ?? []);
  const [progressMap, setProgressMap] = useState<Record<string, number>>(initial.progressMap ?? {});
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(initial.playlists ?? INITIAL_PLAYLISTS);
  const [downloads, setDownloads] = useState<DownloadEntry[]>(initial.downloads ?? []);
  const [customComments, setCustomComments] = useState<Record<string, VideoComment[]>>(initial.customComments ?? {});
  const [blockedChannelIds, setBlockedChannelIds] = useState<string[]>(initial.blockedChannelIds ?? []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    initial.notifications ?? INITIAL_NOTIFICATIONS
  );
  const [activeAccountId, setActiveAccountId] = useState<string>(initial.activeAccountId ?? INITIAL_ACCOUNTS[0].id);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [partyMessages, setPartyMessages] = useState<WatchPartyMessage[]>([
    {
      id: 'pm-1',
      author: 'Nadia Benali',
      color: '#10b981',
      text: 'Đã đồng bộ phòng xem — sẵn sàng xem video!',
      time: 'Now',
    },
  ]);

  const registerVideos = useCallback((items: VideoItem[]) => {
    setKnownVideosMap((prev) => {
      const next = { ...prev };
      for (const v of items) next[v.id] = v;
      return next;
    });
  }, []);

  const loadRealFeed = useCallback(
    async (category: string) => {
      setActiveCategory(category);
      setFeedLoading(true);
      setFeedError(null);
      try {
        const items = await fetchRealFeed(category);
        setRealVideos(items);
        registerVideos(items);
      } catch (err) {
        setFeedError((err as Error).message || 'Không thể tải video từ YouTube.');
      } finally {
        setFeedLoading(false);
      }
    },
    [registerVideos]
  );

  // Load real YouTube Home feed + Shorts on mount
  useEffect(() => {
    loadRealFeed('All');
    fetchRealShorts()
      .then((items) => {
        setRealShorts(items);
        registerVideos(items);
      })
      .catch(() => undefined);
  }, [loadRealFeed, registerVideos]);

  const allVideos = useMemo(() => {
    const map = new Map<string, VideoItem>();
    for (const v of localVideos) map.set(v.id, v);
    for (const v of realVideos) map.set(v.id, v);
    for (const v of realShorts) map.set(v.id, v);
    for (const v of Object.values(knownVideosMap)) if (!map.has(v.id)) map.set(v.id, v);
    // Keep curated sample videos only if real feed failed and nothing loaded
    if (realVideos.length === 0 && !feedLoading) {
      for (const v of VIDEOS) if (!map.has(v.id)) map.set(v.id, v);
    }
    return Array.from(map.values());
  }, [localVideos, realVideos, realShorts, knownVideosMap, feedLoading]);

  const allSongs = useMemo(() => [...localSongs, ...MUSIC_TRACKS], [localSongs]);

  const activeAccount = useMemo(
    () => INITIAL_ACCOUNTS.find((a) => a.id === activeAccountId) ?? INITIAL_ACCOUNTS[0],
    [activeAccountId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Apply theme & accent palette to document root
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');

    const palette = ACCENT_PALETTES[settings.accentIndex] ?? ACCENT_PALETTES[0];
    const start = settings.accentIndex === 8 ? settings.customAccent : palette.start;
    const end = settings.accentIndex === 8 ? settings.customAccent : palette.end;
    root.style.setProperty('--accent-start', start);
    root.style.setProperty('--accent-end', end);
    root.style.setProperty('--card-radius', `${settings.cardRadius}px`);
  }, [settings.theme, settings.accentIndex, settings.customAccent, settings.cardRadius]);

  useEffect(() => {
    audioEngine.applyEq(eq);
  }, [eq]);

  useEffect(() => {
    try {
      const payload: StoredState = {
        settings,
        eq,
        subscribedIds,
        likedIds,
        dislikedIds,
        watchHistory,
        musicHistory,
        progressMap,
        playlists,
        downloads,
        customComments,
        activeAccountId,
        blockedChannelIds,
        notifications,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    settings,
    eq,
    subscribedIds,
    likedIds,
    dislikedIds,
    watchHistory,
    musicHistory,
    progressMap,
    playlists,
    downloads,
    customComments,
    activeAccountId,
    blockedChannelIds,
    notifications,
  ]);

  const skippedSegmentsRef = useRef<Set<string>>(new Set());

  const checkSponsorSkip = useCallback(
    (video: VideoItem, currentSec: number): number | null => {
      if (!settings.sponsorBlockEnabled || video.sponsorSegments.length === 0) return null;
      for (const seg of video.sponsorSegments) {
        if (
          settings.sponsorAutoSkip[seg.category] &&
          currentSec >= seg.startSec &&
          currentSec < seg.endSec - 0.8 &&
          !skippedSegmentsRef.current.has(`${video.id}:${seg.id}`)
        ) {
          skippedSegmentsRef.current.add(`${video.id}:${seg.id}`);
          showToast(`Đã bỏ qua ${seg.label} (${Math.round(seg.endSec - seg.startSec)}s)`);
          return seg.endSec;
        }
      }
      return null;
    },
    [settings.sponsorBlockEnabled, settings.sponsorAutoSkip, showToast]
  );

  // Timer ONLY for non-YouTube local/synth videos (real YouTube videos sync directly from YT IFrame API)
  useEffect(() => {
    if (!videoPlaying || !activeVideo || activeVideo.youtubeId || activeVideo.externalVideoUrl) return;
    const tick = window.setInterval(() => {
      setVideoTime((prev) => {
        const next = prev + 0.25 * settings.playbackSpeed;
        const skippedTo = checkSponsorSkip(activeVideo, next);
        if (skippedTo !== null) return skippedTo;
        const bounded = next >= activeVideo.durationSec ? 0 : next;
        setProgressMap((m) => ({
          ...m,
          [activeVideo.id]: Math.min(1, bounded / Math.max(1, activeVideo.durationSec)),
        }));
        return bounded;
      });
    }, 250);
    return () => window.clearInterval(tick);
  }, [videoPlaying, activeVideo, settings.playbackSpeed, checkSponsorSkip]);

  // Song timer
  useEffect(() => {
    if (!songPlaying || !activeSong) return;
    if (activeSong.youtubeId) return;
    const modeMul = eq.effectMode === 'slowed' ? 0.8 : eq.effectMode === 'nightcore' ? 1.24 : 1;
    const tick = window.setInterval(() => {
      setSongTime((prev) => {
        const next = prev + 0.2 * settings.musicSpeed * modeMul;
        if (next >= activeSong.durationSec) {
          const idx = allSongs.findIndex((s) => s.id === activeSong.id);
          const nextTrack = allSongs[(idx + 1) % allSongs.length];
          setActiveSong(nextTrack);
          audioEngine.start(nextTrack.chordKey ?? 220, nextTrack.bpm ?? 88, nextTrack.synthSeed);
          return 0;
        }
        return next;
      });
    }, 200);
    return () => window.clearInterval(tick);
  }, [songPlaying, activeSong, settings.musicSpeed, eq.effectMode, allSongs]);

  useEffect(() => {
    audioEngine.setPlaybackRate(songPlaying ? settings.musicSpeed : settings.playbackSpeed);
  }, [settings.musicSpeed, settings.playbackSpeed, songPlaying]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateEq = useCallback((patch: Partial<EqSettings>) => {
    setEq((prev) => ({ ...prev, ...patch }));
  }, []);

  const openVideo = useCallback(
    (video: VideoItem, startSec = 0) => {
      skippedSegmentsRef.current.clear();
      setActiveVideo(video);
      registerVideos([video]);
      setVideoTime(startSec);
      setSeekRequestSec(startSec);
      setSeekRequestSeq((s) => s + 1);
      setVideoOpen(true);
      setVideoMinimized(false);
      setSongPlaying(false);
      setVideoPlaying(true);
      setWatchHistory((prev) => [video.id, ...prev.filter((id) => id !== video.id)].slice(0, 40));

      if (video.youtubeId || video.externalVideoUrl) {
        audioEngine.stop();
      } else {
        audioEngine.start(video.chordKey ?? 220, video.bpm ?? 82, video.synthSeed);
      }

      // Hydrate real SponsorBlock segments, Return YouTube Dislike, description, and related videos
      if (video.youtubeId) {
        setVideoDetailsLoading(true);
        fetchRealVideoDetails(video.youtubeId)
          .then((details) => {
            if (!details) return;
            if (details.relatedVideos?.length) {
              registerVideos(details.relatedVideos);
            }
            setActiveVideo((cur) => {
              if (!cur || cur.youtubeId !== details.videoId) return cur;
              return {
                ...cur,
                title: details.title || cur.title,
                author: details.author || cur.author,
                authorHandle: details.authorHandle || cur.authorHandle,
                channelId: details.channelId || cur.channelId,
                channelAvatarUrl: details.channelAvatarUrl || cur.channelAvatarUrl,
                channelDescription: details.channelDescription || cur.channelDescription,
                subscriberCount: details.subscriberCount || cur.subscriberCount,
                views: details.views || cur.views,
                durationSec: details.durationSec || cur.durationSec,
                description: details.description || cur.description,
                sponsorSegments: details.sponsorSegments || cur.sponsorSegments,
                likeCount: details.likes || cur.likeCount,
                dislikeCount: details.dislikes || cur.dislikeCount,
                relatedVideos: details.relatedVideos || [],
              };
            });
          })
          .catch(() => undefined)
          .finally(() => setVideoDetailsLoading(false));
      }
    },
    [registerVideos]
  );

  const minimizeVideo = useCallback(() => {
    setVideoMinimized(true);
  }, []);

  const restoreVideo = useCallback(() => {
    if (activeVideo) {
      setVideoOpen(true);
      setVideoMinimized(false);
      setMode('meetube');
    }
  }, [activeVideo]);

  const closeVideo = useCallback(() => {
    setVideoOpen(false);
    setVideoMinimized(false);
    setVideoPlaying(false);
    if (!songPlaying) audioEngine.stop();
  }, [songPlaying]);

  const toggleVideoPlay = useCallback(() => {
    setVideoPlaying((prev) => {
      const next = !prev;
      if (next && activeVideo && !activeVideo.youtubeId && !activeVideo.externalVideoUrl) {
        setSongPlaying(false);
        audioEngine.start(activeVideo.chordKey ?? 220, activeVideo.bpm ?? 82, activeVideo.synthSeed);
      } else if (!next && !songPlaying) {
        audioEngine.stop();
      }
      return next;
    });
  }, [activeVideo, songPlaying]);

  const seekVideo = useCallback(
    (sec: number) => {
      if (!activeVideo) return;
      const clamped = Math.max(0, Math.min(activeVideo.durationSec || sec, sec));
      setVideoTime(clamped);
      setSeekRequestSec(clamped);
      setSeekRequestSeq((s) => s + 1);
    },
    [activeVideo]
  );

  const syncVideoTimeFromEmbed = useCallback(
    (sec: number, playing?: boolean) => {
      setVideoTime(sec);
      if (typeof playing === 'boolean') setVideoPlaying(playing);
      if (activeVideo) {
        if (activeVideo.durationSec > 0) {
          setProgressMap((m) => ({
            ...m,
            [activeVideo.id]: Math.min(1, sec / Math.max(1, activeVideo.durationSec)),
          }));
        }
        const skippedTo = checkSponsorSkip(activeVideo, sec);
        if (skippedTo !== null) {
          setSeekRequestSec(skippedTo);
          setSeekRequestSeq((s) => s + 1);
        }
      }
    },
    [activeVideo, checkSponsorSkip]
  );

  const playSong = useCallback((song: VideoItem, startSec = 0) => {
    setActiveSong(song);
    setSongTime(startSec);
    setVideoPlaying(false);
    setSongPlaying(true);
    setMusicHistory((prev) => [song.id, ...prev.filter((id) => id !== song.id)].slice(0, 40));
    if (song.youtubeId || song.externalVideoUrl) {
      audioEngine.stop();
    } else {
      audioEngine.start(song.chordKey ?? 220, song.bpm ?? 90, song.synthSeed);
    }
  }, []);

  const toggleSongPlay = useCallback(() => {
    setSongPlaying((prev) => {
      const next = !prev;
      if (next && activeSong && !activeSong.youtubeId && !activeSong.externalVideoUrl) {
        setVideoPlaying(false);
        audioEngine.start(activeSong.chordKey ?? 220, activeSong.bpm ?? 90, activeSong.synthSeed);
      } else if (!videoPlaying) {
        audioEngine.stop();
      }
      return next;
    });
  }, [activeSong, videoPlaying]);

  const seekSong = useCallback(
    (sec: number) => {
      if (!activeSong) return;
      setSongTime(Math.max(0, Math.min(activeSong.durationSec, sec)));
    },
    [activeSong]
  );

  const nextSong = useCallback(() => {
    const idx = activeSong ? allSongs.findIndex((s) => s.id === activeSong.id) : -1;
    const next = allSongs[(idx + 1) % allSongs.length];
    playSong(next, 0);
  }, [activeSong, allSongs, playSong]);

  const prevSong = useCallback(() => {
    if (songTime > 4) {
      setSongTime(0);
      return;
    }
    const idx = activeSong ? allSongs.findIndex((s) => s.id === activeSong.id) : 0;
    const prev = allSongs[(idx - 1 + allSongs.length) % allSongs.length];
    playSong(prev, 0);
  }, [activeSong, allSongs, playSong, songTime]);

  const openVideoInMeeTune = useCallback(
    (video: VideoItem) => {
      const start = videoTime;
      setVideoOpen(false);
      setVideoMinimized(false);
      setVideoPlaying(false);
      setMode('meetune');
      playSong(
        { ...video, isMusic: true, audioFormat: video.audioFormat ?? 'YouTube Audio' },
        Math.min(start, video.durationSec || 0)
      );
      setSongOpen(true);
      showToast('Đã chuyển sang MeeTune');
    },
    [playSong, showToast, videoTime]
  );

  const openLocalFile = useCallback(
    (file: File, kind: 'video' | 'music') => {
      const url = URL.createObjectURL(file);
      const item: VideoItem = {
        id: `local-${Date.now()}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        author: 'Tệp trên thiết bị',
        authorHandle: '@local',
        channelId: 'ch-local',
        channelAvatarColor: '#71717a',
        subscriberCount: 'Offline',
        views: 'Local file',
        publishedAgo: 'Vừa thêm',
        durationSec: 240,
        category: kind === 'music' ? 'Local' : 'Uploads',
        thumbnail: kind === 'music' ? MUSIC_TRACKS[0].thumbnail : VIDEOS[0].thumbnail,
        accentHue: '#0a84ff',
        description: `Phát ngoại tuyến không quảng cáo: ${file.name}`,
        likeCount: 0,
        dislikeCount: 0,
        isMusic: kind === 'music',
        qualityLabel: 'Offline · Không QC',
        externalVideoUrl: url,
        synthSeed: 99,
        chapters: [],
        sponsorSegments: [],
        heatmap: new Array(48).fill(0.25),
        captions: [],
        comments: [],
      };
      if (kind === 'music') {
        setLocalSongs((prev) => [item, ...prev]);
        setMode('meetune');
        playSong(item, 0);
        setSongOpen(true);
      } else {
        setLocalVideos((prev) => [item, ...prev]);
        openVideo(item, 0);
      }
      showToast(`Đã mở ${file.name}`);
    },
    [openVideo, playSong, showToast]
  );

  const openChannel = useCallback((channelId: string) => {
    setSelectedChannelId(channelId);
    setMode('meetube');
    setTubeTab('channel');
    setVideoMinimized(true);
  }, []);

  const toggleSubscribe = useCallback(
    (channelId: string) => {
      setSubscribedIds((prev) => {
        const exists = prev.includes(channelId);
        showToast(exists ? 'Đã hủy đăng ký' : 'Đã đăng ký kênh');
        return exists ? prev.filter((id) => id !== channelId) : [...prev, channelId];
      });
    },
    [showToast]
  );

  const toggleLike = useCallback((id: string) => {
    setDislikedIds((prev) => prev.filter((x) => x !== id));
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const toggleDislike = useCallback((id: string) => {
    setLikedIds((prev) => prev.filter((x) => x !== id));
    setDislikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const toggleSaveToPlaylist = useCallback(
    (playlistId: string, videoId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.videoIds.includes(videoId);
          showToast(exists ? `Đã xóa khỏi ${pl.title}` : `Đã lưu vào ${pl.title}`);
          return {
            ...pl,
            videoIds: exists ? pl.videoIds.filter((id) => id !== videoId) : [videoId, ...pl.videoIds],
          };
        })
      );
    },
    [showToast]
  );

  const createPlaylist = useCallback(
    (title: string, isMusic = false) => {
      const clean = title.trim();
      if (!clean) return;
      setPlaylists((prev) => [
        { id: `pl-${Date.now()}`, title: clean, description: 'Danh sách phát tùy chỉnh', videoIds: [], isMusic },
        ...prev,
      ]);
      showToast(`Đã tạo "${clean}"`);
    },
    [showToast]
  );

  const addLocalDownloadRecord = useCallback((entry: DownloadEntry) => {
    setDownloads((prev) => [entry, ...prev.filter((d) => d.id !== entry.id)]);
  }, []);

  const removeDownload = useCallback(
    (id: string) => {
      setDownloads((prev) => prev.filter((d) => d.id !== id));
      showToast('Đã xóa khỏi danh sách tải');
    },
    [showToast]
  );

  const addComment = useCallback(
    (videoId: string, text: string, timestampSec?: number) => {
      const clean = text.trim();
      if (!clean) return;
      const comment: VideoComment = {
        id: `cc-${Date.now()}`,
        author: activeAccount.name,
        handle: activeAccount.handle,
        avatarColor: activeAccount.avatarColor,
        text: clean,
        timeAgo: 'Vừa xong',
        likes: 1,
        timestampSec,
        isOwn: true,
      };
      setCustomComments((prev) => ({
        ...prev,
        [videoId]: [comment, ...(prev[videoId] ?? [])],
      }));
      showToast('Đã đăng bình luận');
    },
    [activeAccount, showToast]
  );

  const editComment = useCallback((videoId: string, commentId: string, text: string) => {
    setCustomComments((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] ?? []).map((c) => (c.id === commentId ? { ...c, text } : c)),
    }));
  }, []);

  const deleteComment = useCallback((videoId: string, commentId: string) => {
    setCustomComments((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] ?? []).filter((c) => c.id !== commentId),
    }));
  }, []);

  const toggleBlockChannel = useCallback(
    (channelId: string) => {
      setBlockedChannelIds((prev) => {
        const exists = prev.includes(channelId);
        showToast(exists ? 'Đã bỏ chặn kênh' : 'Đã chặn kênh');
        return exists ? prev.filter((x) => x !== channelId) : [...prev, channelId];
      });
    },
    [showToast]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('Đã đánh dấu đã đọc');
  }, [showToast]);

  const sendPartyMessage = useCallback(
    (text: string, reaction?: string) => {
      const clean = text.trim();
      if (!clean && !reaction) return;
      setPartyMessages((prev) => [
        ...prev,
        {
          id: `pm-${Date.now()}`,
          author: activeAccount.name,
          color: activeAccount.avatarColor,
          text: clean || reaction || '',
          time: 'Vừa xong',
          reaction,
        },
      ]);
    },
    [activeAccount]
  );

  const value: AppContextValue = {
    mode,
    setMode,
    tubeTab,
    setTubeTab,
    tuneTab,
    setTuneTab,
    selectedChannelId,
    openChannel,
    searchQuery,
    setSearchQuery,
    activeCategory,
    loadRealFeed,
    realVideos,
    realShorts,
    feedLoading,
    feedError,
    videoDetailsLoading,
    settings,
    updateSettings,
    eq,
    updateEq,
    activeVideo,
    videoOpen,
    videoMinimized,
    videoPlaying,
    videoTime,
    openVideo,
    minimizeVideo,
    restoreVideo,
    closeVideo,
    toggleVideoPlay,
    seekVideo,
    syncVideoTimeFromEmbed,
    seekRequestSeq,
    seekRequestSec,
    activeSong,
    songOpen,
    songPlaying,
    songTime,
    playSong,
    setSongOpen,
    toggleSongPlay,
    seekSong,
    nextSong,
    prevSong,
    openVideoInMeeTune,
    openLocalFile,
    subscribedIds,
    toggleSubscribe,
    likedIds,
    dislikedIds,
    toggleLike,
    toggleDislike,
    watchHistory,
    musicHistory,
    progressMap,
    playlists,
    toggleSaveToPlaylist,
    createPlaylist,
    downloads,
    addLocalDownloadRecord,
    removeDownload,
    customComments,
    addComment,
    editComment,
    deleteComment,
    blockedChannelIds,
    toggleBlockChannel,
    notifications,
    markAllNotificationsRead,
    accounts: INITIAL_ACCOUNTS,
    activeAccount,
    setActiveAccountId,
    settingsOpen,
    setSettingsOpen,
    eqOpen,
    setEqOpen,
    recapOpen,
    setRecapOpen,
    toast,
    showToast,
    partyMessages,
    sendPartyMessage,
    allVideos,
    allSongs,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
