/**
 * The privacy policy, terms of use and disclosures (approved M6 boards 13a to 13e), in one place:
 * the app shows them under Profile and from the paywall, and the API serves the same words as
 * public web pages (/privacy, /terms, /methodology) for the App Store listing. Plain words,
 * written to say exactly what the app does; edit them here when the app changes.
 *
 * Each document opens with a short version, then one row per question with a one-line answer
 * (the boards' words) and the full answer behind it. Two answers have their own page: what
 * leaves the phone (13d) and what a score is (13e).
 *
 * Pure TypeScript with no React Native imports, so the server can share it: the support address
 * below is the one place it is written, for the app and the public pages alike.
 */
import { formatDate } from './methodology';

/** The date these pages last changed, as YYYY-MM-DD. */
export const LEGAL_UPDATED = '2026-12-10';

/**
 * The public support address: Profile's Email support, the privacy policy, the terms and the
 * API's /support page (the App Store's Support URL) all show this one constant.
 */
export const SUPPORT_EMAIL = 'eshanpost1@gmail.com';

/** Accent colours by name; the app and the web pages each map them to Buddy Dark. */
export type LegalTone = 'sage' | 'sand' | 'terra' | 'muted';
export type LegalIcon = 'phone' | 'send' | 'eye-off' | 'card' | 'scale' | 'database' | 'heart' | 'link';

export type ShortPoint = { icon: LegalIcon; tone: LegalTone; text: string };

/** A question row: the one-line answer, and the full answer behind it. */
export type LegalTopic = {
  kind: 'topic';
  id: string;
  question: string;
  answer: string;
  /** The full answer. Empty when the answer is its own page. */
  paragraphs: string[];
  /** The answer's own page, instead of the paragraphs. */
  page?: 'what-leaves' | 'scores';
};

/** The privacy policy's one switch: usage and crash reports. */
export type LegalSwitch = { kind: 'switch'; id: 'sharing'; question: string; answer: string; paragraphs: string[] };

export type LegalRow = LegalTopic | LegalSwitch;

export type LegalDoc = {
  id: 'privacy' | 'terms';
  /** The document's name, on the hub and the web. */
  title: string;
  /** The top bar's one word. */
  bar: string;
  short: ShortPoint[];
  rows: LegalRow[];
};

/** "Updated Dec 10, 2026." */
export function updatedLine(): string {
  return `Updated ${formatDate(LEGAL_UPDATED)}.`;
}

export const PRIVACY: LegalDoc = {
  id: 'privacy',
  title: 'Privacy policy',
  bar: 'Privacy',
  short: [
    { icon: 'phone', tone: 'sage', text: 'Your stack, scans and answers live on this phone. Sign in only if you want a backup.' },
    { icon: 'send', tone: 'sand', text: 'Only what it takes to look a product up leaves it, never your name.' },
    { icon: 'eye-off', tone: 'terra', text: 'No ads, no selling, no tracking you across apps.' },
  ],
  rows: [
    {
      kind: 'topic',
      id: 'stays',
      question: 'What stays on this phone?',
      answer: 'Almost everything. Delete my data clears it.',
      paragraphs: [
        'Your stack, scan history, avoid list and settings stay on this phone. Your onboarding answers do too, except that while sharing is on, one anonymous event lists how often you train, your goals, what stops you and the product kinds you picked. Your gender and why your goal matters to you never leave this phone.',
        'Signing in is optional, and everything works without it. We never ask for your name, email, phone number, contacts or location.',
        'Profile, Delete my data clears all of it from this phone and starts a new random ID. Deleting the app does the same. Signed in, Delete my data also signs you out, and your backup stays until you delete your account. Neither cancels a subscription: do that in Settings.',
      ],
    },
    {
      kind: 'topic',
      id: 'account',
      question: 'If you sign in?',
      answer: 'A backup on our server. Delete it any time.',
      paragraphs: [
        'You can sign in with Apple or Google, at the end of onboarding or in Profile. Signed in, your stack, scan history, avoid list, settings and onboarding answers (all but your gender and why your goal matters) are backed up to our server a moment after each change, so they come back when you sign in on a new phone. Label photos are never backed up, and neither is your subscription, which Apple keeps.',
        'Our server keeps the backup, an ID that Apple or Google makes for stack, the day the account was made, and a random key for each phone signed in to it. We ask Apple and Google for nothing else: no name, no email address, and there is no password. For Apple, it also keeps a code that lets it end the sign-in when you delete your account.',
        'Our server runs on Cloudflare, and the backup is kept in its database there, until you delete your account. Signed in, RevenueCat gets your account ID in place of the random one, so your plan follows you to a new phone.',
        'Signing out stops the backups and keeps everything on this phone. Profile, Account, Delete account deletes the account and its backup from our server for good, at once, and ends the Sign in with Apple for stack. This phone keeps its own copy until you use Delete my data.',
      ],
    },
    {
      kind: 'topic',
      id: 'leaves',
      question: 'What leaves it, and who gets it?',
      answer: 'Barcodes and label text, to look products up',
      paragraphs: [],
      page: 'what-leaves',
    },
    {
      kind: 'topic',
      id: 'photos',
      question: 'What about label photos?',
      answer: 'The photo stays here. Only its text is sent.',
      paragraphs: [
        'When a product is not found, you can photograph its label. The phone reads the text itself, and only that text goes to our server, never the photo.',
        'Our server asks OpenAI to sort the text into a label. OpenAI may keep it for up to 30 days and never trains on it.',
        'The photos are deleted from this phone once the label is checked.',
      ],
    },
    {
      kind: 'topic',
      id: 'purchases',
      question: 'Purchases?',
      answer: 'Apple and RevenueCat. We never see your card.',
      paragraphs: [
        'Apple takes the payment. We never see your card or your Apple Account.',
        'RevenueCat, which runs our subscriptions, gets a random ID, or your account ID if you sign in, and what you bought, so Restore or signing in finds your plan on a new phone.',
      ],
    },
    {
      kind: 'switch',
      id: 'sharing',
      question: 'Share usage and crash reports',
      answer: 'Anonymous. Off sends nothing to PostHog or Sentry.',
      paragraphs: [
        'While this is on, the app sends anonymous events, such as a scan, whether the product was found and a trial starting, to PostHog, and crash reports to Sentry. They carry a random ID made on this phone, never your name, and are kept for up to 1 year.',
        'We use them only to count what is used and fix what breaks. We never sell them, use them for ads, or track you across other apps and websites.',
        'It is on until you turn it off, in Profile, Privacy. Off sends nothing to PostHog or Sentry. Delete my data keeps your choice and only makes a new random ID.',
      ],
    },
    {
      kind: 'topic',
      id: 'children',
      question: 'Children, changes, questions',
      answer: 'Not for under 13s. Changes are dated.',
      paragraphs: [
        'stack is not meant for children under 13, and we do not knowingly collect anything from them.',
        'When this policy changes, the date at the top changes with it, and anything that changes what leaves your phone is said in the app first.',
        `For questions, email ${SUPPORT_EMAIL}.`,
      ],
    },
    {
      kind: 'topic',
      id: 'who',
      question: 'Who we are, and how to reach us',
      answer: 'One developer. Email us any time.',
      paragraphs: [
        'stack is made by one independent developer, who sells it on the App Store. "We", "us" and "our" in this policy mean that developer.',
        `To ask about your data, or to have us delete anything we keep, email ${SUPPORT_EMAIL}. Delete my data and Delete account in the app work without writing to us.`,
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  id: 'terms',
  title: 'Terms of use',
  bar: 'Terms',
  short: [
    {
      icon: 'card',
      tone: 'sage',
      text: 'Yearly or Monthly, with a free trial when the App Store offers one. Cancel in Settings a day before it renews.',
    },
    { icon: 'scale', tone: 'sand', text: 'A score is our opinion of a product, worked out in public. Not medical advice.' },
    { icon: 'database', tone: 'terra', text: 'Labels can be wrong. Check the pack, and tell us.' },
  ],
  rows: [
    {
      kind: 'topic',
      id: 'subscription',
      question: 'The subscription and the trial',
      answer: 'Renews until you cancel. Apple handles refunds.',
      paragraphs: [
        'stack Pro is offered yearly or monthly. A free trial applies when the App Store offers one. The App Store shows the price and any trial for your country before you buy.',
        'A plan renews automatically, at the same price for the same length, until you cancel. Cancel at least 24 hours before it renews, in Settings, your name, Subscriptions, or from Profile, Subscription. Cancel during the free trial and you are not charged.',
        'Payment is taken by Apple, and Apple handles refunds.',
      ],
    },
    {
      kind: 'topic',
      id: 'scores',
      question: "What a score is, and isn't",
      answer: 'An opinion of a product, never of you',
      paragraphs: [],
      page: 'scores',
    },
    {
      kind: 'topic',
      id: 'data',
      question: 'Where the data comes from',
      answer: 'USDA, NIH, Open Food Facts, your photos',
      paragraphs: [
        "Labels come from USDA FoodData Central, the NIH Dietary Supplement Label Database, Open Food Facts and people's own photos.",
        'When you photograph a label, only the text read from it, never the photo, is sent to our server and then to OpenAI to read it into a label.',
        'Any of them can be wrong or out of date, and a product can change its recipe. Check the pack, and use Report a problem when a label or a score looks wrong.',
      ],
    },
    {
      kind: 'topic',
      id: 'links',
      question: 'Store links and prices',
      answer: 'Prices read by hand, dated. Nothing earned.',
      paragraphs: [
        "Prices in swaps were read by hand from each store's page on the date shown, and may have changed.",
        'Store links are plain links: we earn nothing from them today. If that changes, a paid link says Paid link first.',
      ],
    },
    {
      kind: 'topic',
      id: 'your-account',
      question: 'Your account',
      answer: 'Optional. Delete it any time.',
      paragraphs: [
        'Signing in with Apple or Google is optional: everything works without an account. An account only backs up what is on your phone, so it can come back on another one.',
        'Whoever can sign in to your Apple ID or Google account can see and change your backup, so keep that sign-in to yourself.',
        'Delete your account any time in Profile, Account. That deletes its backup from our server for good. It does not cancel a subscription: do that in Settings.',
      ],
    },
    {
      kind: 'topic',
      id: 'fair',
      question: 'Fair use, no guarantees, Apple',
      answer: "Use it for yourself. Apple's licence applies.",
      paragraphs: [
        'Use stack for yourself. Do not copy the scores in bulk, resell them, or use the app or its server in a way that stops it working for others.',
        'We work to keep stack right and running, but it is provided as it is, without a promise that it is free of errors or always available. As far as the law allows, we are not liable for decisions made from a score.',
        "Apple's standard licence for apps applies along with these terms. By using stack you agree to both.",
        'When these terms change, the date at the top changes with them, and the app says so before a change that affects your plan.',
        `"We" in these terms means stack's developer, who sells it on the App Store. For questions, email ${SUPPORT_EMAIL}.`,
      ],
    },
  ],
};

/** Every question row of both documents, for the answer pages. */
export function findTopic(id: string): { doc: LegalDoc; topic: LegalTopic } | null {
  for (const doc of [PRIVACY, TERMS]) {
    const topic = doc.rows.find((r): r is LegalTopic => r.kind === 'topic' && r.id === id);
    if (topic) return { doc, topic };
  }
  return null;
}

export type WhatLeavesRow = { what: string; why: string; to: string; kept: string; tone: LegalTone };

/** Privacy: what leaves the phone, who gets it and how long it is kept (board 13d). */
export const WHAT_LEAVES = {
  title: 'What leaves it, and who gets it?',
  lede: 'Only these things, and only for the reason next to each.',
  /** Under the list: every service named gets the same care this policy promises (Apple 5.1.1(i)). */
  note: 'Each service named here gets only what its row lists, uses it only to do that job for stack, and protects it at least as well as this policy does. Nothing goes to anyone else.',
  rows: [
    { what: 'A barcode you scan', why: 'To find the label and score it.', to: 'our server, then USDA, NIH or Open Food Facts', kept: 'the product, not who asked', tone: 'sage' },
    { what: 'Text read from a label photo', why: 'Only if you photograph one. The photo itself stays here.', to: 'our server, then OpenAI', kept: 'up to 30 days, never trained on', tone: 'sand' },
    { what: 'A label you choose to share', why: 'Shown to others, with no name, once a second photo agrees.', to: 'our server', kept: 'while the product is listed', tone: 'sand' },
    {
      what: 'Usage events and crash reports',
      why: 'To count what is used and fix what breaks. A random ID, never your name. Off in Privacy.',
      to: 'PostHog, Sentry',
      kept: 'up to 1 year',
      tone: 'muted',
    },
    { what: 'What you bought', why: 'So Restore works on a new phone.', to: 'Apple, RevenueCat', kept: 'while you subscribe', tone: 'muted' },
    // Accounts (Amendment 6): only for someone who signs in.
    {
      what: 'Your backup, if you sign in',
      why: 'Your stack, scans, avoid list and settings, so they come back on a new phone. Under an ID from Apple or Google, never your name or email.',
      to: 'our server',
      kept: 'until you delete your account',
      tone: 'sage',
    },
    // Not on the approved board, which listed five: Report a problem sends data too, so it is listed.
    { what: 'A problem you report', why: 'Only when you send one: the barcode, your reason and note, and the app version.', to: 'our server', kept: 'with no name or ID', tone: 'muted' },
  ] satisfies WhatLeavesRow[],
};

/** Terms: what a score is, and isn't (board 13e). */
export const SCORES = {
  title: "What a score is, and isn't",
  lede: 'Our opinion of a product, from a public method that names every rule, weight and source.',
  parts: [
    {
      title: 'Clean',
      tone: 'sage',
      body: 'Starts at 100 and loses the points each rule sets for what it flags. Every rule shows its evidence and sources. Your avoid list only changes your own copy.',
    },
    {
      title: 'Gains',
      tone: 'sand',
      body: 'How much protein a serving gives, where it comes from, and how many calories it costs. Supplements get no Gains score.',
    },
    { title: 'Safety checks', tone: 'terra', body: 'Five checks on supplement labels, such as banned stimulants and doses over set limits.' },
  ] satisfies { title: string; tone: LegalTone; body: string }[],
  isntLabel: "WHAT IT ISN'T",
  isnt: [
    { title: "A low score doesn't mean a product is unsafe.", body: 'Only that it has more of what the rules flag.' },
    { title: "Scores don't check allergies.", body: 'If you have one, read the pack every time.' },
    { title: "Scores don't know you.", body: 'Not medical advice. Ask a doctor or dietitian.' },
  ],
};

/** The hub (board 13a). */
export const LEGAL_HUB = {
  title: 'Privacy, terms and disclosures',
  lede: `Plain words. Updated ${formatDate(LEGAL_UPDATED)}.`,
  privacy: { title: 'Privacy policy', detail: 'What leaves this phone, and why' },
  terms: { title: 'Terms of use', detail: 'The subscription, and what a score is' },
  method: { title: 'How we score', detail: 'Every rule, weight and source' },
};

export type Disclosure = { id: 'medical' | 'paid' | 'links'; title: string; body: string; icon: LegalIcon; tone: LegalTone };

/** Profile, Privacy, terms and disclosures (board 13a), in the board's order. */
export const DISCLOSURES: Disclosure[] = [
  { id: 'medical', title: 'Not medical advice', body: 'Scores rate products, never you. Ask a doctor about your own health.', icon: 'heart', tone: 'terra' },
  { id: 'paid', title: 'Scores are never for sale', body: 'No brand pays for a score or a place in swaps.', icon: 'scale', tone: 'sage' },
  { id: 'links', title: 'Store links', body: 'Plain links, nothing earned today. If that changes, a paid link says Paid link first.', icon: 'link', tone: 'sand' },
];
