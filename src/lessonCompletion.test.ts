import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFETTI_MAX_LIFE_MS,
  CONFETTI_MIN_LIFE_MS,
  confettiParticleAlpha,
  createConfettiParticles,
  resolveNextLessonAction,
  shouldTriggerCelebration,
  stepConfettiParticles,
  type LessonSequenceItem,
} from './lessonCompletion';

const sampleSequence: LessonSequenceItem[] = [
  { lesson: { id: 'l1', title: 'What is a product?' }, module: { id: 'm1', title: 'Intro' }, stage: { id: 's0', title: 'Foundations' } },
  { lesson: { id: 'l2', title: 'What a PM does' }, module: { id: 'm1', title: 'Intro' }, stage: { id: 's0', title: 'Foundations' } },
  { lesson: { id: 'l3', title: 'Product lifecycle' }, module: { id: 'm2', title: 'Teams' }, stage: { id: 's0', title: 'Foundations' } },
  { lesson: { id: 'l4', title: 'Problem discovery' }, module: { id: 'm3', title: 'Discovery' }, stage: { id: 's1', title: 'Discovery' } },
];

test('shouldTriggerCelebration fires strictly on incomplete -> complete without reduced motion', () => {
  assert.equal(shouldTriggerCelebration(false, true, false), true);
  assert.equal(shouldTriggerCelebration(true, false, false), false);
  assert.equal(shouldTriggerCelebration(true, true, false), false);
  assert.equal(shouldTriggerCelebration(false, false, false), false);
  assert.equal(shouldTriggerCelebration(false, true, true), false);
});

test('resolveNextLessonAction advances within module, across module/stage, and falls back at end', () => {
  // Same module
  assert.deepEqual(resolveNextLessonAction(sampleSequence, 'l1'), {
    kind: 'next-lesson',
    lessonId: 'l2',
    title: 'What a PM does',
    crossModule: false,
    crossStage: false,
  });

  // End of module -> first lesson of next module
  assert.deepEqual(resolveNextLessonAction(sampleSequence, 'l2'), {
    kind: 'next-lesson',
    lessonId: 'l3',
    title: 'Product lifecycle',
    crossModule: true,
    crossStage: false,
  });

  // End of stage -> first lesson of next stage
  assert.deepEqual(resolveNextLessonAction(sampleSequence, 'l3'), {
    kind: 'next-lesson',
    lessonId: 'l4',
    title: 'Problem discovery',
    crossModule: true,
    crossStage: true,
  });

  // Final lesson in curriculum -> Back to Curriculum fallback
  assert.deepEqual(resolveNextLessonAction(sampleSequence, 'l4'), {
    kind: 'back-to-curriculum',
  });

  // Unknown lesson id -> safe fallback
  assert.deepEqual(resolveNextLessonAction(sampleSequence, 'missing'), {
    kind: 'back-to-curriculum',
  });
});

test('confetti particle burst stays within 1.2s–1.8s duration and terminates cleanly', () => {
  let seed = 0.25;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const particles = createConfettiParticles(640, 720, { count: 36, rng });
  assert.equal(particles.length, 36);
  for (const p of particles) {
    assert.ok(p.maxLife >= CONFETTI_MIN_LIFE_MS && p.maxLife <= CONFETTI_MAX_LIFE_MS);
    assert.ok(p.vy < 0, 'particles should launch upward initially');
    assert.equal(confettiParticleAlpha(p), 1);
  }

  // Advance mid-flight (400ms) -> particles still alive and moving
  let current = particles;
  for (let i = 0; i < 25; i++) current = stepConfettiParticles(current, 16);
  assert.equal(current.length, 36);

  // Advance past max lifetime (total 1800ms) -> all particles cleanly expired
  for (let i = 0; i < 90; i++) current = stepConfettiParticles(current, 16);
  assert.equal(current.length, 0);
});
