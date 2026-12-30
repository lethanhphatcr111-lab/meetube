export type AppMode = 'meetube' | 'meetune';
export type TubeTab = 'home' | 'shorts' | 'subscriptions' | 'downloads' | 'you' | 'search' | 'history' | 'trending' | 'channel' | 'notifications' | 'party';
export type TuneTab = 'home' | 'explore' | 'reels' | 'library' | 'search';

export type ThemeMode = 'dark' | 'light';
export type SheetSurface = 'glass' | 'amoled' | 'mist';
export type NavStyleId = 'meetube' | 'glassy' | 'jelly' | 'liquid';
export type HomeEffectId = 'off' | 'snow' | 'sakura' | 'stars';
export type VideoLayoutMode = 'cards' | 'list' | 'grid';
export type TunePlayerStyle = 'meetune' | 'glacier' | 'glastic';

export type SponsorCategory =
  | 'sponsor'
  | 'intro'
  | 'outro'
  | 'selfpromo'
  | 'interaction'
  | 'music_offtopic'
  | 'preview'
  | 'poi_highlight'
  | 'filler';

export interface SponsorSegment {
  id: string;
  category: SponsorCategory;
  startSec: number;
  endSec: number;
  label: string;
  color: string;
}

export interface LyricLine {
  timeSec: number;
  text: string;
  translation?: string;
}

export interface VideoComment {
  id: string;
  author: string;
  handle: string;
  avatarColor: string;
  text: string;
  timeAgo: string;
  likes: number;
  timestampSec?: number;
  isOwn?: boolean;
  isPinned?: boolean;
}

export interface VideoItem {
  id: string;
  youtubeId?: string;
  isRealYouTube?: boolean;
  title: string;
  deArrowTitle?: string;
  author: string;
  authorHandle: string;
  channelId: string;
  channelAvatarColor: string;
  channelAvatarUrl?: string;
  channelDescription?: string;
  subscriberCount: string;
  views: string;
  publishedAgo: string;
  durationSec: number;
  category: string;
  thumbnail: string;
  accentHue: string;
  description: string;
  likeCount: number;
  dislikeCount: number;
  isShorts?: boolean;
  isLive?: boolean;
  isMusic?: boolean;
  qualityLabel: string;
  chapters: { title: string; startSec: number }[];
  sponsorSegments: SponsorSegment[];
  heatmap: number[];
  captions: LyricLine[];
  comments: VideoComment[];
  relatedVideos?: VideoItem[];
  externalVideoUrl?: string;
  synthSeed: number;
  bestPartSec?: number;
  album?: string;
  audioFormat?: string;
  bpm?: number;
  chordKey?: number;
}

export interface ChannelInfo {
  id: string;
  name: string;
  handle: string;
  subscribers: string;
  avatarColor: string;
  avatarUrl?: string;
  bannerGradient: string;
  bannerUrl?: string;
  description: string;
  posts: CommunityPost[];
}

export interface CommunityPost {
  id: string;
  channelId: string;
  author: string;
  timeAgo: string;
  text: string;
  likes: number;
  replies: { id: string; author: string; text: string; timeAgo: string }[];
  poll?: { question: string; options: { label: string; votes: number }[] };
}

export interface DownloadEntry {
  id: string;
  videoId: string;
  quality: string;
  format: 'MP4' | 'WEBM' | 'OPUS' | 'MP3';
  sizeMb: number;
  savedAt: string;
  includeSubtitles: boolean;
  progress: number;
  status: 'complete' | 'downloading';
}

export interface UserPlaylist {
  id: string;
  title: string;
  description: string;
  videoIds: string[];
  isMusic?: boolean;
}

export interface NotificationItem {
  id: string;
  kind: 'upload' | 'comment' | 'mention';
  title: string;
  subtitle: string;
  timeAgo: string;
  videoId?: string;
  read: boolean;
}

export interface EqSettings {
  enabled: boolean;
  mode: 'dynamic' | 'manual';
  presetIndex: number; // -1 = custom
  bands: number[]; // 7 bands, -12..+12 dB
  toneX: number; // -5..5 warmer <-> brighter
  toneY: number; // -5..5 scoop <-> forward
  balance: number; // -1..1
  spatial: boolean;
  cinemaBass: boolean;
  crossfadeSec: number;
  effectMode: 'normal' | 'slowed' | 'nightcore';
}

export interface AppSettings {
  theme: ThemeMode;
  accentIndex: number; // 0..8 (8 = custom)
  customAccent: string;
  navStyle: NavStyleId;
  sheetSurface: SheetSurface;
  youtubeMode: boolean;
  homeEffect: HomeEffectId;
  videoLayout: VideoLayoutMode;
  cardRadius: number;
  showNavLabels: boolean;
  showShortsShelf: boolean;
  sponsorBlockEnabled: boolean;
  sponsorAutoSkip: Record<SponsorCategory, boolean>;
  deArrowEnabled: boolean;
  showDislikes: boolean;
  dualCaptions: boolean;
  frostedCaptions: boolean;
  timedComments: boolean;
  ambientGlow: boolean;
  tunePlayerStyle: TunePlayerStyle;
  playbackSpeed: number;
  musicSpeed: number;
  autoDownloadWifi: boolean;
  smartOffline: boolean;
  wifiQuality: string;
  mobileQuality: string;
  language: string;
  showWatermarkIcon: boolean;
}

export interface AccountProfile {
  id: string;
  name: string;
  handle: string;
  email: string;
  avatarColor: string;
}

export interface WatchPartyMessage {
  id: string;
  author: string;
  color: string;
  text: string;
  time: string;
  reaction?: string;
}
