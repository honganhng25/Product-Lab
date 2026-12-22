import { useState } from 'react';
import { ArrowDown, ArrowUp, Bookmark, Check, ChevronDown, ChevronRight, Clock, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { get, patch, put, Doc } from '../store';
import { Bar, InlineEdit, Modal, useApp } from '../lib';
import {
  addCourse, addLesson, addModule, addStage, courses, currentCourse, deleteCourse, deleteLesson, deleteModule, deleteStage,
  dropLesson, flatLessons, isDone, lessonsOf, modulesOf, move, pct, resumeTarget, setSetting, stageLessons, stagesOf,
} from '../model';
import { RichTextEditor } from '../components/RichTextEditor';
import { RichContent } from '../components/RichContent';
import { toEditorHtml } from '../richText';

export function Curriculum() {
  const app = useApp();
  const course = currentCourse();
  const [editing, setEditing] = useState(false);
  const resume = resumeTarget();
  const [open, setOpen] = useState<Set<string>>(() => new Set(resume ? [resume.stage.id] : []));
  const [stageForm, setStageForm] = useState<Doc | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  if (!course) {
    return (
      <div className="page">
        <header className="page-head"><div><h1 className="serif">My Curriculum</h1></div></header>
        <div className="card empty">
          <p>No course yet. Create one and add stages, modules and lessons.</p>
          <button className="btn primary" onClick={() => { addCourse('New course'); setEditing(true); }}><Plus size={15} /> New course</button>
        </div>
      </div>
    );
  }

  const stages = stagesOf(course.id);
  const flat = flatLessons(course.id);
  const total = pct(flat.map((f) => f.lesson));
  const weeks = stages.reduce((a, s) => a + (Number(s.weeks) || 0), 0);
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const onDrop = (moduleId: string, beforeId: string | null) => (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    const id = drag || e.dataTransfer.getData('text/plain');
    if (id && id !== beforeId) dropLesson(id, moduleId, beforeId);
    setDrag(null); setOver(null);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Curriculum</p>
          {editing
            ? <InlineEdit className="h1 serif" label="Course title" value={course.title} onCommit={(v) => put('courses', { ...course, title: v })} />
            : <h1 className="serif">{course.title}</h1>}
          {editing
            ? <InlineEdit label="Course description" value={course.description || 'Add a description'} onCommit={(v) => put('courses', { ...course, description: v })} />
            : <p className="muted">{course.description}</p>}
        </div>
        <div className="head-actions">
          {courses().length > 1 && (
            <select className="input select" id="course-select" aria-label="Course" value={course.id} onChange={(e) => setSetting({ courseId: e.target.value })}>
              {courses().map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          )}
          <button className={`btn ${editing ? 'primary' : ''}`} onClick={() => setEditing(!editing)}>
            {editing ? <><Check size={15} /> Done editing</> : <><Pencil size={15} /> Edit curriculum</>}
          </button>
        </div>
      </header>

      <section className="card overview">
        <div className="grow">
          <div className="row between small muted"><span>{flat.filter((f) => isDone(f.lesson.id)).length} of {flat.length} lessons completed</span><span className="num">{total}%</span></div>
          <Bar value={total} label="Course progress" />
        </div>
        <dl className="stats inline">
          <div><dt>Stages</dt><dd className="num">{stages.length}</dd></div>
          <div><dt>Planned length</dt><dd className="num">{weeks} wk</dd></div>
        </dl>
      </section>

      {editing && (
        <div className="edit-hint">
          Editing: rename anything by clicking its text, drag lessons by the handle to reorder or move them between modules, and use the arrows for stages and modules.
          <span className="grow" />
          <button className="btn sm" onClick={() => { const c = addCourse('New course'); app.toast(`Created “${c.title}”`); }}><Plus size={14} /> New course</button>
          <button className="btn sm danger-text" onClick={() => app.confirm({ title: `Delete “${course.title}”?`, body: 'Its stages, modules, lessons and their progress are deleted. Notes are kept.', action: 'Delete course', danger: true, onYes: () => { deleteCourse(course.id); setEditing(false); } })}><Trash2 size={14} /> Delete course</button>
        </div>
      )}

      <ol className="stages">
        {stages.map((stage, si) => {
          const lessons = stageLessons(stage.id);
          const p = pct(lessons);
          const isOpen = open.has(stage.id) || editing;
          return (
            <li key={stage.id} className={`stage ${p === 100 ? 'done' : ''} ${resume?.stage.id === stage.id ? 'current' : ''}`}>
              <div className="stage-head">
                <button className="stage-toggle" aria-expanded={isOpen} onClick={() => toggle(stage.id)}>
                  <span className="stage-num serif num">{String(si).padStart(2, '0')}</span>
                  <span className="grow">
                    <span className="stage-title">{stage.title}</span>
                    <span className="muted small">{lessons.length} lesson{lessons.length === 1 ? '' : 's'} · {stage.weeks} week{stage.weeks == 1 ? '' : 's'}{resume?.stage.id === stage.id ? ' · you are here' : ''}</span>
                  </span>
                  <span className="stage-pct"><span className="num small">{p}%</span><Bar value={p} label={`${stage.title} progress`} /></span>
                  {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>
                {editing && (
                  <div className="row-tools">
                    <button className="icon-btn" aria-label="Edit stage details" onClick={() => setStageForm(stage)}><Pencil size={15} /></button>
                    <button className="icon-btn" aria-label="Move stage up" disabled={si === 0} onClick={() => move('stages', stages, stage.id, -1)}><ArrowUp size={15} /></button>
                    <button className="icon-btn" aria-label="Move stage down" disabled={si === stages.length - 1} onClick={() => move('stages', stages, stage.id, 1)}><ArrowDown size={15} /></button>
                    <button className="icon-btn" aria-label="Delete stage" onClick={() => app.confirm({ title: `Delete stage “${stage.title}”?`, body: `${lessons.length} lessons and their progress will be deleted.`, action: 'Delete stage', danger: true, onYes: () => deleteStage(stage.id) })}><Trash2 size={15} /></button>
                  </div>
                )}
              </div>

              {isOpen && (
                <div className="stage-body">
                  <div className="stage-info">
                    {(stage.overview || stage.overviewHtml) && <RichContent html={stage.overviewHtml} fallback={stage.overview} className="measure prose sm" />}
                    <div className="two-col">
                      {stage.objectives?.length > 0 && <div><h4>Learning objectives</h4><ul>{stage.objectives.map((o: string, i: number) => <li key={i}>{o}</li>)}</ul></div>}
                      {stage.deliverables?.length > 0 && <div><h4>Deliverables</h4><ul>{stage.deliverables.map((o: string, i: number) => <li key={i}>{o}</li>)}</ul></div>}
                    </div>
                  </div>
                  {modulesOf(stage.id).map((mod, mi, mods) => {
                    const ls = lessonsOf(mod.id);
                    return (
                      <div className="module" key={mod.id} onDragOver={(e) => { if (editing) { e.preventDefault(); setOver(`end:${mod.id}`); } }} onDrop={onDrop(mod.id, null)}>
                        <div className="module-head">
                          {editing
                            ? <InlineEdit className="module-title" label="Module title" value={mod.title} onCommit={(v) => put('modules', { ...mod, title: v })} />
                            : <h3 className="module-title">{mod.title}</h3>}
                          <span className="muted small num">{ls.filter((l) => isDone(l.id)).length}/{ls.length}</span>
                          {editing && (
                            <div className="row-tools">
                              <button className="icon-btn" aria-label="Move module up" disabled={mi === 0} onClick={() => move('modules', mods, mod.id, -1)}><ArrowUp size={15} /></button>
                              <button className="icon-btn" aria-label="Move module down" disabled={mi === mods.length - 1} onClick={() => move('modules', mods, mod.id, 1)}><ArrowDown size={15} /></button>
                              <button className="icon-btn" aria-label="Delete module" onClick={() => app.confirm({ title: `Delete module “${mod.title}”?`, body: `${ls.length} lessons and their progress will be deleted.`, action: 'Delete module', danger: true, onYes: () => deleteModule(mod.id) })}><Trash2 size={15} /></button>
                            </div>
                          )}
                        </div>
                        <ul className="lessons">
                          {ls.map((l, li) => {
                            const prog = get('progress', l.id);
                            const done = !!prog?.completedAt;
                            return (
                              <li
                                key={l.id}
                                className={`lesson-row ${done ? 'done' : ''} ${over === l.id ? 'drop-before' : ''} ${drag === l.id ? 'dragging' : ''}`}
                                draggable={editing}
                                onDragStart={(e) => { setDrag(l.id); e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; }}
                                onDragEnd={() => { setDrag(null); setOver(null); }}
                                onDragOver={(e) => { if (editing) { e.preventDefault(); e.stopPropagation(); setOver(l.id); } }}
                                onDrop={onDrop(mod.id, l.id)}
                              >
                                {editing && <span className="grip" aria-hidden="true"><GripVertical size={15} /></span>}
                                <span className={`dot ${done ? 'done' : prog?.lastOpenedAt ? 'started' : ''}`} aria-label={done ? 'Completed' : prog?.lastOpenedAt ? 'Started' : 'Not started'}>{done && <Check size={11} />}</span>
                                {editing ? (
                                  <InlineEdit className="grow" label="Lesson title" value={l.title} onCommit={(v) => put('lessons', { ...l, title: v })} />
                                ) : (
                                  <button className="lesson-link grow" onClick={() => app.go({ view: 'lesson', lessonId: l.id })}>
                                    <span className="row-title">{l.title}</span>
                                    {l.summary && <span className="muted small">{l.summary}</span>}
                                  </button>
                                )}
                                {!l.content && <span className="tag">Outline</span>}
                                {editing ? (
                                  <label className="est"><input className="inline-edit num" type="number" min={5} step={5} aria-label="Estimated minutes" value={l.estMin} onChange={(e) => put('lessons', { ...l, estMin: Number(e.target.value) || 0 })} /> min</label>
                                ) : <span className="muted small num est"><Clock size={12} /> {l.estMin}m</span>}
                                <button className={`icon-btn ${prog?.bookmarked ? 'on' : ''}`} aria-label={prog?.bookmarked ? 'Remove bookmark' : 'Bookmark lesson'} aria-pressed={!!prog?.bookmarked} onClick={() => patch('progress', l.id, { bookmarked: !prog?.bookmarked })}><Bookmark size={15} /></button>
                                {editing && (
                                  <>
                                    <button className="icon-btn" aria-label="Move lesson up" disabled={li === 0} onClick={() => move('lessons', ls, l.id, -1)}><ArrowUp size={15} /></button>
                                    <button className="icon-btn" aria-label="Move lesson down" disabled={li === ls.length - 1} onClick={() => move('lessons', ls, l.id, 1)}><ArrowDown size={15} /></button>
                                    <button className="icon-btn" aria-label="Delete lesson" onClick={() => app.confirm({ title: `Delete lesson “${l.title}”?`, body: 'Its content and progress will be deleted.', action: 'Delete lesson', danger: true, onYes: () => deleteLesson(l.id) })}><Trash2 size={15} /></button>
                                  </>
                                )}
                              </li>
                            );
                          })}
                          {editing && (
                            <li className={`lesson-add ${over === `end:${mod.id}` ? 'drop-before' : ''}`}>
                              <button className="btn sm ghost" onClick={() => addLesson(mod.id, 'New lesson')}><Plus size={14} /> Add lesson</button>
                            </li>
                          )}
                          {!editing && !ls.length && <li className="empty small">No lessons in this module yet.</li>}
                        </ul>
                      </div>
                    );
                  })}
                  {editing && <button className="btn sm ghost" onClick={() => addModule(stage.id, 'New module')}><Plus size={14} /> Add module</button>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {editing && <button className="btn" onClick={() => { const s = addStage(course.id, 'New stage'); setOpen((o) => new Set(o).add(s.id)); }}><Plus size={15} /> Add stage</button>}
      {!stages.length && !editing && <div className="card empty">This course has no stages. Choose “Edit curriculum” to add one.</div>}

      {stageForm && <StageForm stage={stageForm} onClose={() => setStageForm(null)} />}
    </div>
  );
}

function StageForm({ stage, onClose }: { stage: Doc; onClose: () => void }) {
  const [f, setF] = useState({
    title: stage.title,
    weeks: stage.weeks,
    overview: stage.overview || '',
    overviewHtml: toEditorHtml(stage.overviewHtml, stage.overview),
    objectives: (stage.objectives || []).join('\n'),
    deliverables: (stage.deliverables || []).join('\n'),
  });
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  const save = () => {
    put('stages', {
      ...stage,
      title: f.title.trim() || stage.title,
      weeks: Number(f.weeks) || 1,
      overview: f.overview,
      overviewHtml: f.overviewHtml,
      objectives: lines(f.objectives),
      deliverables: lines(f.deliverables),
    });
    onClose();
  };
  return (
    <Modal title="Stage details" onClose={onClose} wide>
      <div className="form">
        <label>Title<input id="stage-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>Estimated weeks<input id="stage-weeks" className="input" type="number" min={1} value={f.weeks} onChange={(e) => setF({ ...f, weeks: e.target.value })} /></label>
        <div className="field">
          <label htmlFor="stage-overview">Overview</label>
          <RichTextEditor
            id="stage-overview"
            variant="compact"
            toolbarDock="bottom"
            ariaLabel="Stage overview"
            minHeight="84px"
            initialHtml={f.overviewHtml}
            placeholder="Summarize what this stage covers…"
            onChange={(nextHtml, nextText) => setF((prev) => ({ ...prev, overview: nextText, overviewHtml: nextHtml }))}
          />
        </div>
        <label>Learning objectives, one per line<textarea id="stage-objectives" className="input" rows={4} value={f.objectives} onChange={(e) => setF({ ...f, objectives: e.target.value })} /></label>
        <label>Deliverables, one per line<textarea id="stage-deliverables" className="input" rows={4} value={f.deliverables} onChange={(e) => setF({ ...f, deliverables: e.target.value })} /></label>
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save}>Save stage</button>
      </div>
    </Modal>
  );
}
