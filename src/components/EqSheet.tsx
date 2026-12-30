import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import React, { useRef } from 'react';
import { computeDynamicBands, EQ_LABELS, EQ_PRESETS } from '../data/constants';
import { useApp } from '../store/AppContext';

export function EqSheet() {
  const { eq, updateEq, eqOpen, setEqOpen } = useApp();
  const padRef = useRef<HTMLDivElement | null>(null);

  if (!eqOpen) return null;

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const toneX = Math.round((rx * 10 - 5) * 2) / 2;
    const toneY = Math.round(((1 - ry) * 10 - 5) * 2) / 2;
    const bands = computeDynamicBands(toneX, toneY);
    updateEq({ mode: 'dynamic', toneX, toneY, bands, presetIndex: -1 });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center">
      <div className="fixed inset-0" onClick={() => setEqOpen(false)} />
      <div className="liquid-glass-heavy relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white/95 p-6 shadow-2xl md:rounded-2xl dark:border-white/10 dark:bg-zinc-950/95">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-[var(--accent-start)]" />
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Equalizer & Sound
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateEq({ enabled: !eq.enabled })}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                eq.enabled
                  ? 'accent-gradient-bg text-white'
                  : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {eq.enabled ? 'On' : 'Bypassed'}
            </button>
            <button
              type="button"
              onClick={() =>
                updateEq({
                  presetIndex: 0,
                  bands: [...EQ_PRESETS[0].gains],
                  toneX: 0,
                  toneY: 0,
                  balance: 0,
                  effectMode: 'normal',
                })
              }
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Reset equalizer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setEqOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Close equalizer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode switch: Manual vs Dynamic Tone Pad */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => updateEq({ mode: 'manual' })}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              eq.mode === 'manual'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            7-Band Manual
          </button>
          <button
            type="button"
            onClick={() => updateEq({ mode: 'dynamic' })}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              eq.mode === 'dynamic'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Dynamic Tone Pad
          </button>
        </div>

        {eq.mode === 'manual' ? (
          <>
            {/* Presets from MeeTuneEq.java */}
            <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
              {EQ_PRESETS.map((preset, idx) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => updateEq({ presetIndex: idx, bands: [...preset.gains], enabled: true })}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    eq.presetIndex === idx
                      ? 'accent-gradient-bg text-white'
                      : 'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-300/70 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            {/* 7-band vertical faders */}
            <div className="grid grid-cols-7 gap-2 rounded-2xl border border-zinc-200 bg-zinc-100/70 px-3 py-5 dark:border-white/5 dark:bg-zinc-900/60">
              {eq.bands.map((db, idx) => (
                <div key={EQ_LABELS[idx]} className="flex flex-col items-center gap-3">
                  <span className="font-mono-num text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    {db > 0 ? `+${db}` : db}
                  </span>
                  <div className="relative flex h-36 w-full items-center justify-center">
                    <div className="h-full w-1.5 rounded-full bg-zinc-300 dark:bg-zinc-800" />
                    <div
                      className="accent-gradient-bg absolute w-1.5 rounded-full"
                      style={{
                        bottom: db >= 0 ? '50%' : `${50 + (db / 12) * 50}%`,
                        height: `${(Math.abs(db) / 12) * 50}%`,
                      }}
                    />
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={db}
                      aria-label={`${EQ_LABELS[idx]} Hz gain`}
                      onChange={(e) => {
                        const next = [...eq.bands];
                        next[idx] = Number(e.target.value);
                        updateEq({ bands: next, presetIndex: -1, enabled: true });
                      }}
                      className="absolute h-36 w-8 cursor-pointer opacity-0"
                      style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    />
                    <span
                      className="pointer-events-none absolute h-4 w-4 rounded-full border-2 border-[var(--accent-start)] bg-white shadow"
                      style={{ bottom: `calc(${((db + 12) / 24) * 100}% - 8px)` }}
                    />
                  </div>
                  <span className="font-mono-num text-[11px] text-zinc-500 dark:text-zinc-400">
                    {EQ_LABELS[idx]}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="mb-4">
            <div
              ref={padRef}
              onPointerDown={handlePadPointer}
              onPointerMove={(e) => {
                if (e.buttons === 1) handlePadPointer(e);
              }}
              className="relative h-56 w-full cursor-crosshair touch-none overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-white/10 dark:bg-zinc-900"
            >
              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-zinc-300 dark:bg-white/10" />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-zinc-300 dark:bg-white/10" />
              <span className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 text-xs text-zinc-500">
                Forward Vocals
              </span>
              <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-xs text-zinc-500">
                Scooped Mids
              </span>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-zinc-500">
                Warmer
              </span>
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-500">
                Brighter
              </span>

              <div
                className="accent-gradient-bg pointer-events-none absolute h-7 w-7 -translate-x-1/2 translate-y-1/2 rounded-full ring-4 ring-white/40 shadow-lg"
                style={{
                  left: `${((eq.toneX + 5) / 10) * 100}%`,
                  bottom: `${((eq.toneY + 5) / 10) * 100}%`,
                }}
              />
            </div>
            <p className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Drag anywhere on the pad to tilt warm/bright and scoop/boost mids live.
            </p>
          </div>
        )}

        {/* Audio effects: Slowed+Reverb, Nightcore, Spatial, Cinema Bass, Balance */}
        <div className="mt-6 space-y-4 border-t border-zinc-200 pt-5 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Audio Mode</span>
            <div className="flex gap-1 rounded-lg bg-zinc-200/80 p-1 dark:bg-zinc-900">
              {(
                [
                  { id: 'normal', label: 'Original' },
                  { id: 'slowed', label: 'Slowed + Reverb' },
                  { id: 'nightcore', label: 'Nightcore' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => updateEq({ effectMode: item.id })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    eq.effectMode === item.id
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => updateEq({ spatial: !eq.spatial })}
              className={`rounded-xl border px-4 py-3 text-left text-xs font-medium transition-colors ${
                eq.spatial
                  ? 'border-[var(--accent-start)] bg-[var(--accent-start)]/10 text-zinc-900 dark:text-white'
                  : 'border-zinc-200 text-zinc-600 dark:border-white/10 dark:text-zinc-400'
              }`}
            >
              Spatial Sound (KEMAR)
            </button>
            <button
              type="button"
              onClick={() => updateEq({ cinemaBass: !eq.cinemaBass })}
              className={`rounded-xl border px-4 py-3 text-left text-xs font-medium transition-colors ${
                eq.cinemaBass
                  ? 'border-[var(--accent-start)] bg-[var(--accent-start)]/10 text-zinc-900 dark:text-white'
                  : 'border-zinc-200 text-zinc-600 dark:border-white/10 dark:text-zinc-400'
              }`}
            >
              Cinema Bass Boost
            </button>
          </div>

          <div className="flex items-center gap-4">
            <span className="w-20 text-xs text-zinc-500">L/R Balance</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={eq.balance}
              onChange={(e) => updateEq({ balance: Number(e.target.value) })}
              className="mt-slider h-1 flex-1 rounded-full bg-zinc-300 dark:bg-zinc-800"
            />
            <span className="font-mono-num w-12 text-right text-xs text-zinc-600 dark:text-zinc-400">
              {eq.balance === 0 ? 'Center' : eq.balance < 0 ? `L ${Math.round(-eq.balance * 100)}` : `R ${Math.round(eq.balance * 100)}`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
