# stack

A barcode scanner for people who lift.
Point your phone at a protein bar or a tub of protein and get a Gains score: how useful its protein is for building muscle, from 0 to 100.
"stack" is a working name.

This is milestone 1: the smallest thing that proves the core loop works on real products.
It is one Expo app for iPhone and Android, with no server, no paywall and no accounts.

## What milestone 1 does

- **Scan:** the camera with corner brackets reads UPC-A, UPC-E, EAN-13 and EAN-8 barcodes.
  Every code is normalized to one canonical form, so the same product always looks up the same code (`src/core/barcode.ts`).
- **Look it up:** one call to [Open Food Facts](https://world.openfoodfacts.org) per scan, straight from the phone.
- **Result:** the Gains score, protein, calories, protein per 100 kcal, the main protein source and the ingredient list.
- **Not found yet:** says plainly when a barcode is not in Open Food Facts, or when its record cannot be scored.
- **Camera permission:** explains why the camera is needed before the phone asks, and how to switch it back on.

How the Gains score works, with its sources and a worked golden file of 30 real products, is in [docs/gains-score.md](docs/gains-score.md).

## Run it

You need Node.js 20 or later, and Xcode (for iPhone) or Android Studio (for Android).

```sh
npm install
npm run ios          # builds and opens the app in the iOS Simulator
npm run android      # builds and opens the app on an Android emulator or phone
```

The simulator has no camera, so open a product with the test link instead of scanning:

```sh
xcrun simctl openurl booted stack://lookup/0888849000470
```

## Run it on your phone

The app runs on your own phone as a development build, which you build on your Mac.
Nothing here needs a paid account.

### iPhone

1. Plug the iPhone into the Mac and unlock it.
   On the iPhone, turn on Developer Mode: Settings, Privacy & Security, Developer Mode, then restart when asked.
2. Run `npx expo prebuild --platform ios`, then open `ios/stack.xcworkspace` in Xcode.
3. In Xcode, select the `stack` target, open Signing & Capabilities, tick "Automatically manage signing" and pick your Team.
   A free Apple ID works: add it under Xcode, Settings, Accounts, and it shows up as a "Personal Team".
4. If Xcode says the bundle identifier is taken, change `ios.bundleIdentifier` in `app.json` to something unique to you (for example `com.yourname.stack`), then run `npx expo prebuild --platform ios --clean` and go back to step 3.
5. Run `npx expo run:ios --device` and pick your iPhone.
   For a build that runs without the Mac nearby, use `npx expo run:ios --device --configuration Release`.
6. The first time, the iPhone refuses to open an app from a new developer.
   Trust it under Settings, General, VPN & Device Management, then open stack.

With a free Apple ID the app stops opening after 7 days; run step 5 again to renew it.

### Android

1. On the phone, turn on Developer options (tap Build number seven times in Settings, About phone), then turn on USB debugging.
2. Plug the phone in and accept the "Allow USB debugging" prompt.
3. Run `npx expo run:android --device` and pick your phone.
   Use `--variant release` for a build that runs without the Mac.

## Test

```sh
npm test             # Jest: barcode normalization, the Gains math and the golden file
npm run typecheck
npm run lint
npm run e2e:ios      # Maestro: opens the test link and checks the Result screen's score
```

GitHub Actions runs the typecheck, lint and Jest on every pull request (`.github/workflows/ci.yml`).
The Maestro flow (`.maestro/test-link-score.yaml`) needs [Maestro](https://docs.maestro.dev) and a Java runtime, an app already installed on a booted simulator or emulator, and a network connection: it looks products up live in Open Food Facts.

## Project layout

| Path | What it holds |
|---|---|
| `src/app/` | Screens, one file per route (Expo Router): Scan, Result, Not found yet, and the test link |
| `src/features/scan/` | The Scan screen's parts: camera permission, camera off, Looking it up |
| `src/core/` | Pure TypeScript with no React Native imports, so the milestone 2 server can share it: barcodes, protein sources, the Gains score, Open Food Facts parsing |
| `src/data/` | The Open Food Facts client (User-Agent, rate limit) and the in-memory hand-off between screens |
| `src/ui/` | Buddy Dark tokens, the mascot, icons and shared components |
| `docs/` | The Gains method and its golden table |

## Data

Product data comes from [Open Food Facts](https://world.openfoodfacts.org), © Open Food Facts contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
The app shows that attribution and a link to each product's page on the Result screen.
It asks for one product per real scan, stays under Open Food Facts' limit of 15 product reads a minute, identifies itself with a User-Agent naming this repository, and keeps no copy of the data.

The golden file's products come from [USDA FoodData Central](https://fdc.nal.usda.gov) Branded Foods, which is in the public domain.
