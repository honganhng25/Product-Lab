# Brief: writing lessons for the Product Management Academy

You are writing lessons for a self-study Product Management course inside a personal learning app.
The learner is an undergraduate in Multimedia Communication (strengths: communication, creative
production, visual design, project coordination; no engineering background) preparing for PM
internships. Language: English, plain and direct. The owner's instruction, verbatim: "Collect data
and fact-check every single lines you give, be professional, be concise, be knowledgeable, do not
fake any information."

Files to read first:
- `/home/user/product-lab/scripts/content/_outline.txt` — the whole curriculum, so you know what other lessons cover and do not repeat them.
- `/home/user/product-lab/scripts/content/_example.md` — one finished lesson in the exact file format and house style.

## What to produce

One file per lesson in your stage: `/home/user/product-lab/scripts/content/<lessonId>.md`
(for example `s1m0l0.md`). Skip lessons marked "already written". Format, exactly:

```
summary: One sentence, under 140 characters, saying what the lesson gives the learner.
estMin: 25
sources:
- Author or publisher, Title (year if known) | https://full-url
related:
- Course title (Institution, Coursera) | https://www.coursera.org/...
---
## Learning objectives
...markdown body...
```

Body: 450–750 words of GitHub-flavoured Markdown, with these `##` sections in this order:
1. `## Learning objectives` — 3 bullets, each an observable ability ("Explain…", "Write…", "Choose…").
2. `## The concept` — the idea, why it exists, who it comes from (named, with the work and year when verified). Use a table when comparing things.
3. One or two sections with your own fitting titles: how it is done step by step, when it misleads, limits, or common mistakes. Every framework lesson must say when NOT to use it or how it fails.
4. `## Worked example` — a concrete case. If it is invented, the first words must be "Hypothetical:". Prefer examples from media, education, e-commerce, creator platforms and consumer apps, but vary industries across lessons. A real company may be used only for facts you verified in search this session, with the source listed.
5. `## Key terms` — 3 to 5 terms as a bullet list: `**term** (Vietnamese equivalent): one-line definition`. Give the Vietnamese only where a standard, commonly used translation exists; otherwise write the English term alone. Do not invent translations.
6. `## Practice` — one task the learner does in 20–40 minutes that produces something written. Any user research must be done with real people; never suggest making up answers.
7. `## Check yourself` — 2 or 3 questions that need application, not recall. No answers.
8. `## Reflect` — one question connecting the idea to the learner's own experience.

Style: short sentences. No hype, no filler, no "in today's fast-paced world". No emoji. British
spelling to match the existing lessons (prioritisation, organisation). Do not put a sources list or
links in the body; sources go in the header. Do not use `[[double brackets]]`. Do not address other
lessons by number; say "the lesson on user interviews". Do not start the body with a title heading.

## Fact-checking rules (the most important part)

You have a web search tool: load it with ToolSearch, query `select:WebSearch`, then use it. Use
"standard" mode. Send several searches in one turn when you can.

- Every claim about WHO created something, WHEN, in WHICH work, and every NUMBER or statistic must
  be confirmed by a search result you saw in this session. If you cannot confirm it, delete it or
  restate the point without the unverified detail. An accurate lesson with fewer names is better
  than a fuller one with a wrong attribution.
- No statistics ("70% of features fail") unless you found the primary source; then name it in the
  text and list it. When in doubt, leave the number out.
- No invented quotes. Quote only words you saw in a search result, and keep quotes under 20 words.
- No claims about what a specific company does internally unless verified and sourced.
- Distinguish established practice from one author's opinion: say "Teresa Torres recommends…"
  rather than stating a preference as a law.
- `sources:` lists 2–5 items per lesson. Every URL must be one that appeared in your search results
  in this session — never typed from memory. Prefer primary sources: the originator's own site or
  book page, the Scrum Guide, Nielsen Norman Group, Atlassian, Harvard Business Review, Strategyzer,
  Interaction Design Foundation, W3C, university pages, peer-reviewed papers. Avoid content farms.
  For ideas with an academic origin (Kano, Christensen, Porter, Davenport, Kohavi, etc.) find and
  list the original paper or book.
- `related:` — once per module (not per lesson), search with `allowed_domains: ["coursera.org"]`
  for a course covering that module's topic, and list one real course per lesson from what you
  found, with its real URL. If nothing relevant turns up, write `related:` with no items.
- Google Scholar itself is not reachable from here; do not claim you searched it.

## When you finish

Reply with a short report: files written; any claim you removed or softened because you could not
verify it; anything you are still unsure about. Do not paste the lessons into the report.
