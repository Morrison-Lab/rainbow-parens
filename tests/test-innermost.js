// Checks which brackets in a code block get a level class, with the default
// (an innermost pair keeps the text color) and with innermost: color
// (rainbow-parens#7).
// Run from the repository root, with Playwright installed:
//   node tests/test-innermost.js
// Prints each case and exits 0 when all match.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Each case: code text, and the expected class of each bracket in order
// ("-" for none). [plain innermost, color every pair].
const CASES = [
  ['f(g(h(x)))', ['d1 d2 - - d2 d1', 'd1 d2 d3 d3 d2 d1']],
  ['(x)', ['- -', 'd1 d1']],
  ['a(b)(c(d))', ['- - d1 - - d1', 'd1 d1 d1 d2 d2 d1']],
  ['(a(b)(c(d)))', ['d1 - - d2 - - d2 d1', 'd1 d2 d2 d2 d3 d3 d2 d1']],
  [') (x', ['-', 'd1']], // unmatched closer: no span; unclosed opener
  ['[0, 1)', ['- -', 'd1 d1']],
];

(async () => {
  const ext = path.resolve(__dirname, '..', '_extensions', 'rainbow-parens');
  const page = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rp-')), 'p.html');
  fs.writeFileSync(page, '<!doctype html><html><head>' +
    '<script src="file://' + path.join(ext, 'rainbow-parens.js') + '"></script>' +
    '</head><body></body></html>');
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + page);
  let ok = true;
  for (const [text, expected] of CASES) {
    for (const [i, plain] of [[0, true], [1, false]]) {
      const got = await p.evaluate(([t, pl]) => {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = t;
        pre.appendChild(code);
        document.body.appendChild(pre);
        window.rainbowParens.colorCode(code, pl);
        return Array.from(code.querySelectorAll('span.rp')).map((s) => {
          const m = s.className.match(/rp-(d\d)/);
          return m ? m[1] : '-';
        }).join(' ');
      }, [text, plain]);
      const pass = got === expected[i];
      ok = ok && pass;
      console.log((pass ? 'ok  ' : 'FAIL') + ' ' + JSON.stringify(text) +
        (plain ? ' plain' : ' color') + ': ' + got +
        (pass ? '' : ' (expected ' + expected[i] + ')'));
    }
  }
  await b.close();
  process.exit(ok ? 0 : 1);
})();
