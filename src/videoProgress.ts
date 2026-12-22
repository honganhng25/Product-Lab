// Pure helpers for inline YouTube video watch tracking, resume cues,
// >= 90% auto-completion, fallback URLs, and lesson focus sidebar state.

export const VIDEO_PROGRESS_STORAGE_KEY = 'productlab.videoProgress.v1';
export const NAV_PINNED_STORAGE_KEY = 'productlab.navPinnedCollapsed';
export const AUTO_WATCH_THRESHOLD = 0.9;
export const RESUME_MIN_SECONDS = 3;
export const RESUME_END_FRACTION = 0.98;
export const SAVE_INTERVAL_SECONDS = 2;

export type VideoPlayerStatus = 'idle' | 'ready' | 'playing' | 'paused' | 'ended' | 'error';

export type LessonVideoItem = {
  id: string;
  title: string;
  channel?: string;
  duration?: string;
  list?: string;
};

export type VideoProgressEntry = {
  lessonId: string;
  videoId: string;
  currentTime: number;
  duration: number;
  maxWatchedTime: number;
  updatedAt: number;
  autoCompleted?: boolean;
};

export type VideoProgressMap = Record<string, VideoProgressEntry>;

export function videoStorageKey(lessonId: string, videoId: string): string {
  return `${lessonId}::${videoId}`;
}

export function parseDurationLabel(label?: string): number {
  if (!label) return 0;
  const parts = label
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function formatTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function computeWatchPercent(currentTime: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  if (!Number.isFinite(currentTime) || currentTime <= 0) return 0;
  const pct = (currentTime / duration) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function shouldAutoMarkWatched(
  currentTime: number,
  duration: number,
  threshold = AUTO_WATCH_THRESHOLD,
): boolean {
  if (!Number.isFinite(duration) || duration <= 0) return false;
  if (!Number.isFinite(currentTime) || currentTime <= 0) return false;
  return currentTime / duration >= threshold;
}

export function computeResumeTime(savedTime: number, duration: number): number {
  if (!Number.isFinite(savedTime) || savedTime < RESUME_MIN_SECONDS) return 0;
  if (Number.isFinite(duration) && duration > 0 && savedTime / duration >= RESUME_END_FRACTION) {
    return 0;
  }
  return Math.floor(savedTime);
}

export function shouldPersistTimestamp(
  prevSaved: number,
  nextTime: number,
  force = false,
): boolean {
  if (!Number.isFinite(nextTime) || nextTime < 0) return false;
  if (force) return true;
  return Math.abs(nextTime - prevSaved) >= SAVE_INTERVAL_SECONDS;
}

export function buildYouTubeWatchUrl(
  videoId: string,
  listId?: string,
  startSeconds?: number,
): string {
  const params = new URLSearchParams({ v: videoId });
  if (listId) params.set('list', listId);
  if (startSeconds && Number.isFinite(startSeconds) && startSeconds >= RESUME_MIN_SECONDS) {
    params.set('t', `${Math.floor(startSeconds)}s`);
  }
  return `https://www.youtube.com/watch?${params.toString()}`;
}

export function buildYouTubeThumbUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function isYouTubeEmbedError(code: number): boolean {
  return [2, 5, 100, 101, 150, 153].includes(code);
}

export function describeEmbedError(code: number): string {
  switch (code) {
    case 101:
    case 150:
    case 153:
      return 'The video owner has disabled inline embedding for this video.';
    case 100:
      return 'This video is unavailable or set to private on YouTube.';
    case 5:
      return 'The inline video player encountered a playback issue in this browser.';
    case 2:
      return 'The video link appears to have an invalid YouTube identifier.';
    default:
      return 'Inline playback is currently unavailable. You can still watch this lesson directly on YouTube.';
  }
}

export function mergeVideoProgressEntry(
  existing: VideoProgressEntry | undefined,
  update: {
    lessonId: string;
    videoId: string;
    currentTime: number;
    duration?: number;
    now?: number;
  },
): VideoProgressEntry {
  const safeCurrent = Number.isFinite(update.currentTime) && update.currentTime > 0 ? Math.floor(update.currentTime) : 0;
  const duration = Math.max(
    existing?.duration || 0,
    Number.isFinite(update.duration) && (update.duration || 0) > 0 ? Math.floor(update.duration!) : 0,
  );
  const clampedCurrent = duration > 0 ? Math.min(safeCurrent, duration) : safeCurrent;
  const maxWatchedTime = Math.max(existing?.maxWatchedTime || 0, clampedCurrent);
  const autoCompleted =
    Boolean(existing?.autoCompleted) || shouldAutoMarkWatched(maxWatchedTime, duration);
  return {
    lessonId: update.lessonId,
    videoId: update.videoId,
    currentTime: clampedCurrent,
    duration,
    maxWatchedTime,
    updatedAt: update.now ?? Date.now(),
    autoCompleted,
  };
}

export function loadVideoProgressMap(): VideoProgressMap {
  try {
    const raw = localStorage.getItem(VIDEO_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getVideoProgressEntry(
  lessonId: string,
  videoId: string,
): VideoProgressEntry | undefined {
  const map = loadVideoProgressMap();
  return map[videoStorageKey(lessonId, videoId)];
}

export function saveVideoProgressEntry(entry: VideoProgressEntry): void {
  try {
    const map = loadVideoProgressMap();
    map[videoStorageKey(entry.lessonId, entry.videoId)] = entry;
    localStorage.setItem(VIDEO_PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

/**
 * Resolves whether the far-left primary navigation sidebar should render as a
 * slim icon-only rail.
 * - On an active lesson (`view === 'lesson'`): auto-collapses unless manually
 *   expanded for this lesson (`lessonExpanded === true`).
 * - On all other top-level views: restored to expanded unless the user
 *   explicitly pinned it collapsed (`pinnedCollapsed === true`).
 */
export function resolveSidebarCollapsed(
  view: string,
  pinnedCollapsed: boolean,
  lessonExpanded: boolean,
): boolean {
  if (view === 'lesson') {
    return !lessonExpanded;
  }
  return pinnedCollapsed;
}

/**
 * Computes the next sidebar pin/override state when the user clicks the
 * expand/collapse toggle button.
 */
export function toggleSidebarState(
  view: string,
  pinnedCollapsed: boolean,
  lessonExpanded: boolean,
): { pinnedCollapsed: boolean; lessonExpanded: boolean } {
  const currentlyCollapsed = resolveSidebarCollapsed(view, pinnedCollapsed, lessonExpanded);
  if (view === 'lesson') {
    if (currentlyCollapsed) {
      return { pinnedCollapsed: false, lessonExpanded: true };
    }
    return { pinnedCollapsed, lessonExpanded: false };
  }
  return { pinnedCollapsed: !currentlyCollapsed, lessonExpanded: false };
}
