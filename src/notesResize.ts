// Pure horizontal resize math, boundary clamping, and persistence helpers
// for the "My notes" right-hand side panel in My Lessons.

export const NOTES_WIDTH_STORAGE_KEY = 'productlab.notesPanelWidth.v1';

export const DEFAULT_NOTES_WIDTH = 360;
export const MIN_NOTES_WIDTH = 260;
export const MAX_NOTES_WIDTH_CAP = 600;
export const MAX_NOTES_RATIO = 0.5;
export const MIN_CENTER_LESSON_WIDTH = 480;
export const DESKTOP_RESIZE_BREAKPOINT = 900;

export type ResizeBoundary = 'none' | 'min' | 'max';

export interface NotesResizeBounds {
  min: number;
  max: number;
  defaultWidth: number;
}

/**
 * Computes safe min/max pixel bounds for the "My notes" panel based on the
 * available horizontal space shared between the center lesson column and
 * the right-hand notes panel.
 */
export function computeNotesResizeBounds(
  containerWidth: number,
  outlineWidth: number,
): NotesResizeBounds {
  const safeContainer = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 1380;
  const safeOutline = Number.isFinite(outlineWidth) && outlineWidth >= 0 ? outlineWidth : 232;
  const sharedArea = Math.max(0, safeContainer - safeOutline);

  const byRatio = Math.floor(sharedArea * MAX_NOTES_RATIO);
  const byCenterMin = Math.floor(sharedArea - MIN_CENTER_LESSON_WIDTH);
  const rawMax = Math.min(MAX_NOTES_WIDTH_CAP, byRatio, byCenterMin);
  const max = Math.max(MIN_NOTES_WIDTH, rawMax);
  const defaultWidth = Math.min(max, Math.max(MIN_NOTES_WIDTH, DEFAULT_NOTES_WIDTH));

  return {
    min: MIN_NOTES_WIDTH,
    max,
    defaultWidth,
  };
}

/**
 * Clamps a candidate width into safe bounds and reports whether it hit either edge.
 */
export function clampNotesWidth(
  candidate: number,
  bounds: NotesResizeBounds,
): { width: number; boundary: ResizeBoundary } {
  const rounded = Math.round(Number.isFinite(candidate) ? candidate : bounds.defaultWidth);
  if (rounded <= bounds.min) {
    return { width: bounds.min, boundary: 'min' };
  }
  if (rounded >= bounds.max) {
    return { width: bounds.max, boundary: 'max' };
  }
  return { width: rounded, boundary: 'none' };
}

/**
 * Computes the next width during a horizontal drag gesture.
 * Dragging LEFT (negative deltaX) widens "My notes"; dragging RIGHT narrows it.
 */
export function computeDraggedNotesWidth(
  startWidth: number,
  startClientX: number,
  currentClientX: number,
  bounds: NotesResizeBounds,
): { width: number; boundary: ResizeBoundary } {
  const deltaX = currentClientX - startClientX;
  const candidate = startWidth - deltaX;
  return clampNotesWidth(candidate, bounds);
}

/**
 * Computes the next width for keyboard-driven resizing on the separator control.
 * ArrowLeft widens the right panel; ArrowRight narrows it; Home/End jump to min/max.
 */
export function computeKeyboardNotesWidth(
  key: string,
  currentWidth: number,
  shiftKey: boolean,
  bounds: NotesResizeBounds,
): { width: number; boundary: ResizeBoundary; reset?: boolean } | null {
  const step = shiftKey ? 60 : 20;
  if (key === 'ArrowLeft') {
    return clampNotesWidth(currentWidth + step, bounds);
  }
  if (key === 'ArrowRight') {
    return clampNotesWidth(currentWidth - step, bounds);
  }
  if (key === 'Home') {
    return { width: bounds.min, boundary: 'min' };
  }
  if (key === 'End') {
    return { width: bounds.max, boundary: 'max' };
  }
  if (key === 'Enter' || key === '0') {
    return { width: bounds.defaultWidth, boundary: 'none', reset: true };
  }
  return null;
}

/** Returns true when horizontal drag resizing should be active for the given viewport width. */
export function isHorizontalResizeEnabled(viewportWidth: number): boolean {
  return Number.isFinite(viewportWidth) && viewportWidth > DESKTOP_RESIZE_BREAKPOINT;
}

/** Reads the persisted custom "My notes" panel width from localStorage, or null if unset/invalid. */
export function loadSavedNotesWidth(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NOTES_WIDTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < MIN_NOTES_WIDTH || parsed > MAX_NOTES_WIDTH_CAP) {
      return null;
    }
    return Math.round(parsed);
  } catch {
    return null;
  }
}

/** Saves the user's custom "My notes" panel width to localStorage. */
export function saveNotesWidth(width: number): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = Math.round(Math.min(MAX_NOTES_WIDTH_CAP, Math.max(MIN_NOTES_WIDTH, width)));
    window.localStorage.setItem(NOTES_WIDTH_STORAGE_KEY, String(safe));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

/** Clears the custom width preference so the layout returns to its default width. */
export function clearSavedNotesWidth(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(NOTES_WIDTH_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
