import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeDraggedNotesWidth,
  computeKeyboardNotesWidth,
  type NotesResizeBounds,
  type ResizeBoundary,
} from '../notesResize';

interface PanelResizerProps {
  /** Current live pixel width of the right-hand "My notes" panel. */
  width: number;
  /** Safe min, max, and default bounds computed from the current container width. */
  bounds: NotesResizeBounds;
  /** Disabled automatically on tablet/mobile viewports where the layout stacks. */
  disabled?: boolean;
  /** Live drag callback (fires on every pointer move, no storage write yet). */
  onResize: (nextWidth: number, boundary: ResizeBoundary) => void;
  /** Commit callback fired once on drag end or keyboard step to persist width. */
  onResizeCommit: (finalWidth: number) => void;
  /** Double-click or keyboard reset callback returning panel smoothly to default width. */
  onReset: () => void;
  /** Notifies parent when dragging starts/stops (used to disable grid transitions during live drag). */
  onDraggingChange?: (dragging: boolean) => void;
}

export function PanelResizer({
  width,
  bounds,
  disabled = false,
  onResize,
  onResizeCommit,
  onReset,
  onDraggingChange,
}: PanelResizerProps) {
  const [dragging, setDragging] = useState(false);
  const [boundary, setBoundary] = useState<ResizeBoundary>('none');

  // Keep latest values in refs so window drag listeners stay stable at 60fps
  const latestRef = useRef({
    width,
    bounds,
    onResize,
    onResizeCommit,
    onDraggingChange,
  });
  latestRef.current = { width, bounds, onResize, onResizeCommit, onDraggingChange };

  const dragSessionRef = useRef<{
    startX: number;
    startWidth: number;
    lastWidth: number;
    moved: boolean;
  } | null>(null);

  const endDrag = useCallback(() => {
    const session = dragSessionRef.current;
    if (!session) return;
    dragSessionRef.current = null;
    document.body.classList.remove('notes-resizing');
    setDragging(false);
    setBoundary('none');
    latestRef.current.onDraggingChange?.(false);
    if (session.moved) {
      latestRef.current.onResizeCommit(session.lastWidth);
    }
  }, []);

  useEffect(() => {
    if (!dragging) return;

    const handleMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;
      if (Math.abs(e.clientX - session.startX) >= 1) {
        session.moved = true;
      }
      const next = computeDraggedNotesWidth(
        session.startWidth,
        session.startX,
        e.clientX,
        latestRef.current.bounds,
      );
      session.lastWidth = next.width;
      setBoundary(next.boundary);
      latestRef.current.onResize(next.width, next.boundary);
    };

    const handleUp = () => endDrag();

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('blur', handleUp);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('blur', handleUp);
    };
  }, [dragging, endDrag]);

  // Safety cleanup if component unmounts mid-drag (e.g. route navigation)
  useEffect(() => {
    return () => {
      document.body.classList.remove('notes-resizing');
    };
  }, []);

  // Automatically cancel drag if viewport narrows into mobile/tablet mode
  useEffect(() => {
    if (disabled && dragSessionRef.current) {
      endDrag();
    }
  }, [disabled, endDrag]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    dragSessionRef.current = {
      startX: e.clientX,
      startWidth: width,
      lastWidth: width,
      moved: false,
    };
    document.body.classList.add('notes-resizing');
    setDragging(true);
    setBoundary('none');
    onDraggingChange?.(true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    setBoundary('none');
    onReset();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const res = computeKeyboardNotesWidth(e.key, width, e.shiftKey, bounds);
    if (!res) return;
    e.preventDefault();
    if (res.reset) {
      setBoundary('none');
      onReset();
    } else {
      setBoundary(res.boundary);
      onResize(res.width, res.boundary);
      onResizeCommit(res.width);
    }
  };

  if (disabled) return null;

  return (
    <div
      className={`panel-resizer ${dragging ? 'is-dragging' : ''} ${boundary !== 'none' ? `at-${boundary}` : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize My notes panel"
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      title="Drag to resize My notes · Double-click to reset"
      data-testid="notes-resizer"
      data-dragging={dragging ? 'true' : 'false'}
      data-boundary={boundary}
      onPointerDown={handlePointerDown}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
    >
      <span className="panel-resizer-line" aria-hidden="true" />
      <span className="panel-resizer-grip" aria-hidden="true" />
    </div>
  );
}
