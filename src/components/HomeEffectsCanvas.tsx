import { useEffect, useRef } from 'react';
import type { HomeEffectId } from '../types';

interface Props {
  effect: HomeEffectId;
  theme: 'dark' | 'light';
}

interface Particle {
  x: number;
  y: number;
  depth: number;
  phase: number;
  drift: number;
}

/**
 * Port of HomeEffect.java: subtle drifting snow, sakura petals, or stars behind feeds.
 */
export function HomeEffectsCanvas({ effect, theme }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (effect === 'off') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const count = effect === 'sakura' ? 22 : effect === 'stars' ? 60 : 42;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      depth: 0.25 + Math.random() * 0.75,
      phase: Math.random() * Math.PI * 2,
      drift: (Math.random() - 0.5) * 0.6,
    }));

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.phase += dt * (effect === 'stars' ? 1.4 : 0.9);
        if (effect === 'snow') {
          p.y += (18 + p.depth * 36) * dt;
          p.x += Math.sin(p.phase) * 14 * dt;
        } else if (effect === 'sakura') {
          p.y += (16 + p.depth * 28) * dt;
          p.x += (Math.sin(p.phase) * 26 + 10) * dt;
        } else {
          // stars gently twinkle and drift upwards slowly
          p.y -= (2 + p.depth * 4) * dt;
        }

        if (p.y > height + 20) {
          p.y = -20;
          p.x = Math.random() * width;
        }
        if (p.y < -20) {
          p.y = height + 20;
          p.x = Math.random() * width;
        }
        if (p.x > width + 20) p.x = -20;
        if (p.x < -20) p.x = width + 20;

        if (effect === 'snow') {
          const alpha = (theme === 'dark' ? 0.42 : 0.55) * p.depth;
          ctx.fillStyle = theme === 'dark' ? `rgba(255,255,255,${alpha})` : `rgba(148,163,184,${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.4 + p.depth * 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'sakura') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.phase * 0.9);
          ctx.fillStyle = `rgba(255,165,195,${0.48 * p.depth})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, 4 + p.depth * 5, 2 + p.depth * 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(p.phase * 1.8));
          const alpha = (theme === 'dark' ? 0.55 : 0.35) * p.depth * twinkle;
          ctx.fillStyle = theme === 'dark' ? `rgba(255,255,255,${alpha})` : `rgba(100,116,139,${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 0.8 + p.depth * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [effect, theme]);

  if (effect === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-90"
    />
  );
}
