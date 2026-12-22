import { ArrowRight } from 'lucide-react';
import { useApp, Route, hasClaude } from '../lib';
import { resumeTarget } from '../model';

type Step = { title: string; text: string; go?: [string, Route] };
const PARTS: { id: string; title: string; when: string; steps: Step[] }[] = [
  {
    id: 'first', title: 'Before your first lesson', when: 'Once · about 10 minutes',
    steps: [
      { title: 'Set your daily goal', text: 'Pick the number of study minutes you can keep on a busy day. 30 is the default. A small goal you meet beats a large one you skip.', go: ['Open Settings', { view: 'settings' }] },
      { title: 'Plan your week', text: 'Add the lessons you intend to study to specific days. Three or four lessons a week is a steady pace for this course.', go: ['Open Weekly Planner', { view: 'planner' }] },
      { title: 'Check where your data is saved', text: 'The bottom of the sidebar says where your work is stored. Download a backup from Settings now and then as your own copy.' },
    ],
  },
  {
    id: 'lesson', title: 'Every lesson', when: '30 to 50 minutes · follow the study path at the top of each lesson',
    steps: [
      { title: '1. Start the focus timer', text: 'Press Focus in the top bar. It keeps running while you move between screens, and only the minutes you confirm are logged.' },
      { title: '2. Read the objectives, then take a guess', text: 'The objectives tell you what you must be able to do at the end. Then answer the lesson\u2019s questions as a guess in the Take a guess box. Being wrong here is useful: it makes the right answer stick when you reach it.' },
      { title: '3. Watch the video', text: 'It opens on YouTube in a new tab. Come back and tick Watched. The video is a second explanation, so if it disagrees with the lesson text, trust the cited sources.' },
      { title: '4. Read the lesson actively', text: 'Stop after each section and say the idea aloud in one sentence. If you cannot, reread that section before moving on.' },
      { title: '5. Write notes in your own words', text: 'Use the My notes panel beside the lesson. Answer three questions: what is the idea, what surprised you, what is still unclear. Select text and press Quote selection to keep a passage. Type [[Note title]] to link ideas together.' },
      { title: '6. Make two or three flashcards', text: 'Select a key sentence and press Make flashcard. Write the question yourself. Ask "why" and "when would I use this", not only "what is".' },
      { title: '7. Do the Practice task', text: 'This is the step that builds skill. Write your answer in your notes or as an assignment. Do not skip it because you understood the reading.' },
      { title: '8. Answer Check yourself from memory', text: 'Close your notes and write your answers in the Answer from memory box at the end of the lesson. Your first guess appears beside each one. A week later Home asks you once more, and all three answers are kept in the Learning Journal under Then and now.' },
      { title: '9. Mark as complete', text: 'Only when you can explain the topic without looking. Opening or reading a lesson never completes it for you.' },
      ...(hasClaude ? [{ title: '10. Ask the AI Mentor about anything unclear', text: 'Teacher explains again in a new way. Examiner tests you. It runs on your Claude account, and it can be wrong, so check important facts against the lesson sources.', go: ['Open AI Mentor', { view: 'mentor' }] } as Step] : []),
    ],
  },
  {
    id: 'daily', title: 'Every day', when: '5 to 10 minutes, even when you do not study a lesson',
    steps: [
      { title: 'Review the flashcards that are due', text: 'Try to recall the answer before you reveal it, then rate honestly. Cards you find hard come back sooner.', go: ['Open Revision Center', { view: 'revision' }] },
      { title: 'Answer the daily question on Home', text: '"What can you do today that you couldn’t do when you started learning?" Name one concrete ability.', go: ['Open Home', { view: 'home' }] },
    ],
  },
  {
    id: 'weekly', title: 'Every week', when: 'About 2 hours',
    steps: [
      { title: 'Work on an assignment', text: 'Submit a draft, score it against the eight-criterion rubric, then revise and submit again. Each submission is kept as a version so you can compare them.', go: ['Open Assignments', { view: 'assignments' }] },
      { title: 'Explain one concept back', text: 'Write an explanation for someone who has never heard of it. Gaps in your explanation show you what to restudy.', go: ['Open Explain it back', { view: 'revision', tab: 'explain' }] },
      { title: 'Write the weekly reflection', text: 'What worked, what did not, and what you will change next week.', go: ['Open Learning Journal', { view: 'journal' }] },
      { title: 'Look at your numbers, then plan next week', text: 'Analytics shows only what you actually recorded. Use the knowledge gaps to choose what to review.', go: ['Open Analytics', { view: 'analytics' }] },
      { title: 'Download a backup', text: 'One file contains everything.', go: ['Open Settings', { view: 'settings' }] },
    ],
  },
  {
    id: 'stage', title: 'At the end of every stage', when: 'A few hours across a week',
    steps: [
      { title: 'Tear down a real product', text: 'Apply the stage to a product you use. Write down what you observed separately from what you assume.', go: ['Open Product teardowns', { view: 'projects', tab: 'teardowns' }] },
      { title: 'Record your decisions', text: 'Write what you decided, why, and what you expect to happen. Return later and record what actually happened.', go: ['Open Decision journal', { view: 'projects', tab: 'decisions' }] },
      { title: 'Attach evidence to your competencies', text: 'A competency counts when an assignment, project or decision shows it. Time spent does not.', go: ['Open Competencies', { view: 'analytics', tab: 'competencies' }] },
      { title: 'Move your project forward', text: 'Your project is what you will show in internship applications. Export it as a case study when a stage is done.', go: ['Open Projects', { view: 'projects' }] },
    ],
  },
];

export function Guide() {
  const app = useApp();
  const resume = resumeTarget();
  return (
    <div className="page narrow guide">
      <header className="page-head"><div>
        <p className="eyebrow">How to study</p>
        <h1 className="serif">Use every lesson fully</h1>
        <p className="muted measure">Reading a lesson is the smallest part of learning it. This is the full routine, in order. Each lesson shows the same steps as a study path and ticks them off from what you actually do.</p>
      </div>
      {resume && <button className="btn primary" onClick={() => app.go({ view: 'lesson', lessonId: resume.lesson.id })}>Go to my lesson <ArrowRight size={15} /></button>}
      </header>
      <nav className="guide-toc" aria-label="Sections">
        {PARTS.map((p) => <button key={p.id} className="btn sm" onClick={() => document.getElementById('guide-' + p.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{p.title}</button>)}
      </nav>
      {PARTS.map((p) => (
        <section key={p.id} id={'guide-' + p.id} className="card guide-part" aria-labelledby={'guide-h-' + p.id}>
          <div>
            <h2 className="serif" id={'guide-h-' + p.id}>{p.title}</h2>
            <p className="muted small">{p.when}</p>
          </div>
          <ol className="guide-steps">
            {p.steps.map((s) => (
              <li key={s.title}>
                <div><b>{s.title}</b><p>{s.text}</p></div>
                {s.go && <button className="btn sm" onClick={() => app.go(s.go![1])}>{s.go[0]} <ArrowRight size={13} /></button>}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
