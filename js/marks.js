/* ============================================================
   marks.js — ✓ right, ~ partly right, ✗ wrong: a symbol, and words for a screen reader, beside every colour that marks
   an answer, for the pupils who switch them on (10 Dec 2026). SHARED: the copy in labs-shared/marks/ is the source. Every
   engine lab's build, Bio English's build, the Write-Up Lab, Learn R and the practicals copy it in as js/marks.js
   (labs-shared/marks/copy.mjs, tools/marks-sync.mjs). Edit it here, never a copy, then rebuild every page that loads it.

   Why. Colour-blind pupils told Daniel (10 Dec 2026) that a right answer turns green, a mistake "orangey yellowish" and a
   wrong one red, and that they cannot tell these apart. They asked for "a tick, a wave, and a cross". The standard is
   WCAG 2.2 SC 1.4.1 Use of Color: colour is never the only way to show a state. Measured the same day
   (node tools/marks-check.mjs --colours: Machado, Oliveira & Fernandes 2009, the model behind Chrome's "Emulate vision
   deficiencies"; Brettel, Viénot & Mollon 1997 and Viénot, Brettel & Mollon 1999; CIEDE2000): with red-green colour
   blindness the green and the red answer boxes differ by ΔE2000 0.4 to 2.8, which no eye can see, and the amber and the
   red inks by 4.4 to 5.0.

   A switch, off until a pupil turns it on (Daniel, 10 Dec 2026: "only if you're colorblind and you select that toggle, then
   this should be shown"; a pupil who is not colour-blind needs no extra icon). Off, every page looks and works as before:
   no badge, nothing moves. The switch, "✓ ~ ✗ for colour blindness", stands in a question's result row once a check has
   coloured it, where the colours are; one setting for every page of the site (localStorage 'labs.marks' = 'on', the same
   for every lab, Bio English, the Write-Up Lab, Learn R and the practicals on nlcsbiology.com, followed in other tabs).
   SC 1.4.1 is met by the switched-on version, which the switch beside every coloured result reaches. Off, a gap or a
   drop-down still tells a screen reader its state (a hidden word: nobody sees it).

   The three marks are My words' (labs-shared/mywords/): one system for pupils.
        ✓   Correct        a badge in the state's own colour, var(--ok)
        ~   Partly right   var(--amber): a gap with the right idea and a slip in the word; homework part done
        ✗   Wrong          var(--bad)
   Each is a round badge in the state's colour with the symbol in the card's colour (My words' chips), beside the colour it
   explains: joined to the last word of an option, a step or a card (never on a line of its own), before a row's name, inside
   a gap or a drop-down, on a chosen point of a picture; the size of the words and level with them. When a mark would push a
   word onto a new line, the words are drawn a little smaller, never below 85 % (Daniel: "minimize the font size so that
   everything fits in the rows that currently exist"); only if that is not enough does the badge sit on the box's corner. A
   screen reader hears the state too: from the badge itself (CSS alternative text: content: "✓" / "Correct"), or, where a
   badge cannot speak (a typed gap, a drop-down, a part named by aria-label), from one of three hidden words, tied to it by
   aria-describedby.

   How. RULES lists, site by site, the selectors each page's own code ALREADY sets when it colours an answer, and draws a
   badge for each by CSS under html.mk-on: most marks need no call at all. Marks.sync(root) does what CSS cannot: it puts the
   switch beside each coloured result, a badge inside a form control's box (an <input> or a <select> holds no badge of its
   own), ties the hidden word to a control or to a part named by aria-label, and fits the words. It runs by itself the
   moment a page adds or takes away a class on a marked part (one MutationObserver, classes only, before the page is
   painted), and the labs' engine also calls it after each check and after Try again. A mark is display only: it changes
   no question, answer, draft or record, so no fingerprint moves and nobody's work restarts. A page that looks for the
   element just after a control (a shown answer, a spelling tag) skips a .mk.

   Colours: the badge takes the page's own tokens (--ok, --amber, --bad, --card, with fallbacks for the pages that name
   them --green-2, --green, --red, --sheet), so it follows the bright and the dark version. Measured by
   tools/marks-check.mjs: the badge against its ground at least 3 : 1 (SC 1.4.11), the symbol on the badge at least 4.5 : 1.

   No new colours (10 Dec 2026, on the evidence above): with the symbols switched on, colour is no longer the only way to
   tell the states apart; and no published palette (Okabe & Ito; Wong 2011; Tol, SRON/EPS/TN/09-002) keeps all three
   states apart under all four simulations while each stays readable as words on white (Tol's high-contrast yellow, the
   one set that does, is 2.1 : 1).
   Proof: node tools/marks-check.mjs (every question type of every engine lab, Bio English and the Write-Up Lab, in headless
   Chrome, switched on and switched off; --sabotage must fail).
   ============================================================ */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc || global.Marks) return;

  var STATE = {
    ok:   { sym: '✓', word: 'Correct' },
    part: { sym: '~', word: 'Partly right' },
    no:   { sym: '✗', word: 'Wrong' }
  };

  /* the switch: one setting for every page of the site, 'on' or nothing (off) */
  var KEY = 'labs.marks';
  function stored() { try { return global.localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } }
  var ON = stored();

  /* [selector, state, where the badge goes, 0 = no switch beside it]. Where (Daniel, 10 Dec 2026: "nicely aligned with the
     text", "inside the box", no "ugly new lines … just for one word", smaller if need be):
       inline  after the last word, joined to it (an inline box, no break before it: it never stands on a line of its own),
               the size of the words and centred on them: an option's words, a step, a word card
       lead    before the first word, joined to it: a row's name in a grid, an item of an answer shown (a note or a reason below
               it is a line of its own)
       end     the last thing in a row that never wraps (a station button on the row of stations)
       on      in the middle of a small coloured spot on a picture (a chosen point)
       corner  on the top right corner of a box that holds pieces (an answer built from tiles): it moves nothing
       before  at the start of a message, joined to its first word (the message says the state: the badge is silent)
       dot     inside a coloured dot (the homework key)
       after   a form control: Marks.sync puts the badge INSIDE the box, at its end (a drop-down: at its start, clear of its
               arrow); the box keeps its width while its words (a drop-down: its chosen option and its arrow) fit beside the
               badge, else its words are drawn a little smaller (never below 85 %), and only what is still missing widens it */
  var RULES = [
    /* ---- the engine labs' Practise tab (labs-shared/engine/engine.js, each lab's js/engine-ext.js and genes.js) ---- */
    ['.act .opt.ok > :not(.opt__k)', 'ok', 'inline'], ['.act .opt.no > :not(.opt__k)', 'no', 'inline'],
    ['.act input.gap.ok', 'ok', 'after'], ['.act input.gap.near', 'part', 'after'], ['.act input.gap.no', 'no', 'after'],
    ['.act .oitem.ok > :not(.oitem__grip)', 'ok', 'inline'], ['.act .oitem.no > :not(.oitem__grip)', 'no', 'inline'],
    ['.act .mitem.ok .mitem__who', 'ok', 'inline'], ['.act .mitem.no .mitem__who', 'no', 'inline'],
    ['.act .bin .tok.ok', 'ok', 'inline'], ['.act .bin .tok.no', 'no', 'inline'],
    ['.act .slot.slot--in.ok', 'ok', 'inline'], ['.act .slot.slot--in.no', 'no', 'inline'],
    ['.act .slot.ok > .slot__lab', 'ok', 'inline'], ['.act .slot.no > .slot__lab', 'no', 'inline'],
    ['.act .gridq tr.ok > th', 'ok', 'lead'], ['.act .gridq tr.no > th', 'no', 'lead'],        /* before the row's name: its note is a line of its own */
    ['.act.is-right .hs__pt[aria-pressed="true"]', 'ok', 'on'], ['.act.is-wrong .hs__pt[aria-pressed="true"]', 'no', 'on'],
    ['.act .ph__state.on', 'ok', 'inline'],
    ['.act .gt.ok', 'ok', 'inline'], ['.act .gt.no', 'no', 'inline'],                  /* the Inheritance Lab's genotype boxes (js/genes.js) */
    /* the quick-fire cards (labs-shared/engine/widgets.js) and the timed Quick check (the Excretion Lab's engine-ext.js): a game
       against the clock, so no switch beside them (0); it is beside every Practise question */
    ['.qf__stage.is-ok', 'ok', 'corner', 0], ['.qf__no', 'no', 'before', 0],
    ['.qk.is-ok', 'ok', 'corner', 0], ['.qk.is-no', 'no', 'corner', 0], ['.qk__no', 'no', 'before', 0],
    /* homework on the row of stations, and its key (labs-shared/engine/homework.js) */
    ['.rstep.hw--done', 'ok', 'end'], ['.rstep.hw--partly', 'part', 'end'], ['.rstep.hw--none', 'no', 'end'],
    ['.hwdot.hwdot--done', 'ok', 'dot'], ['.hwdot.hwdot--partly', 'part', 'dot'], ['.hwdot.hwdot--none', 'no', 'dot'],
    /* ---- Bio English (labs/bio-english-lab/js/engine.js): every kind of card; a forgiven slip in a typed word is ~. Each wrong
       row comes before its right one: "Show the model answer" adds is-right and leaves is-wrong, and the answer then shown is
       right, so its ✓ wins (a later rule of the same weight wins) ---- */
    ['.card .opt.is-wrong', 'no', 'inline'], ['.card .opt.is-right', 'ok', 'inline'],
    ['.card .kwopt.is-wrong', 'no', 'inline'], ['.card .kwopt.is-right', 'ok', 'inline'],
    ['.card select.slot.is-wrong', 'no', 'after'], ['.card select.slot.is-right', 'ok', 'after'],
    ['.card input.gap.is-wrong', 'no', 'after'], ['.card input.gap.is-right', 'ok', 'after'], ['.card input.gap.is-near', 'part', 'after'],
    ['.card .line.is-wrong', 'no', 'corner'], ['.card .line.is-right', 'ok', 'corner'],
    ['.card .flaw.is-wrong', 'no', 'inline'], ['.card .flaw.is-right', 'ok', 'inline'],
    ['.card .sent--trim.is-wrong', 'no', 'inline'], ['.card .sent--trim.is-right', 'ok', 'inline'],
    ['.card .olist.is-wrong .orow__t', 'no', 'inline'], ['.card .olist.is-right .orow__t', 'ok', 'inline'],
    ['.card .srows.is-wrong .srow__t', 'no', 'inline'], ['.card .srows.is-right .srow__t', 'ok', 'inline'],
    ['.card .scheme.is-wrong .scheme__p label', 'no', 'inline'], ['.card .scheme.is-right .scheme__p label', 'ok', 'inline'],
    ['.card .ideas.is-wrong .idea label', 'no', 'inline'], ['.card .ideas.is-right .idea label', 'ok', 'inline'],
    /* ---- the Write-Up Lab (labs/write-up-lab/js/quiz.js; its tools in js/widgets/) ---- */
    ['.quiz .opt.is-ok > .opt__t', 'ok', 'inline'], ['.quiz .opt.is-no > .opt__t', 'no', 'inline'],
    ['.quiz .bins .chip.is-ok', 'ok', 'lead'],      /* the answer shown: before the item's words, its reason a line of its own below them */
    ['.quiz .ordl.is-ok .ordl__t', 'ok', 'inline'], ['.quiz .ordl.is-no .ordl__t', 'no', 'inline'],
    ['.quiz .buildl.is-ok', 'ok', 'corner'], ['.quiz .buildl.is-no', 'no', 'corner'],
    ['.wd-graph-chooser__opt.is-ok', 'ok', 'inline'], ['.wd-graph-chooser__opt.is-no', 'no', 'inline'],
    ['.wd-risk-builder__hz.is-ok', 'ok', 'inline'], ['.wd-risk-builder__hz.is-no', 'no', 'inline'],
    ['.wd-risk-builder__opt.is-ok', 'ok', 'inline'], ['.wd-risk-builder__opt.is-no', 'no', 'inline'],
    ['.wd-rq-builder__opt.is-ok', 'ok', 'inline'], ['.wd-rq-builder__opt.is-no', 'no', 'inline'],
    ['.wd-test-chooser__picks .btn.is-ok', 'ok', 'inline'], ['.wd-test-chooser__picks .btn.is-no', 'no', 'inline'],
    /* ---- the IB practicals' gaps (B41 rocky shore, A22 microscopy: js/app.js, js/practice.js) ---- */
    ['input.gapin.right', 'ok', 'after'], ['input.gapin.wrong', 'no', 'after'],
    /* ---- the Year 7 pages (separating mixtures, Chemistry revision: js/checks.js); their wrong is amber, so their
       stylesheet sets --mk-no: var(--amber) and the cross keeps the box's colour ---- */
    ['.q input.gap.right', 'ok', 'after'], ['.q input.gap.wrong', 'no', 'after'],
    ['.q .opts button.no', 'no', 'inline'],
    ['.q .chip.right', 'ok', 'inline'], ['.q .chip.wrong', 'no', 'inline'],
    ['.q .order li.right .oc', 'ok', 'inline'], ['.q .order li.wrong .oc', 'no', 'inline'],
    /* ---- Learn R's checks (js/blocks.js): a multiple-choice option, a table's cells, a drop-down answer ---- */
    ['.mcq__opt.is-ok', 'ok', 'inline'], ['.mcq__opt.is-no', 'no', 'inline'],
    ['input.is-ok', 'ok', 'after'], ['input.is-no', 'no', 'after'], ['select.is-ok', 'ok', 'after'], ['select.is-no', 'no', 'after']
  ];
  /* a lab's own small text mark, which the badge replaces when the switch is on (the grid's " ✓" after a row's note) */
  var OWN = ['.act .gridq tr.ok > th::after', '.act .gridq tr.no > th::after'];

  var FONT = 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  var PLAIN = 'letter-spacing:0;text-transform:none;font-style:normal;text-decoration:none;text-indent:0;white-space:nowrap;' +
              'color:var(--mk-on,var(--card));';
  /* a circle (a box of its own): the words' own size (1 em), the symbol 0.74 of it */
  var CIRCLE = 'display:inline-grid;place-items:center;flex:none;box-sizing:border-box;width:1.36em;height:1.36em;border-radius:50%;' +
               'font:700 .74em/1 ' + FONT + ';vertical-align:middle;' + PLAIN;
  /* joined to the words (an inline box: no line break beside it), as tall as the circle, centred on the words */
  var PILL = 'display:inline;padding:.13em .3em;border-radius:999px;font:700 .74em/1 ' + FONT + ';vertical-align:middle;' + PLAIN;
  var PLACE = {
    inline: PILL + 'margin-left:.36em;',
    lead:   PILL + 'margin-right:.36em;',
    before: PILL + 'margin-right:.42em;',
    end:    CIRCLE + 'margin-left:auto;align-self:center;',
    on:     CIRCLE + 'position:absolute;inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);font-size:12px;box-shadow:0 0 0 2px var(--mk-on,var(--card));',
    corner: CIRCLE + 'position:absolute;top:-.55em;right:-.55em;z-index:2;font-size:12px;box-shadow:0 0 0 2px var(--mk-on,var(--card));'
  };
  /* the wave is a small mark in every font: drawn larger, in a box of the same size */
  var WAVE = { inline: 'font-size:1em;padding:.03em .2em;', lead: 'font-size:1em;padding:.03em .2em;', before: 'font-size:1em;padding:.03em .2em;',
               end: 'font-size:1em;width:1em;height:1em;', on: 'font-size:16px;width:1em;height:1em;', corner: 'font-size:16px;width:1em;height:1em;' };
  /* each state's fill: the page's own --mk-* (set on html below; a page may set its own), else the labs' own token */
  var FILL = { ok: 'var(--mk-ok,var(--ok))', part: 'var(--mk-part,var(--amber))', no: 'var(--mk-no,var(--bad))' };
  /* the places joined to words: the words are fitted around them (fit, below) */
  var FITS = { inline: 1, lead: 1, before: 1 };
  function pseudoOf(at) { return at === 'before' || at === 'lead' ? '::before' : '::after'; }
  function content(s, quiet, first) {   /* the symbol, then the symbol with its words (a browser that cannot read the second keeps the
                                           first); quiet: the message beside it already says the state in words, so the badge says
                                           nothing. U+2060, a word joiner, on the words' side: no line can break between them */
    var t = STATE[s], c = first ? t.sym + '\\2060' : '\\2060' + t.sym;
    return 'content:"' + c + '";content:"' + c + '" / "' + (quiet ? '' : t.word) + '";';
  }
  function on(sel) { return 'html.mk-on ' + sel; }
  function css() {
    /* on html, not :root: a page's own :root{--mk-no:…} wins (the Year 7 pages' amber cross) */
    var out = ['html{--mk-ok:var(--ok,var(--good,var(--green-2,var(--green,#1E7A3E))));--mk-part:var(--amber,#8A5306);' +
               '--mk-no:var(--bad,var(--red,#B03A2E));--mk-on:var(--card,var(--sheet,#FFFFFF))}',
               /* a form control's badge: inside the box (Marks.sync moves it over the room it makes), never under the pointer */
               '.mk{' + CIRCLE + 'position:relative;z-index:1;pointer-events:none}',
               '.mk--ok{background:var(--mk-ok,var(--ok))}.mk--part{background:var(--mk-part,var(--amber))}.mk--no{background:var(--mk-no,var(--bad))}',
               '.mk--ok::before{content:"✓"}.mk--part::before{content:"~"}.mk--no::before{content:"✗"}',
               '.mk--part{font-size:1em;width:1em;height:1em}',
               'html:not(.mk-on) .mk{display:none}',
               '#mk-words{display:none}',
               /* words only a screen reader hears (Marks.say) */
               '.mk-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}',
               /* the switch: quiet, in the result row's own ink; its track the page's grey off (a page with none: 4.5 : 1 on white),
                  the ✓ colour on; its knob the card's colour */
               'html button.mk-switch[role="switch"]{display:inline-flex;align-items:center;gap:.5em;margin:0 0 0 auto;padding:4px 2px;min-height:24px;' +
                 'border:0;border-radius:4px;background:none;box-shadow:none;color:inherit;font-family:inherit;font-size:12.5px;font-weight:600;' +
                 'line-height:1.2;letter-spacing:0;text-transform:none;white-space:nowrap;cursor:pointer;width:auto;height:auto;opacity:1}',
               'html button.mk-switch[role="switch"]:hover .mk-switch__w{text-decoration:underline}',
               'html button.mk-switch[role="switch"]:focus-visible{outline:2px solid currentColor;outline-offset:2px}',
               '.mk-switch__t{position:relative;flex:none;width:26px;height:15px;border-radius:999px;background:var(--grey,#767676);transition:background-color .15s}',
               '.mk-switch__k{position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:var(--mk-on,var(--card,#FFFFFF));transition:transform .15s}',
               '.mk-switch[aria-checked="true"] .mk-switch__t{background:var(--mk-ok,var(--ok))}',
               '.mk-switch[aria-checked="true"] .mk-switch__k{transform:translateX(11px)}',
               '@media (prefers-reduced-motion:reduce){.mk-switch__t,.mk-switch__k{transition:none}}'];
    RULES.forEach(function (r) {
      var sel = on(r[0]), s = r[1], at = r[2], ps = pseudoOf(at);
      if (at === 'after') return;                                    /* a form control: the badge is a <span class="mk"> */
      if (at === 'corner') out.push(sel + '{position:relative}');
      if (at === 'dot') { out.push(sel + '{display:inline-grid;place-items:center;width:1.15em;height:1.15em;vertical-align:middle}');
                          out.push(sel + '::before{' + content(s, true) + 'font:700 ' + (s === 'part' ? '1em' : '.74em') + '/1 ' + FONT + ';' + PLAIN + '}');
                          return; }
      out.push(sel + ps + '{' + content(s, at === 'before', ps === '::before') + PLACE[at] + 'background:' + FILL[s] + ';' + (s === 'part' ? WAVE[at] : '') + '}');
      if (!FITS[at]) return;
      out.push(sel + '[data-mk-hold]' + ps + '{display:none!important}');              /* measured without its badge (fit) */
      out.push(sel + '[data-mk-tight]{position:relative}');                           /* no room even with smaller words */
      out.push(sel + '[data-mk-tight]' + ps + '{position:absolute;top:-.5em;' + (ps === '::after' ? 'right' : 'left') +
               ':-.5em;margin:0;z-index:2;box-shadow:0 0 0 2px var(--mk-on,var(--card))}');
    });
    out.push(OWN.map(on).join(',') + '{content:none}');
    /* Windows' high-contrast colours drop every background: the badge keeps a ring and its symbol */
    out.push('@media (forced-colors:active){.mk,' + RULES.filter(function (r) { return r[2] !== 'after' && r[2] !== 'dot'; })
             .map(function (r) { return on(r[0]) + pseudoOf(r[2]); }).join(',') + '{border:1.5px solid CanvasText;color:CanvasText}' +
             '.mk-switch__t{border:1px solid CanvasText}.mk-switch__k{background:CanvasText}}');
    return out.join('\n');
  }
  function style() {
    if (doc.getElementById('mk-style') || !doc.head) return;
    var st = doc.createElement('style'); st.id = 'mk-style'; st.textContent = css();
    doc.head.appendChild(st);
  }

  /* the three words a screen reader hears beside a gap, a drop-down or a part named by aria-label */
  function words() {
    if (doc.getElementById('mk-words') || !doc.body) return;
    var w = doc.createElement('div'); w.id = 'mk-words'; w.hidden = true;
    Object.keys(STATE).forEach(function (s) { var x = doc.createElement('span'); x.id = 'mk-w-' + s; x.textContent = STATE[s].word; w.appendChild(x); });
    doc.body.appendChild(w);
  }
  function isControl(el) { return /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); }
  function matches(el, sel) { try { return !!sel && el.matches(sel); } catch (e) { return false; } }
  function all(sel) { try { return sel ? doc.querySelectorAll(sel) : []; } catch (e) { return []; } }
  function describe(el, s) {
    var ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && !/^mk-w-/.test(x); });
    if (s) ids.push('mk-w-' + s);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
  }
  /* A form control's badge goes INSIDE its box (Daniel, 10 Dec 2026: "inside the box rather than to the right … words not covered
     and … enough space for the words"): at the end of a typed gap; at the start of a drop-down, whose arrow is at its end. The box
     makes room for it (its padding grows by the badge and a little either side), the badge is drawn over that room, and the words
     keep their room: a typed gap grows only when its words would not fit beside the badge, so a line seldom changes; a drop-down
     keeps all its room. Every style is put back exactly when the mark goes. */
  var INSET = 3, cvs = null;
  function textW(el, t) {                     /* the width of some words in a box's own font */
    var cs = global.getComputedStyle(el);
    t = String(t || '');
    cvs = cvs || doc.createElement('canvas');
    var c = cvs.getContext ? cvs.getContext('2d') : null; if (!c) return 0;
    c.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
    return c.measureText(t).width + (parseFloat(cs.letterSpacing) || 0) * t.length;
  }
  /* the words a box shows: a gap its typed words; a drop-down its chosen option (and, for its arrow, the room its longest option
     leaves: a drop-down is as wide as its longest option and its arrow) */
  function shown(el) { return el.tagName === 'SELECT' ? ((el.options[el.selectedIndex] || {}).text || '') : el.value; }
  function arrowOf(el, room) {
    if (el.tagName !== 'SELECT') return 4;
    var most = 0; Array.prototype.forEach.call(el.options, function (o) { most = Math.max(most, textW(el, o.text)); });
    return Math.max(16, room - most);
  }
  /* the room the words have: the box's outer width less its borders and padding (a text box's clientWidth leaves its padding out
     in Chrome, so it cannot be used) */
  function roomOf(el) {
    var cs = global.getComputedStyle(el);
    return el.getBoundingClientRect().width - ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight']
      .reduce(function (a, k) { return a + (parseFloat(cs[k]) || 0); }, 0);
  }
  function setStyle(el, prop, v) {
    if (!el.__mkWas[prop]) el.__mkWas[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
    el.style.setProperty(prop, v, 'important');                  /* a page's own !important padding cannot cover the words */
  }
  function inside(el, b) {
    outside(el);                              /* worked out afresh at each mark: a right answer is bold, a wrong one is not */
    var start = el.tagName === 'SELECT', side = start ? 'left' : 'right', w = b.offsetWidth;
    el.__mkWas = {};
    setStyle(el, 'transition', 'none');       /* a page's own fade would be measured half way (a bold right answer read as 400) */
    var cs = global.getComputedStyle(el), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, room = w + 2 * INSET;
    var w0 = el.getBoundingClientRect().width, words = textW(el, shown(el)), extra = arrowOf(el, roomOf(el)), fs = parseFloat(cs.fontSize);
    /* the box's own padding on the badge's side is part of the badge's room (a gap's right, a drop-down's left) */
    setStyle(el, 'padding-' + side, Math.max(start ? pl : pr, room) + 'px');
    /* the box keeps its width, so the words around it stay on their lines, while its words fit beside the badge; else its words are
       drawn a little smaller (never below 85 %: Daniel, "minimize the font size so that everything fits in the rows that currently
       exist"); only what is still missing then widens the box (a long bold right answer) */
    var edges = el.getBoundingClientRect().width - roomOf(el), fits = function (k) { return words * k + extra <= w0 - edges + 0.5; }, k = 1;
    while (!fits(k) && k > 0.86) k -= 0.03;
    if (k < 1) setStyle(el, 'font-size', (fs * k).toFixed(2) + 'px');
    var want = fits(k) ? w0 : words * k + extra + edges, now = el.getBoundingClientRect().width;
    if (Math.abs(now - want) > 0.5) setStyle(el, 'width', (global.getComputedStyle(el).boxSizing === 'border-box' ? want : want - edges) + 'px');
    /* the badge comes just after the box in the page and is drawn back over it, taking no room on the line (its margins add up to
       minus its width), so a line can never break between the box and its badge (a drop-down at the end of a phone's line) */
    var bw = parseFloat(global.getComputedStyle(el)['border' + (start ? 'Left' : 'Right') + 'Width']) || 0, W = el.getBoundingClientRect().width;
    b.style.marginLeft = (start ? -(W - bw - INSET) : -(w + INSET + bw)) + 'px';
    b.style.marginRight = (start ? W - bw - INSET - w : INSET + bw) + 'px';
  }
  function outside(el) {                      /* every style the badge's room took, put back */
    var was = el.__mkWas; if (!was) return;
    Object.keys(was).forEach(function (prop) { el.style.removeProperty(prop); if (was[prop][0]) el.style.setProperty(prop, was[prop][0], was[prop][1]); });
    el.__mkWas = null;
    tidy(el);
  }
  function tidy(el) { if (el.getAttribute('style') === '') el.removeAttribute('style'); }   /* as it was: no empty style left */
  function dropBadge(el) { if (el.__mk && el.__mk.parentNode) el.__mk.parentNode.removeChild(el.__mk); el.__mk = null; }
  function mark(el, s) {
    el.setAttribute('data-mk', s);
    if (isControl(el)) {
      if (ON) {
        var b = el.__mk;
        if (!b || !b.parentNode) { b = doc.createElement('span'); b.setAttribute('aria-hidden', 'true'); el.__mk = b; }
        b.className = 'mk mk--' + s + ' mk--in';
        if (b.previousSibling !== el) el.insertAdjacentElement('afterend', b);   /* just after the box, as a page expects (it skips a .mk) */
        inside(el, b);
      } else { dropBadge(el); outside(el); }   /* switched off: as before, the hidden word only */
    }
    describe(el, s);
  }
  function unmark(el) {
    el.removeAttribute('data-mk');
    dropBadge(el);
    outside(el);
    describe(el, null);
  }

  /* The words make room for a badge joined to them: when it would push a word onto a new line, they are drawn a little
     smaller, in steps, never below 85 %, the rows keeping their height; if that is still a line more, the words keep their
     size and the badge sits on the box's corner. Measured afresh when the mark or the page's width changes; put back when
     the mark goes or the switch is turned off. */
  var FIT = RULES.filter(function (r) { return FITS[r[2]]; });
  var FIT_SEL = FIT.map(function (r) { return r[0]; }).join(',');
  var fitted = [];
  function stateAt(el) { var s = ''; FIT.forEach(function (r) { if (matches(el, r[0])) s = r[1]; }); return s; }
  function unfit(el) {
    var f = el.__mkFont;
    if (f) { ['font-size', 'line-height'].forEach(function (p, i) { el.style.removeProperty(p); if (f[i][0]) el.style.setProperty(p, f[i][0], f[i][1]); }); el.__mkFont = null; tidy(el); }
    el.removeAttribute('data-mk-tight');
  }
  function fitOne(el, s) {
    unfit(el);
    el.setAttribute('data-mk-hold', '');
    var h0 = el.getBoundingClientRect().height;
    el.removeAttribute('data-mk-hold');
    var h1 = el.getBoundingClientRect().height, cs = global.getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    el.__mkFit = h0 > 0 ? { w: global.innerWidth, s: s } : null;   /* not on screen yet: measured when it is */
    if (!h0 || h1 <= h0 + Math.max(2, lh * 0.3)) return;
    var fs = parseFloat(cs.fontSize);
    el.__mkFont = [[el.style.getPropertyValue('font-size'), el.style.getPropertyPriority('font-size')],
                   [el.style.getPropertyValue('line-height'), el.style.getPropertyPriority('line-height')]];
    if (/px$/.test(cs.lineHeight)) el.style.setProperty('line-height', cs.lineHeight, 'important');
    for (var k = 0.97; k > 0.845; k -= 0.03) {
      el.style.setProperty('font-size', (fs * k).toFixed(2) + 'px', 'important');
      if (el.getBoundingClientRect().height <= h0 + Math.max(2, lh * 0.3)) return;
    }
    unfit(el);
    el.setAttribute('data-mk-tight', '');
  }
  function fit(again) {
    fitted = fitted.filter(function (el) {
      if (ON && el.isConnected && matches(el, FIT_SEL)) return true;
      unfit(el); el.__mkFit = null; return false;
    });
    if (!ON) return;
    Array.prototype.forEach.call(all(FIT_SEL), function (el) {
      var s = stateAt(el), f = el.__mkFit;
      if (!again && f && f.w === global.innerWidth && f.s === s) return;
      fitOne(el, s);
      if (fitted.indexOf(el) < 0) fitted.push(el);
    });
  }

  /* The switch, in the result row of every question a check has coloured: "✓ ~ ✗ for colour blindness" (a card's own row of
     buttons where it has one, else just after its result line). It goes when the card's colours go (Try again). */
  var SW = RULES.filter(function (r) { return r[3] !== 0 && r[2] !== 'end' && r[2] !== 'dot'; }).map(function (r) { return r[0]; }).join(',');
  var CARD = '.act,.card,.quiz,.q,.blk,.wd-graph-chooser,.wd-risk-builder,.wd-rq-builder,.wd-test-chooser';
  var ROW = '.act__foot,.card__foot,.quiz__foot,.q__row,.ex-bar';
  function cardOf(el) {
    var c = el.closest ? el.closest(CARD) : null;
    if (c) return c;
    for (var a = el.parentElement, n = 0; a && a !== doc.body && n < 8; a = a.parentElement, n++)
      if (a.querySelector('[aria-live],[role="status"]')) return a;     /* a page with no card: the box that holds its result */
    return null;
  }
  function makeSwitch() {
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'mk-switch';
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(ON));
    b.setAttribute('aria-label', 'Ticks, waves and crosses, for colour blindness');
    b.innerHTML = '<span class="mk-switch__t" aria-hidden="true"><span class="mk-switch__k"></span></span>' +
                  '<span class="mk-switch__w" aria-hidden="true">✓ ~ ✗ for colour blindness</span>';
    b.addEventListener('click', function (e) { e.stopPropagation(); turn(!ON); });   /* the card's own clicks never see it */
    return b;
  }
  function switches() {
    var cards = [];
    Array.prototype.forEach.call(all(SW), function (el) { var c = cardOf(el); if (c && cards.indexOf(c) < 0) cards.push(c); });
    Array.prototype.forEach.call(all('.mk-switch'), function (b) {
      var c = b.__mkCard;
      if (c && cards.indexOf(c) >= 0 && c.contains(b)) return;
      if (b.parentNode) b.parentNode.removeChild(b);
      if (c && c.__mkSw === b) c.__mkSw = null;
    });
    cards.forEach(function (c) {
      var b = c.__mkSw;
      if (b && c.contains(b)) { b.setAttribute('aria-checked', String(ON)); return; }
      b = makeSwitch(); b.__mkCard = c; c.__mkSw = b;
      var row = c.querySelector(ROW), live = row ? null : c.querySelector('[aria-live],[role="status"]');
      if (row) row.appendChild(b); else if (live) live.insertAdjacentElement('afterend', b); else c.appendChild(b);
    });
  }

  /* Marks.sync(root): after a question is marked or cleared (root: its card; the whole page if none) */
  var seen = [];                              /* every part that had a mark at the last sync */
  var ALL = RULES.map(function (r) { return r[0]; }).join(',');
  function sync(root) {
    root = root && root.querySelectorAll ? root : doc;
    words();
    var now = [], state = [];
    RULES.forEach(function (r) {
      var list; try { list = root.querySelectorAll(r[0]); } catch (e) { return; }
      Array.prototype.forEach.call(list, function (el) {
        if (!isControl(el) && !el.hasAttribute('aria-label')) return;   /* the CSS badge speaks for itself */
        var k = now.indexOf(el);
        if (k < 0) { now.push(el); state.push(r[1]); } else state[k] = r[1];
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-mk]'), function (el) { if (now.indexOf(el) < 0) unmark(el); });
    now.forEach(function (el, i) {
      if (el.getAttribute('data-mk') !== state[i] || (isControl(el) && !!(el.__mk && el.__mk.parentNode) !== ON)) mark(el, state[i]);
    });
    switches();
    fit(false);
    seen = Array.prototype.slice.call(all(ALL));
  }

  /* the switch turned: this page at once, every other page of the site at its next load (and any open tab, by 'storage') */
  function apply() {
    doc.documentElement.classList.toggle('mk-on', ON);
    Array.prototype.forEach.call(all('.mk-switch'), function (b) { b.setAttribute('aria-checked', String(ON)); });
    Array.prototype.forEach.call(all('[data-mk]'), function (el) { mark(el, el.getAttribute('data-mk')); });
    fit(true);
  }
  function turn(v) {
    ON = !!v;
    try { if (ON) global.localStorage.setItem(KEY, 'on'); else global.localStorage.removeItem(KEY); } catch (e) {}
    apply();
  }

  /* a class added to or taken from a marked part, a control or a card with a switch: sync at once, before the page is painted
     (a badge never shows for a moment where it does not belong); the same classes set again change nothing */
  function relevant(m) {
    var t = m.target;
    if (!t || t.nodeType !== 1 || m.oldValue === t.getAttribute('class')) return false;
    if (isControl(t) || t.hasAttribute('aria-label') || t.hasAttribute('data-mk') || matches(t, ALL)) return true;
    try { if (t.querySelector(ALL + ',.mk-switch,[data-mk]')) return true; } catch (e) {}
    for (var i = 0; i < seen.length; i++) if (seen[i] === t || t.contains(seen[i])) return true;
    return false;
  }
  function watch() {
    if (!global.MutationObserver || !doc.body || doc.body.__mkWatched) return;
    doc.body.__mkWatched = true;
    new global.MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) if (relevant(ms[i])) { sync(doc); return; }
    }).observe(doc.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
  }
  function start() {
    style(); words(); watch(); sync(doc);
    var rq = 0;
    global.addEventListener('resize', function () { if (!rq) rq = setTimeout(function () { rq = 0; fit(false); }, 60); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { fit(true); });
    global.addEventListener('storage', function (e) {
      if (e.key !== KEY && e.key !== null) return;
      var v = stored(); if (v !== ON) { ON = v; apply(); }
    });
  }

  doc.documentElement.classList.toggle('mk-on', ON);
  style();
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();

  global.Marks = {
    sync: sync,
    /* the state in words for a screen reader only, as HTML, for a live region that has no words of its own ("Correct. ") */
    say: function (s) { return STATE[s] ? '<span class="mk-sr">' + STATE[s].word + '. </span>' : ''; }
  };
})(window);
