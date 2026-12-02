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

const DARK_1 = 'rgb(94, 153, 253)'; // #5e99fd
const LIGHT_1 = 'rgb(39, 87, 168)'; // #2757a8

(async () => {
  const ext = path.resolve(__dirname, '..', '_extensions', 'rainbow-parens');
  const page = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rp-')), 'p.html');
  fs.writeFileSync(page, '<!doctype html><html><head>' +
    '<style>body{background:#191919} html[data-palette="light"] body{background:#fff}</style>' +
    '<link rel="stylesheet" href="file://' + path.join(ext, 'rainbow-parens.css') + '">' +
    '<script src="file://' + path.join(ext, 'rainbow-parens.js') + '"></script></head>' +
    '<body class="quarto-dark reveal-viewport"><span id="b" class="rp-d1">(</span></body></html>');
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + page);
  const color = () => p.evaluate(() => getComputedStyle(document.getElementById('b')).color);
  const before = await color();
  await p.evaluate(() => document.documentElement.setAttribute('data-palette', 'light'));
  await p.waitForTimeout(100);
  const after = await color();
  await b.close();
  console.log(JSON.stringify({ before, after }));
  process.exit(before === DARK_1 && after === LIGHT_1 ? 0 : 1);
})();
