import { ChevronLeft, ChevronRight, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../store/AppContext';

export function RecapModal() {
  const { recapOpen, setRecapOpen, watchHistory, musicHistory, likedIds, showToast } = useApp();
  const [slide, setSlide] = useState(0);

  if (!recapOpen) return null;

  const slides = [
    {
      kicker: 'Your Year in MeeTube',
      headline: `${watchHistory.length + musicHistory.length} sessions played`,
      body: 'From late-night binaural rain walks to analog modular synth essays, you leaned into quiet focus.',
    },
    {
      kicker: 'Top Listening Format',
      headline: 'Lossless & Spatial',
      body: `You saved ${likedIds.length} favorites across video and MeeTune with custom 7-band EQ shaping.`,
    },
    {
      kicker: 'Time Saved With SponsorBlock',
      headline: '42 minutes skipped',
      body: 'Automatic segment skipping jumped straight past sponsor reads, intros, and reminders.',
    },
  ];

  const current = slides[slide];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="relative flex aspect-[9/14] w-full max-w-[380px] flex-col justify-between overflow-hidden rounded-3xl border border-white/15 bg-zinc-950 p-7 text-white shadow-2xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full opacity-45 blur-3xl accent-gradient-bg"
        />

        <div className="relative flex items-center justify-between">
          <div className="flex flex-1 gap-1.5 pr-4">
            {slides.map((_, i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full ${i <= slide ? 'bg-white' : 'bg-white/25'}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRecapOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15"
            aria-label="Close recap"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative my-auto">
          <p className="text-xs font-medium text-white/65">{current.kicker}</p>
          <h2 className="font-display mt-3 text-4xl font-bold leading-tight tracking-tight">{current.headline}</h2>
          <p className="mt-4 text-sm leading-relaxed text-white/80">{current.body}</p>
        </div>

        <div className="relative flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            disabled={slide === 0}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 disabled:opacity-30"
            aria-label="Previous slide"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => showToast('Recap card ready to share')}
            className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-zinc-950"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
          <button
            type="button"
            onClick={() => (slide === slides.length - 1 ? setRecapOpen(false) : setSlide((s) => s + 1))}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
            aria-label="Next slide"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
