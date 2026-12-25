import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNotesWidth,
  computeDraggedNotesWidth,
  computeKeyboardNotesWidth,
  computeNotesResizeBounds,
  DEFAULT_NOTES_WIDTH,
  isHorizontalResizeEnabled,
  MAX_NOTES_WIDTH_CAP,
  MIN_CENTER_LESSON_WIDTH,
  MIN_NOTES_WIDTH,
} from './notesResize';

test('computeNotesResizeBounds enforces 260px min, 50% / 600px max, and 480px center minimum', () => {
  // 1440px desktop with 60px collapsed rail -> 1380px container, 232px outline -> 1148px shared
  const wide = computeNotesResizeBounds(1380, 232);
  assert.equal(wide.min, MIN_NOTES_WIDTH);
  assert.equal(wide.max, 574); // floor(1148 * 0.5)
  assert.equal(wide.defaultWidth, DEFAULT_NOTES_WIDTH);
  assert.ok(1148 - wide.max >= MIN_CENTER_LESSON_WIDTH);

  // Ultra-wide 1920px desktop -> capped at 600px
  const ultra = computeNotesResizeBounds(1860, 232);
  assert.equal(ultra.max, MAX_NOTES_WIDTH_CAP);

  // 1280px laptop with 60px rail -> 1220px container, 212px outline -> 1008px shared
  const laptop = computeNotesResizeBounds(1220, 212);
  assert.equal(laptop.max, 504);
  assert.ok(1008 - laptop.max >= MIN_CENTER_LESSON_WIDTH);

  // Narrow desktop 1024px with 60px rail -> 964px container, 196px outline -> 768px shared
  // 768 - 480 = 288px max so center lesson stays >= 480px
  const compact = computeNotesResizeBounds(964, 196);
  assert.equal(compact.max, 288);
  assert.equal(compact.defaultWidth, 288);

  // Very tight container never goes below MIN_NOTES_WIDTH
  const tiny = computeNotesResizeBounds(700, 196);
  assert.equal(tiny.max, MIN_NOTES_WIDTH);
  assert.equal(tiny.defaultWidth, MIN_NOTES_WIDTH);
});

test('computeDraggedNotesWidth widens on leftward drag, narrows on rightward drag, and reports boundaries', () => {
  const bounds = computeNotesResizeBounds(1380, 232); // [260, 574]

  // Dragging 100px left widens from 360 -> 460
  const widened = computeDraggedNotesWidth(360, 1000, 900, bounds);
  assert.deepEqual(widened, { width: 460, boundary: 'none' });

  // Dragging 60px right narrows from 360 -> 300
  const narrowed = computeDraggedNotesWidth(360, 1000, 1060, bounds);
  assert.deepEqual(narrowed, { width: 300, boundary: 'none' });

  // Dragging far left clamps to max and reports boundary='max'
  const hitMax = computeDraggedNotesWidth(360, 1000, 400, bounds);
  assert.deepEqual(hitMax, { width: 574, boundary: 'max' });

  // Dragging far right clamps to min and reports boundary='min'
  const hitMin = computeDraggedNotesWidth(360, 1000, 1300, bounds);
  assert.deepEqual(hitMin, { width: 260, boundary: 'min' });
});

test('clampNotesWidth handles NaN and out-of-range inputs cleanly', () => {
  const bounds = computeNotesResizeBounds(1380, 232);
  assert.deepEqual(clampNotesWidth(Number.NaN, bounds), { width: 360, boundary: 'none' });
  assert.deepEqual(clampNotesWidth(120, bounds), { width: 260, boundary: 'min' });
  assert.deepEqual(clampNotesWidth(900, bounds), { width: 574, boundary: 'max' });
});

test('computeKeyboardNotesWidth supports arrow increments, shift steps, Home/End, and reset', () => {
  const bounds = computeNotesResizeBounds(1380, 232);
  assert.deepEqual(computeKeyboardNotesWidth('ArrowLeft', 360, false, bounds), { width: 380, boundary: 'none' });
  assert.deepEqual(computeKeyboardNotesWidth('ArrowLeft', 360, true, bounds), { width: 420, boundary: 'none' });
  assert.deepEqual(computeKeyboardNotesWidth('ArrowRight', 360, false, bounds), { width: 340, boundary: 'none' });
  assert.deepEqual(computeKeyboardNotesWidth('Home', 360, false, bounds), { width: 260, boundary: 'min' });
  assert.deepEqual(computeKeyboardNotesWidth('End', 360, false, bounds), { width: 574, boundary: 'max' });
  assert.deepEqual(computeKeyboardNotesWidth('0', 480, false, bounds), { width: 360, boundary: 'none', reset: true });
  assert.equal(computeKeyboardNotesWidth('a', 360, false, bounds), null);
});

test('isHorizontalResizeEnabled disables drag resizing on tablet and mobile viewports (<= 900px)', () => {
  assert.equal(isHorizontalResizeEnabled(1440), true);
  assert.equal(isHorizontalResizeEnabled(901), true);
  assert.equal(isHorizontalResizeEnabled(900), false);
  assert.equal(isHorizontalResizeEnabled(768), false);
  assert.equal(isHorizontalResizeEnabled(390), false);
});
