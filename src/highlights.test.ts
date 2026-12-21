import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trimSelectionRange,
  resolveHighlightRange,
  resolveLessonHighlights,
  findHighlightForSelection,
  computeMergedHighlight,
  splitTextIntoSegments,
  computeToolbarPosition,
  extractContext,
  type Highlight,
} from './highlights';

const SAMPLE =
  'A product is something people use repeatedly to get a job done, offered by someone who needs that use to be sustainable.';

test('trimSelectionRange trims outer whitespace and preserves exact offsets', () => {
  const rawStart = SAMPLE.indexOf(' something');
  const rawEnd = SAMPLE.indexOf(' repeatedly') + ' repeatedly '.length;
  const res = trimSelectionRange(SAMPLE, rawStart, rawEnd);
  assert.ok(res);
  assert.equal(res.text, 'something people use repeatedly');
  assert.equal(SAMPLE.slice(res.start, res.end), res.text);

  assert.equal(trimSelectionRange(SAMPLE, 0, 0), null);
  assert.equal(trimSelectionRange('   \n\t  ', 0, 7), null);
});

test('resolveHighlightRange matches exact offset and recovers via context after edits', () => {
  const text = 'people use repeatedly';
  const start = SAMPLE.indexOf(text);
  const end = start + text.length;
  const ctx = extractContext(SAMPLE, start, end);

  // Exact match
  assert.deepEqual(
    resolveHighlightRange(SAMPLE, { start, end, text, ...ctx }),
    { start, end },
  );

  // Shifted after prepending a new paragraph to the lesson
  const edited = 'Intro sentence added later. ' + SAMPLE;
  const recovered = resolveHighlightRange(edited, { start, end, text, ...ctx });
  assert.ok(recovered);
  assert.equal(edited.slice(recovered.start, recovered.end), text);
  assert.equal(recovered.start, edited.indexOf(text));

  // Missing text returns null
  assert.equal(
    resolveHighlightRange('Completely unrelated content.', { start, end, text, ...ctx }),
    null,
  );
});

test('findHighlightForSelection detects when selection is inside an existing highlight', () => {
  const resolved = [
    { id: 'h1', start: 10, end: 40, text: SAMPLE.slice(10, 40) },
    { id: 'h2', start: 60, end: 80, text: SAMPLE.slice(60, 80) },
  ];

  assert.equal(findHighlightForSelection(resolved, 10, 40)?.id, 'h1');
  assert.equal(findHighlightForSelection(resolved, 15, 30)?.id, 'h1');
  assert.equal(findHighlightForSelection(resolved, 5, 25), null);
  assert.equal(findHighlightForSelection(resolved, 41, 59), null);
});

test('computeMergedHighlight merges overlapping and adjacent ranges cleanly', () => {
  const resolved = [
    { id: 'h1', start: 10, end: 30, text: SAMPLE.slice(10, 30) },
    { id: 'h2', start: 35, end: 50, text: SAMPLE.slice(35, 50) },
    { id: 'h3', start: 70, end: 90, text: SAMPLE.slice(70, 90) },
  ];

  // Bridge across h1 and h2
  const merged = computeMergedHighlight(resolved, 20, 40);
  assert.equal(merged.start, 10);
  assert.equal(merged.end, 50);
  assert.deepEqual(merged.replacedIds, ['h1', 'h2']);

  // Non-overlapping addition
  const fresh = computeMergedHighlight(resolved, 52, 65);
  assert.equal(fresh.start, 52);
  assert.equal(fresh.end, 65);
  assert.deepEqual(fresh.replacedIds, []);
});

test('splitTextIntoSegments splits single and cross-element text nodes cleanly', () => {
  const resolved = [
    { id: 'h1', start: 5, end: 15, text: '0123456789' },
    { id: 'h2', start: 20, end: 35, text: 'abcdefghijklmno' },
  ];

  // Node spans 0..25 (covers all of h1 and start of h2)
  const segs = splitTextIntoSegments(0, '01234567890123456789abcde', resolved);
  assert.deepEqual(segs, [
    { text: '01234' },
    { text: '5678901234', highlightId: 'h1' },
    { text: '56789' },
    { text: 'abcde', highlightId: 'h2' },
  ]);

  // Next sibling node spans 25..40 (covers remainder of h2)
  const segs2 = splitTextIntoSegments(25, 'fghijklmno12345', resolved);
  assert.deepEqual(segs2, [
    { text: 'fghijklmno', highlightId: 'h2' },
    { text: '12345' },
  ]);
});

test('resolveLessonHighlights sorts and guards against legacy overlaps', () => {
  const base: Omit<Highlight, 'id' | 'start' | 'end' | 'text'> = {
    lessonId: 'l1',
    lessonTitle: 'Test',
    stageTitle: 'Stage 0',
    moduleTitle: 'Mod 1',
    prefix: '',
    suffix: '',
    color: 'yellow',
    createdAt: 1,
    updatedAt: 1,
  };
  const list: Highlight[] = [
    { ...base, id: 'b', start: 20, end: 40, text: SAMPLE.slice(20, 40) },
    { ...base, id: 'a', start: 10, end: 25, text: SAMPLE.slice(10, 25) },
  ];
  const resolved = resolveLessonHighlights(SAMPLE, list);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].start, 10);
  assert.equal(resolved[0].end, 25);
  assert.equal(resolved[1].start, 25);
  assert.equal(resolved[1].end, 40);
});

test('computeToolbarPosition centers above selection, flips near top, and clamps horizontally', () => {
  const tb = { width: 148, height: 38 };
  const vp = { width: 1440, height: 900 };

  // Standard middle-of-page selection -> above
  const pos1 = computeToolbarPosition(
    { top: 300, bottom: 324, left: 500, right: 700, width: 200, height: 24 },
    tb,
    vp,
  );
  assert.equal(pos1.placement, 'above');
  assert.equal(pos1.top, 252);
  assert.equal(pos1.left, 526);

  // Near top bar -> flips below
  const pos2 = computeToolbarPosition(
    { top: 68, bottom: 90, left: 500, right: 700, width: 200, height: 22 },
    tb,
    vp,
  );
  assert.equal(pos2.placement, 'below');
  assert.equal(pos2.top, 100);

  // Near left edge on mobile -> clamped to 12px margin
  const pos3 = computeToolbarPosition(
    { top: 240, bottom: 262, left: 10, right: 50, width: 40, height: 22 },
    tb,
    { width: 390, height: 844 },
  );
  assert.equal(pos3.left, 12);
  assert.ok(pos3.arrowOffset >= 16);
});
