# MeeTube (React Web App)

MeeTube and MeeTune rewritten from the Android codebase into a responsive React 19 + Vite + TypeScript + Tailwind CSS web application.

## Features Ported

- **MeeTube Video Shell**: Liquid glass navigation bar (`MeeTube`, `Glassy`, `Jelly`, `Liquid` styles), optional flat **YouTube mode**, Light/Dark theme, **8 Accent palettes + custom color picker**, drifting **Snow / Sakura / Stars** background canvas effects, and Cards / Grid / List video layouts.
- **Video Player**: Animated stage with ambient glow, **SponsorBlock** colored seek-bar segments & per-category auto-skip, **Most Replayed** heatmap curve, scrub timestamp preview, **Return YouTube Dislike** counts, **DeArrow** title swap toggle, **Dual & Frosted Captions**, clickable word-level **Transcript**, **Chapters**, **Timed Comments** (with create/delete and timestamp pinning), **Live Chat**, speed control, minimize-to-mini-player, and local video file playback.
- **Shorts Player**: Vertical 9:16 player with ambient glow, glass action column (like, comment, save, share), and previous/next controls.
- **MeeTune Music Hub**: Tap the brand logo to toggle between MeeTube and MeeTune. Includes Home, Explore, **Reels** swipe/flip lyric cards, Library, Search, **3 player styles** (`MeeTune`, `Glacier`, `Glastic Glacier`), synced word-by-word lyrics, **Best part** hook jump, persistent mini pill, local audio file playback, and independent music speed (`0.25x`–`4x`).
- **Live Equalizer & Audio Engine**: Real-time Web Audio API 7-band BiquadFilterNode EQ (`60 Hz`–`14 kHz`), all **13 presets** from `MeeTuneEq.java`, interactive **Dynamic Tone Pad**, stereo L/R balance, **Spatial Sound**, **Cinema Bass**, **Slowed + Reverb**, and **Nightcore** modes.
- **Games While You Listen**: Cover-tinted mini games modal (`2048`, `Snake`, `Mines`, `Pairs`, `Flappy`, `Runner`, `Bricks`, `Blocks`) with the active synced lyric line displayed underneath the board.
- **Channels, Downloads, Watch Party & Recap**: Channel pages with subscribe/block, search, and community posts/polls; Subscriptions filter bar; Downloads queue with Smart Offline toggle; Notifications inbox; You/Library with account switching and playlists; Watch Party chat room; annual Recap story cards; and JSON settings backup export.

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Notes & Known Limitations

- YouTube network scraping/InnerTube APIs, background Android services, Android Auto, Chromecast, and Google OAuth are replaced with offline-first curated media, local file playback (`<input type="file">`), Web Audio synthesis, and `localStorage` persistence.
- Watch Party synchronization runs locally in browser state rather than over a remote WebSocket server.
