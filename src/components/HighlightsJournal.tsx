import { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Highlighter, Search, Trash2 } from 'lucide-react';
import { get } from '../store';
import { useApp } from '../lib';
import { locate, resumeTarget, timeAgo } from '../model';
import { allHighlights, removeLessonHighlight, restoreHighlight, type Highlight } from '../highlights';

export function HighlightsJournal({ tabs }: { tabs: React.ReactNode }) {
  const app = useApp();
  const [query, setQuery] = useState('');
  const [lessonFilter, setLessonFilter] = useState('all');

  const highlights = allHighlights();

  const lessonOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of highlights) {
      const liveTitle = get('lessons', h.lessonId)?.title || h.lessonTitle || 'Untitled lesson';
      if (!map.has(h.lessonId)) map.set(h.lessonId, liveTitle);
    }
    return Array.from(map.entries());
  }, [highlights]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return highlights.filter((h) => {
      if (lessonFilter !== 'all' && h.lessonId !== lessonFilter) return false;
      if (!terms.length) return true;
      const liveTitle = get('lessons', h.lessonId)?.title || h.lessonTitle || '';
      const haystack = `${h.text} ${liveTitle} ${h.stageTitle || ''} ${h.moduleTitle || ''}`.toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }, [highlights, query, lessonFilter]);

  const openLesson = (h: Highlight) => {
    if (!get('lessons', h.lessonId)) {
      app.toast('That source lesson is no longer in your curriculum.');
      return;
    }
    app.go({
      view: 'lesson',
      lessonId: h.lessonId,
      highlightId: h.id,
      jumpNonce: Date.now(),
    });
  };

  const removeItem = (h: Highlight) => {
    const removed = removeLessonHighlight(h.id);
    if (removed) {
      app.toast('Highlight removed', {
        label: 'Undo',
        run: () => restoreHighlight(removed),
      });
    }
  };

  const resume = resumeTarget();

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow">Learning Journal</p>
          <h1 className="serif">Saved highlights</h1>
          <p className="muted measure">
            Important passages you marked in yellow while studying. Every highlight links back to its exact place in My Lessons.
          </p>
        </div>
        <div className="head-actions">{tabs}</div>
      </header>

      {highlights.length === 0 ? (
        <section className="card hl-empty" aria-label="No saved highlights">
          <div className="hl-empty-preview" aria-hidden="true">
            <p className="hl-empty-sample">
              The shift to make is from output to{' '}
              <span className="hl-empty-anchor">
                <span className="hl-empty-toolbar">
                  <Highlighter size={13} className="hl-icon" />
                  <span>Highlight</span>
                  <span className="hl-switch on"><span className="hl-knob" /></span>
                </span>
                <mark className="hl-mark">outcome — what changed because of it</mark>
              </span>.
            </p>
          </div>
          <div className="hl-empty-copy">
            <h2 className="serif h2">No highlights captured yet</h2>
            <p className="muted measure">
              Select any line while reading a lesson and turn on the yellow Highlight toggle. Key takeaways will appear here automatically for quick review.
            </p>
            <button
              type="button"
              className="btn primary"
              onClick={() =>
                resume
                  ? app.go({ view: 'lesson', lessonId: resume.lesson.id })
                  : app.go({ view: 'lesson' })
              }
            >
              <BookOpen size={15} /> Go to My Lessons
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="hl-controls">
            <label className="search-field hl-search">
              <Search size={14} aria-hidden="true" />
              <input
                id="highlights-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search highlights or lesson titles"
                aria-label="Search highlights"
              />
            </label>
            {lessonOptions.length > 1 && (
              <select
                id="highlights-lesson-filter"
                className="input select hl-filter"
                aria-label="Filter by lesson"
                value={lessonFilter}
                onChange={(e) => setLessonFilter(e.target.value)}
              >
                <option value="all">All lessons ({lessonOptions.length})</option>
                {lessonOptions.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            )}
            <p className="hl-count muted small num">
              {filtered.length} highlight{filtered.length === 1 ? '' : 's'}
              <span aria-hidden="true"> · </span>
              {lessonOptions.length} lesson{lessonOptions.length === 1 ? '' : 's'}
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="card empty">
              <p>Nothing matches your current filter.</p>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setQuery('');
                  setLessonFilter('all');
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <ol className="hl-list" aria-label="Saved highlights list">
              {filtered.map((h) => {
                const loc = locate(h.lessonId);
                const lessonTitle = loc?.lesson.title || h.lessonTitle || 'Untitled lesson';
                const contextMeta = [
                  loc ? `Stage ${loc.stage.order} · ${loc.stage.title}` : h.stageTitle,
                  loc?.module.title || h.moduleTitle,
                  timeAgo(h.createdAt || Date.now()),
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <li key={h.id}>
                    <article className="card hl-card" data-testid="highlight-card">
                      <div className="hl-card-head">
                        <span className="hl-card-meta muted small">{contextMeta}</span>
                        <button
                          type="button"
                          className="icon-btn hl-remove-btn"
                          aria-label={`Remove highlight from ${lessonTitle}`}
                          title="Remove highlight"
                          onClick={() => removeItem(h)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <blockquote className="hl-passage">
                        <mark className="hl-quote-mark">{h.text}</mark>
                      </blockquote>

                      <div className="hl-card-foot">
                        <button
                          type="button"
                          className="hl-source-link"
                          onClick={() => openLesson(h)}
                          aria-label={`Open ${lessonTitle} at this highlight`}
                        >
                          <BookOpen size={14} aria-hidden="true" />
                          <span className="hl-source-title">{lessonTitle}</span>
                          <span className="hl-source-cta">
                            Open in lesson <ArrowUpRight size={13} aria-hidden="true" />
                          </span>
                        </button>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
