import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { all, get, patch, Doc } from '../store';
import { Bar, useApp, useDebounced } from '../lib';
import { Records, Config, Field, Tabs } from '../records';
import { dayKey } from '../model';
import { RichTextEditor } from '../components/RichTextEditor';
import { RichContent } from '../components/RichContent';
import { toEditorHtml, type SaveStatus } from '../richText';

const TABS: [string, string][] = [['projects', 'Projects'], ['teardowns', 'Product teardowns'], ['decisions', 'Decision journal']];
export function Projects() {
  const app = useApp();
  const tab = ['teardowns', 'decisions'].includes(app.route.tab || '') ? app.route.tab! : 'projects';
  const tabs = <Tabs view="projects" tabs={TABS} current={tab} />;
  return <Records key={tab} cfg={tab === 'teardowns' ? teardownCfg : tab === 'decisions' ? decisionCfg : projectCfg} tabs={tabs} />;
}
const slug = (s: string) => (s || 'export').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const area = (key: string, label: string, placeholder = '', rows = 3): Field => ({ key, label, type: 'area', rows, placeholder });

// ---------- projects ----------
export const PROJECT_STAGES = ['Discovery', 'Research', 'Definition', 'Strategy', 'Design', 'Planning', 'Validation', 'Delivery simulation', 'Measurement', 'Retrospective'];
const P_SECTIONS: Field[] = [
  area('overview', 'Project overview', 'What this project is and why you chose it.'),
  area('problem', 'Problem statement', 'Who has the problem, in what situation, what it costs them, and how you know.'),
  area('users', 'Target users'),
  area('research', 'User research', 'Who you spoke to, what you asked, what you observed.'),
  area('insights', 'Key insights'),
  area('market', 'Market analysis'),
  area('competitors', 'Competitor analysis'),
  area('strategy', 'Product strategy', 'Vision, positioning, and the bet you are making.'),
  area('solution', 'Proposed solution and MVP scope'),
  area('requirements', 'Product requirements', 'User stories and acceptance criteria, or a link to the PRD.'),
  area('flows', 'User flows and wireframes', 'Describe them or link to Figma/FigJam.'),
  area('prioritization', 'Prioritisation and trade-offs', 'What you left out, and why.'),
  area('roadmap', 'Roadmap'),
  area('metrics', 'Success metrics'),
  area('results', 'Results', 'What happened when you tested or shipped it.'),
  area('reflection', 'Reflection', 'What you would do differently.'),
];
const filled = (p: Doc) => P_SECTIONS.filter((s) => (p[s.key] || '').trim()).length;
const projectCfg: Config = {
  coll: 'projects', view: 'projects', tab: 'projects', noun: 'project', heading: 'Project Lab',
  intro: 'Run a product case from discovery to measurement. Fill the sections as you go; a completed project becomes competency evidence and can be turned into a portfolio case study.',
  sections: P_SECTIONS,
  meta: [
    { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Paused', 'Completed'] },
    { key: 'stage', label: 'Current stage', type: 'select', options: PROJECT_STAGES },
    { key: 'kind', label: 'Kind', type: 'select', options: ['Practice', 'Capstone'] },
    { key: 'prototype', label: 'Prototype link', type: 'url', placeholder: 'https://' },
    { key: 'competencies', label: 'Competencies this demonstrates', type: 'comps' },
  ],
  defaults: () => ({ status: 'Active', stage: 'Discovery', kind: 'Practice', competencies: [] }),
  filters: [{ label: 'Active', test: (p) => p.status !== 'Completed' }, { label: 'Completed', test: (p) => p.status === 'Completed' }, { label: 'All', test: () => true }],
  badge: (p) => (p.status === 'Completed' ? 'Completed' : p.stage),
  summary: (p) => `${filled(p)} of ${P_SECTIONS.length} sections written${p.caseStudy ? ' · case study drafted' : ''}`,
  top: (p) => <ProjectProgress p={p} />,
  bottom: (p) => <CaseStudy p={p} />,
};
function ProjectProgress({ p }: { p: Doc }) {
  const i = Math.max(0, PROJECT_STAGES.indexOf(p.stage));
  return (
    <div className="card flat">
      <div className="row between small muted"><span>{filled(p)} of {P_SECTIONS.length} sections written</span><span>Stage {i + 1} of {PROJECT_STAGES.length}: {PROJECT_STAGES[i]}</span></div>
      <Bar value={(filled(p) / P_SECTIONS.length) * 100} label="Sections written" />
      <ol className="steps" aria-label="Project stages">{PROJECT_STAGES.map((s, k) => <li key={s} className={k < i ? 'past' : k === i ? 'now' : ''} title={s}><span>{s}</span></li>)}</ol>
    </div>
  );
}
function buildCaseStudy(p: Doc) {
  const part = (h: string, ...keys: string[]) => {
    const body = keys.map((k) => (p[k] || '').trim()).filter(Boolean).join('\n\n');
    return `## ${h}\n\n${body || '_To write: this section is empty in the project._'}\n`;
  };
  return [
    `# ${p.title}\n`,
    part('Context', 'overview', 'users'), part('Problem', 'problem'), part('Research', 'research', 'market', 'competitors'), part('Insights', 'insights'),
    part('Strategic decisions', 'strategy'), part('Proposed solution', 'solution', 'flows', 'requirements'), part('Trade-offs', 'prioritization'),
    part('Execution', 'roadmap'), part('Success metrics', 'metrics', 'results'), part('Learnings', 'reflection'),
    p.prototype ? `Prototype: ${p.prototype}\n` : '',
  ].join('\n');
}
function CaseStudy({ p }: { p: Doc }) {
  const app = useApp();
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  const [text, setText] = useState(p.caseStudy || '');
  const [html, setHtml] = useState(() => toEditorHtml(p.caseStudyHtml, p.caseStudy));
  const [genRev, setGenRev] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(p.caseStudy ? 'saved' : 'idle');

  const [saveCaseStudy] = useDebounced((nextHtml: string, nextText: string) => {
    const cur = get('projects', p.id);
    if (cur && (cur.caseStudy !== nextText || cur.caseStudyHtml !== nextHtml)) {
      patch('projects', p.id, { caseStudy: nextText, caseStudyHtml: nextHtml, updatedAt: Date.now() });
    }
    setSaveStatus('saved');
  }, 550);

  const generate = () => {
    const t = buildCaseStudy(get('projects', p.id)!);
    const nextHtml = toEditorHtml(undefined, t);
    setText(t);
    setHtml(nextHtml);
    setGenRev((n) => n + 1);
    setSaveStatus('saved');
    patch('projects', p.id, { caseStudy: t, caseStudyHtml: nextHtml, updatedAt: Date.now() });
  };

  return (
    <div className="work">
      <div className="row between wrap">
        <h2 className="panel-title">Portfolio case study</h2>
        <div className="row wrap">
          {p.caseStudy && <div className="seg"><button className={mode === 'read' ? 'on' : ''} onClick={() => setMode('read')}>Read</button><button className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>Edit</button></div>}
          <button className="btn sm" onClick={() => (p.caseStudy ? app.confirm({ title: 'Rebuild the case study?', body: 'Your edits to the case study text are replaced with a fresh draft from the project sections.', action: 'Rebuild', onYes: generate }) : generate())}><FileText size={14} /> {p.caseStudy ? 'Rebuild from sections' : 'Build case study'}</button>
          {p.caseStudy && <button className="btn sm" onClick={() => app.exportText(`${slug(p.title)}-case-study.md`, text, 'text/markdown')}><Download size={14} /> Export Markdown</button>}
        </div>
      </div>
      {!p.caseStudy ? (
        <p className="muted small">Arranges what you wrote above into Context, Problem, Research, Insights, Strategic decisions, Proposed solution, Trade-offs, Execution, Success metrics and Learnings. Empty sections are flagged so you know what a reviewer would miss.</p>
      ) : mode === 'edit' ? (
        <RichTextEditor
          key={`${p.id}-${genRev}`}
          id="case-study"
          variant="full"
          bordered
          ariaLabel="Portfolio case study"
          minHeight="320px"
          initialHtml={html}
          saveStatus={saveStatus}
          onChange={(nextHtml, nextText) => {
            setHtml(nextHtml);
            setText(nextText);
            setSaveStatus('saving');
            saveCaseStudy(nextHtml, nextText);
          }}
          placeholder="Refine your portfolio case study with headings, lists, and highlights…"
        />
      ) : (
        <div className="card flat"><RichContent html={html} fallback={text} className="prose sm" /></div>
      )}
    </div>
  );
}

// ---------- teardowns ----------
const T_SECTIONS: Field[] = [
  area('overview', 'Product overview'), area('audience', 'Target audience'), area('problem', 'User problem'), area('value', 'Core value proposition'),
  area('business', 'Business model'), area('ux', 'User experience'), area('features', 'Key features'), area('onboarding', 'Onboarding'),
  area('retention', 'Retention mechanisms'), area('monetization', 'Monetisation'), area('strengths', 'Strengths and weaknesses'),
  area('opportunities', 'Improvement opportunities'), area('recommendations', 'Product recommendations', 'What you would do next as its PM, and how you would know it worked.'),
];
const teardownCfg: Config = {
  coll: 'teardowns', view: 'projects', tab: 'teardowns', noun: 'teardown', heading: 'Teardown Studio', titleLabel: 'Product',
  intro: 'Take a real product apart: who it is for, how it makes money, why people come back, and what you would change. Mark sourced facts and your own guesses differently.',
  sections: T_SECTIONS,
  meta: [
    { key: 'status', label: 'Status', type: 'select', options: ['In progress', 'Completed'] },
    { key: 'category', label: 'Category', type: 'text', placeholder: 'e.g. Music streaming' },
    { key: 'url', label: 'Product link', type: 'url', placeholder: 'https://' },
    { key: 'competencies', label: 'Competencies this demonstrates', type: 'comps' },
  ],
  defaults: () => ({ status: 'In progress', competencies: ['Product Thinking'] }),
  badge: (t) => t.status,
  summary: (t) => `${t.category || 'Uncategorised'} · ${T_SECTIONS.filter((s) => (t[s.key] || '').trim()).length} of ${T_SECTIONS.length} sections`,
  bottom: (t) => <Compare t={t} />,
};
function Compare({ t }: { t: Doc }) {
  const others = all('teardowns').filter((o) => o.id !== t.id);
  const [id, setId] = useState('');
  const o = get('teardowns', id);
  if (!others.length) return null;
  return (
    <div className="work">
      <div className="row wrap"><h2 className="panel-title">Compare with</h2>
        <select id="td-compare" className="input select auto-w" aria-label="Compare with another teardown" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose a teardown…</option>{others.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
      </div>
      {o && (
        <div className="table-wrap"><table className="table">
          <thead><tr><th></th><th>{t.title}</th><th>{o.title}</th></tr></thead>
          <tbody>
            {T_SECTIONS.map((s) => (
              <tr key={s.key}>
                <th>{s.label}</th>
                <td>{t[s.key] || t[`${s.key}Html`] ? <RichContent html={t[`${s.key}Html`]} fallback={t[s.key]} className="prose sm" /> : <span className="muted">—</span>}</td>
                <td>{o[s.key] || o[`${s.key}Html`] ? <RichContent html={o[`${s.key}Html`]} fallback={o[s.key]} className="prose sm" /> : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </div>
  );
}

// ---------- decision journal ----------
export const decisionState = (d: Doc) => ((d.actual || '').trim() ? 'Reviewed' : d.reviewOn && d.reviewOn <= dayKey() ? 'To review' : d.reviewOn ? 'Scheduled for review' : 'In progress');
const decisionCfg: Config = {
  coll: 'decisions', view: 'projects', tab: 'decisions', noun: 'decision', heading: 'Decision Journal', titleLabel: 'The decision, in one sentence',
  intro: 'Write down a decision before you know how it turns out: what you chose, why, and what you expect. Come back on the review date and record what actually happened. Judgment grows from the difference.',
  sections: [
    area('context', 'Context', 'The situation and what forced a decision.'),
    area('evidence', 'Available evidence', 'What you actually knew, and how reliable it was.'),
    area('assumptions', 'Assumptions', 'What you believed without proof.'),
    area('alternatives', 'Alternatives considered'),
    area('tradeoffs', 'Trade-offs', 'What you gave up by choosing this.'),
    area('expected', 'Expected outcome', 'Be specific enough that you could be wrong.'),
    area('actual', 'Actual outcome', 'Fill this in on the review date.'),
    area('lessons', 'Lessons learned', 'Was the reasoning sound, whatever the result?'),
  ],
  meta: [
    { key: 'decidedOn', label: 'Decided on', type: 'date' },
    { key: 'reviewOn', label: 'Review on', type: 'date', hint: 'It moves to “To review” on this date.' },
    { key: 'confidence', label: 'Confidence when deciding', type: 'select', options: ['50%', '60%', '70%', '80%', '90%'] },
    { key: 'competencies', label: 'Competencies this demonstrates', type: 'comps', hint: 'Counts as evidence once the actual outcome is recorded.' },
  ],
  defaults: () => ({ decidedOn: dayKey(), confidence: '70%', competencies: ['Product Thinking'] }),
  filters: [
    { label: 'In progress', test: (d) => ['In progress', 'Scheduled for review'].includes(decisionState(d)) },
    { label: 'To review', test: (d) => decisionState(d) === 'To review' },
    { label: 'Reviewed', test: (d) => decisionState(d) === 'Reviewed' },
    { label: 'All', test: () => true },
  ],
  badge: decisionState,
  summary: (d) => `Decided ${d.decidedOn || '—'}${d.reviewOn ? ` · review ${d.reviewOn}` : ''} · ${d.confidence || ''} confident`,
};
