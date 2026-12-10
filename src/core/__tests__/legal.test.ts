import { DISCLOSURES, findTopic, LEGAL_HUB, PRIVACY, SCORES, TERMS, updatedLine, WHAT_LEAVES } from '../legal';

const everyString = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(everyString) : [];

describe('the legal pages', () => {
  it('dates both documents and says they are a draft', () => {
    expect(updatedLine()).toBe('Updated Dec 14, 2026. A plain-words draft, not reviewed by a lawyer.');
    expect(LEGAL_HUB.lede).toBe('Plain words. Updated Dec 14, 2026.');
  });

  it('gives every question a full answer: its own page or paragraphs, never both or neither', () => {
    for (const doc of [PRIVACY, TERMS]) {
      for (const r of doc.rows) {
        const page = r.kind === 'topic' ? r.page : undefined;
        expect(page ? r.paragraphs.length === 0 : r.paragraphs.length > 0).toBe(true);
      }
    }
  });

  it('finds each question row by its id, and nothing else', () => {
    const ids = [...PRIVACY.rows, ...TERMS.rows].filter((r) => r.kind === 'topic').map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(findTopic('photos')?.doc.id).toBe('privacy');
    expect(findTopic('subscription')?.doc.id).toBe('terms');
    // The switch is not a page of its own.
    expect(findTopic('sharing')).toBeNull();
    expect(findTopic('nope')).toBeNull();
  });

  it('puts the usage switch on the privacy policy, between purchases and children', () => {
    expect(PRIVACY.rows.map((r) => r.id)).toEqual(['stays', 'account', 'leaves', 'photos', 'purchases', 'sharing', 'children']);
  });

  it('lists everything that leaves the phone, Report a problem and the backup included', () => {
    expect(WHAT_LEAVES.lede).toBe('Only these things, and only for the reason next to each.');
    expect(WHAT_LEAVES.rows.map((r) => r.what)).toEqual(expect.arrayContaining(['A problem you report', 'Your backup, if you sign in']));
    expect(WHAT_LEAVES.rows).toHaveLength(7);
  });

  it('says what signing in stores, where, and how to delete it, and never claims there is no account', () => {
    const account = findTopic('account')?.topic.paragraphs.join(' ') ?? '';
    expect(account).toContain('no name, no email address');
    expect(account).toContain('Cloudflare');
    expect(account).toContain('Delete account deletes the account and its backup from our server for good');
    expect(findTopic('your-account')?.doc.id).toBe('terms');
    const text = everyString({ PRIVACY, TERMS, WHAT_LEAVES, LEGAL_HUB });
    for (const t of text) expect(t).not.toMatch(/no account|no sign-up/i);
  });

  it('never uses an em dash, and never rates the person', () => {
    const text = everyString({ PRIVACY, TERMS, WHAT_LEAVES, SCORES, LEGAL_HUB, DISCLOSURES });
    expect(text.length).toBeGreaterThan(50);
    for (const t of text) expect(t).not.toContain('—');
    expect(SCORES.isnt.map((x) => x.title)).toContain("Scores don't know you.");
  });
});
