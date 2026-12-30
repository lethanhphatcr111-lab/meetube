import { Download, Moon, Sun, X } from 'lucide-react';
import { ACCENT_PALETTES, SPONSOR_META, SUPPORTED_LANGUAGES } from '../data/constants';
import { useApp } from '../store/AppContext';
import type { SponsorCategory } from '../types';

export function SettingsModal() {
  const { settings, updateSettings, settingsOpen, setSettingsOpen, showToast } = useApp();
  if (!settingsOpen) return null;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meetube-settings-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Settings backup exported');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center">
      <div className="fixed inset-0" onClick={() => setSettingsOpen(false)} />
      <div className="liquid-glass-heavy relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white/95 p-6 shadow-2xl md:rounded-2xl dark:border-white/10 dark:bg-zinc-950/95">
        <div className="mb-5 flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-white/10">
          <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">Customize MeeTube</h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 dark:hover:bg-white/10"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Appearance & Theme */}
          <section className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-[var(--accent-start)]">Appearance & Glass</h3>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-800 dark:text-zinc-200">Theme</span>
              <div className="flex gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                    settings.theme === 'dark' ? 'bg-zinc-800 text-white shadow' : 'text-zinc-600'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: 'light' })}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                    settings.theme === 'light' ? 'bg-white text-zinc-900 shadow' : 'text-zinc-400'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" /> Light
                </button>
              </div>
            </div>

            {/* 8 Accent Palettes from Accent.java + Custom */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm text-zinc-800 dark:text-zinc-200">Accent palette</span>
                <span className="text-xs text-zinc-500">{ACCENT_PALETTES[settings.accentIndex]?.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_PALETTES.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => updateSettings({ accentIndex: idx })}
                    title={p.name}
                    className={`h-8 w-8 rounded-full transition-transform hover:scale-110 ${
                      settings.accentIndex === idx ? 'ring-2 ring-zinc-900 ring-offset-2 dark:ring-white dark:ring-offset-zinc-950' : ''
                    }`}
                    style={{
                      background:
                        idx === 8
                          ? settings.customAccent
                          : `linear-gradient(135deg, ${p.start}, ${p.end})`,
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={settings.customAccent}
                  aria-label="Custom accent color"
                  onChange={(e) => updateSettings({ customAccent: e.target.value, accentIndex: 8 })}
                  className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
                />
              </div>
            </div>

            {/* Nav Style & YouTube mode */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-800 dark:text-zinc-200">Navigation bar style</span>
              <div className="flex gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
                {(['meetube', 'glassy', 'jelly', 'liquid'] as const).map((ns) => (
                  <button
                    key={ns}
                    type="button"
                    onClick={() => updateSettings({ navStyle: ns })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                      settings.navStyle === ns ? 'bg-white text-zinc-900 shadow dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'
                    }`}
                  >
                    {ns}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-800 dark:text-zinc-200">Background effect</span>
              <div className="flex gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
                {(['off', 'snow', 'sakura', 'stars'] as const).map((eff) => (
                  <button
                    key={eff}
                    type="button"
                    onClick={() => updateSettings({ homeEffect: eff })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                      settings.homeEffect === eff ? 'bg-white text-zinc-900 shadow dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'
                    }`}
                  >
                    {eff}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-800 dark:text-zinc-200">Home video layout</span>
              <div className="flex gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
                {(['cards', 'grid', 'list'] as const).map((lay) => (
                  <button
                    key={lay}
                    type="button"
                    onClick={() => updateSettings({ videoLayout: lay })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                      settings.videoLayout === lay ? 'bg-white text-zinc-900 shadow dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'
                    }`}
                  >
                    {lay}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="w-32 text-sm text-zinc-800 dark:text-zinc-200">Card roundness</span>
              <input
                type="range"
                min={4}
                max={28}
                step={2}
                value={settings.cardRadius}
                onChange={(e) => updateSettings({ cardRadius: Number(e.target.value) })}
                className="mt-slider h-1 flex-1 rounded-full bg-zinc-300 dark:bg-zinc-800"
              />
              <span className="font-mono-num w-12 text-right text-xs text-zinc-500">{settings.cardRadius}px</span>
            </div>

            {/* Boolean switches */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  { key: 'youtubeMode', label: 'YouTube mode (flat bar)' },
                  { key: 'showShortsShelf', label: 'Shorts shelf on Home' },
                  { key: 'deArrowEnabled', label: 'DeArrow clean titles' },
                  { key: 'showDislikes', label: 'Return YouTube Dislike' },
                  { key: 'dualCaptions', label: 'Dual captions' },
                  { key: 'frostedCaptions', label: 'Frosted glass captions' },
                  { key: 'timedComments', label: 'Timed comment pop-ups' },
                  { key: 'ambientGlow', label: 'Ambient player glow' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:border-white/10 dark:text-zinc-200"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[item.key])}
                    onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent-start)]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* SponsorBlock */}
          <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--accent-start)]">SponsorBlock</h3>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.sponsorBlockEnabled}
                  onChange={(e) => updateSettings({ sponsorBlockEnabled: e.target.checked })}
                  className="accent-[var(--accent-start)]"
                />
                Enabled
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(SPONSOR_META) as SponsorCategory[]).map((cat) => (
                <label
                  key={cat}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-white/10"
                >
                  <span className="flex items-center gap-1.5 truncate text-zinc-700 dark:text-zinc-300">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: SPONSOR_META[cat].color }} />
                    <span className="truncate">{SPONSOR_META[cat].label}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.sponsorAutoSkip[cat]}
                    onChange={(e) =>
                      updateSettings({
                        sponsorAutoSkip: { ...settings.sponsorAutoSkip, [cat]: e.target.checked },
                      })
                    }
                    className="accent-[var(--accent-start)]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Language & Backup */}
          <section className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-white/10">
            <div className="flex items-center gap-3">
              <span className="text-sm text-zinc-800 dark:text-zinc-200">Language</span>
              <select
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value })}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none dark:border-white/10 dark:bg-zinc-900 dark:text-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 rounded-full bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export backup
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
