/* global __dirname */
/**
 * Draws assets/splash-icon.png: the default mascot (sage lid, default face, ground shadow) exactly
 * as src/ui/Mascot.tsx draws it, so the launch intro (src/features/launch) can start on the very
 * frame the splash shows.
 *
 * expo-splash-screen fits the image into an `imageWidth` square and centres that square on the
 * screen. The mascot is 140 by 170 SVG units and the launch board draws it 120 pt wide, so the
 * square is 146 pt (app.json imageWidth) with the mascot centred in it. The PNG is drawn at 3x
 * (438 px), the size the splash uses on 3x phones, so those get it without any resampling.
 *
 * Run it after changing the mascot's default look, then commit the PNG and run prebuild:
 *
 *     node scripts/make-splash-icon.js
 *
 * Needs Google Chrome (headless), which draws SVG as the design boards do.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** pt, the splash square: keep equal to app.json's imageWidth and SPLASH_SIZE in src/features/launch/launchPlan.ts. */
const SPLASH_SIZE = 146;
/** pt, the mascot's width on the launch board. */
const MASCOT_WIDTH = 120;
const SCALE = 3;

/** The square view box, in SVG units, centred on the mascot's view box (0 0 140 170). */
function viewBox() {
  const side = (SPLASH_SIZE * 140) / MASCOT_WIDTH;
  return `${70 - side / 2} ${85 - side / 2} ${side} ${side}`;
}

// Mascot.tsx's MascotShadow, MascotLid (colors.good), MascotBody and DefaultFace, in its order.
// Geometry comes first in each tag, as Mascot.tsx writes it (the launch tests compare the two).
const INK = '#1C1D20';
const s = (w) => `stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const MASCOT = [
  '<ellipse cx="70" cy="163" rx="40" ry="5" fill="rgba(0,0,0,0.35)"/>',
  `<rect x="56" y="8" width="28" height="18" rx="6" fill="#84C2A0" ${s(5)}/>`,
  `<rect x="24" y="22" width="92" height="28" rx="10" fill="#84C2A0" ${s(5)}/>`,
  `<path d="M30 50 H110 L104 140 Q103 154 88 154 H52 Q37 154 36 140 Z" fill="#F4F2EC" ${s(5)}/>`,
  '<path d="M92 66 h9 M95 80 h6 M92 94 h9" stroke="#C9C7C0" stroke-width="3.5" stroke-linecap="round"/>',
  `<ellipse cx="56" cy="90" rx="10" ry="7" fill="#ffffff" ${s(4)}/>`,
  `<circle cx="57" cy="90" r="4.2" fill="${INK}"/>`,
  `<path d="M46.4 88 A10 7 0 0 1 65.6 88 Z" fill="#DEDCD6" ${s(4)}/>`,
  `<ellipse cx="84" cy="90" rx="10" ry="7" fill="#ffffff" ${s(4)}/>`,
  `<circle cx="85" cy="90" r="4.2" fill="${INK}"/>`,
  `<path d="M74.4 88 A10 7 0 0 1 93.6 88 Z" fill="#DEDCD6" ${s(4)}/>`,
  `<path d="M45 79 L64 81 M76 81 L95 79" fill="none" ${s(4)}/>`,
  `<path d="M63 117 L79 114" fill="none" ${s(4)}/>`,
];

function splashSvg() {
  const px = SPLASH_SIZE * SCALE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${viewBox()}">${MASCOT.join('')}</svg>`;
}

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function main() {
  const px = SPLASH_SIZE * SCALE;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'splash-icon-'));
  const html = path.join(dir, 'splash.html');
  const shot = path.join(dir, 'splash.png');
  fs.writeFileSync(
    html,
    `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block}</style></head><body>${splashSvg()}</body></html>`,
  );
  execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=00000000',
    `--window-size=${px},${px}`,
    `--screenshot=${shot}`,
    `file://${html}`,
  ], { stdio: 'ignore' });
  const out = path.resolve(__dirname, '..', 'assets', 'splash-icon.png');
  fs.copyFileSync(shot, out);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`wrote ${path.relative(process.cwd(), out)} (${px} by ${px})`);
}

if (require.main === module) main();

module.exports = { MASCOT, SPLASH_SIZE, MASCOT_WIDTH, splashSvg, viewBox };
