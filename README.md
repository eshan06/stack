# stack

A barcode scanner for people who lift.
Point your phone at a protein bar or a tub of protein and get two scores from its label, each from 0 to 100.
- **Clean** rates what else comes with the protein: added sugars, saturated fat, sodium, dyes, additives and sweeteners.
  A protein food (5 g of protein per 100 kcal or more) is rated per serving; any other food, from chips to soda, per 100 g with the published Nutri-Score 2023 formula, on the same 0 to 100 scale.
- **Gains** rates how useful the protein is for building muscle.

"stack" is a working name.

This is milestone 6 with the commit-version onboarding: a hard paywall, an onboarding that builds a plan from your answers, and a closed beta, on top of your stack, the products you take saved on the phone, with a stack score, a weekly score and a Progress chart, on top of swaps, supplement mode, safety checks and label photos.
Every rule is data with an evidence grade and a source, the method is public and versioned, and 100 real products pin both scores, plus 50 supplement labels pin the safety checks.
The app is one Expo app for iPhone and Android; a small API (a Cloudflare Worker, in `worker/`) looks products up and serves the rules.
There is a hard paywall (see "Subscriptions"), and an optional account, with Apple or Google, that backs the stack up so it comes back on a new phone (see "Accounts").

## What it does

- **Scan:** the camera reads UPC-A, UPC-E, EAN-13 and EAN-8 barcodes, normalized to one form (`src/core/barcode.ts`).
- **Look it up:** the API asks [USDA FoodData Central](https://fdc.nal.usda.gov) first, then the [NIH Dietary Supplement Label Database](https://dsld.od.nih.gov), then [Open Food Facts](https://world.openfoodfacts.org).
- **Supplement mode:** the switch under the camera looks a barcode up as a supplement, in the NIH Dietary Supplement Label Database.
  The result keeps the Clean score and adds five safety checks, as a list and never a score: testing seal, heavy metals, proprietary blend, caffeine and banned stimulants.
  Each check shows the lines on the label that decided it, how we rate it, and its sources.
- **Label photo:** for a barcode no database has, or a product with none, two photos (the facts panel and the ingredient list) are read on the phone, with Apple Vision or ML Kit.
  Only the text goes to the API, which sorts it into fields; you check them before anything is scored.
  With a barcode, and signed in, the checked label is sent to the API, and other people see it, marked as contributed by a user, with the date and no name, once a second person's photo of it agrees on caffeine, blends and banned stimulants.
  Until then it scores only for you.
- **Result:** the Clean score with what it deducted for and why, the Gains score, and what is good about the product.
  Every flag opens its detail: why the rule exists, how strong the evidence is, and links to its sources.
  A food whose record lacks its sugars, saturated fat or sodium per 100 g is scored on the rest, and the result says which value is not on file and that the real score could be lower.
  One with no calories, or none of those three, says "Not enough label data" instead of a guessed score.
- **Avoid list:** seed oils, erythritol, sugar alcohols and carrageenan are off by default.
  Each one you pick takes 5 points off your own Clean score and is marked on the Result; the standard score never changes.
  Sweeteners can be switched off for your score too.
- **Swaps:** a bar, powder, shake or pre-workout gets "Find a better alternative": cleaner picks of the same kind and protein form that never score worse, ranked by price per gram of protein (price per serving for pre-workouts).
  Priced picks come from a hand-checked catalog of 100 products ([catalog/catalog.json](catalog/catalog.json)), each with its store page, pack and the day its price was read.
  Cleaner products with no checked price yet come from the label databases and open a web search.
  Store links are plain links: no affiliate program is set up, and Amazon is never a store.
  A store button only opens the store.
  Back in the app, it asks "Did you buy it?": Yes records a "swap made" on the phone and, when the product swapped away from is in the stack, puts the pick in its place, with Undo; Not yet records nothing.
- **How we score:** the whole method in the app, rule by rule, with its version and change log.
- **Home:** this week's score above a week strip, your stack score with the one swap that would raise it most ("fix this first"), and your recent scans.
  Tapping the stack score opens the score pane: the score and what the best swap lands it on, this week's Clean score, the stack's Gains average, its added sugar, your scans and swaps, the dyes and sweeteners on its labels, and how much each product pulls the average up or down.
- **Your stack:** "Add to stack" on any result, or a pick from your scans, saves a product on the phone.
  The stack score is the average Clean score of what is in it; Gains is shown beside it.
  Swipe a product to remove it; every save and remove can be undone and is kept in the scan log, so the score's history can be drawn.
- **Weekly score:** the average Clean score of the products you scanned that week (Sunday to Saturday, in the phone's time zone then), each counted once; a product you swapped away from counts as its swap.
  A week of fewer than 3 products is drawn hollow, and a week with no scans is a gap.
- **Progress:** this week and your stack side by side, a Clean or Gains chart of every week (12 weeks or All) with the stack score as a step line behind it, and every week, which opens the products it averaged.
  Past weeks are worked out again under today's rules and avoid list; a rules change that moved a score marks the day with a tick and a note.
- **Monthly check-in:** every 4 weeks, counted from the week you installed, one local notification at 10:00 on a Sunday: "Your stack, a month on." with the stack score then and now and the scans in those 4 weeks.
  A tap opens Progress on that month: the score as the 4 weeks began and ended, what came into the stack or left it, the swap to make now, and the 4 weeks shaded on the chart.
  It is asked for with the trial reminder, on the same screen and with the same one system prompt, comes only after a yes, and is switched in Profile, Notifications.
  It is scheduled on the phone, three ahead, and worked out again whenever the log changes, so it needs no server.
- **Scan history:** every scan, newest first, by day.
- **Share card:** your stack score and its products as an image, for Instagram Stories or the share sheet (see "Instagram Stories" below).
- **Report a problem:** sends the barcode, app and rules versions and your note; nothing about you.
- **Onboarding:** one easy tap first (which fits you: male, female or prefer not to say), then a real scan, then one-tap questions asked by the mascot in a speech bubble (how often you train, how many labels you read a week, what stops you, what you take, what you are after, and why it matters), each pick said back, then a plan built from the answers, leading with your stack's Clean score today (a beta placeholder) and after its swaps (worked out from the catalog), then Save your progress (optional, with Not now as easy as signing in), before the paywall.
  The weekly count is the commitment: it comes back on Building and the plan, and Home counts this week's labels toward it.
  The why comes back on Building and the plan; the gender only words the plan's training row.
  The result leads with the most tangible goal picked (looking leaner, building muscle, more energy, feeling better last) and shows a second one under it.
  The answers stay on the phone, and in the backup for someone who signs in, except the gender and the why, which never leave the phone; Delete my data forgets them all.
  After the why, "Your stack, one swap a week." draws the stack's Clean score after each swap and says each goal and the why back with what stack does about it on every label.
  Two of its numbers are placeholders, kept in the public release by the project owner's choice (see "Placeholder numbers").
- **Your data:** your stack, scan history, avoid list and settings stay on the phone, and "Delete my data" removes them.
  The paywall's footer opens it too ("Your data"), or Account when signed in, so signing out and deleting the account or the phone's data never wait for a plan.
  The scan log is a SQLite file on the phone (`src/data/scanLog.ts`).
- **Support:** Profile's Email support, the privacy policy, the terms and the API's `/support` page give one address, `SUPPORT_EMAIL` in `src/core/legal.ts`.
- **Save your progress:** after the result and before the paywall, and later from Profile, Sign in with Apple or Google backs all of that up, a moment after each change.
  Signing in is never required; on a new phone, Welcome's "Already have an account? Sign in" brings the stack back (see "Accounts").

The method, with every rule, number and source, is in [docs/methodology.md](docs/methodology.md).
The 100 hand-scored products, with worked examples, are in [docs/golden-set.md](docs/golden-set.md).
How swaps are picked is in [docs/swaps.md](docs/swaps.md).

## Rules are data

All scoring numbers live in one versioned file, [rules/rules.json](rules/rules.json): weights, thresholds, ingredient match lists and wording, never code.
The scoring engine in `src/core/` is plain TypeScript that both the app and the API run.
The app ships a copy of the rules for its first launch, asks the API for the current rules on every launch, and keeps the last good copy on the phone.
So a changed weight reaches every phone on its next launch, with no app release.

To change a rule:
1. Edit `rules/rules.json`, raise its `version`, and add an entry at the top of `changes` saying what changed.
2. Run `npm run docs:methodology` to regenerate `docs/methodology.md`, and update the golden expectations the change moves.
3. Deploy the API.

## Run it

You need Node.js 20 or later, and Xcode (for iPhone) or Android Studio (for Android).

Start the API on your Mac first.
It runs locally with `wrangler dev` and a local D1 database; nothing here needs a Cloudflare account.

```sh
cd worker
npm install
cp .dev.vars.example .dev.vars   # USDA_API_KEY=DEMO_KEY, data.gov's public demo key; OPENAI_API_KEY is optional
npm run db:migrate:local
npm run dev                       # http://localhost:8787
```

Food lookups read USDA's bulk download from D1 first (see "USDA bulk data" below), so most need no USDA API call; without it loaded, every USDA lookup calls the API.
`DEMO_KEY` allows only a few USDA lookups an hour; past that, a barcode the API has not answered for yet says the lookup is down, and never falls through to another source.
For more, get a free key at [api.data.gov](https://api.data.gov/signup/) and put it in `.dev.vars`, which git ignores.
Label photos need an OpenAI API key in `OPENAI_API_KEY` in `.dev.vars`; without one, reading a label says the reader is unavailable.
To try label photos without a key, start the API with `npx wrangler dev --var LABEL_READER:fixture`: it answers every facts panel with one recorded label.

Then, from the repository root, in a second terminal:

```sh
npm install
npm run ios          # builds and opens the app in the iOS Simulator
npm run android      # builds and opens the app on an Android emulator or phone
```

The app finds the API at `EXPO_PUBLIC_API_URL`, read when the JavaScript is bundled, and `http://localhost:8787` when it is not set, which is right for the iOS Simulator.
The Android emulator reaches the Mac at `10.0.2.2`: start it with `EXPO_PUBLIC_API_URL=http://10.0.2.2:8787 npm run android`.

The simulator has no camera, so open a product with the test link instead of scanning:

```sh
xcrun simctl openurl booted stack://lookup/0888849000470
xcrun simctl openurl booted "stack://lookup/0842595133387?mode=supplement"   # a supplement
```

For label photos, add the two sample photos in `.maestro/media/` to the simulator's library (`xcrun simctl addmedia booted .maestro/media/*.jpg`) and choose them instead of taking photos.

## Run it on your phone

The app runs on your own phone as a development build, which you build on your Mac.
Nothing here needs a paid account.

### Reach the API over Wi-Fi

The phone and the Mac must be on the same Wi-Fi network.
`npm run dev` already listens on every network interface, not only on the Mac itself.

1. Find the Mac's local name with `scutil --get LocalHostName`; the address is that name plus `.local`, for example `http://my-mac.local:8787`.
   The Mac's Wi-Fi IP address works too (System Settings, Wi-Fi, Details).
2. Check it from the phone's browser: `http://my-mac.local:8787` should answer with the API's name and rules version.
   If it does not, allow incoming connections for `workerd` in the Mac's firewall (System Settings, Network, Firewall).
3. Build the app with that address, as in the steps below: `EXPO_PUBLIC_API_URL=http://my-mac.local:8787 npx expo run:ios --device`.
   If you then run Metro on its own, start it the same way: `EXPO_PUBLIC_API_URL=http://my-mac.local:8787 npx expo start`.

Plain `http` is fine here.
iOS allows it for `.local` names and local IP addresses, and Android allows it in debug builds.
A release build on Android needs the deployed API, which is `https`.
If iOS asks whether stack may find devices on your local network, allow it.

### iPhone

1. Plug the iPhone into the Mac and unlock it.
   On the iPhone, turn on Developer Mode: Settings, Privacy & Security, Developer Mode, then restart when asked.
2. Run `npx expo prebuild --platform ios`, then open `ios/stack.xcworkspace` in Xcode.
3. In Xcode, select the `stack` target, open Signing & Capabilities, tick "Automatically manage signing" and pick your Team.
   A free Apple ID works: add it under Xcode, Settings, Accounts, and it shows up as a "Personal Team".
   A Personal Team cannot sign in with Apple, so start the prebuild and run commands with `STACK_PERSONAL_TEAM=1` (see "Accounts").
4. If Xcode says the bundle identifier is taken, change `ios.bundleIdentifier` in `app.json` to something unique to you (for example `com.yourname.stack`), then run `npx expo prebuild --platform ios --clean` and go back to step 3.
5. Run `EXPO_PUBLIC_API_URL=http://my-mac.local:8787 npx expo run:ios --device` and pick your iPhone.
   For a build that runs without Metro, add `--configuration Release`; it still needs the API.
   For the closed beta's paywall skip, start the command with `STACK_BETA=1` (see "Closed beta").
6. The first time, the iPhone refuses to open an app from a new developer.
   Trust it under Settings, General, VPN & Device Management, then open stack.

With a free Apple ID the app stops opening after 7 days; run step 5 again to renew it.

### Android

1. On the phone, turn on Developer options (tap Build number seven times in Settings, About phone), then turn on USB debugging.
2. Plug the phone in and accept the "Allow USB debugging" prompt.
3. Run `EXPO_PUBLIC_API_URL=http://my-mac.local:8787 npx expo run:android --device` and pick your phone.

### Instagram Stories

The share card goes to Instagram Stories only when the app is built with a Meta app ID, which Instagram asks for as `source_application`:

```sh
EXPO_PUBLIC_META_APP_ID=<your Meta app ID> npx expo run:ios --device
```

Create the ID at [developers.facebook.com](https://developers.facebook.com/apps): a Meta app of any type, with no products added, gives an App ID.
It is public (it is in the app), but it is not committed here.
Without it, or without Instagram on the phone, the button reads "Share image" and opens the system share sheet, which can also post to Instagram.
With it and Instagram installed, the button reads "Share to Stories" and opens Instagram's story editor with the card as a sticker on the app's dark background.
Only iOS is built: on Android, React Native's share sheet carries the text but not the image, so sharing there is left for the Android work.

## Swaps catalog

[catalog/catalog.json](catalog/catalog.json) is data, like the rules: the app ships a copy, asks the API for the current one on every launch, and keeps the last good copy.
`parseCatalog` (`src/core/catalog.ts`) refuses a catalog with an Amazon link, a link that is not `https`, a barcode that is not the canonical code a scan gives, a duplicate barcode, or a food label missing a line Clean deducts for.

Prices are read by hand from each store's public product page; nothing scrapes a store or calls a retailer API.
A price is shown as old after 30 days and leaves the swaps after 60.
Re-check prices every week:

```sh
(cd worker && npm run prices:stale)              # entries checked more than 7 days ago, oldest first, with their store pages
(cd worker && npm run prices:stale -- 2027-01-15)
```

Open each page, update `amount`, `inStock` and `checked` in the catalog, raise its `version`, and deploy the API.

The no-price picks are built from the two label databases' public bulk downloads, scored with the same engine, and loaded into D1:

```sh
cd worker
npm run candidates:build -- --usda <FoodData_Central_branded_food_csv_*.zip> --dsld <DSLD-full-database-JSON.zip>
npm run candidates:load:local
```

The build needs `python3`; its output (`worker/.candidates/`) is not committed.
Run it again when either database publishes a release, or when the app starts reading a label line the stored rows lack (rules 1.3 added the per-100 g lines); any other rules change needs no rebuild, because the API scores the stored rows again.

### USDA bulk data

Food lookups read USDA FoodData Central's Branded Foods from its bulk download, the same download the no-price picks read, loaded into D1:

```sh
cd worker
npm run usda:build -- --usda <FoodData_Central_branded_food_csv_*.zip>
npm run usda:load:local
```

It keeps the newest record for every barcode, in the shape the USDA API gives, so a barcode reads the same either way; the API is asked only for barcodes the download lacks.
The build needs `python3` and takes a few minutes; its output (`worker/.usda/`) is not committed.
Run it again, and load it, whenever USDA publishes a Branded Foods release on its [download page](https://fdc.nal.usda.gov/download-datasets): loading replaces the previous release's rows, and lookups keep being answered while it loads.
The 2026-10-29 release has 428,603 barcodes, 397 MB in D1 (table and index); loading it writes about 860,000 rows.

## The API

`worker/` is a Cloudflare Worker with a D1 database (Cloudflare's SQLite).

| Route | What it does |
|---|---|
| `GET /v1/products/:barcode` | Looks a barcode up in USDA (its bulk download, then its API), then DSLD, then Open Food Facts, and says which source answered; at most 30 a minute from one connection |
| `GET /v1/rules` | The current rules, with an ETag derived from their content; an unchanged copy is an empty 304 |
| `GET /v1/catalog` | The swap catalog, with an ETag; an unchanged copy is an empty 304 |
| `GET /v1/candidates/:category/:form?gains=N` | Cleaner no-price candidates of one kind, scored with the current rules, and how many clear each test; `/v1/candidates/preworkout?passed=N` for pre-workouts |
| `POST /v1/reports` | Stores a "Report a problem": barcode, reason, note, app and rules versions; at most 5 a minute from one connection |
| `GET /v1/supplements/:barcode` | Supplement mode: the label as Supplement Facts from DSLD, else one someone photographed and checked; at most 30 a minute from one connection |
| `POST /v1/label-text` | Sorts the text read from two label photos into fields with a language model (OpenAI, behind a small reader interface); text only, never a photo; at most 6 a minute from one connection, and `LABEL_READS_PER_DAY` (500) a day for everyone together, past which it answers 503 `reader-busy` |
| `POST /v1/labels` | Needs a signed-in session. Stores a checked label (at most 64 KB) as the account's one submission for that barcode (the latest 20 per barcode), with the date, app version and a keyed one-way hash of the account ID; served to others only once two different accounts agree on its caffeine, blend and banned-stimulant results; `LABEL_CONTRIBUTIONS_PER_DAY` (200) a day for everyone together, past which it answers 503 `labels-busy` |
| `POST /v1/account/sign-in` | Checks an Apple or Google identity token (signature, audience, issuer, expiry and nonce) and answers a session; makes the account unless the app asks only to find one; at most 10 a minute from one connection |
| `GET /v1/account` | The signed-in account and its backup's revision |
| `GET /v1/account/backup`, `PUT /v1/account/backup` | The backup: read it, or save it on top of the revision it names (409 when another phone saved first); the server reads it with the app's own parser (`src/core/backup.ts`) and keeps only what that reads, at most 7 MB |
| `POST /v1/account/sign-out` | Ends this phone's session |
| `DELETE /v1/account` | Deletes the account, its backup and its sessions, and revokes the Sign in with Apple |

Every POST body must be JSON, sent as `application/json`; anything else is answered 415, so no web page can make its visitors' browsers call the API without a CORS preflight, which the API never answers.
Sign-out is the one exception: it has no body, and its bearer token already needs that preflight.
Each route reads a body only up to its limit (4 KB for a report, 40 KB for label text, 96 KB for a label, 16 KB for a sign-in) and answers 413 past it, without reading the rest.

The ten-label check (`worker/test/tenLabels.test.ts`) replays recorded on-device text and recorded model answers for ten DSLD pre-workouts through `POST /v1/label-text` and pins how many amounts and ingredients were read right.
It makes no network calls.
`npm run labels:live` in `worker/` runs the same comparison against the live model and DSLD; it needs `OPENAI_API_KEY` (environment or `.dev.vars`) and is never part of `npm test` or CI.

Each source's records are kept as fetched, in their own table.
Open Food Facts data is never merged with the others and always travels with its attribution.
Every app user reaches Open Food Facts through the API, so the API keeps to its limit of 15 product reads a minute for everyone together, and answers "busy, try again in N seconds" past it.
Supplement labels from DSLD are kept in their own table, apart from food lookups.
The label reader uses OpenAI's Responses API with a strict JSON Schema and `store: false`; the model is `OPENAI_MODEL` in `wrangler.jsonc`.
A read takes 2 to 6 seconds; the API gives up after 30 and the app after 35.
In a test on ten pre-workout labels, reading cost about $0.39 per 1,000 labels at the model's listed price; the API logs each read's token counts, never its text.
Answers are cached in D1: USDA and DSLD records for a month, Open Food Facts records for a week; a barcode USDA or DSLD lacks is asked again after a week, and one Open Food Facts lacks after a day, so a scan rarely costs an upstream call.
A lower source answers only when the ones before it said they lack the barcode, never because one did not answer.
When USDA or DSLD does not answer (over its rate limit, a server error, or no answer in 8 seconds), its last answer stands, however old: the record it gave, or that it lacked the barcode.
With no last answer, the lookup says it failed (502), and the app shows "Lookup is down" with Try again; so the same barcode never gets another source's record, or another score, because an upstream was busy.
Supplement mode does the same: a label photo someone checked never stands in for a DSLD label DSLD did not send.

### Deploying the API

Deploying is a separate step, taken by the project owner; nothing in this repository deploys on its own.

1. Create a Cloudflare account.
   The free Workers plan is enough for a small beta without USDA's bulk data (step 5), which does not fit its 500 MB database; subscribe to Workers Paid ($5 a month) to load it.
2. Get a data.gov API key at [api.data.gov/signup](https://api.data.gov/signup/).
3. In `worker/`, log in: `npx wrangler login`.
4. Create the database: `npx wrangler d1 create stack`, and put the `database_id` it prints into `wrangler.jsonc` (it already holds the id of the project owner's deployed database; replace it if you deploy your own).
5. Create its tables: `npx wrangler d1 migrations apply stack --remote`, then load the no-price swap candidates (see "Swaps catalog") with `npm run candidates:load:remote` and USDA's bulk data (see "USDA bulk data") with `npm run usda:load:remote`.
   The bulk data fits the Workers Paid plan's included D1 storage (5 GB) and writes (50 million rows a month) with room to spare, so it adds nothing to the $5 a month.
   On the free plan, skip `usda:load:remote`: a food barcode not yet cached is then asked of USDA's API, which allows 1,000 requests an hour for one key.
   The no-price candidates fit the free plan: loading a build from the 2026-10-29 USDA and 2026-01-10 DSLD releases wrote 3,086 rows (12,347 row writes with their indexes, of 100,000 a day) and left the database at 7.6 MB.
6. Store the keys as secrets, never in a file: `npx wrangler secret put USDA_API_KEY`, then `npx wrangler secret put OPENAI_API_KEY` for label photos, and `npx wrangler secret put SUBMITTER_SECRET` (any long random string) so shared labels can tell the accounts that sent them apart; without it `POST /v1/labels` answers 503.
   For accounts (see "Accounts"), also `ACCOUNT_SECRET` (any long random string, which seals Apple's tokens in the database), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SIGN_IN_KEY` (the whole `.p8` file) and `GOOGLE_IOS_CLIENT_ID`; without them, signing in with that provider answers 503.
   Never set `ACCOUNT_TEST_MODE` in production: it signs anyone in as anyone.
7. In `wrangler.jsonc`, check that `OFF_USER_AGENT` names the app's version and a way to reach the project, as Open Food Facts asks: `stack/0.4.0 (https://github.com/eshan06/stack)`.
8. Check the five rate limits in `wrangler.jsonc`: `REPORT_LIMITER` allows 5 reports or shared labels a minute, `LOOKUP_LIMITER` allows 30 product or supplement lookups a minute, `LABEL_LIMITER` allows 6 label reads a minute and `SIGN_IN_LIMITER` 10 sign-ins a minute, each from one connection, and `ACCOUNT_LIMITER` allows 60 account calls a minute for one account.
   All are declared there, so deploying creates them; give each a `namespace_id` that no other Worker on your account uses.
   Never set `LABEL_READER` in production: it is for local testing only.
9. Deploy: `npm run deploy`.
   Wrangler prints the address, such as `https://stack-api.<your-subdomain>.workers.dev`.
10. Build the app with `EXPO_PUBLIC_API_URL` set to that address.

The first deploy that searches USDA for both the 12- and 13-digit form of a barcode needs one more step.
Barcodes USDA missed before it are remembered as misses for a week, so clear them once, in `worker/`, right after deploying: `npx wrangler d1 execute stack --remote --command "DELETE FROM source_misses WHERE source = 'usda'"`.

To turn Open Food Facts off in an emergency, set `OFF_READS_PER_MINUTE` to `0` and deploy; lookups it would have answered say "busy" instead.

## Subscriptions

stack is a paid app with a hard paywall: after Welcome and the onboarding questions, the paywall shows, and the app opens once a plan is active.
There are two plans, Yearly at $29.99 with a 3-day free trial and Monthly at $9.99 with none.
The app never hard-codes a price: every price, the trial and its length come from the store.

| Plan | Product ID | Price | Free trial |
|---|---|---|---|
| Yearly | `stack.pro.yearly` | $29.99 a year | 3 days, for new subscribers only |
| Monthly | `stack.pro.monthly` | $9.99 a month | none |

The trial reminder is one local notification, scheduled on the phone the day before the first charge, so it needs no server and no push certificate.
The monthly check-in (above) shares its permission: one ask, right after the trial starts.

### Try it locally

Debug builds on the iOS Simulator sell the plans through local StoreKit testing, from `store/Stack.storekit`, with no Apple Developer account, App Store Connect or RevenueCat.
`npm run ios` sets this up (`plugins/withLocalStoreKit.js`); purchases, cancelling and the trial running out happen on the simulator only, and nothing is charged.
Development builds also take these links (`src/data/devPass.ts`), which tests use:

| Link | What it does |
|---|---|
| `stack://dev/open` | Skips Welcome, onboarding and the paywall, as if a plan were active |
| `stack://dev/trial`, `stack://dev/ended` | A running trial; a trial that lapsed yesterday |
| `stack://dev/fresh` | Forgets every local test purchase and the onboarding answers |
| `stack://dev/cancel`, `stack://dev/expire` | Cancels the local test subscription; makes it run out now |

`launchApp: clearState: true` in Maestro reinstalls the app, which also clears the local test purchases, so a flow cannot test a restore that finds a plan.
To check one by hand, buy a plan, then delete only the app's saved data (its `RCTAsyncLocalStorage_V1` folder in the simulator's data container) and tap Restore a purchase on Welcome.

### Going live: services to set up

Release builds need these, set up by the project owner; none of their keys are committed.

1. **Apple Developer Program and App Store Connect.**
   Enroll, create the app with bundle ID `app.stackscan.stack`, and accept the Paid Apps agreement (with tax and banking) in Business.
   Under Subscriptions, create one subscription group with the two products above, using exactly those product IDs.
   Give Yearly an introductory offer: free, 3 days, for new subscribers.
   Add each product's display name, description and review screenshot (the paywall), and submit them with the first build.
   Use a Sandbox tester (Users and Access, Sandbox) to buy on a real phone before release; TestFlight purchases are free sandbox purchases too.
2. **RevenueCat.**
   Create a project and an iOS app with the bundle ID and an App Store Connect API key (or the in-app purchase key) so it can read purchases.
   Import the two products, create the entitlement `pro` and attach both, and make the `current` offering hold Yearly as its Annual package and Monthly as its Monthly package.
   Build with the public iOS SDK key in `EXPO_PUBLIC_REVENUECAT_IOS_KEY`; with it set, the app sells through RevenueCat instead of StoreKit directly (`src/data/purchases/`).
3. **PostHog** (anonymous beta metrics): create a project and build with `EXPO_PUBLIC_POSTHOG_KEY` (and `EXPO_PUBLIC_POSTHOG_HOST` if not PostHog US).
4. **Sentry** (crash reports): create a React Native project and build with `EXPO_PUBLIC_SENTRY_DSN`; set `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` in the build environment so symbols upload and crash reports are readable.
   Without a key, analytics and crash reporting are off, and their libraries are never loaded; people can also turn both off in Privacy.
5. **Sign in with Apple and Google** (see "Accounts" for what each is for).
   In the Apple Developer account, turn on the Sign in with Apple capability for the App ID `app.stackscan.stack`, and create a Sign in with Apple key (Keys, with Sign in with Apple enabled for that App ID); note its key ID and the team ID, and download the `.p8` once.
   In Google Cloud, create an OAuth client of type iOS for the bundle ID `app.stackscan.stack`, and set up its OAuth consent screen with only the `openid` scope, the API's address as its home page, and its `/privacy` and `/terms` pages.
   Give the API the five secrets in "Deploying the API", step 6, and build the app with `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` set to the Google client's ID.
   A Release build stops without it, closed beta (TestFlight) builds included, so a tester never meets a Sign in with Google that cannot work.
6. **The API's public pages.**
   Deploy the API (see "Deploying the API"); `/privacy`, `/terms` and `/methodology` are the privacy policy, terms of use and scoring method the App Store listing links to, with the same words the app shows (`src/core/legal.ts`).
   Its address itself, `/`, gives a browser a short home page, the one Google's consent screen links to, with links to both; the app and other API clients still get the API's name and rules version as JSON.
7. **App Store listing.**
   Fill in App Privacy to match the privacy policy and `ios.privacyManifests` in `app.json`: linked to the person, for app functionality and only for those who sign in, a User ID, Other User Content (the backup) and Purchase History; not linked, anonymous usage data and crash data, only in builds with those keys; none used for tracking.
   Set the age rating, and give the privacy policy and terms URLs from step 6.
8. **Placeholder numbers.**
   Two remain, and the project owner chose to ship them (see "Placeholder numbers"); replace them once the beta measures real ones.

## Accounts

Signing in is optional, with Apple or Google only: no email and password.
It backs up the scan log (the stack, scan history, swaps and Progress), the avoid list and the onboarding answers except the gender and the why, which stay on the phone (`src/core/backup.ts`), so they come back on a new phone or after a reinstall.
Label photos are never backed up, and neither is the subscription, which Apple keeps; RevenueCat logs in with the account's ID, so the plan follows it.

- **Where:** Save your progress, after the result and before the paywall, as Cal AI places it; Profile's Account row for someone who skipped; and Welcome's "Already have an account? Sign in", which finds an account but never makes one.
- **The API** stores an account ID from Apple or Google (their `sub`), never a name, email address or password, and the backup, gzipped, in D1 (`worker/src/accounts.ts`, migration `0005_accounts.sql`).
  It checks each identity token against Apple's or Google's published keys, with its audience, issuer, expiry and a single-use nonce.
  Sessions are random tokens in the phone's Keychain; the API keeps only their SHA-256, and they last 180 days from the last use.
- **Backups** go up a moment after each change, at launch and when the app comes back to the front, each on top of the revision the phone last saw; when another phone saved first, the two merge row by row and nothing is lost (`src/data/account/`).
  A phone with nothing on it never makes an account's first backup.
- **Sign out** keeps everything on the phone and stops backing up.
  **Delete account** deletes the account, its backup and its sessions at once, revokes the Sign in with Apple through Apple's revoke endpoint (retried by the cron until Apple answers), and signs out; the phone keeps its copy until Delete my data.
  Delete my data while signed in signs out first, so the empty phone never overwrites the backup.

### Try it locally

Real sign-in needs the Apple key and Google client in "Going live: services to set up", step 5.
Without them, development builds sign in through the API's local test mode, which stands in for Apple's and Google's sheets and is checked the same way:

1. Keep `ACCOUNT_TEST_MODE=1` and `ACCOUNT_SECRET` in `worker/.dev.vars` (as in `.dev.vars.example`), and run `npm run db:migrate:local` for the accounts tables.
2. In a development build, the Apple and Google buttons then sign in as the test person "tester".
   Open `stack://dev/account/<name>` (lowercase letters, digits and dashes) to sign in as someone else, for example a second phone's owner.
   The Maestro flows set it with the launch argument `stackTestPerson` instead, which takes precedence and needs no link.
3. To try the real sheets in a development build instead, build with `EXPO_PUBLIC_SIGN_IN=live` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.

Release builds never contain the test mode: it is required only inside `__DEV__` (`src/data/account/providers.ts`), so Metro leaves it out of a release bundle, and the API answers its route only with `ACCOUNT_TEST_MODE=1`.
A free Personal Team cannot have the Sign in with Apple capability: build for your own iPhone with `STACK_PERSONAL_TEAM=1` in front of the command, which leaves it out (the test mode still signs in).

## Placeholder numbers

The plan's Clean score today and the result's target date are made up, until the beta measures real ones.
The project owner chose to ship both in the first public release, an accepted App Review risk (guideline 2.3.1 asks for accurate claims), so no build refuses them.
Both are in one file, `src/core/placeholders.json`, and `src/core/placeholders.ts` says where each is shown:

| Placeholder | Where |
|---|---|
| `planBeforeClean` | "Your plan is ready": the stack's Clean score today, a typical product of each kind with a swap (bar 60, powder 70, shake 55, pre-workout 65), averaged; the score after the swaps beside it is real. "Your stack, one swap a week." starts its line at the same number |
| `resultTargetWeeks` | The result: the target date for looking or feeling the part, 12 weeks out |

Everything else onboarding shows is real: the typical products, the stack's Clean path after each swap and the swaps' prices come from the catalog and the app's own engine (`src/core/estimate.ts`), and the goals, the why and the weekly count are the person's own picks.
To replace one, give its screen a real number, then delete its entry from both files.

## Closed beta

Closed beta builds (TestFlight) are the ones built with `STACK_BETA=1`; `app.config.ts` passes that to the app as `extra.closedBeta` (`src/data/closedBeta.ts`), and every other build reads false.
Until the Paid Apps agreement, banking and tax are active in App Store Connect, TestFlight cannot load the plans, so in the closed beta the paywall has a temporary "Skip for now (beta)" under Terms and Privacy.
It opens the app without a plan, a trial or a trial reminder, on every paywall (after onboarding and when a trial or plan ends), and the phone remembers it for that install while the build stays the closed beta.
Each skip records `paywall_skipped_beta`, so the beta still shows how many skip against how many buy.
A public release cannot have it: without `STACK_BETA=1` the flag is false, and `src/core/__tests__/placeholders.test.ts` checks that.
To try it, build and start the development app with `STACK_BETA=1 npx expo run:ios`, then run its flow with `npm run e2e:ios:beta`.
The app reads the flag from the config built into it, so a build made without `STACK_BETA=1` never shows the skip, even with Metro started with it.
Remove it once the store sells plans in TestFlight.

## TestFlight

`npm run testflight` (`scripts/testflight.sh`) builds the closed beta on a Mac and uploads it to App Store Connect.
`npm run testflight:release` (`scripts/testflight.sh --release`) builds the public release the same way: the only kind of build to submit for App Review.
It needs Xcode signed in to an Apple ID on team `H535678UF8` (`ios.appleTeamId` in `app.json`) and that team's Apple Distribution certificate in the keychain; signing is automatic (`store/ExportOptions.plist`).
Run it from a commit with no changes, with these in the environment:

| Variable | What it is |
|---|---|
| `EXPO_PUBLIC_API_URL` | The deployed API, `https://...` |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat's App Store key (`appl_...`) |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google's iOS client for Sign in with Google (see "Accounts") |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional: crash reports |
| `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST` | Optional: anonymous beta metrics |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Optional: readable crash reports (see "Going live") |

Without `--release` the script sets `STACK_BETA=1`, so the build is the closed beta, on `version` in `app.json` (`0.x`).
With `--release` it sets `STACK_PUBLIC_RELEASE=1` and never `STACK_BETA`, so the build has no paywall skip and is on the public version line, `PUBLIC_VERSION` in `app.config.ts` (`1.0.0` and up), so App Store Connect's build picker tells the two apart.
A build cannot be both: `app.config.ts` stops one that sets both variables.
Each upload gets a new build number (`STACK_BUILD_NUMBER`, the UTC date and time, such as `202612091530`).
Any Release build stops with RevenueCat's Test Store key (`test_...`), because RevenueCat's SDK crashes release builds that use it, TestFlight included.
It also stops without `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, and Sign in with Apple needs that capability on the App ID, which automatic signing adds.
`--no-upload`, with or without `--release`, builds and signs only, leaving the `.ipa` in `ios/build`.
The app declares no non-exempt encryption (`ios.config.usesNonExemptEncryption`), so App Store Connect does not ask about export compliance.
Once App Store Connect has processed the build, it shows under TestFlight, ready for internal testers.

## Test

```sh
npm test               # Jest: the engine, every rule, the golden sets (100 products, 50 supplements), the app's data layer
npm run typecheck
npm run lint
npm run docs:methodology   # regenerates docs/methodology.md from rules/rules.json
(cd worker && npm test)    # the API on recorded upstream answers, with a local D1; no network
(cd worker && npm run typecheck)
npm run e2e:ios        # Maestro, on the iOS Simulator
npm run e2e:ios:large-text   # Maestro at the largest text size (AX5), on the booted simulator
```

GitHub Actions runs the typecheck, lint and Jest for the app, and the typecheck and tests for the API, on every pull request (`.github/workflows/ci.yml`).
The Maestro flows in `.maestro/` need [Maestro](https://docs.maestro.dev) and a Java runtime, a development build installed on a booted simulator, and the API running with a network connection behind it.
Each flow but `onboarding.yaml` and `subscription.yaml` skips the paywall with `stack://dev/open` (`.maestro/subflows/unlock.yaml`).
The flows run with React Native's warning notifications on, as any development session has them, so a warning during a flow covers the bottom of the screen and fails it; screens change only through `src/ui/nav.tsx`, which waits for the running transition, so the app raises none.
- `test-link-score.yaml` opens two products by test link and checks their Gains scores.
- `everyday-scores.yaml` opens a snack, a 0 g protein drink, a product with no sugar line and a protein bar by test link, and checks that the first two are scored per 100 g, the third is scored on the rest and says its sugars are not on file, and the bar is still scored per serving.
- `avoid-list.yaml` reads a bar's Clean score, picks Seed oils in the avoid list, and checks that only your own score drops by 5.
- `supplement-checks.yaml` opens a pre-workout by test link in Supplement mode, checks its safety checks, and opens a check's sheet with its source links.
- `label-photo.yaml` reaches Not found yet in Supplement mode, picks the two sample photos, reads them on the simulator, checks the label and gets its safety checks, signed out, so nothing promises or sends a shared label; start the API with `--var LABEL_READER:fixture` for it.
- `label-photo-signed-in.yaml` does the same signed in through the accounts' test mode, where the screens say others see the label once a second photo matches and saving sends it; start the API with `--var LABEL_READER:fixture --var ACCOUNT_TEST_MODE:1`.
- `delete-my-data.yaml` saves a supplement to the stack, then checks that Delete my data empties the scan log and the stack.
- `stack.yaml` removes a product from the Stack tab and undoes it, saves one from the picker, and removes and saves one from its result, checking the stack score and the stack events each time; a save from a result opens the Stack tab, and its Undo there opens the result again.
- `score-pane.yaml` taps the stack score on Home, checks the score pane's score, numbers and each product's pull, closes it, then opens Stack from it.
- `progress.yaml` checks Progress against seeded logs of 1 week, 3 weeks and 20 weeks, and one with a rules change: the header numbers, the change from last week, the chart's points and the method note.
- `onboarding.yaml` walks Welcome, the demo scan, every question with the mascot saying each pick back, the long-term screen, Building, the plan and the result, skips Save your progress, then switches the paywall to Monthly and back, buys the yearly trial with local StoreKit testing and answers the reminder ask, checking Home's weekly label count and "Start your stack".
  `subscription.yaml` goes through onboarding the quick way (`.maestro/subflows/onboard.yaml`).
- `subscription.yaml` follows a subscription's life with local StoreKit testing: a trial, Subscription, a cancellation, the trial running out, a paid plan from the ended paywall, and Restore after a reinstall.
- `accounts.yaml` signs in with Apple on Save your progress through the API's test mode, checks the backup on Profile and Account, signs out, then on a reinstall finds nothing for Google and brings the stack back with Apple, deletes the account and checks that nothing comes back; start the API with `ACCOUNT_TEST_MODE=1` (see "Accounts").
- `paywall-account.yaml` signs in on Save your progress and, with no plan, opens Account from the paywall's footer, deletes the account there and checks the footer then offers "Your data", which opens Delete my data; start the API with `ACCOUNT_TEST_MODE=1`.
- `legal.yaml` opens Privacy and Terms and their detail pages from Profile, then from the paywall before buying.
- `checkin.yaml` opens the store seed's check-in 8 weeks in as its notification would, checks the month card's numbers, what moved it and the swap, checks that Progress from Home keeps its two numbers, and turns the check-in on in Profile.
- `swaps.yaml` opens a low-scoring bar's swaps, a priced pick and its store, then a pick with no price yet from See all and its web search, and checks that a store alone writes no "swap made", that "Did you buy it?" Not yet writes none, and that Yes writes one and swaps the pick into the stack; it needs the no-price candidates loaded (`npm run candidates:load:local` in `worker/`).
- `large-text/largest-text.yaml` runs at the largest accessibility text size (AX5): Home's score, its score pane and the tabs, Progress and its method link, a result and how its score works, its swaps and a priced pick's store button.
  It is outside the top folder because the simulator's text size has to change first: `npm run e2e:ios:large-text` sets it to AX5, runs the flow and sets it back to the default.

`stack.yaml`, `score-pane.yaml`, `progress.yaml` and `checkin.yaml` need no API: they start from seeded logs, which a development build opens with `stack://seed/<name>` (`empty`, `1-week`, `3-weeks`, `20-weeks`, `method-change`, `swap-day` or `store`; see `src/data/seed.ts`).
`store` is the App Store screenshots' 12 weeks, with made-up brands only, and it swaps in a made-up catalog until another seed is opened (`src/data/storeWorld.ts`, `store/README.md`).
A seed replaces the scan log on the simulator, so it is also the quickest way to look at Home, Progress and the stack by hand:

```sh
xcrun simctl openurl booted stack://seed/20-weeks
```

Release builds have no seed link.

Maestro needs Java 17 or later; with Homebrew, `brew install openjdk@21` and set `JAVA_HOME` to its `libexec/openjdk.jdk/Contents/Home`.

There is no Android SDK on the machine these were written on, so the flows have run on iOS only, and the Android text reader (ML Kit) and Android sharing are untested.

### Large text

Text follows the system text size (Dynamic Type), each kind only as far as its cap in `src/ui/theme.ts`.
Every text comes from `src/ui/Text.tsx` and names its kind (`score`, `display`, `title`, `body`, `label`, `button`, `chart`, `tab` or `fixed`); lint refuses React Native's own `Text` and `TextInput`.
A big score grows least, so its digits never split, and tab and switch labels keep their size, with a long press showing them large, as UIKit's tab bars do.
At the accessibility sizes (AX1 and up), `useAccessibilityText()` is true, and rows that sit side by side at the default size stack instead: a name over its value, yours over the pick.
A `lines` limit on a `Text` holds at the standard sizes and lifts at the accessibility sizes, so a long name shows whole.
Text drawn inside a picture, such as the paywall's phone, sits in `PictureText` and keeps its size, as an image does.
At the default size every screen looks exactly as designed: the caps and the stacked layouts only change what larger sizes show.
To look at a size by hand, `xcrun simctl ui booted content_size accessibility-extra-extra-extra-large` (or `large` for the default).

## Project layout

| Path | What it holds |
|---|---|
| `rules/rules.json` | Every scoring rule, as data |
| `src/core/` | Pure TypeScript shared with the API: barcodes, products, the rules and their checks, Gains, Clean, the method page, USDA, DSLD and Open Food Facts parsing |
| `src/app/` | Screens, one file per route (Expo Router): the Home, Stack and Swaps tabs (`(tabs)/`), Progress, Scan history, Add a product, the share card, Scan, Result, Supplement result, a safety check's detail, Label photo, Check what I read, How this score works, a rule's detail, Swaps, a swap pick, See all, Report, Profile, Avoid list, How we score, Delete my data, onboarding with Save your progress, the sign-in sheets, Account, Sign out, Delete account, Bringing your stack back, Welcome back and Nothing saved yet |
| `catalog/catalog.json` | The swap catalog: 100 products with their labels and hand-checked store prices |
| `src/features/` | Parts of the Home, Stack, Progress, share, Scan, Result, label-photo and Swaps screens |
| `src/data/` | The API client and what the phone keeps: rules, avoid list, recent lookups, the scan log and the view of it the screens share, the seeded logs, and the optional account and its backup (`src/data/account/`) |
| `modules/label-text/` | Reads text in a photo on the phone: Apple Vision on iOS, ML Kit on Android |
| `modules/story-share/` | Hands the share card to Instagram Stories on iOS |
| `src/ui/` | Buddy Dark tokens, the mascot, icons and shared components |
| `assets/fonts/` | Manrope without its symbol ligatures, so "(c)" and "->" stay as written; `scripts/strip-symbol-ligatures.py` makes them (needs fontTools) |
| `worker/` | The API: routes, upstream sources, the shared read budget, D1 migrations and tests; `worker/scripts/` builds the no-price candidates and USDA's bulk data, and lists stale prices |
| `docs/` | The method, how swaps are picked, and the golden set |
| `store/` | The App Store listing text and screenshots, how they are made, the local StoreKit test file and the TestFlight export options (`store/README.md`) |

## Data

- [USDA FoodData Central](https://fdc.nal.usda.gov) Branded Foods is in the public domain.
- The [NIH Dietary Supplement Label Database](https://dsld.od.nih.gov) is in the public domain; using it implies no NIH endorsement.
- [Open Food Facts](https://world.openfoodfacts.org) data is © Open Food Facts contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
  The Result screen shows that attribution and a link to the product's page whenever Open Food Facts supplied the product.
  The API identifies itself with a User-Agent and keeps to Open Food Facts' read limit.

Labels people photograph and check are facts copied from a product's label, saved with the date and no name.

The golden set's products come from USDA FoodData Central; the 50 supplement labels in it come from NIH DSLD.
The swap catalog's labels and the no-price candidates come from the same two databases; its prices were read by hand from each store's public page.

The fonts are Unbounded and Manrope, both under the [SIL Open Font License 1.1](assets/fonts/Manrope-OFL.txt).
The app's Manrope files are modified copies with six symbol ligatures removed.
