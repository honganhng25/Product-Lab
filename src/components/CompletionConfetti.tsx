import { useEffect, useRef } from 'react';
import {
  confettiParticleAlpha,
  createConfettiParticles,
  stepConfettiParticles,
  type ConfettiParticle,
} from '../lessonCompletion';

export interface ConfettiBurst {
  id: number;
  x: number;
  y: number;
}

function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

/**
 * Lightweight, non-blocking canvas confetti overlay anchored to the completion button.
 * Mounts only for the duration of the burst (1.2s–1.7s) and respects prefers-reduced-motion.
 */
export function CompletionConfetti({
  burst,
  onDone,
}: {
  burst: ConfettiBurst | null;
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!burst) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onDoneRef.current();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onDoneRef.current();
      return;
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let particles: ConfettiParticle[] = createConfettiParticles(burst.x, burst.y, {
      count: 42,
      dark: isDarkThemeActive(),
    });

    let rafId = 0;
    let lastTs = performance.now();

    const draw = (ts: number) => {
      const dt = ts - lastTs;
      lastTs = ts;

      particles = stepConfettiParticles(particles, dt);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (const p of particles) {
        const alpha = confettiParticleAlpha(p);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        const w = p.size;
        const h = p.size * p.aspect;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, w * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'pill') {
          const r = h / 2;
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, r);
          ctx.fill();
        } else {
          ctx.fillRect(-w / 2, -h / 2, w, h);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(draw);
      } else {
        onDoneRef.current();
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [burst]);

  if (!burst) return null;

  return (
    <canvas
      ref={canvasRef}
      className="completion-confetti-canvas"
      data-testid="completion-confetti"
      aria-hidden="true"
    />
  );
}
