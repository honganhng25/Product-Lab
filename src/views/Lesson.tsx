import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, CheckCircle2, Clock, ExternalLink, Map as MapIcon, Pencil, Quote, Layers, Circle } from 'lucide-react';
import { addCard } from '../srs';
import { all, get, patch, put, Doc } from '../store';
import { Bar, useApp, useDebounced, Modal } from '../lib';
import { HighlightableLesson } from '../components/HighlightableLesson';
import { FirstGuess, CheckBack, itemsFor } from './Recall';
import { RichTextEditor, type RichTextEditorHandle } from '../components/RichTextEditor';
import { LessonVideoSection } from '../components/LessonVideoPlayer';
import { PanelResizer } from '../components/PanelResizer';
import { CompletionConfetti, type ConfettiBurst } from '../components/CompletionConfetti';
import { quoteToHtml, toEditorHtml, type SaveStatus } from '../richText';
import type { VideoProgressEntry } from '../videoProgress';
import {
  resolveNextLessonAction,
  shouldTriggerCelebration,
} from '../lessonCompletion';
import {
  clampNotesWidth,
  clearSavedNotesWidth,
  computeNotesResizeBounds,
  isHorizontalResizeEnabled,
  loadSavedNotesWidth,
  saveNotesWidth,
} from '../notesResize';
import {
  addSeconds, createNote, currentCourse, flatLessons, fmtMin, isDone, lessonsOf, locate, modulesOf, noteByTitle, pct,
  resumeTarget, setComplete, setSetting, stageLessons, stagesOf, wordCount,
} from '../model';

export function Lesson() {
  const app = useApp();
  // Lock the resolved lesson id so marking the current lesson complete never triggers
  // an unintended auto-redirect via resumeTarget() when route.lessonId is omitted.
  const [pinnedLessonId, setPinnedLessonId] = useState<string | undefined>(
    () => app.route.lessonId || resumeTarget()?.lesson.id,
  );
  useEffect(() => {
    if (app.route.lessonId) {
      setPinnedLessonId(app.route.lessonId);
    } else if (!pinnedLessonId || !locate(pinnedLessonId)) {
      setPinnedLessonId(resumeTarget()?.lesson.id);
    }
  }, [app.route.lessonId, pinnedLessonId]);

  const activeId = app.route.lessonId || pinnedLessonId;
  const target = activeId ? locate(activeId) : resumeTarget();
  if (!target) {
    return (
      <div className="page"><div className="card empty">
        <p>There is no lesson to open yet.</p>
        <button className="btn primary" onClick={() => app.go({ view: 'curriculum' })}>Open My Curriculum</button>
      </div></div>
    );
  }
  return <LessonView key={target.lesson.id} lessonId={target.lesson.id} />;
}

function LessonView({ lessonId }: { lessonId: string }) {
  const app = useApp();
  const { lesson, module, stage } = locate(lessonId)!;
  const course = currentCourse()!;
  const flat = flatLessons(stage.courseId);
  const idx = flat.findIndex((f) => f.lesson.id === lessonId);
  const prev = flat[idx - 1];
  const nextAction = useMemo(() => resolveNextLessonAction(flat as any, lessonId), [flat, lessonId]);
  const prog = get('progress', lessonId) || { id: lessonId };
  const done = !!prog.completedAt;
  const [editing, setEditing] = useState(false);
  const [outlineStage, setOutlineStage] = useState(stage.id);
  const paneRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLElement>(null);
  const completeBtnRef = useRef<HTMLButtonElement>(null);
  const [readPct, setReadPct] = useState(0);
  const [confettiBurst, setConfettiBurst] = useState<ConfettiBurst | null>(null);
  const [justCompleted, setJustCompleted] = useState(false);
  const celebrateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Resizable "My notes" panel state (persisted in localStorage, disabled on <= 900px)
  const [customNotesWidth, setCustomNotesWidth] = useState<number | null>(() => loadSavedNotesWidth());
  const [notesDragging, setNotesDragging] = useState(false);
  const [notesResetting, setNotesResetting] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [layoutMetrics, setLayoutMetrics] = useState(() => ({
    containerWidth: typeof window !== 'undefined' ? Math.max(900, window.innerWidth - 60) : 1380,
    outlineWidth: 232,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1440,
  }));

  useEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      const outline = outlineRef.current;
      setLayoutMetrics({
        containerWidth: wrap ? wrap.clientWidth : Math.max(900, window.innerWidth - 60),
        outlineWidth: outline ? outline.getBoundingClientRect().width : 232,
        viewportWidth: window.innerWidth,
      });
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      if (wrapRef.current) ro.observe(wrapRef.current);
      if (outlineRef.current) ro.observe(outlineRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const resizeEnabled = isHorizontalResizeEnabled(layoutMetrics.viewportWidth);
  const resizeBounds = useMemo(
    () => computeNotesResizeBounds(layoutMetrics.containerWidth, layoutMetrics.outlineWidth),
    [layoutMetrics.containerWidth, layoutMetrics.outlineWidth],
  );
  const effectiveNotesWidth = useMemo(() => {
    if (customNotesWidth === null) return resizeBounds.defaultWidth;
    return clampNotesWidth(customNotesWidth, resizeBounds).width;
  }, [customNotesWidth, resizeBounds]);

  const handleNotesResize = useCallback((nextWidth: number) => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
      setNotesResetting(false);
    }
    setCustomNotesWidth(nextWidth);
  }, []);

  const handleNotesResizeCommit = useCallback((finalWidth: number) => {
    saveNotesWidth(finalWidth);
  }, []);

  const handleNotesReset = useCallback(() => {
    clearSavedNotesWidth();
    setNotesResetting(true);
    setCustomNotesWidth(null);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setNotesResetting(false);
      resetTimerRef.current = null;
    }, 220);
  }, []);

  // Remember this lesson as the place to resume.
  useEffect(() => {
    setSetting({ lastLessonId: lessonId, courseId: stage.courseId });
    patch('progress', lessonId, { lastOpenedAt: Date.now() });
  }, [lessonId]);

  // Count only active study time: tab visible and input within the last minute.
  useEffect(() => {
    let last = Date.now(), acc = 0;
    const mark = () => { last = Date.now(); };
    const evs = ['pointermove', 'keydown', 'scroll', 'pointerdown', 'wheel'];
    evs.forEach((e) => window.addEventListener(e, mark, { capture: true, passive: true }));
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - last < 60000) acc++;
      if (acc >= 30) { addSeconds(lessonId, acc); acc = 0; }
    }, 1000);
    return () => { clearInterval(iv); evs.forEach((e) => window.removeEventListener(e, mark, { capture: true } as any)); addSeconds(lessonId, acc); };
  }, [lessonId]);

  // Save and restore the reading position, with guaranteed instant scroll-to-top on lesson transition.
  const scroller = () => {
    const pane = paneRef.current, wrap = wrapRef.current;
    return pane && pane.scrollHeight > pane.clientHeight + 4 ? pane : wrap;
  };
  const resetLessonScrollTop = useCallback(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
    if (wrapRef.current) wrapRef.current.scrollTop = 0;
    const content = wrapRef.current?.closest('.content');
    if (content) content.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    setReadPct(0);
  }, []);

  const [savePos] = useDebounced((frac: number) => patch('progress', lessonId, { scroll: frac }), 900);
  useLayoutEffect(() => {
    if (app.route.highlightId) return;
    if (app.route.scrollToTop) {
      resetLessonScrollTop();
      const raf = requestAnimationFrame(resetLessonScrollTop);
      return () => cancelAnimationFrame(raf);
    }
    const p = get('progress', lessonId);
    const frac = p?.completedAt ? 0 : p?.scroll || 0; // a finished lesson reopens at the top
    if (!frac) {
      resetLessonScrollTop();
      return;
    }
    const raf = requestAnimationFrame(() => {
      const el = scroller();
      if (el) el.scrollTop = frac * (el.scrollHeight - el.clientHeight);
    });
    return () => cancelAnimationFrame(raf);
  }, [lessonId, editing, app.route.scrollToTop, app.route.jumpNonce, resetLessonScrollTop]);

  // Keep the active lesson visible in the left outline when advancing across modules/stages.
  useEffect(() => {
    const activeItem = outlineRef.current?.querySelector<HTMLElement>('.outline-item.active');
    activeItem?.scrollIntoView({ block: 'nearest' });
  }, [lessonId]);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
    };
  }, []);

  const handleToggleComplete = useCallback(
    (nextDone: boolean) => {
      const wasDone = done;
      const reducedMotion =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

      setComplete(lessonId, nextDone);

      if (nextDone) {
        setJustCompleted(true);
        if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
        celebrateTimerRef.current = setTimeout(() => {
          setJustCompleted(false);
          celebrateTimerRef.current = null;
        }, 520);

        if (shouldTriggerCelebration(wasDone, true, reducedMotion)) {
          const rect = completeBtnRef.current?.getBoundingClientRect();
          const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
          const y = rect ? rect.top + 6 : window.innerHeight * 0.78;
          setConfettiBurst({ id: Date.now(), x, y });
        }
        app.toast('Lesson completed');
      } else {
        setJustCompleted(false);
        setConfettiBurst(null);
      }
    },
    [done, lessonId, app],
  );

  const clearConfetti = useCallback(() => setConfettiBurst(null), []);

  const goToLessonTop = useCallback(
    (targetLessonId: string) => {
      app.go({
        view: 'lesson',
        lessonId: targetLessonId,
        scrollToTop: true,
        jumpNonce: Date.now(),
      });
    },
    [app],
  );
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el !== scroller() || editing) return;
    const max = el.scrollHeight - el.clientHeight;
    const frac = max > 0 ? Math.min(1, el.scrollTop / max) : 0;
    setReadPct(Math.round(frac * 100));
    if (frac >= 0.9 && !get('progress', lessonId)?.readEnd) patch('progress', lessonId, { readEnd: true });
    savePos(Number(frac.toFixed(3)));
  };

  const openWiki = (title: string) => {
    const n = noteByTitle(title) || createNote({ title });
    app.go({ view: 'notes', noteId: n.id });
  };
  const stages = stagesOf(stage.courseId);

  return (
    <div
      className={`lesson ${notesDragging ? 'is-resizing-notes' : ''} ${notesResetting ? 'notes-resetting' : ''}`}
      ref={wrapRef}
      onScroll={onScroll}
      style={resizeEnabled ? ({ '--notes-width': `${effectiveNotesWidth}px` } as React.CSSProperties) : undefined}
      data-notes-width={effectiveNotesWidth}
    >
      <aside className="outline" ref={outlineRef} aria-label="Course outline">
        <button className="link back" onClick={() => app.go({ view: 'curriculum' })}><ArrowLeft size={14} /> {course.title}</button>
        <select className="input select" id="outline-stage" aria-label="Stage" value={outlineStage} onChange={(e) => setOutlineStage(e.target.value)}>
          {stages.map((s, i) => <option key={s.id} value={s.id}>{String(i).padStart(2, '0')} · {s.title}</option>)}
        </select>
        <div className="outline-progress"><Bar value={pct(stageLessons(outlineStage))} label="Stage progress" /><span className="small muted num">{pct(stageLessons(outlineStage))}%</span></div>
        {modulesOf(outlineStage).map((m) => (
          <div key={m.id} className="outline-module">
            <div className="outline-title">{m.title}</div>
            {lessonsOf(m.id).map((l) => (
              <button key={l.id} className={`outline-item ${l.id === lessonId ? 'active' : ''}`} aria-current={l.id === lessonId ? 'true' : undefined} onClick={() => goToLessonTop(l.id)}>
                <span className={`dot ${isDone(l.id) ? 'done' : get('progress', l.id)?.lastOpenedAt ? 'started' : ''}`}>{isDone(l.id) && <Check size={10} />}</span>
                <span>{l.title}</span>
              </button>
            ))}
          </div>
        ))}
      </aside>

      <div className="lesson-pane" ref={paneRef} onScroll={onScroll}>
        <article className="lesson-body">
          <p className="eyebrow">Stage {stage.order} · {stage.title} · {module.title}</p>
          <div className="lesson-titlebar">
            <h1 className="serif">{lesson.title}</h1>
            <div className="row-tools">
              <button className={`icon-btn ${prog.bookmarked ? 'on' : ''}`} aria-label={prog.bookmarked ? 'Remove bookmark' : 'Bookmark lesson'} aria-pressed={!!prog.bookmarked} onClick={() => patch('progress', lessonId, { bookmarked: !prog.bookmarked })}><Bookmark size={17} /></button>
              <button className="btn sm" onClick={() => setEditing(!editing)}>{editing ? <><Check size={14} /> Done</> : <><Pencil size={14} /> Edit</>}</button>
            </div>
          </div>
          <p className="lesson-meta muted small">
            <span><Clock size={13} /> {lesson.estMin} min planned</span>
            <span>{fmtMin(prog.seconds || 0)} studied</span>
            {done && <span className="ok"><CheckCircle2 size={13} /> Completed {new Date(prog.completedAt).toLocaleDateString()}</span>}
            {!editing && lesson.content && !done && <span className="num">{readPct}% read</span>}
          </p>

          {!editing && lesson.content && <StudyPath lesson={lesson} prog={prog} done={done} />}
          {!editing && lesson.content && <FirstGuess lesson={lesson} />}
          {!editing && (lesson.videos || []).length > 0 && (
            <LessonVideoSection
              lessonId={lessonId}
              videos={lesson.videos as any[]}
              watchedIds={prog.watched || []}
              videoTimes={prog.videoTimes}
              onToggleWatched={(vid) => {
                const cur = get('progress', lessonId)?.watched || [];
                const seen = cur.includes(vid);
                patch('progress', lessonId, {
                  watched: seen ? cur.filter((x: string) => x !== vid) : [...cur, vid],
                });
              }}
              onAutoWatched={(vid) => {
                const cur = get('progress', lessonId)?.watched || [];
                if (!cur.includes(vid)) {
                  patch('progress', lessonId, { watched: [...cur, vid] });
                  app.toast('Video marked as watched (90%+ completed)');
                }
              }}
              onSaveProgress={(vid, entry: VideoProgressEntry) => {
                const cur: any = get('progress', lessonId) || {};
                patch('progress', lessonId, {
                  videoTimes: { ...(cur.videoTimes || {}), [vid]: entry },
                });
              }}
            />
          )}
          {editing ? (
            <LessonEditor lesson={lesson} />
          ) : lesson.content ? (
            <>
              <HighlightableLesson
                lesson={lesson}
                stageTitle={`Stage ${stage.order} · ${stage.title}`}
                moduleTitle={module.title}
                onWiki={openWiki}
                paneRef={paneRef}
                jumpHighlightId={app.route.highlightId}
                jumpNonce={app.route.jumpNonce}
              />
              <CheckBack lesson={lesson} />
              {((lesson.sources || []).length > 0 || (lesson.related || []).length > 0) && (
                <section className="refs" aria-label="Sources">
                  {(lesson.sources || []).length > 0 && <><h2 className="panel-title">Sources for this lesson</h2>
                    <ol>{(lesson.sources as any[]).map((r) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ol></>}
                  {(lesson.related || []).length > 0 && <><h2 className="panel-title">Related course</h2>
                    <ul>{(lesson.related as any[]).map((r) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ul></>}
                </section>
              )}
            </>
          ) : (
            <div className="card empty outline-empty">
              <h3>This lesson is an outline</h3>
              {lesson.summary && <p>{lesson.summary}</p>}
              <p className="muted measure">Its content hasn’t been written yet. Paste material from your mentor sessions or a course, or write your own, in Markdown. You can still take notes alongside it and mark it complete once you can explain the topic.</p>
              <button className="btn primary" onClick={() => setEditing(true)}><Pencil size={15} /> Write this lesson</button>
            </div>
          )}

          {!editing && (
            <footer className="lesson-foot">
              <button
                type="button"
                className="btn"
                disabled={!prev}
                onClick={() => prev && goToLessonTop(prev.lesson.id)}
              >
                <ArrowLeft size={15} aria-hidden="true" /> Previous
              </button>

              <div className="lesson-foot-actions">
                {!done ? (
                  <button
                    ref={completeBtnRef}
                    type="button"
                    className="btn primary completion-btn"
                    data-testid="mark-complete-btn"
                    data-state="incomplete"
                    onClick={() => handleToggleComplete(true)}
                  >
                    <Check size={15} aria-hidden="true" />
                    <span>Mark as complete</span>
                  </button>
                ) : (
                  <div className="lesson-complete-pair" data-testid="lesson-complete-pair">
                    <button
                      ref={completeBtnRef}
                      type="button"
                      className={`btn completion-btn is-completed ${justCompleted ? 'is-celebrating' : ''}`}
                      data-testid="mark-complete-btn"
                      data-state="completed"
                      aria-pressed="true"
                      title="Completed — click to mark as not completed"
                      onClick={() => handleToggleComplete(false)}
                    >
                      <CheckCircle2 size={15} className="completion-check-icon" aria-hidden="true" />
                      <span>Completed</span>
                    </button>

                    {nextAction.kind === 'next-lesson' ? (
                      <button
                        type="button"
                        className={`btn primary next-lesson-btn ${justCompleted ? 'reveal-in' : ''}`}
                        data-testid="next-lesson-btn"
                        title={`Up next: ${nextAction.title}`}
                        onClick={() => goToLessonTop(nextAction.lessonId)}
                      >
                        <span>Next Lesson</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`btn primary next-lesson-btn ${justCompleted ? 'reveal-in' : ''}`}
                        data-testid="back-to-curriculum-btn"
                        onClick={() => app.go({ view: 'curriculum' })}
                      >
                        <MapIcon size={15} aria-hidden="true" />
                        <span>Back to Curriculum</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </footer>
          )}
        </article>
      </div>

      <PanelResizer
        width={effectiveNotesWidth}
        bounds={resizeBounds}
        disabled={!resizeEnabled}
        onResize={handleNotesResize}
        onResizeCommit={handleNotesResizeCommit}
        onReset={handleNotesReset}
        onDraggingChange={setNotesDragging}
      />

      <LessonNotes lesson={lesson} paneRef={paneRef} />
      <CompletionConfetti burst={confettiBurst} onDone={clearConfetti} />
    </div>
  );
}

// The steps for studying a lesson, ticked from recorded activity only.
function StudyPath({ lesson, prog, done }: { lesson: Doc; prog: Doc; done: boolean }) {
  const app = useApp();
  const vids = (lesson.videos || []).length;
  const seen = (prog.watched || []).filter((id: string) => (lesson.videos || []).some((v: any) => v.id === id)).length;
  const words = all('notes').filter((n) => n.lessonId === lesson.id).reduce((a, n) => a + wordCount(n.body || ''), 0);
  const cards = all('cards').filter((c) => c.lessonId === lesson.id).length;
  const qs = itemsFor(lesson);
  const answered = qs.filter((i) => i.after).length;
  const to = (sel: string, focus?: boolean) => {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (focus) setTimeout(() => el.focus({ preventScroll: true }), 350);
  };
  const heading = (text: string) => {
    const h = [...document.querySelectorAll<HTMLElement>('.lesson-body .prose h2')].find((x) => x.textContent?.trim().toLowerCase() === text);
    h?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  const steps = [
    ...(vids ? [{ k: 'watch', label: 'Watch', hint: `${seen} of ${vids} ticked`, ok: seen >= vids, run: () => to('.watch') }] : []),
    { k: 'read', label: 'Read', hint: prog.readEnd || done ? 'Reached the end' : 'To the end, actively', ok: !!prog.readEnd || done, run: () => to('.lesson-body .prose') },
    { k: 'notes', label: 'Write notes', hint: words ? `${words} words` : 'In your own words', ok: words >= 20, run: () => to('#lesson-note', true) },
    { k: 'cards', label: 'Make flashcards', hint: cards ? `${cards} made` : 'Two or three', ok: cards >= 1, run: () => to('#make-card', true) },
    { k: 'check', label: 'Practise and check', hint: qs.length && answered ? `${answered} of ${qs.length} answered` : 'Answer from memory', ok: done || (qs.length > 0 && answered >= qs.length), run: () => (qs.length ? to('#check-back') : heading('practice')) },
    { k: 'done', label: 'Mark complete', hint: done ? 'Completed' : 'When you can explain it', ok: done, run: () => to('.lesson-foot') },
  ];
  const next = steps.find((s) => !s.ok);
  return (
    <nav className="study-path" aria-label="Study path for this lesson">
      <div className="row between">
        <h2 className="panel-title">Study path</h2>
        <button className="link small" onClick={() => app.go({ view: 'guide' })}>How to study a lesson</button>
      </div>
      <ol>
        {steps.map((s) => (
          <li key={s.k}>
            <button className={`path-step ${s.ok ? 'ok' : ''} ${next === s ? 'next' : ''}`} onClick={s.run} aria-label={`${s.label}: ${s.ok ? 'done' : 'not done yet'}. ${s.hint}`}>
              {s.ok ? <CheckCircle2 size={15} /> : <Circle size={15} />}
              <span><b>{s.label}</b><small>{s.hint}</small></span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function LessonEditor({ lesson }: { lesson: Doc }) {
  const [f, setF] = useState({ title: lesson.title, summary: lesson.summary || '', estMin: lesson.estMin, content: lesson.content || '' });
  const [save] = useDebounced((next: typeof f) => put('lessons', { ...get('lessons', lesson.id)!, ...next, edited: true, title: next.title.trim() || lesson.title, estMin: Number(next.estMin) || 0 }), 600);
  const set = (fields: Partial<typeof f>) => { const next = { ...f, ...fields }; setF(next); save(next); };
  return (
    <div className="form">
      <label>Title<input id="lesson-title" className="input" value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label>Summary<input id="lesson-summary" className="input" value={f.summary} onChange={(e) => set({ summary: e.target.value })} /></label>
      <label>Planned minutes<input id="lesson-est" className="input" type="number" min={5} step={5} value={f.estMin} onChange={(e) => set({ estMin: e.target.value as any })} /></label>
      <label>Content (Markdown; link a note with [[Note title]])
        <textarea id="lesson-content" className="input mono tall" value={f.content} onChange={(e) => set({ content: e.target.value })} placeholder={'## Learning objectives\n\n- …\n\n## The concept\n\n…'} />
      </label>
      <p className="muted small">Saved automatically as you type.</p>
    </div>
  );
}

function LessonNotes({ lesson, paneRef }: { lesson: Doc; paneRef: React.RefObject<HTMLDivElement> }) {
  const app = useApp();
  const existing = all('notes').find((n) => n.lessonId === lesson.id && n.category === 'Lecture Notes');
  const [text, setText] = useState(existing?.body || '');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(existing ? 'saved' : 'idle');
  const idRef = useRef<string | null>(existing?.id || null);
  const noteEditorRef = useRef<RichTextEditorHandle>(null);
  const initialHtml = useMemo(() => toEditorHtml(existing?.richHtml, existing?.body), [lesson.id]);

  const [save] = useDebounced((richHtml: string, body: string) => {
    if (!idRef.current) {
      if (!body.trim()) {
        setSaveStatus('idle');
        return;
      }
      idRef.current = createNote({ title: `Notes: ${lesson.title}`, body, richHtml, category: 'Lecture Notes', lessonId: lesson.id }).id;
    } else {
      const n = get('notes', idRef.current);
      if (n && (n.body !== body || n.richHtml !== richHtml)) {
        put('notes', { ...n, body, richHtml, updatedAt: Date.now() });
      }
    }
    setSaveStatus('saved');
  }, 600);

  const handleChange = (nextHtml: string, nextBody: string) => {
    setText(nextBody);
    setSaveStatus('saving');
    save(nextHtml, nextBody);
  };

  const openWiki = (title: string) => {
    const n = noteByTitle(title) || createNote({ title });
    app.go({ view: 'notes', noteId: n.id });
  };

  const quote = () => {
    const sel = window.getSelection();
    const s = sel && paneRef.current?.contains(sel.anchorNode) ? sel.toString().trim() : '';
    if (!s) { app.toast('Select some text in the lesson first.'); return; }
    noteEditorRef.current?.appendHtml(quoteToHtml(s));
  };

  const [card, setCard] = useState<{ front: string; back: string; backHtml: string } | null>(null);
  const makeCard = () => {
    const sel = window.getSelection();
    const s = sel && paneRef.current?.contains(sel.anchorNode) ? sel.toString().trim() : '';
    setCard({ front: '', back: s, backHtml: toEditorHtml(undefined, s) });
  };
  const cardCount = all('cards').filter((c) => c.lessonId === lesson.id).length;
  const others = all('notes').filter((n) => n.lessonId === lesson.id && n.id !== idRef.current);
  return (
    <aside className="lesson-notes" aria-label="Lesson notes">
      <div className="row between">
        <h2 className="panel-title">My notes</h2>
        <span className="muted small num">{wordCount(text)} words</span>
      </div>
      <RichTextEditor
        ref={noteEditorRef}
        id="lesson-note"
        variant="compact"
        toolbarDock="top"
        ariaLabel="Lesson notes"
        className="lesson-notes-rte"
        initialHtml={initialHtml}
        saveStatus={saveStatus}
        onChange={handleChange}
        onWiki={openWiki}
        placeholder="What is the idea in your own words? Use shortcuts or focus to format, and [[Note title]] to link ideas."
      />
      <div className="row wrap">
        <button className="btn sm" onClick={quote}><Quote size={14} /> Quote selection</button>
        <button className="btn sm" id="make-card" onClick={makeCard}><Layers size={14} /> Make flashcard</button>
        {idRef.current && <button className="btn sm" onClick={() => app.go({ view: 'notes', noteId: idRef.current! })}><ExternalLink size={14} /> Open in Notes</button>}
      </div>
      <p className="muted small">Saved automatically as a Lecture Note linked to this lesson.{cardCount > 0 && <> <button className="link" onClick={() => app.go({ view: 'revision', tab: 'cards' })}>{cardCount} flashcard{cardCount === 1 ? '' : 's'} from this lesson</button></>}</p>
      {card && (
        <Modal title="New flashcard from this lesson" onClose={() => setCard(null)}>
          <div className="field"><label htmlFor="fc-front">Question (front)</label><textarea id="fc-front" className="input" rows={2} autoFocus value={card.front} onChange={(e) => setCard({ ...card, front: e.target.value })} placeholder="Ask something you should be able to answer from memory." /></div>
          <div className="field">
            <label htmlFor="fc-back">Answer (back)</label>
            <RichTextEditor
              id="fc-back"
              variant="compact"
              toolbarDock="bottom"
              ariaLabel="Flashcard answer"
              minHeight="104px"
              initialHtml={card.backHtml}
              onChange={(html, plain) => setCard((c) => (c ? { ...c, back: plain, backHtml: html } : c))}
              placeholder="Select text in the lesson first to prefill this, then put it in your own words."
            />
          </div>
          <div className="modal-actions"><button className="btn" onClick={() => setCard(null)}>Cancel</button>
            <button className="btn primary" disabled={!card.front.trim() || !card.back.trim()} onClick={() => { addCard({ front: card.front.trim(), back: card.back.trim(), backHtml: card.backHtml, lessonId: lesson.id, tags: [] }); setCard(null); app.toast('Flashcard added. It is due for its first review now.'); }}>Add flashcard</button></div>
        </Modal>
      )}
      {others.length > 0 && (
        <div>
          <h3 className="panel-sub">Other notes on this lesson</h3>
          <ul className="list">{others.map((n) => <li key={n.id}><button className="link" onClick={() => app.go({ view: 'notes', noteId: n.id })}>{n.title}</button></li>)}</ul>
        </div>
      )}
    </aside>
  );
}
