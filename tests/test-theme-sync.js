// Checks that rainbow-parens switches to the light palette when a slide theme
// picker sets data-palette on <html>, changes no class, and leaves
// body.quarto-dark in place, as the lds decks do (rainbow-parens#4).
// Run from the repository root, with Playwright installed:
//   node tests/test-theme-sync.js
// Exits 0 when a bracket shows the dark color before the switch and the
// light color after it.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DARK_1 = 'rgb(96, 164, 255)'; // #60a4ff
const LIGHT_1 = 'rgb(39, 87, 168)'; // #2757a8

const CUSTOM_1 = 'rgb(255, 0, 0)'; // a site's own :root { --rp-1: red; }

// Colors of a level-1 bracket before and after the switch to light.
async function run(b, extraCss) {
  const ext = path.resolve(__dirname, '..', '_extensions', 'rainbow-parens');
  const page = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rp-')), 'p.html');
  fs.writeFileSync(page, '<!doctype html><html><head>' +
    '<style>body{background:#191919} html[data-palette="light"] body{background:#fff}</style>' +
    '<link rel="stylesheet" href="file://' + path.join(ext, 'rainbow-parens.css') + '">' +
    '<style>' + extraCss + '</style>' +
    '<script src="file://' + path.join(ext, 'rainbow-parens.js') + '"></script></head>' +
    '<body class="quarto-dark reveal-viewport"><span id="b" class="rp-d1">(</span></body></html>');
  const p = await b.newPage();
  await p.goto('file://' + page);
  const color = () => p.evaluate(() => getComputedStyle(document.getElementById('b')).color);
  const before = await color();
  await p.evaluate(() => document.documentElement.setAttribute('data-palette', 'light'));
  await p.waitForTimeout(100);
  const after = await color();
  await p.close();
  return { before, after };
}

(async () => {
  const b = await chromium.launch();
  const plain = await run(b, '');
  // A light-palette override on :root must survive the switch.
  const custom = await run(b, ':root { --rp-1: red; }');
  await b.close();
  console.log(JSON.stringify({ plain, custom }));
  const ok = plain.before === DARK_1 && plain.after === LIGHT_1 &&
    custom.after === CUSTOM_1;
  process.exit(ok ? 0 : 1);
})();
