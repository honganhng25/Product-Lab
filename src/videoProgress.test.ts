import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeThumbUrl,
  buildYouTubeWatchUrl,
  computeResumeTime,
  computeWatchPercent,
  describeEmbedError,
  formatTimestamp,
  isYouTubeEmbedError,
  mergeVideoProgressEntry,
  parseDurationLabel,
  resolveSidebarCollapsed,
  shouldAutoMarkWatched,
  shouldPersistTimestamp,
  toggleSidebarState,
  videoStorageKey,
} from './videoProgress';

test('formatTimestamp and parseDurationLabel handle mm:ss and h:mm:ss cleanly', () => {
  assert.equal(formatTimestamp(0), '0:00');
  assert.equal(formatTimestamp(74), '1:14');
  assert.equal(formatTimestamp(3735), '1:02:15');
  assert.equal(formatTimestamp(-10), '0:00');

  assert.equal(parseDurationLabel('39:25'), 2365);
  assert.equal(parseDurationLabel('2:26'), 146);
  assert.equal(parseDurationLabel('1:02:15'), 3735);
  assert.equal(parseDurationLabel('invalid'), 0);
  assert.equal(parseDurationLabel(undefined), 0);
});

test('computeWatchPercent and shouldAutoMarkWatched enforce the 90% completion threshold', () => {
  assert.equal(computeWatchPercent(0, 100), 0);
  assert.equal(computeWatchPercent(74, 200), 37);
  assert.equal(computeWatchPercent(250, 200), 100);
  assert.equal(computeWatchPercent(50, 0), 0);

  assert.equal(shouldAutoMarkWatched(89, 100), false);
  assert.equal(shouldAutoMarkWatched(90, 100), true);
  assert.equal(shouldAutoMarkWatched(95, 100), true);
  assert.equal(shouldAutoMarkWatched(10, 0), false);
});

test('computeResumeTime ignores trivial starts (<3s) and near-end finishes (>=98%)', () => {
  assert.equal(computeResumeTime(0, 300), 0);
  assert.equal(computeResumeTime(2.4, 300), 0);
  assert.equal(computeResumeTime(74.8, 300), 74);
  assert.equal(computeResumeTime(295, 300), 0);
  assert.equal(computeResumeTime(270, 300), 270);
});

test('shouldPersistTimestamp throttles periodic saves while allowing forced flushes', () => {
  assert.equal(shouldPersistTimestamp(10, 11), false);
  assert.equal(shouldPersistTimestamp(10, 12), true);
  assert.equal(shouldPersistTimestamp(10, 10.5, true), true);
  assert.equal(shouldPersistTimestamp(10, -1, true), false);
});

test('mergeVideoProgressEntry preserves maxWatchedTime and triggers autoCompleted at >=90%', () => {
  const first = mergeVideoProgressEntry(undefined, {
    lessonId: 's0m0l0',
    videoId: 'abc123',
    currentTime: 74.6,
    duration: 200,
    now: 1000,
  });
  assert.equal(videoStorageKey(first.lessonId, first.videoId), 's0m0l0::abc123');
  assert.equal(first.currentTime, 74);
  assert.equal(first.maxWatchedTime, 74);
  assert.equal(first.autoCompleted, false);

  const almostDone = mergeVideoProgressEntry(first, {
    lessonId: 's0m0l0',
    videoId: 'abc123',
    currentTime: 182,
    duration: 200,
    now: 2000,
  });
  assert.equal(almostDone.autoCompleted, true);
  assert.equal(almostDone.maxWatchedTime, 182);

  // Rewinding later preserves maxWatchedTime and autoCompleted
  const rewound = mergeVideoProgressEntry(almostDone, {
    lessonId: 's0m0l0',
    videoId: 'abc123',
    currentTime: 30,
    duration: 200,
    now: 3000,
  });
  assert.equal(rewound.currentTime, 30);
  assert.equal(rewound.maxWatchedTime, 182);
  assert.equal(rewound.autoCompleted, true);
});

test('buildYouTubeWatchUrl, buildYouTubeThumbUrl, and embed error helpers work cleanly', () => {
  assert.equal(
    buildYouTubeWatchUrl('5nAeyqNuZYU', 'PL123', 74),
    'https://www.youtube.com/watch?v=5nAeyqNuZYU&list=PL123&t=74s',
  );
  assert.equal(
    buildYouTubeWatchUrl('5nAeyqNuZYU', undefined, 1),
    'https://www.youtube.com/watch?v=5nAeyqNuZYU',
  );
  assert.equal(
    buildYouTubeThumbUrl('5nAeyqNuZYU'),
    'https://i.ytimg.com/vi/5nAeyqNuZYU/hqdefault.jpg',
  );
  assert.equal(isYouTubeEmbedError(150), true);
  assert.equal(isYouTubeEmbedError(101), true);
  assert.equal(isYouTubeEmbedError(999), false);
  assert.match(describeEmbedError(150), /disabled inline embedding/i);
  assert.match(describeEmbedError(100), /unavailable|private/i);
});

test('auto-minimizing lesson sidebar rail resolves and toggles correctly across views', () => {
  // Default on Home: expanded
  assert.equal(resolveSidebarCollapsed('home', false, false), false);
  // Entering My Lessons: auto-collapses into icon rail
  assert.equal(resolveSidebarCollapsed('lesson', false, false), true);
  // Manually expand inside My Lessons
  const expandedInLesson = toggleSidebarState('lesson', false, false);
  assert.deepEqual(expandedInLesson, { pinnedCollapsed: false, lessonExpanded: true });
  assert.equal(resolveSidebarCollapsed('lesson', expandedInLesson.pinnedCollapsed, expandedInLesson.lessonExpanded), false);
  // Manually re-collapse inside My Lessons
  const recollapsedInLesson = toggleSidebarState('lesson', expandedInLesson.pinnedCollapsed, expandedInLesson.lessonExpanded);
  assert.deepEqual(recollapsedInLesson, { pinnedCollapsed: false, lessonExpanded: false });
  assert.equal(resolveSidebarCollapsed('lesson', recollapsedInLesson.pinnedCollapsed, recollapsedInLesson.lessonExpanded), true);
  // Navigate back to Home: restores expanded automatically
  assert.equal(resolveSidebarCollapsed('home', recollapsedInLesson.pinnedCollapsed, false), false);
  // Manually pin collapsed on Home: stays collapsed across top-level views
  const pinnedOnHome = toggleSidebarState('home', false, false);
  assert.deepEqual(pinnedOnHome, { pinnedCollapsed: true, lessonExpanded: false });
  assert.equal(resolveSidebarCollapsed('notes', pinnedOnHome.pinnedCollapsed, false), true);
  assert.equal(resolveSidebarCollapsed('lesson', pinnedOnHome.pinnedCollapsed, false), true);
});
