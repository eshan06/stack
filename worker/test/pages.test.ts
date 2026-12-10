import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { DISCLOSURES, PRIVACY, SCORES, SUPPORT_EMAIL, TERMS, WHAT_LEAVES } from '../../src/core/legal';
import { buildMethodology } from '../../src/core/methodology';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { RULES } from '../src/rules';

const deps: Deps = {
  env: env as unknown as Env,
  fetch: async () => {
    throw new Error('the pages never call out');
  },
  now: () => Date.UTC(2026, 11, 7),
};

async function page(path: string, method = 'GET', headers: HeadersInit = {}) {
  const res = await handle(new Request(`https://api.test${path}`, { method, headers }), deps);
  return { res, html: await res.text() };
}

// What Safari and Chrome send when someone opens a page.
const BROWSER = { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };

describe('the public pages', () => {
  // The pages escape what they print, so compare against the escaped text.
  const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;');

  it('serves a home page to a browser: the name, what the app is and both policies', async () => {
    const { res, html } = await page('/', 'GET', BROWSER);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    // The API's JSON answers the same address, so a cache must tell the two apart.
    expect(res.headers.get('vary')).toBe('Accept');
    expect(html).toContain('<title>stack: clean gains</title>');
    expect(html).toContain('<h1>stack: clean gains</h1>');
    expect(html).toContain('<p class="lede">An iPhone app that scores protein foods and supplements.</p>');
    expect(html).toContain('<a href="/privacy">privacy policy</a>');
    expect(html).toContain('<a href="/terms">terms of use</a>');
    // The same page frame as the policies, with no page of the nav marked as this one.
    expect(html).toContain(
      '<nav><span class="mark">stack</span><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/methodology">How we score</a><a href="/support">Support</a></nav>',
    );
    // Its one line says what the app is, so the policies' footer would only say it again.
    expect(html).not.toContain('<footer>');
  });

  it('serves the privacy policy in the words the app shows, with what leaves the phone', async () => {
    const { res, html } = await page('/privacy');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(html).toContain('<h1>Privacy policy</h1>');
    expect(html).toContain('<p class="meta">Updated Dec 10, 2026.</p>');
    expect(html).not.toContain('draft');
    for (const p of PRIVACY.short) expect(html).toContain(esc(p.text));
    for (const r of PRIVACY.rows) {
      expect(html).toContain(`<h2>${esc(r.question)}</h2>`);
      expect(html).toContain(`<p class="answer">${esc(r.answer)}</p>`);
      for (const p of r.paragraphs) expect(html).toContain(`<p>${esc(p)}</p>`);
    }
    for (const r of WHAT_LEAVES.rows) {
      expect(html).toContain(`<td>${esc(r.what)}</td><td>${esc(r.why)}</td>`);
      expect(html).toContain(`<td data-label="Kept">${esc(r.kept)}</td>`);
    }
    // Under the table: every service named protects the data as well as the policy (Apple 5.1.1(i)).
    expect(html).toContain(`<p>${esc(WHAT_LEAVES.note)}</p>`);
    expect(html).toContain(`email ${SUPPORT_EMAIL}`);
    // The table belongs to the privacy policy only.
    expect((await page('/terms')).html).not.toContain(esc(WHAT_LEAVES.rows[0].what));
  });

  it('serves the terms with what a score is and the disclosures', async () => {
    const { html } = await page('/terms/');
    expect(html).toContain('<h1>Terms of use</h1>');
    expect(html).toContain('Yearly or Monthly, with a free trial when the App Store offers one.');
    for (const r of TERMS.rows) {
      expect(html).toContain(`<h2>${esc(r.question)}</h2>`);
      for (const p of r.paragraphs) expect(html).toContain(`<p>${esc(p)}</p>`);
    }
    for (const p of SCORES.parts) expect(html).toContain(`<h3>${p.title}</h3><p>${esc(p.body)}</p>`);
    for (const x of SCORES.isnt) expect(html).toContain(`<strong>${esc(x.title)}</strong> ${esc(x.body)}`);
    expect(html).toContain('<a href="/methodology">How we score</a>');
    for (const d of DISCLOSURES) expect(html).toContain(`<h3>${d.title}</h3><p>${esc(d.body)}</p>`);
    expect(html).toContain(`email ${SUPPORT_EMAIL}`);
  });

  it('serves a support page, the App Store Support URL: the address and how to delete your data', async () => {
    const { res, html } = await page('/support');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(html).toContain('<title>Support · stack</title>');
    expect(html).toContain('<h1>Support</h1>');
    expect(html).toContain(`<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`);
    expect(html).toContain('<a href="/support" aria-current="page">Support</a>');
    expect(html).toContain('<h2>Delete your data</h2>');
    expect(html).toContain('Profile, Delete my data');
    expect(html).toContain('Profile, Account, Delete account');
    expect(html).toContain('Cancel in Settings, your name, Subscriptions');
  });

  it('serves the method built from the rules, with every rule and source', async () => {
    const { html } = await page('/methodology');
    const m = buildMethodology(RULES);
    expect(html).toContain(`Method ${m.version} (rules ${m.rulesVersion})`);
    for (const r of m.sections.flatMap((s) => s.rules)) expect(html).toContain(`(${r.id}): `);
    for (const s of m.sections.flatMap((x) => x.rules).flatMap((r) => r.sources)) expect(html).toContain(`href="${s.url.replace(/&/g, '&amp;')}"`);
  });

  it('escapes what it prints and marks the page open in the menu', async () => {
    const { html } = await page('/terms');
    expect(html).toContain('<a href="/terms" aria-current="page">Terms</a>');
    expect(html).not.toMatch(/<h2>[^<]*[<>][^<]*<\/h2>/);
    expect(html).toContain('&#39;');
  });

  it('answers HEAD without a body and refuses other methods', async () => {
    const head = await page('/privacy', 'HEAD');
    expect(head.res.status).toBe(200);
    expect(head.html).toBe('');
    expect((await page('/privacy', 'POST', { 'content-type': 'application/json' })).res.status).toBe(405);
  });
});
