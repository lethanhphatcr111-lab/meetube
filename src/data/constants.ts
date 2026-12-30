import type { AppSettings, EqSettings, SponsorCategory } from '../types';

export interface AccentPalette {
  id: string;
  name: string;
  start: string;
  end: string;
}

// Exact palettes ported from Accent.java
export const ACCENT_PALETTES: AccentPalette[] = [
  { id: 'ember', name: 'Ember', start: '#FF453A', end: '#FF2791' },
  { id: 'sakura', name: 'Sakura', start: '#FF2D87', end: '#FF7AC6' },
  { id: 'sunset', name: 'Sunset', start: '#FF7A00', end: '#FFB340' },
  { id: 'honey', name: 'Honey', start: '#FFC300', end: '#FFE066' },
  { id: 'jade', name: 'Jade', start: '#1FD67A', end: '#7BF1A8' },
  { id: 'ocean', name: 'Ocean', start: '#0A84FF', end: '#40C8FF' },
  { id: 'amethyst', name: 'Amethyst', start: '#8E5CFF', end: '#D17BFF' },
  { id: 'pearl', name: 'Pearl', start: '#F2F2F7', end: '#C7D2FE' },
  { id: 'custom', name: 'Custom', start: '#00C2B8', end: '#6AE4DD' },
];

// Exact 7-band EQ frequencies and 13 presets ported from MeeTuneEq.java
export const EQ_FREQUENCIES = [60, 150, 400, 1000, 2500, 6000, 14000];
export const EQ_LABELS = ['60', '150', '400', '1k', '2.5k', '6k', '14k'];

export interface EqPreset {
  name: string;
  gains: number[];
}

export const EQ_PRESETS: EqPreset[] = [
  { name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0] },
  { name: 'Bass boost', gains: [6, 4, 1, 0, 0, 0, 0] },
  { name: 'Bass reducer', gains: [-6, -4, -1, 0, 0, 0, 0] },
  { name: 'Treble boost', gains: [0, 0, 0, 0, 2, 4, 6] },
  { name: 'Vocal', gains: [-2, -1, 1, 3, 3, 1, 0] },
  { name: 'Rock', gains: [4, 2, -1, -1, 1, 3, 4] },
  { name: 'Pop', gains: [-1, 1, 3, 3, 1, -1, -1] },
  { name: 'Jazz', gains: [3, 2, 0, 1, -1, 2, 3] },
  { name: 'Classical', gains: [3, 2, -1, 0, 0, 2, 3] },
  { name: 'Electronic', gains: [5, 3, 0, -1, 1, 3, 4] },
  { name: 'Hip hop', gains: [5, 4, 1, -1, 0, 1, 2] },
  { name: 'Acoustic', gains: [3, 1, 1, 2, 2, 2, 1] },
  { name: 'Loudness', gains: [5, 2, 0, -1, 0, 2, 5] },
];

// SponsorBlock categories & colors ported from SponsorBlockData.java
export const SPONSOR_META: Record<SponsorCategory, { label: string; color: string }> = {
  sponsor: { label: 'Sponsor', color: '#22c55e' },
  intro: { label: 'Intro', color: '#06b6d4' },
  outro: { label: 'Outro', color: '#3b82f6' },
  selfpromo: { label: 'Self-Promotion', color: '#eab308' },
  interaction: { label: 'Subscribe Reminder', color: '#d946ef' },
  music_offtopic: { label: 'Non-Music Section', color: '#f97316' },
  preview: { label: 'Preview / Recap', color: '#38bdf8' },
  poi_highlight: { label: 'Highlight', color: '#f43f5e' },
  filler: { label: 'Filler Tangent', color: '#a855f7' },
};

export const DEFAULT_EQ: EqSettings = {
  enabled: true,
  mode: 'manual',
  presetIndex: 0,
  bands: [0, 0, 0, 0, 0, 0, 0],
  toneX: 0,
  toneY: 0,
  balance: 0,
  spatial: false,
  cinemaBass: false,
  crossfadeSec: 4,
  effectMode: 'normal',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentIndex: 0,
  customAccent: '#00C2B8',
  navStyle: 'meetube',
  sheetSurface: 'glass',
  youtubeMode: false,
  homeEffect: 'off',
  videoLayout: 'cards',
  cardRadius: 16,
  showNavLabels: true,
  showShortsShelf: true,
  sponsorBlockEnabled: true,
  sponsorAutoSkip: {
    sponsor: true,
    intro: true,
    outro: false,
    selfpromo: true,
    interaction: true,
    music_offtopic: false,
    preview: false,
    poi_highlight: false,
    filler: false,
  },
  deArrowEnabled: false,
  showDislikes: true,
  dualCaptions: false,
  frostedCaptions: true,
  timedComments: true,
  ambientGlow: true,
  tunePlayerStyle: 'meetune',
  playbackSpeed: 1,
  musicSpeed: 1,
  autoDownloadWifi: false,
  smartOffline: true,
  wifiQuality: '2160p 60fps',
  mobileQuality: '720p',
  language: 'English',
  showWatermarkIcon: true,
};

export const SUPPORTED_LANGUAGES = [
  'English',
  'Español',
  'Polski',
  'Português (Brasil)',
  'Română',
  'Русский',
  'Türkçe',
  'Tiếng Việt',
  '简体中文',
  '繁體中文',
  'العربية',
];

export const FEED_CHIPS = ['All', 'Trending', 'Music', 'Gaming', 'Tech', 'Podcasts', 'Live', 'Design', 'Coffee'];
export const SEARCH_CHIPS = ['All', 'Videos', 'Shorts', 'Live', 'Recently uploaded'];
export const MOOD_CHIPS = ['Late Night', 'Focus', 'Ambient', 'Lo-Fi', 'Synth', 'Acoustic', 'Workout', 'Rain'];

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function computeDynamicBands(toneX: number, toneY: number): number[] {
  // Maps Dynamic Tone Pad (-5..5) to 7 EQ bands (warmer/brighter x scoop/forward)
  const dbPerStep = 1.2;
  const tilt = toneX * dbPerStep;
  const mid = toneY * dbPerStep;
  const weights = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
  const midShape = [-0.4, 0.1, 0.65, 1.0, 0.65, 0.1, -0.4];
  return EQ_FREQUENCIES.map((_, i) => {
    const val = tilt * weights[i] + mid * midShape[i];
    return Math.max(-12, Math.min(12, Math.round(val * 2) / 2));
  });
}
