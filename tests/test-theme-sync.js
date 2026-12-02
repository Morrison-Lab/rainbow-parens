// Checks that rainbow-parens re-syncs rp-dark when a slide theme picker
// changes data-palette on <html> and no class (rainbow-parens#4).
// Run from the repository root, with Playwright installed:
//   node tests/test-theme-sync.js _extensions/rainbow-parens/rainbow-parens.js
// Exits 0 when the dark palette is dropped after the switch to light.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const js = path.resolve(process.argv[2]);
  const page = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'rp-')), 'p.html');
  fs.writeFileSync(page, '<!doctype html><html><head><style>body{background:#191919}' +
    ' html[data-palette="light"] body{background:#fff}</style>' +
    '<script src="file://' + js + '"></script></head>' +
    '<body class="reveal-viewport"><p>x</p></body></html>');
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + page);
  const before = await p.evaluate(() => document.body.className);
  await p.evaluate(() => document.documentElement.setAttribute('data-palette', 'light'));
  await p.waitForTimeout(100);
  const after = await p.evaluate(() => document.body.className);
  console.log(JSON.stringify({ before, after }));
  await b.close();
  process.exit(before.includes('rp-dark') && !after.includes('rp-dark') ? 0 : 1);
})();
