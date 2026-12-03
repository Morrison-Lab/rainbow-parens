/*
 * rainbow-parens: color matching brackets by nesting depth.
 *
 * Depth 1 gets class rp-d1, depth 2 rp-d2, and so on, cycling after
 * rainbow-parens.css's last color (four). An opener and its closer share
 * a depth, whatever their shapes, so the half-open interval [0, 1) pairs
 * its [ with its ). A closer with no opener before it keeps the text color.
 * By default an innermost pair, one that holds no other pair, keeps the
 * text color too, so in f(g(x)) only the outer pair is colored; the
 * setting innermost: color colors every pair.
 * The invisible fences of \left. and \right. are not colored, but they
 * still open and close a level, so cases and set-builder braces pair up.
 *
 * Math: a MathJax render action, run after MathJax compiles the TeX into its
 * internal MathML and before it builds the output, adds the class to each
 * bracket <mo>. MathJax copies a MathML class onto the element it draws, so
 * the stylesheet can switch colors with the page theme. Brackets inside an
 * explicit \color{...} keep the author's color.
 *
 * Code: in highlighted code blocks (every language by default, or the
 * configured ones), each bracket outside a string, comment or character
 * literal is wrapped in a span with the class.
 */
(function () {
  "use strict";

  var LEVELS = 4;
  var OPEN = { "(": ")", "[": "]", "{": "}" };
  var CLOSE = { ")": true, "]": true, "}": true };
  // Pandoc highlighting classes whose text is not code: strings, comments,
  // characters and special characters (Racket's #\( is a character).
  // R's backtick-quoted names are attributes (at), so `f(` is skipped too.
  var SKIP_CLASSES = [
    "st", "co", "ch", "sc", "vs", "ss", "do", "an", "cv", "in", "wa", "at",
  ];
  // Below this relative luminance a page background counts as dark: white
  // text then has more contrast on it than black text does.
  var DARK_LUMINANCE = 0.179;

  function settings() {
    var meta = document.querySelector('meta[name="rainbow-parens"]');
    if (!meta) {
      return { math: true, code: ["*"], plainInnermost: true };
    }
    var code = (meta.getAttribute("data-code") || "").toLowerCase()
      .split(/\s+/).filter(Boolean);
    return {
      math: meta.getAttribute("data-math") !== "false",
      code: code,
      plainInnermost: meta.getAttribute("data-innermost") !== "color",
    };
  }

  function levelClass(depth) {
    return "rp-d" + (((depth - 1) % LEVELS) + 1);
  }

  /* ---------- math ---------- */

  function addClass(node, cls) {
    var old = node.attributes.get("class") || "";
    if (/(^|\s)rp-d\d/.test(old)) {
      return;
    }
    node.attributes.set("class", old ? old + " " + cls : cls);
  }

  // The empty <mo> that \left. or \right. makes: the first child of its
  // row for \left., the last for \right.
  function invisibleFence(node) {
    var kids = node.parent && node.parent.childNodes;
    if (!kids || node.getText() !== "" || !node.attributes.get("fence")) {
      return null;
    }
    if (kids[0] === node) {
      return "open";
    }
    return kids[kids.length - 1] === node ? "close" : null;
  }

  // Tracks open bracket pairs. A pair's class is decided when it closes,
  // since only then is it known whether it holds another pair: with
  // plainInnermost, a pair that holds none keeps the text color.
  // mark(item, cls) applies a class to one recorded bracket.
  function PairStack(plainInnermost, mark) {
    var stack = [];
    function finish(entry, closer) {
      if (plainInnermost && !entry.hasChild) {
        return;
      }
      var cls = levelClass(entry.depth);
      if (entry.opener) {
        mark(entry.opener, cls);
      }
      if (closer) {
        mark(closer, cls);
      }
    }
    return {
      // opener is null for an invisible fence such as \left.
      open: function (opener) {
        if (stack.length) {
          stack[stack.length - 1].hasChild = true;
        }
        stack.push({ opener: opener, depth: stack.length + 1, hasChild: false });
      },
      // closer is null for an invisible fence such as \right.
      // Returns false, closing nothing, when no pair is open.
      close: function (closer) {
        var entry = stack.pop();
        if (!entry) {
          return false;
        }
        finish(entry, closer);
        return true;
      },
      // An opener with no closer is colored as if closed at the end.
      end: function () {
        while (stack.length) {
          finish(stack.pop(), null);
        }
      },
    };
  }

  function colorMath(root, plainInnermost) {
    // MathJax.typeset() re-runs document actions over all math on the page;
    // a compiled tree only needs coloring once.
    if (!root || root.rainbowParens) {
      return;
    }
    root.rainbowParens = true;
    // A bracket inside an explicit color is recorded as null, so it still
    // counts for nesting but keeps the author's color.
    var pairs = PairStack(plainInnermost, addClass);
    function walk(node, colored) {
      if (!node) {
        return;
      }
      var own = node.attributes && node.attributes.getExplicit &&
        node.attributes.getExplicit("mathcolor");
      var inColor = colored || Boolean(own);
      if (node.isKind && node.isKind("mo") && node.getText) {
        var text = node.getText();
        var fence = invisibleFence(node);
        if (fence === "open") {
          pairs.open(null);
        } else if (fence === "close") {
          pairs.close(null);
        } else if (OPEN[text]) {
          pairs.open(inColor ? null : node);
        } else if (CLOSE[text]) {
          pairs.close(inColor ? null : node);
        }
        return;
      }
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        walk(kids[i], inColor);
      }
    }
    walk(root, false);
    pairs.end();
  }

  function installMathJax() {
    var mj = window.MathJax = window.MathJax || {};
    if (mj.version) {
      // MathJax already loaded: too late to register a render action.
      return;
    }
    // Quarto calls window.MathJax.typeset() whenever window.MathJax exists,
    // e.g. on a cross-reference hover. Until MathJax loads and replaces this
    // configuration object, that call should do nothing rather than throw.
    if (typeof mj.typeset !== "function") {
      mj.typeset = function () {};
    }
    mj.options = mj.options || {};
    mj.options.renderActions = mj.options.renderActions || {};
    // Priority 25: after "compile" (20) builds math.root, before the output
    // jax draws it ("typeset", 150).
    mj.options.renderActions.rainbowParens = [
      25,
      function (doc) {
        var s = settings();
        if (!s.math) {
          return;
        }
        for (var item of doc.math) {
          colorMath(item.root, s.plainInnermost);
        }
      },
      function (math) {
        var s = settings();
        if (s.math) {
          colorMath(math.root, s.plainInnermost);
        }
      },
    ];
  }

  /* ---------- code ---------- */

  function skipped(el, code) {
    for (var n = el; n && n !== code; n = n.parentNode) {
      if (n.classList) {
        for (var i = 0; i < SKIP_CLASSES.length; i++) {
          if (n.classList.contains(SKIP_CLASSES[i])) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function colorCode(code, plainInnermost) {
    var walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    var texts = [];
    while (walker.nextNode()) {
      texts.push(walker.currentNode);
    }
    // Each matched bracket gets a span now and its level class when its
    // pair closes; a span left without one keeps the text color.
    var pairs = PairStack(plainInnermost, function (span, cls) {
      span.classList.add(cls);
    });
    function bracketSpan(ch) {
      var span = document.createElement("span");
      span.className = "rp";
      span.textContent = ch;
      return span;
    }
    texts.forEach(function (textNode) {
      if (skipped(textNode.parentNode, code) || !/[()[\]{}]/.test(textNode.data)) {
        return;
      }
      var frag = document.createDocumentFragment();
      var buf = "";
      var s = textNode.data;
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        var span = null;
        if (OPEN[ch]) {
          span = bracketSpan(ch);
          pairs.open(span);
        } else if (CLOSE[ch]) {
          span = bracketSpan(ch);
          if (!pairs.close(span)) {
            // A closer with no opener: leave it as plain text.
            span = null;
          }
        }
        if (span) {
          if (buf) {
            frag.appendChild(document.createTextNode(buf));
            buf = "";
          }
          frag.appendChild(span);
        } else {
          buf += ch;
        }
      }
      if (buf) {
        frag.appendChild(document.createTextNode(buf));
      }
      textNode.parentNode.replaceChild(frag, textNode);
    });
    pairs.end();
  }

  // Whether a code block is in one of the languages, ignoring case.
  function wanted(code, langs) {
    if (langs.indexOf("*") !== -1) {
      return true;
    }
    for (var i = 0; i < code.classList.length; i++) {
      if (langs.indexOf(code.classList[i].toLowerCase()) !== -1) {
        return true;
      }
    }
    return false;
  }

  function colorAllCode() {
    var s = settings();
    var langs = s.code;
    if (!langs.length) {
      return;
    }
    // Only blocks Quarto highlighted (class sourceCode), so plain output
    // blocks, whose brackets need not balance, are left alone; and not the
    // page source that code-tools embeds, which is mostly prose.
    document.querySelectorAll("pre > code.sourceCode").forEach(function (code) {
      if (code.hasAttribute("data-rainbow-parens") ||
          code.closest("#quarto-embedded-source-code-modal") ||
          !wanted(code, langs)) {
        return;
      }
      code.setAttribute("data-rainbow-parens", "");
      colorCode(code, s.plainInnermost);
    });
  }

  /* ---------- dark backgrounds ---------- */

  function luminance(color) {
    var m = color.match(/rgba?\(([^)]+)\)/);
    if (!m) {
      return null;
    }
    var parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length > 3 && parts[3] === 0) {
      return null;
    }
    var lin = parts.slice(0, 3).map(function (v) {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  // The stylesheet switches to the dark palette on Quarto's and the qwt
  // slides' dark classes. A page with a single dark theme has neither, so
  // mark it rp-dark whenever its background is dark.
  function syncDark() {
    var body = document.body;
    if (!body) {
      return;
    }
    var lum = luminance(getComputedStyle(body).backgroundColor);
    if (lum === null) {
      lum = luminance(getComputedStyle(document.documentElement).backgroundColor);
    }
    body.classList.toggle("rp-dark", lum !== null && lum < DARK_LUMINANCE);
    // A light background wins over a dark-theme class that stays on the
    // body, as quarto-dark does on a deck switched to a light palette.
    body.classList.toggle("rp-light", lum !== null && lum >= DARK_LUMINANCE);
  }

  function watchTheme() {
    syncDark();
    // Theme pickers change an attribute of the body or of the root element:
    // Quarto's toggle a class, the lab's slide picker data-palette, others
    // data-theme, data-bs-theme or style. Watch every attribute, since
    // syncDark only reads a computed color and toggles one class.
    var observer = new MutationObserver(syncDark);
    [document.body, document.documentElement].forEach(function (el) {
      observer.observe(el, { attributes: true });
    });
  }

  function onLoad() {
    colorAllCode();
    watchTheme();
  }

  installMathJax();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onLoad);
  } else {
    onLoad();
  }

  // Exposed for tests.
  window.rainbowParens = {
    colorCode: colorCode,
    colorMath: colorMath,
    PairStack: PairStack,
  };
})();
