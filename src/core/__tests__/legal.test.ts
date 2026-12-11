import { DISCLOSURES, findTopic, LEGAL_HUB, PRIVACY, SCORES, SUPPORT_EMAIL, TERMS, updatedLine, WHAT_LEAVES } from '../legal';

const everyString = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(everyString) : [];

describe('the legal pages', () => {
  // Oracle: Apple's guideline 2.1(a) (no placeholder or draft content) and 5.1.1(i) (the policy
  // says who to contact, and that third parties give the same protection).
  it('dates both documents, with no draft wording', () => {
    expect(updatedLine()).toBe('Updated Dec 10, 2026.');
    expect(LEGAL_HUB.lede).toBe('Plain words. Updated Dec 10, 2026.');
    const text = everyString({ PRIVACY, TERMS, WHAT_LEAVES, LEGAL_HUB });
    for (const t of text) expect(t).not.toMatch(/draft|lawyer/i);
  });

  it('says who "we" are and gives the support address, in the policy and the terms', () => {
    expect(SUPPORT_EMAIL).toBe('eshanpost1@gmail.com');
    const who = findTopic('who')?.topic.paragraphs.join(' ') ?? '';
    expect(who).toContain('one independent developer');
    expect(who).toContain('"We", "us" and "our" in this policy mean that developer');
    expect(who).toContain(SUPPORT_EMAIL);
    expect(findTopic('children')?.topic.paragraphs.join(' ')).toContain(`email ${SUPPORT_EMAIL}`);
    expect(findTopic('fair')?.topic.paragraphs.join(' ')).toContain(`email ${SUPPORT_EMAIL}`);
    // Report a problem can't be answered (it strips email addresses), so it is no longer the contact.
    expect(everyString({ PRIVACY, TERMS }).join(' ')).not.toContain('For questions, use Profile, Report a problem');
  });

  // Oracle: Apple's guideline 5.1.2(i) (name the AI service personal data goes to). Rejects terms
  // or a policy that send label text to OpenAI without saying so.
  it('names OpenAI, and that only label text goes to it, in the terms and the privacy policy', () => {
    expect(findTopic('data')?.topic.paragraphs.join(' ')).toContain('only the text read from it, never the photo, is sent to our server and then to OpenAI');
    expect(findTopic('photos')?.topic.paragraphs.join(' ')).toContain('Our server asks OpenAI');
    expect(WHAT_LEAVES.rows.find((r) => r.what === 'Text read from a label photo')?.to).toBe('our server, then OpenAI');
  });

  it('says every service named protects the data as well as this policy does', () => {
    expect(WHAT_LEAVES.note).toContain('protects it at least as well as this policy does');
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

  it('puts the usage switch on the privacy policy, between purchases and children, and who we are last', () => {
    expect(PRIVACY.rows.map((r) => r.id)).toEqual(['stays', 'account', 'leaves', 'photos', 'purchases', 'sharing', 'children', 'who']);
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
