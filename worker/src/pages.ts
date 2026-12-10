/**
 * The public web pages the App Store listing links to: the privacy policy, the terms of use and
 * how stack scores, and a short home page for browsers, which Google's sign-in consent links to. The words are the app's own (src/core/legal.ts and the method built from
 * the rules), so the pages and the app can never say different things. Each question the app
 * shows as a row is a heading here, its one-line answer in bold, then the full answer; what
 * leaves the phone (13d) is a table on /privacy, and what a score is (13e) a section of /terms.
 *
 *   GET /             home: what stack is, with links to the privacy policy and terms
 *   GET /privacy      privacy policy, with what leaves the phone
 *   GET /terms        terms of use, with what a score is and the disclosures
 *   GET /methodology  how stack scores
 */
import { DISCLOSURES, PRIVACY, SCORES, TERMS, updatedLine, WHAT_LEAVES, type LegalDoc, type LegalRow } from '../../src/core/legal';
import { buildMethodology, type Methodology } from '../../src/core/methodology';
import type { Rules } from '../../src/core/rules';

export const PAGE_PATHS = ['/privacy', '/terms', '/methodology'] as const;
export type PagePath = (typeof PAGE_PATHS)[number];

export function isPagePath(path: string): path is PagePath {
  return (PAGE_PATHS as readonly string[]).includes(path);
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const link = (href: string, text: string) => `<a href="${escape(href)}">${escape(text)}</a>`;

/** Buddy Dark, the app's own colours and type sizes, readable on any screen. */
const STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #1C1D20; color: #F2F1EE; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
main { max-width: 680px; margin: 0 auto; padding: 32px 20px 64px; }
nav { display: flex; gap: 18px; flex-wrap: wrap; font-weight: 700; font-size: 15px; margin-bottom: 36px; }
nav a { color: #A7A8AD; text-decoration: none; }
nav a[aria-current="page"] { color: #F2F1EE; }
.mark { color: #F2F1EE; margin-right: auto; letter-spacing: -0.02em; }
h1 { font-size: 30px; line-height: 1.2; letter-spacing: -0.02em; margin: 0 0 12px; }
h2 { font-size: 20px; line-height: 1.3; margin: 40px 0 8px; }
h3 { font-size: 17px; line-height: 1.35; margin: 28px 0 6px; }
p, li { color: #A7A8AD; margin: 0 0 12px; }
strong { color: #F2F1EE; }
.lede { font-size: 18px; color: #F2F1EE; }
.meta { color: #A7A8AD; font-size: 14px; }
.answer { color: #F2F1EE; font-weight: 700; }
ul { padding-left: 20px; }
a { color: #84C2A0; }
table { border-collapse: collapse; width: 100%; margin: 8px 0 16px; }
th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #37393E; vertical-align: top; }
th { color: #A7A8AD; font-weight: 600; font-size: 14px; }
td { color: #A7A8AD; font-size: 15px; }
td:first-child { color: #F2F1EE; font-weight: 700; }
@media (max-width: 560px) {
  thead { display: none; }
  tr { display: block; padding: 10px 0; border-bottom: 1px solid #37393E; }
  td { display: block; padding: 2px 0; border: 0; }
  td[data-label]::before { content: attr(data-label) ": "; color: #F2F1EE; font-weight: 600; }
}
footer { margin-top: 56px; color: #A7A8AD; font-size: 14px; }
`;

function shell(path: PagePath | '/', title: string, body: string): string {
  const nav = (href: PagePath, text: string) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${text}</a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(path === '/' ? title : `${title} · stack`)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<nav><span class="mark">stack</span>${nav('/privacy', 'Privacy')}${nav('/terms', 'Terms')}${nav('/methodology', 'How we score')}</nav>
${body}${path === '/' ? '' : '\n<footer>stack scores protein bars, powders and supplements.</footer>'}
</main>
</body>
</html>
`;
}

function whatLeavesTable(): string {
  const head = '<thead><tr><th>What</th><th>Why</th><th>Who gets it</th><th>How long it is kept</th></tr></thead>';
  const rows = WHAT_LEAVES.rows.map(
    (r) =>
      `<tr><td>${escape(r.what)}</td><td>${escape(r.why)}</td><td data-label="To">${escape(r.to)}</td><td data-label="Kept">${escape(r.kept)}</td></tr>`,
  );
  return [`<p>${escape(WHAT_LEAVES.lede)}</p>`, `<table>${head}<tbody>${rows.join('')}</tbody></table>`].join('\n');
}

function scoresSection(): string {
  return [
    `<p>${escape(SCORES.lede)}</p>`,
    `<p>${link('/methodology', 'How we score')}: every rule, weight and source.</p>`,
    ...SCORES.parts.map((p) => `<h3>${escape(p.title)}</h3><p>${escape(p.body)}</p>`),
    "<h3>What it isn't</h3>",
    `<ul>${SCORES.isnt.map((x) => `<li><strong>${escape(x.title)}</strong> ${escape(x.body)}</li>`).join('')}</ul>`,
  ].join('\n');
}

function rowBody(row: LegalRow): string {
  if (row.kind === 'topic' && row.page === 'what-leaves') return whatLeavesTable();
  if (row.kind === 'topic' && row.page === 'scores') return scoresSection();
  return row.paragraphs.map((p) => `<p>${escape(p)}</p>`).join('\n');
}

function legalBody(doc: LegalDoc): string {
  const parts = [
    `<h1>${escape(doc.title)}</h1>`,
    `<p class="meta">${escape(updatedLine())}</p>`,
    '<h2>The short version</h2>',
    `<ul>${doc.short.map((p) => `<li><strong>${escape(p.text)}</strong></li>`).join('')}</ul>`,
  ];
  for (const row of doc.rows) {
    parts.push(`<h2>${escape(row.question)}</h2>`, `<p class="answer">${escape(row.answer)}</p>`, rowBody(row));
  }
  return parts.join('\n');
}

function methodologyBody(m: Methodology): string {
  const sources = (list: { title: string; detail: string; url: string }[]) =>
    list.length ? `<ul>${list.map((s) => `<li>${link(s.url, s.title)}, ${escape(s.detail)}</li>`).join('')}</ul>` : '';
  const parts = [
    '<h1>How stack scores</h1>',
    `<p class="meta">Method ${escape(m.version)} (rules ${escape(m.rulesVersion)}), updated ${escape(m.updated)}</p>`,
    `<p class="lede">${escape(m.intro)}</p>`,
    '<h2>Reading a score</h2>',
    `<table><tr><th>Score</th><th>Meaning</th></tr>${m.bands.map((b) => `<tr><td>${escape(b.range)}</td><td>${escape(b.meaning)}</td></tr>`).join('')}</table>`,
  ];
  for (const section of m.sections) {
    parts.push(`<h2>${escape(section.label.charAt(0).toUpperCase() + section.label.slice(1))}</h2>`);
    if (section.intro) parts.push(`<p>${escape(section.intro)}</p>`);
    for (const r of section.rules) {
      parts.push(`<h3>${escape(r.title)} (${escape(r.id)}): ${escape(r.points)}</h3>`, `<p>${escape(r.body)}</p>`);
      if (r.note) parts.push(`<p>${escape(r.note)}</p>`);
      parts.push(`<p>Evidence: <strong>${escape(r.gradeLabel)}</strong>. ${escape(r.evidenceNote)}</p>`, sources(r.sources));
    }
  }
  parts.push(`<h2>${escape(m.safety.label)}</h2>`, `<p>${escape(m.safety.intro)}</p>`);
  for (const c of m.safety.checks) parts.push(`<h3>${escape(c.title)}: ${escape(c.sub)}</h3>`, `<p>${escape(c.body)}</p>`, sources(c.sources));
  parts.push(`<h2>${escape(m.weeks.label)}</h2>`);
  for (const w of m.weeks.items) parts.push(`<h3>${escape(w.title)}</h3>`, `<p>${escape(w.body)}</p>`);
  parts.push('<h2>Where the data comes from</h2>', `<ul>${m.data.map((d) => `<li><strong>${link(d.url, d.title)}</strong>: ${escape(d.body)}</li>`).join('')}</ul>`);
  parts.push('<h2>Changes</h2>', `<ul>${m.changes.map((c) => `<li><strong>${escape(c.version)}</strong>, ${escape(c.date)}: ${escape(c.summary)}</li>`).join('')}</ul>`);
  return parts.join('\n');
}

/** The page's HTML; the rules decide what the method page says. */
/** The app's name, as the home page and Google's sign-in consent show it. */
export const HOME_TITLE = 'stack: clean gains';

/** The home page, for a browser that opens the API's address: what stack is, and its two policies. */
export function renderHome(): string {
  return shell(
    '/',
    HOME_TITLE,
    `<h1>${escape(HOME_TITLE)}</h1>
<p class="lede">An iPhone app that scores protein foods and supplements.</p>
<p>Read the ${link('/privacy', 'privacy policy')} and the ${link('/terms', 'terms of use')}.</p>`,
  );
}

export function renderPage(path: PagePath, rules: Rules): string {
  switch (path) {
    case '/privacy':
      return shell(path, PRIVACY.title, legalBody(PRIVACY));
    case '/terms': {
      const disclosures = ['<h2>Disclosures</h2>', ...DISCLOSURES.map((d) => `<h3>${escape(d.title)}</h3><p>${escape(d.body)}</p>`)];
      return shell(path, TERMS.title, `${legalBody(TERMS)}\n${disclosures.join('\n')}`);
    }
    case '/methodology':
      return shell(path, 'How stack scores', methodologyBody(buildMethodology(rules)));
  }
}
