// Pure completion state transitions, next-lesson resolution, and confetti particle math
// for the "My Lessons" completion micro-interaction.

export interface LessonSequenceItem {
  lesson: { id: string; title: string };
  module: { id: string; title: string };
  stage: { id: string; title: string };
}

export type NextLessonAction =
  | {
      kind: 'next-lesson';
      lessonId: string;
      title: string;
      crossModule: boolean;
      crossStage: boolean;
    }
  | {
      kind: 'back-to-curriculum';
    };

export interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  rotationSpeed: number;
  color: string;
  shape: 'rect' | 'circle' | 'pill';
  life: number;
  maxLife: number;
  flutterPhase: number;
  flutterSpeed: number;
}

/** Confetti duration bounds (ms): crisp and celebratory (1.2s–1.8s). */
export const CONFETTI_MIN_LIFE_MS = 1150;
export const CONFETTI_MAX_LIFE_MS = 1650;

/** Editorial warm neutral + forest sage/lime/gold palette matching Product Lab. */
export const CONFETTI_PALETTE_LIGHT = [
  '#315B4C', // forest sage accent
  '#4E8570', // medium sage
  '#B7CB83', // soft lime
  '#D4A94E', // warm gold
  '#C97B59', // warm terracotta accent
  '#E6EEE6', // pale sage mist
];

export const CONFETTI_PALETTE_DARK = [
  '#9CCBB3', // bright sage
  '#6FB093', // mid sage
  '#B7CB83', // soft lime
  '#E5BE67', // warm champagne gold
  '#E08A78', // warm coral
  '#ECEDE7', // warm paper white
];

/**
 * Celebratory confetti fires ONLY when transitioning from incomplete -> complete,
 * and never when toggling off, revisiting, or when reduced motion is preferred.
 */
export function shouldTriggerCelebration(
  wasCompleted: boolean,
  nextCompleted: boolean,
  prefersReducedMotion: boolean,
): boolean {
  return !wasCompleted && nextCompleted && !prefersReducedMotion;
}

/**
 * Resolves the sequential next-lesson action across modules and stages,
 * falling back to "Back to Curriculum" on the final lesson.
 */
export function resolveNextLessonAction(
  sequence: LessonSequenceItem[],
  currentLessonId: string,
): NextLessonAction {
  const idx = sequence.findIndex((item) => item.lesson.id === currentLessonId);
  if (idx < 0 || idx >= sequence.length - 1) {
    return { kind: 'back-to-curriculum' };
  }
  const current = sequence[idx];
  const next = sequence[idx + 1];
  return {
    kind: 'next-lesson',
    lessonId: next.lesson.id,
    title: next.lesson.title,
    crossModule: current.module.id !== next.module.id,
    crossStage: current.stage.id !== next.stage.id,
  };
}

/**
 * Generates a tasteful upward/outward fountain of confetti particles anchored near
 * the completion button's viewport coordinates.
 */
export function createConfettiParticles(
  originX: number,
  originY: number,
  options?: { count?: number; dark?: boolean; rng?: () => number },
): ConfettiParticle[] {
  const count = options?.count ?? 40;
  const palette = options?.dark ? CONFETTI_PALETTE_DARK : CONFETTI_PALETTE_LIGHT;
  const rng = options?.rng ?? Math.random;
  const shapes: ConfettiParticle['shape'][] = ['rect', 'pill', 'circle'];
  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < count; i++) {
    // Spread mostly upward in a graceful 130° fan (-155° to -25°)
    const spread = (-Math.PI / 2) + (rng() - 0.5) * (Math.PI * 0.78);
    const speed = 240 + rng() * 340;
    const maxLife = CONFETTI_MIN_LIFE_MS + rng() * (CONFETTI_MAX_LIFE_MS - CONFETTI_MIN_LIFE_MS);

    particles.push({
      x: originX + (rng() - 0.5) * 32,
      y: originY + (rng() - 0.5) * 10,
      vx: Math.cos(spread) * speed,
      vy: Math.sin(spread) * speed - 60,
      size: 5 + rng() * 4.5,
      aspect: 0.45 + rng() * 0.45,
      rotation: rng() * Math.PI * 2,
      rotationSpeed: (rng() - 0.5) * 9,
      color: palette[i % palette.length],
      shape: shapes[i % shapes.length],
      life: 0,
      maxLife,
      flutterPhase: rng() * Math.PI * 2,
      flutterSpeed: 4 + rng() * 5,
    });
  }

  return particles;
}

/**
 * Advances particle physics by dtMs (milliseconds) and returns remaining active particles.
 */
export function stepConfettiParticles(
  particles: ConfettiParticle[],
  dtMs: number,
): ConfettiParticle[] {
  const clampedDt = Math.min(48, Math.max(0, dtMs));
  const dt = clampedDt / 1000;
  const gravity = 760; // px/s^2
  const drag = Math.pow(0.965, clampedDt / 16.67);
  const alive: ConfettiParticle[] = [];

  for (const p of particles) {
    const nextLife = p.life + clampedDt;
    if (nextLife >= p.maxLife) continue;

    const flutter = Math.sin(p.flutterPhase + (nextLife / 1000) * p.flutterSpeed) * 28;
    const vx = p.vx * drag + flutter * dt;
    const vy = p.vy * drag + gravity * dt;

    alive.push({
      ...p,
      x: p.x + vx * dt,
      y: p.y + vy * dt,
      vx,
      vy,
      rotation: p.rotation + p.rotationSpeed * dt,
      life: nextLife,
    });
  }

  return alive;
}

/** Computes smooth ease-out fade alpha for a confetti particle. */
export function confettiParticleAlpha(p: ConfettiParticle): number {
  const progress = Math.min(1, Math.max(0, p.life / p.maxLife));
  if (progress < 0.65) return 1;
  return Math.max(0, 1 - (progress - 0.65) / 0.35);
}
