// Builds public/starter.json: the Product Management Academy the app installs
// on first use. Same shape as a backup file, so "restore" and "install" share code.
import { writeFileSync } from 'node:fs';

const L1 = `## Learning objectives

- Define *product* in a way that works for software, services and media.
- Separate the **product** from the **project** that builds it.
- Describe any product by the problem it solves, who has that problem, and how the business sustains itself.

## The concept

A product is something people use repeatedly to get a job done, offered by someone who needs that use to be sustainable. That definition has three parts, and a Product Manager is responsible for all three being true at once:

1. **A user with a problem.** People do not want an app. They want the outcome the app gets them.
2. **A repeatable solution.** A one-off piece of work for one client is a service engagement. A product serves many users with the same thing.
3. **A reason to exist for the business.** Revenue, retention, lower cost, or a strategic position. Without it the product is a hobby.

### Product versus project

| | Project | Product |
|---|---|---|
| Ends when | The scope is delivered | It is retired |
| Success is | On time, on budget, on scope | Users and the business are better off |
| Main question | "Did we ship it?" | "Did it change anything?" |

You already know projects from coordinating creative production. The shift to make is from **output** (what was delivered) to **outcome** (what changed because of it).

## Terms to know

- **Value proposition**: why a specific user would choose this over their current alternative.
- **Outcome**: a measurable change in user or business behaviour.
- **Output**: the thing that was built or shipped.

## Worked example

Take a music streaming app. The *output* is a "weekly personalised playlist" feature. The *outcome* the team wants is that listeners discover music they keep listening to, so they return each week. A PM would judge the feature by the second sentence, never by the first.

## Common mistake

Describing a product by its features ("it has stories, reels and DMs") instead of by the job it does for someone ("it lets me keep up with friends without messaging each of them").

## Practice

Pick three apps on your phone, ideally from different categories. For each, write one sentence in this form:

> For **[who]**, who need to **[job]**, **[product]** is a **[category]** that **[key benefit]**, and the company earns by **[model]**.

Save them as a note and link it to [[Product Discovery]].

## Check yourself

1. A studio builds a custom website for one client and hands it over. Product or project? Why?
2. Your team shipped every feature on the roadmap and usage did not move. What did you deliver: output or outcome?

## Reflect

Which piece of work you have done so far came closest to being a product, and what was missing?
`;

const L2 = `## Learning objectives

- Explain the PM's job without using the phrase "CEO of the product".
- Name the four risks a PM works to reduce before and during building.
- Recognise what a PM decides, and what they do not.

## The concept

A Product Manager is responsible for the team building something **worth building**. Designers own how it works for the user, engineers own how it is built, and the PM owns whether it should exist and what "working" means.

Marty Cagan (Silicon Valley Product Group) frames this as four risks every product idea carries:

| Risk | Question | Who leads |
|---|---|---|
| **Value** | Will people choose to use or buy it? | Product Manager |
| **Usability** | Can they figure out how to use it? | Designer |
| **Feasibility** | Can we build it with the time and technology we have? | Engineers |
| **Viability** | Does it work for the business: legal, sales, cost, brand? | Product Manager |

Most failed features fail on value, and teams usually discover that after building. A large part of the job is finding out earlier and more cheaply.

## What the work looks like

- **Discovery**: talking to users, reading data, framing the problem, testing ideas before they are built.
- **Decisions**: what to do next, what not to do, and why. Saying no is most of prioritisation.
- **Alignment**: making sure design, engineering, marketing and leadership share the same picture of the problem and the goal.
- **Delivery support**: answering questions, clarifying scope, removing blockers, deciding trade-offs as they appear.
- **Measurement**: checking whether what shipped changed the outcome it was meant to change.

## What a PM is not

- **Not the boss.** A PM has no authority over designers or engineers and has to persuade with evidence.
- **Not the idea person.** Good ideas come from the whole team and from users. The PM's job is to choose among them well.
- **Not a ticket writer.** Writing requirements is a small, late part of the work.

## Worked example

A food delivery team sees that many new users open the app, browse, and leave without ordering. A feature-first response is "add a discount banner". A PM response is to ask which risk is in play: do people not find food they want (value), can they not work out delivery fees (usability), or are there too few restaurants nearby (viability of the marketplace in that area)? Each answer leads to different work.

## Practice

Think of a feature you dislike in an app you use often. Write four short paragraphs: one per risk, guessing how the team might have assessed it. Then mark which guess you are least sure of and how you could check it.

## Check yourself

1. An engineer says a request will take three months. Which risk is that information about, and what should the PM do with it?
2. Why is "the PM decides what gets built" only half true?

## Reflect

Your background is in communication and creative production. Which of the five kinds of work above will feel familiar, and which one are you least prepared for?
`;

const L3 = `## Learning objectives

- Tell apart four roles that are often confused: Product Manager, Product Owner, Project Manager and Product Marketing Manager.
- Explain where your current project-coordination experience fits, and where it stops.

## The concept

These titles overlap in practice and companies use them differently, so learn the **responsibility** behind each instead of the label.

| Role | Core question | Owns | Measured by |
|---|---|---|---|
| **Product Manager** | What problem should we solve, and is the solution worth building? | Problem, priorities, outcomes | User and business outcomes |
| **Product Owner** | What should the team build next, in what order? | The backlog (a Scrum role) | A ready, ordered backlog |
| **Project Manager** | How do we deliver this scope on time? | Schedule, budget, dependencies | Delivery against plan |
| **Product Marketing Manager** | How do we position this and bring it to market? | Positioning, messaging, launch | Adoption, pipeline, awareness |

### How they relate

- **Product Owner** is a role defined by Scrum. In many companies the PM plays it. In others it is a separate, more delivery-focused person. A PM who only manages a backlog is doing half the job.
- **Project Managers** make a plan happen. **Product Managers** decide whether it is the right plan. The skills overlap (organisation, communication), the accountability does not.
- **PMMs** and PMs share the customer. The PM looks at the customer to decide what to build. The PMM looks at the customer to decide how to explain and sell it.

## Where you start from

Coordinating creative teams, managing timelines and thinking about audiences are real strengths, and they sit mostly in the Project Manager and PMM columns. The Product Manager column needs things you may not have practised yet: choosing the problem, validating it with evidence, and being accountable for an outcome after launch.

## Common mistake

In interviews, describing project management ("I organised the team, we delivered on time") when asked about product management. The product version of the same story covers why that work was chosen, what you expected to change, and whether it did.

## Practice

Take one project you have run. Rewrite its story twice, in three sentences each:

1. As a **project** story: scope, timeline, delivery.
2. As a **product** story: the audience's problem, why this solution, what changed afterwards (or what you would measure if you could do it again).

## Check yourself

1. A teammate keeps the sprint board tidy and tracks deadlines but never talks to users. Which role are they performing?
2. Who should write the launch announcement, and who should decide what the feature does?

## Reflect

Which of the four roles would you be hired for today? What evidence would you need to be hired for the first one?
`;

const course = { id: 'pma', title: 'Product Management Academy', description: 'From first principles to a portfolio-ready capstone, in nine stages.', order: 0 };

// [title, weeks, overview, objectives, deliverables, modules: [title, [lessons]]]
const STAGES = [
  ['Product Management Foundations', 1,
    'What products are, what Product Managers do, and how product teams are organised. Everything later builds on this vocabulary.',
    ['Define product, product management and the PM role', 'Separate product, project and marketing roles', 'Describe the product lifecycle and how cross-functional teams work', 'Recognise a product mindset versus a project mindset'],
    ['Product Management terminology glossary', 'Product Manager responsibility map', 'Analysis of three different digital products'],
    [
      ['What Product Management is', ['What is a product?', 'What a Product Manager actually does', 'PM vs Product Owner vs Project Manager vs PMM']],
      ['How product teams work', ['The product lifecycle and development process', 'Cross-functional teams: design, engineering, data, marketing', 'Types of PM: B2B, B2C, platform, growth, technical, AI']],
      ['The product mindset', ['Product mindset vs project mindset', 'Product-led organisations', 'Product Management in Vietnamese and international companies']],
    ]],
  ['Product Thinking & Problem Discovery', 2,
    'Investigating problems before proposing solutions: who the user is, what they are trying to get done, and which opportunities are worth pursuing.',
    ['Work in the problem space before the solution space', 'Plan and run problem interviews', 'Write problem statements and Jobs-to-be-Done statements', 'Turn assumptions into testable hypotheses'],
    ['User research plan', 'Interview documentation', 'Research synthesis', 'Problem statement', 'JTBD analysis', 'Opportunity map'],
    [
      ['Framing problems', ['Problem space vs solution space', 'Problem identification and framing', 'Root-cause analysis']],
      ['Understanding users', ['Users and their contexts', 'Personas and their limitations', 'Jobs-to-be-Done', 'User journey mapping and pain points']],
      ['From insight to opportunity', ['Opportunity identification', 'Hypotheses, assumptions and validation', 'Design Thinking and Lean Startup', 'Opportunity Solution Trees']],
    ]],
  ['Product Strategy & Business Understanding', 2,
    'How a product wins: the market it plays in, who it is for, how it makes money, and the trade-offs that follow.',
    ['Distinguish business strategy from product strategy', 'Analyse a market and its competitors', 'Describe a business model and a value proposition', 'Set product goals with OKRs'],
    ['Market research report', 'Competitor analysis', 'Business Model Canvas', 'Value Proposition Canvas', 'Product vision and strategy document'],
    [
      ['Vision and strategy', ['Product vision and mission', 'Business strategy vs product strategy', 'Strategic trade-offs', 'Product goals and OKRs']],
      ['Markets and competition', ['Market research and competitive analysis', 'Segmentation and positioning', 'Market sizing: TAM, SAM, SOM', 'Competitive advantage and differentiation']],
      ['Business models', ['Value proposition and the Value Proposition Canvas', 'Business and revenue models', 'Business Model Canvas', 'Product-market fit']],
    ]],
  ['User Research, UX & Product Design', 2,
    'Research methods and design fundamentals: enough to plan a study, read a design critically, and work well with designers.',
    ['Choose between qualitative and quantitative methods', 'Run interviews and usability tests', 'Read and produce user flows and wireframes', 'Scope an MVP and validate it with a prototype'],
    ['Research report', 'User journey map', 'User flow', 'Wireframe or prototype', 'Usability testing report'],
    [
      ['Research methods', ['Qualitative vs quantitative research', 'User interview techniques', 'Surveys and their limits', 'Behavioural observation']],
      ['Experience design', ['Customer journey mapping', 'Information architecture', 'User flows and wireframes', 'UX principles and accessibility']],
      ['Validating solutions', ['MVP and prototyping', 'Usability testing', 'Collaborating with designers']],
    ]],
  ['Product Planning & Prioritization', 2,
    'Turning strategy into a plan a team can build: what comes first, what is left out, and how to write it down.',
    ['Prioritise competing requests and defend the choice', 'Build an outcome-based roadmap', 'Write user stories with acceptance criteria', 'Write a professional PRD'],
    ['Prioritization matrix', 'Product roadmap', 'User stories', 'Acceptance criteria', 'Complete PRD'],
    [
      ['Prioritisation', ['Why prioritisation is about saying no', 'RICE and ICE', 'MoSCoW and Value vs Effort', 'Impact mapping']],
      ['Roadmaps', ['Product roadmaps', 'Scope management and trade-off decisions', 'Backlog management']],
      ['Requirements', ['Product requirements and specifications', 'User stories', 'Acceptance criteria', 'Writing a PRD']],
    ]],
  ['Product Delivery & Technical Collaboration', 2,
    'How software gets built and released, and enough technical understanding to be a useful partner to engineers.',
    ['Explain Agile, Scrum and Kanban and when each fits', 'Follow a conversation about APIs, front end, back end and data', 'Run planning, review and retrospective sessions', 'Plan a release and manage stakeholders'],
    ['Product backlog', 'Sprint plan', 'Technical requirement documentation', 'Release plan', 'Stakeholder communication plan'],
    [
      ['Agile delivery', ['The product development lifecycle', 'Agile, Scrum and Kanban', 'Sprint planning and backlog refinement', 'Reviews and retrospectives']],
      ['Technology for PMs', ['Front end vs back end', 'APIs and system architecture basics', 'Databases and data structures, conceptually', 'Technical feasibility and trade-offs']],
      ['Shipping', ['QA and testing', 'Release management', 'Stakeholder management', 'Cross-functional communication']],
    ]],
  ['Product Analytics & Growth', 2,
    'Using data to decide: what to measure, how to read it, and how to run experiments you can trust.',
    ['Define a North Star Metric and supporting KPIs', 'Read funnels, cohorts and retention curves', 'Design an A/B test and interpret the result', 'Explain growth loops'],
    ['Product KPI framework', 'Metrics tree', 'Funnel analysis', 'Experiment design', 'Product performance report'],
    [
      ['Metrics', ['Data-informed decision-making', 'Product metrics, KPIs and the North Star Metric', 'AARRR: acquisition to referral', 'Engagement: DAU, WAU, MAU']],
      ['Analysis', ['Conversion funnels', 'Cohort analysis', 'Retention and churn', 'Analytics tools and event tracking']],
      ['Experiments and growth', ['A/B testing', 'Statistical significance fundamentals', 'Growth loops', 'Improving products with data']],
    ]],
  ['Advanced Product Management', 1,
    'Scaling, monetisation, platforms and AI products: the questions that appear once a product has found its first users.',
    ['Assess product-market fit', 'Compare B2B and B2C strategy', 'Evaluate an AI-powered product responsibly', 'Reason about growth versus retention'],
    ['Advanced product strategy case', 'Growth proposal', 'Product scaling analysis'],
    [
      ['Scaling', ['Assessing product-market fit', 'Scaling digital products', 'Growth vs retention trade-offs', 'Product monetisation']],
      ['Product contexts', ['B2B vs B2C product strategy', 'Platform and ecosystem thinking', 'Product-led growth', 'AI-powered products and responsible AI']],
      ['Leadership', ['Product portfolio management', 'Organisational alignment and advanced stakeholder management', 'Product leadership and decision-making']],
    ]],
  ['Capstone Project & Career Preparation', 2,
    'One complete product case, from problem discovery to a final presentation, assessed as an internship interview would assess it.',
    ['Run a full discovery-to-measurement cycle on a real problem', 'Produce portfolio-quality documents', 'Present and defend product decisions'],
    ['Product case study', 'Research documentation', 'Product strategy', 'Prototype', 'PRD', 'Product roadmap', 'Metrics framework', 'Final presentation'],
    [
      ['Discover and define', ['Problem discovery and research', 'User segmentation and JTBD', 'Problem definition', 'Market and competitor analysis']],
      ['Decide and design', ['Product vision and strategy', 'Solution exploration and MVP definition', 'User flows and prototype', 'Prioritisation, PRD and roadmap']],
      ['Deliver and present', ['Technical and delivery considerations', 'Metrics and experimentation', 'Final presentation', 'Portfolio, CV and PM interviews']],
    ]],
];

const WRITTEN = { 'What is a product?': L1, 'What a Product Manager actually does': L2, 'PM vs Product Owner vs Project Manager vs PMM': L3 };
const SUMMARY = {
  'What is a product?': 'A working definition of product, and the difference between output and outcome.',
  'What a Product Manager actually does': 'The four risks, the five kinds of PM work, and what the role is not.',
  'PM vs Product Owner vs Project Manager vs PMM': 'Four roles that get confused, and where your current experience fits.',
};

const data = { meta: {}, courses: { [course.id]: course }, stages: {}, modules: {}, lessons: {}, progress: {}, notes: {}, sessions: {}, activity: {}, wins: {}, assignments: {}, cards: {}, projects: {}, teardowns: {}, decisions: {}, resources: {}, plan: {} };

STAGES.forEach(([title, weeks, overview, objectives, deliverables, modules], si) => {
  const sid = `s${si}`;
  data.stages[sid] = { id: sid, courseId: course.id, title, weeks, overview, objectives, deliverables, order: si };
  modules.forEach(([mtitle, lessons], mi) => {
    const mid = `${sid}m${mi}`;
    data.modules[mid] = { id: mid, stageId: sid, title: mtitle, description: '', order: mi };
    lessons.forEach((ltitle, li) => {
      const lid = `${mid}l${li}`;
      data.lessons[lid] = { id: lid, moduleId: mid, title: ltitle, summary: SUMMARY[ltitle] || '', content: WRITTEN[ltitle] || '', estMin: WRITTEN[ltitle] ? 25 : 30, order: li };
    });
  });
});

// Researched lesson content: one file per lesson in scripts/content, plus videos.json (lesson id -> videos).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
const CONTENT_VERSION = 3;
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; };
const dir = new URL('./content/', import.meta.url);
const legacy = {};
const pairs = (lines) => lines.map((l) => l.replace(/^- /, '').split(' | ')).filter((p) => p.length === 2 && /^https:\/\//.test(p[1].trim())).map(([title, url]) => ({ title: title.trim(), url: url.trim() }));
let written = 0;
for (const f of readdirSync(dir).filter((f) => /^s\d+m\d+l\d+\.md$/.test(f))) {
  const id = f.replace('.md', '');
  const lesson = data.lessons[id];
  if (!lesson) { console.warn('no lesson for', f); continue; }
  const raw = readFileSync(new URL(f, dir), 'utf8').replace(/\r/g, '');
  const cut = raw.indexOf('\n---\n');
  if (cut < 0) { console.warn('no header in', f); continue; }
  const head = raw.slice(0, cut).split('\n'), body = raw.slice(cut + 5).trim();
  const sect = (name) => { const i = head.findIndex((l) => l.trim() === name + ':'); if (i < 0) return []; const out = []; for (let k = i + 1; k < head.length && head[k].startsWith('- '); k++) out.push(head[k]); return out; };
  const val = (name) => (head.find((l) => l.startsWith(name + ':')) || '').slice(name.length + 1).trim();
  if (lesson.content) legacy[id] = hash(lesson.content);
  Object.assign(lesson, { summary: val('summary') || lesson.summary, estMin: Number(val('estMin')) || 25, content: body, sources: pairs(sect('sources')), related: pairs(sect('related')), seedV: CONTENT_VERSION });
  written++;
}
const vfile = new URL('videos.json', dir);
let videoCount = 0;
if (existsSync(vfile)) for (const [id, vids] of Object.entries(JSON.parse(readFileSync(vfile, 'utf8')))) if (data.lessons[id]) { data.lessons[id].videos = vids; videoCount += vids.length; }
writeFileSync(new URL('../src/content-version.json', import.meta.url), JSON.stringify({ version: CONTENT_VERSION, written, videos: videoCount }));
console.log('lessons with content:', written, 'videos:', videoCount);

// Demo notes: a small linked cluster so the knowledge graph is not empty.
const t0 = Date.UTC(2026, 11, 17, 3, 0, 0);
const demo = [
  ['Product Discovery', 'Concept Notes', ['discovery'],
    'The work of deciding **what is worth building** before building it.\n\nDiscovery reduces risk by learning cheaply: talking to users ([[User Interviews]]), framing the need as a job ([[Jobs-to-be-Done]]), writing it down precisely ([[Problem Statements]]) and mapping options ([[Opportunity Solution Tree]]).\n\n- Runs continuously, alongside delivery\n- Output is evidence and decisions, not features\n\nOpen question: [[How much discovery is enough?]]'],
  ['Jobs-to-be-Done', 'Framework Notes', ['discovery', 'framework'],
    'People "hire" a product to make progress in a situation.\n\n> When **[situation]**, I want to **[motivation]**, so I can **[expected outcome]**.\n\nUseful because it describes the need without naming a solution. Jobs are found in [[User Interviews]] and feed [[Problem Statements]].\n\nLimit: a job statement says nothing about how many people have it. Pair with market sizing.'],
  ['User Interviews', 'Research Notes', ['research'],
    'Conversations to learn about past behaviour, not opinions about the future.\n\n- Ask about the last time it happened\n- Avoid pitching the idea\n- "Would you use this?" is not evidence\n\nRaw material for [[Jobs-to-be-Done]] and [[Product Discovery]].'],
  ['Opportunity Solution Tree', 'Framework Notes', ['discovery', 'framework'],
    'A tree from Teresa Torres (Product Talk) that links one **desired outcome** to the **opportunities** (user needs and pain points) that could drive it, then to **solutions**, then to **experiments** that test them.\n\nIt keeps the team comparing solutions against the same opportunity instead of debating features in isolation.\n\nOpportunities come from [[User Interviews]]; each should read like one of my [[Problem Statements]].'],
  ['Problem Statements', 'Concept Notes', ['discovery', 'writing'],
    'One or two sentences that say who has the problem, in what situation, what it costs them, and how we know.\n\nTest: could a designer propose three different solutions from this sentence? If only one is possible, the statement already contains a solution.\n\nBuilt from [[Jobs-to-be-Done]] and evidence from [[User Interviews]].'],
  ['Output vs Outcome', 'Concept Notes', ['foundations'],
    '**Output** is what shipped. **Outcome** is what changed for users or the business because of it.\n\nMost projects I have worked on were judged on output (delivered on time). PM work is judged on outcome. See [[Product Discovery]].'],
  ['How much discovery is enough?', 'Questions & Uncertainties', ['discovery'],
    'I do not know yet how PMs decide to stop researching and start building. Ask a mentor, and look for it in the [[Product Discovery]] lessons.'],
];
demo.forEach(([title, category, tags, body], i) => {
  const id = `demo-n${i}`;
  data.notes[id] = { id, title, body, category, tags, favorite: i === 0, createdAt: t0 + i * 60000, updatedAt: t0 + i * 60000, demo: true };
});


// Demo records for the other sections. All carry demo:true so they can be cleared together.
// `dueIn` and `dayOffset` are turned into real dates when the starter is installed.
const D = (coll, id, doc) => { data[coll][id] = { id, createdAt: t0, updatedAt: t0, demo: true, ...doc }; };
D('assignments', 'demo-a0', {
  title: 'Analyse three digital products', type: 'Product teardown', status: 'Not Started', priority: 'High', estMin: 120, dueIn: 5,
  stage: '00 · Product Management Foundations', competencies: ['Product Thinking', 'Business Acumen'], submissions: [], draft: '',
  description: 'Pick three digital products you use every week, from three different categories (for example one media app, one marketplace, one tool).\n\nFor each, write half a page covering:\n\n1. Who is it for, and what problem does it solve for them?\n2. How does it make money?\n3. One thing that brings people back.\n4. One outcome its product team is probably trying to move, and why you think so.\n\nMark every claim as either **sourced** (with the source) or **my inference**.',
  objectives: 'Describe a product by the problem it solves instead of by its features. Separate what you know from what you assume.',
  format: 'One document, about 1.5 pages. Paste the text or link to it.',
});
D('teardowns', 'demo-t0', {
  title: 'Example: a language-learning app', category: 'Consumer education', status: 'In progress', competencies: ['Product Thinking', 'UX & Design Thinking'],
  overview: 'This is a demo teardown that shows the level of detail to aim for. It describes a generic habit-based language app, not a specific company, so nothing here is a sourced fact. Replace it with a real product and real sources.',
  audience: 'Casual adult learners who want to feel progress in five to ten minutes a day. Not exam candidates, who need structured depth.',
  problem: 'Learning a language takes months, and motivation collapses within weeks. The user problem is less "I lack lessons" and more "I cannot keep going".',
  value: 'Make daily practice so small and so rewarding that skipping feels worse than doing it.',
  business: 'Typical for the category: free tier with limits or ads, a subscription that removes them. (Inference. Check the real product\'s pricing page.)',
  retention: 'Streaks, reminders, and short sessions. Risk: the streak can become the goal, so people protect the number instead of learning.',
  opportunities: 'Measure and show what the learner can now do (hold a two-minute conversation) instead of only how many days they showed up.',
  recommendations: 'Test a weekly "can-do" check against the streak screen. Success metric: 30-day retention does not fall, and more learners reach the next level.',
});
D('projects', 'demo-p0', {
  title: 'Sample PRD project: study-group finder for university students', status: 'Active', stage: 'Definition', kind: 'Practice',
  competencies: ['Product Discovery', 'Product Planning & Execution'],
  overview: 'A demo project that shows how the sections fit together. The research below is illustrative, not real. In your own project, every insight must come from people you actually spoke to.',
  problem: 'First- and second-year students who want to study with others before exams cannot find classmates on the same course with the same schedule, so they study alone or join group chats that go quiet. (Hypothesis, to be validated.)',
  users: 'Undergraduates in large courses (100+ students) who do not already have a friend group in that course.',
  research: 'PLACEHOLDER. Plan: 5 interviews about the last time they prepared for an exam. Ask what they did, who with, and what went wrong. Do not pitch the idea.',
  solution: 'MVP: a course page where a student posts a session (topic, time, place or link) and others join. No chat, no profiles, no matching algorithm.',
  requirements: '**User story**\nAs a student in a large course, I want to see study sessions for my course this week, so that I can join one without knowing anyone.\n\n**Acceptance criteria**\n- I can see sessions filtered to one course.\n- Each session shows topic, time, place and number joined.\n- I can join and leave in one tap.\n- The host sees who joined.\n\n**Out of scope for the MVP**\nChat, ratings, recommendations, calendar sync.',
  prioritization: 'Left out chat on purpose: students already have chat apps, and it would triple the build. The risky assumption is that students will show up to a session with strangers, so the MVP tests only that.',
  metrics: 'Primary: share of created sessions with 3 or more attendees. Guardrail: no-show rate. Not a success metric: number of sign-ups.',
});
[
  ['What is the difference between an output and an outcome?', 'An output is what the team shipped. An outcome is the change in user or business behaviour that results. PMs are accountable for outcomes.', ['foundations']],
  ['What are the four product risks a PM helps reduce?', 'Value (will people want it), usability (can they use it), feasibility (can we build it), viability (does it work for the business). From Marty Cagan, SVPG.', ['foundations']],
  ['Project manager vs product manager: what does each own?', 'A project manager owns delivery: scope, schedule, budget. A product manager owns the decision of what is worth building and whether it worked.', ['foundations', 'roles']],
  ['Problem space vs solution space?', 'Problem space: who the users are, what they need, and why. Solution space: the specific thing we build. Stay in the problem space until the problem is evidenced.', ['discovery']],
  ['Write the Jobs-to-be-Done statement template.', 'When [situation], I want to [motivation], so I can [expected outcome].', ['discovery', 'framework']],
  ['Why is "Would you use this?" a weak interview question?', 'It asks for a prediction, and people are poor at predicting their own behaviour. Ask about the last time the problem actually happened.', ['research']],
  ['What does an Opportunity Solution Tree connect?', 'One desired outcome, to opportunities (user needs), to solutions, to the experiments that test them. Teresa Torres, Product Talk.', ['discovery', 'framework']],
  ['What makes a problem statement good?', 'It says who has the problem, in what situation, what it costs them, and how we know, without naming a solution.', ['discovery', 'writing']],
].forEach(([front, back, tags], i) => D('cards', `demo-c${i}`, { front, back, tags }));
[
  ['Inspired, by Marty Cagan', 'Book', 'How product teams at strong technology companies work. Start with the chapters on product risks and discovery.', ''],
  ['Continuous Discovery Habits, by Teresa Torres', 'Book', 'The source of the Opportunity Solution Tree and weekly customer interviews.', 'https://www.producttalk.org/'],
  ['The Mom Test, by Rob Fitzpatrick', 'Book', 'Short book on asking interview questions that people cannot answer with polite lies.', ''],
  ['SVPG articles', 'Article', 'Marty Cagan and partners on product teams, discovery and strategy.', 'https://www.svpg.com/'],
].forEach(([title, type, notes, url], i) => D('resources', `demo-r${i}`, { title, type, notes, url, status: 'To Read', topic: 'Foundations', rating: 0, tags: [] }));
[
  [0, 'Lesson', 'What is a product?', 's0m0l0'], [1, 'Lesson', 'Next lesson in Stage 0', ''],
  [2, 'Assignment', 'Start: Analyse three digital products', 'demo-a0'], [3, 'Reading', 'Inspired: chapters on product risk', ''], [4, 'Reflection', 'Weekly reflection in the journal', ''],
].forEach(([dayOffset, kind, title, ref], i) => D('plan', `demo-pl${i}`, { dayOffset, kind, title, ref, done: false, order: i }));

writeFileSync(new URL('../public/starter.json', import.meta.url), JSON.stringify({ app: 'product-lab', schema: 1, contentVersion: CONTENT_VERSION, legacy, data }));
console.log('starter.json:', Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Object.keys(v).length])));
