# The App Store listing

Everything the App Store shows for stack, kept as files so it is reviewed and versioned like code, and the files that build for the store.
Nothing here uploads the listing: App Store Connect is set up by hand.

| Path | What it holds |
|---|---|
| `metadata/en-US/` | The listing text, one field per file, in the layout fastlane's `deliver` reads: name, subtitle, promotional text, keywords and description |
| `screenshots/6.9-inch/` | The six screenshots at 1320 by 2868, the size App Store Connect requires |
| `screenshots/6.5-inch/` | The same six at 1284 by 2778 |
| `screenshots/captures/` | The six screens as the app drew them, captured on the simulator |
| `screenshots/frame.html` | One screenshot's layout (its six headlines and alt texts are in `frames.js`): a solid white frame, its headline and an upright phone holding a capture |
| `screenshots/capture.yaml`, `capture.sh` | Capture the six screens from the app |
| `screenshots/render.sh` | Renders the screenshots from `frame.html` and the captures, with Chrome |
| `Stack.storekit` | The local StoreKit test file for the simulator (README, "Subscriptions") |
| `ExportOptions.plist` | How `scripts/testflight.sh` signs a build and uploads it (README, "TestFlight") |

## The screenshots

The six frames tell one story, in this order:

1. "Your gym stack, optimized." over Home.
2. "Scan it, see the score." over a protein powder's result.
3. "Swap for a cleaner one." over that powder's swaps.
4. "Build your stack." over the Stack tab.
5. "Watch your score climb." over Progress.
6. "Watch the gains multiply." over the monthly check-in's month.

Every screen is the real app, a development build on an iPhone 17 Pro Max simulator, so the screenshots match what ships.
It runs on the store seed, `stack://seed/store` (`src/data/storeWorld.ts`): one made-up person 12 weeks in, with made-up brands only (Summit, Summit Crunch, Peak Fury, Iron Bloom, Northfield, Oat & Whey).
A real brand with a low score in an ad is a disparagement risk, so no real product appears.
While the seed is open, the swaps come from a made-up catalog too, with made-up prices.
Every score is the app's own engine on the made-up labels, and `src/data/__tests__/seed.test.ts` pins the numbers the frames show.

To make them again, with a development build installed on a booted iPhone 17 Pro Max simulator and Metro running:

```sh
store/screenshots/capture.sh <simulator UDID>   # the six captures, status bar at 9:41
store/screenshots/render.sh                     # both sizes, from the captures
```

The dates on the screens follow the day they are captured; the numbers do not change.

## The listing text

`src/core/__tests__/storeListing.test.ts` checks the text against App Store Connect's limits (name and subtitle 30 characters, promotional text 170, keywords 100 bytes, description 4,000).
It also checks the rules the listing keeps:

- The name is lowercase, as the app writes it.
- The keywords never repeat a word the name or subtitle already indexes.
- Nothing promises anything about health or the body: scores rate products, never people.
- Onboarding's placeholder claims (README, "Placeholder numbers") never appear.

## Before submitting

- The description ends with "Terms of Use" and "Privacy Policy" links to the API's public pages, which show the same words as the app (`src/core/legal.ts`).
  In App Store Connect, the Privacy Policy URL is https://stack-api.stack-worker.workers.dev/privacy and the Support URL is https://stack-api.stack-worker.workers.dev/support.
  Deploy the API whenever `src/core/legal.ts` changes, so the public pages match the app.
- The name "stack: clean gains" was free in a US App Store search when it was chosen, but App Store Connect decides: a name can be held by an app that is not out yet.
- App Store Connect's App Privacy answers must cover the optional Sign in with Apple or Google backup, as the in-app privacy policy describes it.
- There is no rating to show yet, and none is ever made up.
