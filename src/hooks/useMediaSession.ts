import { useEffect } from 'react';

interface MediaSessionOptions {
  active: boolean;
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  playing: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  onPlay?: () => void;
  onPause?: () => void;
  onSeekTo?: (sec: number) => void;
  onSeekBy?: (deltaSec: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
}

export function useMediaSession({
  active,
  title,
  artist,
  album,
  artworkUrl,
  playing,
  currentTime,
  duration,
  playbackRate,
  onPlay,
  onPause,
  onSeekTo,
  onSeekBy,
  onPrev,
  onNext,
}: MediaSessionOptions) {
  // Update MediaMetadata for OS lock-screen / notification controls
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const artwork = artworkUrl
        ? [
            { src: artworkUrl, sizes: '96x96', type: 'image/jpeg' },
            { src: artworkUrl, sizes: '256x256', type: 'image/jpeg' },
            { src: artworkUrl, sizes: '512x512', type: 'image/jpeg' },
          ]
        : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title || 'MeeTube',
        artist: artist || 'YouTube',
        album: album || 'MeeTube Background Audio',
        artwork,
      });
    } catch {
      // ignore unsupported metadata fields
    }
  }, [active, title, artist, album, artworkUrl]);

  // Sync playbackState
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    } catch {
      // ignore
    }
  }, [active, playing]);

  // Sync position state for lock-screen scrubber
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: playbackRate > 0 ? playbackRate : 1,
        position: Math.max(0, Math.min(duration, Number.isFinite(currentTime) ? currentTime : 0)),
      });
    } catch {
      // ignore invalid timing state
    }
  }, [active, currentTime, duration, playbackRate]);

  // Register hardware / lock-screen action handlers
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // ignore unsupported action on older browsers
      }
    };

    safeSet('play', onPlay ? () => onPlay() : null);
    safeSet('pause', onPause ? () => onPause() : null);
    safeSet('seekto', onSeekTo ? (d) => (typeof d.seekTime === 'number' ? onSeekTo(d.seekTime) : undefined) : null);
    safeSet('seekbackward', onSeekBy ? (d) => onSeekBy(-(d.seekOffset ?? 10)) : null);
    safeSet('seekforward', onSeekBy ? (d) => onSeekBy(d.seekOffset ?? 10) : null);
    safeSet('previoustrack', onPrev ? () => onPrev() : null);
    safeSet('nexttrack', onNext ? () => onNext() : null);

    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('seekto', null);
      safeSet('seekbackward', null);
      safeSet('seekforward', null);
      safeSet('previoustrack', null);
      safeSet('nexttrack', null);
    };
  }, [active, onPlay, onPause, onSeekTo, onSeekBy, onPrev, onNext]);
}
