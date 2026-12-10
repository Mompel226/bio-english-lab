/* ============================================================
   commands.js — command phrases: what the mark scheme wants (labs-shared/commands/, 10 Dec 2026).
   Never edit a lab's copy (js/commands.js): edit labs-shared/commands/commands.js and rebuild.

   WHY (Daniel, 10 Dec 2026): old past papers use command phrases whose first word misleads ("State why" asks for a
   reason, "Describe the importance of" asks why, "Describe the results" wants no reason). He asked for a button that is
   easy to see, next to the glossary and the syllabus, in every lab, and for the command phrase in each question to have
   a box around it that a pupil can press to read what to write. "You cannot vomit this": the panel shows one line a
   phrase (the phrase and what to write); a press opens what scores, the answer frame and one real question.

   WHAT IT DOES
     · a lab (a page with #btnGloss): a "Command phrases" button just before the Glossary button opens a panel (the
       lab's own .modal look, so the dark version follows);
     · Bio English only (window.CMD_SITE.prompts, its .q__text and .hero__q): the command word or phrase at the start of each
       instruction gets a box (a button); pressing it opens a small card: what the phrase asks for, the answer frame, a real
       question with what scored, and a way to the whole list. Its questions come from real 0610 papers; a lab's Practise
       questions are the lab's own, so a lab has no boxes (Daniel, 10 Dec 2026). Only the page's words change: no question,
       answer or fingerprint does, so no pupil's work restarts.
     · a box goes only around the command: the command word with the words straight after it ("Explain how"), or a second
       command word ("and explain"). Words later in the question that choose the row ("are adapted") get no box; the card's
       title shows them, "Explain how … are adapted" (Daniel, 10 Dec 2026: "the are adapted, I don't understand why that is
       circled … make sure that you haven't done the same mistake anywhere else");
     · the joining words a frame asks for ("so that", "to", "because", written {…} in the list) are in colour and underlined,
       in the frame and in the real answer, so a pupil sees the words to write (Daniel, 10 Dec 2026);
     · the list (the labs' panel, Bio English's Command words page): a row of buttons, one for each kind of phrase, then each kind
       as a panel of its own colour, a band with its name and its lines on its own tinted ground (Daniel, 10 Dec 2026: the sections
       were hard to tell apart).
   The phrases and the words come from window.CMD_DATA (js/data/commands.js, written by copy.mjs from data.json, which
   make.mjs writes from phrases.master.json and Bio English's guide.master.json). find() below is make.mjs's rule.
   Proof: node tools/command-phrases.mjs (every engine lab and Bio English, in headless Chrome).
   ============================================================ */
(function () {
  'use strict';
  var D = window.CMD_DATA;
  if (!D || !D.phrases) return;
  var SITE = window.CMD_SITE || {};
  /* Bio English (its content.js sets window.AL first): boxes in its questions, its own Command words page for "more", and no
     header button (it has no glossary button; its front page and Command words page carry the way in) */
  if (!window.CMD_SITE && window.AL && window.AL.meta) SITE = { button: false, prompts: '.q__text, .hero__q', more: '#/commands' };
  var MORE = SITE.more || (D.more && D.more.url) || '';
  /* boxes only where a page asks for them: Bio English's questions come from real 0610 papers. A lab's Practise questions are
     its own (drag, order, fill the gaps), so a lab gets the button and the panel, never boxes (Daniel, 10 Dec 2026) */
  var PROMPTS = SITE.prompts || '';

  /* ---------- the look: theme tokens first, so the dark version follows; a fallback for each ---------- */
  var CSS = [
    '.hbtn.cmd-btn{border:1.5px solid var(--amber,#9A5B00);color:var(--amber,#9A5B00);font-weight:650}',
    '.hbtn.cmd-btn:hover{background:var(--amber-tint,#FBF1DF)}',
    /* fit() below: "Commands" when the lab's name would be clipped; then every header button's own short label */
    'html.cmd-short .cmd-btn .hbtn__long,html.cmd-tight header .hbtn__long{display:none}',
    'html.cmd-short .cmd-btn .hbtn__short,html.cmd-tight header .hbtn__short{display:inline}',
    'html.cmd-tight header .hbtn__short{font-size:15px;font-weight:700}',
    '.cmd-box{display:inline;font:inherit;color:inherit;line-height:inherit;background:transparent;border:1.5px solid var(--amber,#9A5B00);',
    '  border-radius:4px;padding:0 .2em;margin:0 .04em;cursor:pointer;-webkit-box-decoration-break:clone;box-decoration-break:clone;text-align:inherit}',
    '.cmd-box:hover,.cmd-box[aria-expanded="true"]{background:var(--amber-tint,#FBF1DF)}',
    '.cmd-box:focus-visible{outline:2px solid var(--amber,#9A5B00);outline-offset:2px}',
    '.cmd-pop{position:absolute;z-index:150;width:max-content;max-width:min(390px,calc(100vw - 24px));box-sizing:border-box;background:var(--card,#fff);',
    '  color:var(--ink,#16212C);border:1.5px solid var(--amber,#9A5B00);border-radius:10px;box-shadow:var(--shadow-lg,0 6px 24px rgba(0,0,0,.18));',
    '  padding:12px 15px 13px;font-size:14.5px;line-height:1.45;text-align:left;font-weight:400;letter-spacing:normal;text-transform:none}',
    '.cmd-pop__t{margin:0 0 6px;font-size:14.5px;font-weight:700;color:var(--amber,#9A5B00)}',
    '.cmd-pop p{margin:0 0 7px}',
    '.cmd-frame{background:var(--card-2,#F8FAFB);border-left:3px solid var(--amber,#9A5B00);border-radius:0 6px 6px 0;padding:5px 9px;font-size:14px}',
    '.cmd-eg{font-size:13.5px;color:var(--grey,#56636F)}',
    /* a joining word to write: the row's colour (amber in a card), underlined, in the frame and in the real answer */
    /* the colour is blended a little with the page's own text colour, so it stays readable (4.5 : 1) on the list's pale rows in the
       bright version and on the dark one (a browser without color-mix keeps the first colour) */
    '.cmd-link{color:var(--cmd-link,var(--cmd-tone,var(--amber,#9A5B00)));color:color-mix(in srgb,var(--cmd-link,var(--cmd-tone,var(--amber,#9A5B00))) 82%,var(--ink,#16212C));',
    '  text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px;font-weight:650}',
    '.cmd-eg b{color:var(--ink,#16212C);font-weight:650}',
    '.cmd-eg i{font-style:italic}',
    '.cmd-pop__go{display:inline-block;margin-top:2px;font:inherit;font-size:13.5px;font-weight:650;color:var(--amber,#9A5B00);background:none;border:0;',
    '  padding:0;cursor:pointer;text-decoration:underline}',
    '.cmd-pop__x{position:absolute;top:4px;right:6px;font-size:18px;line-height:1;background:none;border:0;color:var(--grey,#56636F);cursor:pointer;padding:4px 6px}',
    '.cmd-dlg .modal__box{max-width:780px}',
    '.cmd-lead{margin:2px 0 12px;color:var(--grey,#56636F);font-size:14.5px;line-height:1.5}',
    /* the list: each kind of phrase a panel of its own colour, with its own tinted ground and a band for its name (Daniel, 10 Dec 2026:
       "not easy to differentiate between different sections. They have different colors, but no different backgrounds … organized as
       panels … catchy"). Every colour is blended from the lab's own theme colours, so the dark version follows; a browser without
       color-mix keeps the plain colours on a plain ground */
    '.cmd-tone--amber{--cmd-tone:var(--amber,#9A5B00)}.cmd-tone--green{--cmd-tone:var(--ok,#13856C)}.cmd-tone--teal{--cmd-tone:var(--teal,#0F6E8C)}',
    '.cmd-tone--red{--cmd-tone:var(--bad,#B03A2E)}.cmd-tone--blue{--cmd-tone:var(--teal,#0F6E8C)}',
    '.cmd-tone--ink{--cmd-tone:var(--ink,#16212C)}.cmd-tone--grey{--cmd-tone:var(--grey,#56636F)}.cmd-tone--pale{--cmd-tone:var(--grey,#56636F)}',
    /* band: the panel's name; band-ink: its words; mark: a line's edge, its +, a button's dot; link: a joining word to write */
    '[class*="cmd-tone--"]{--cmd-band:var(--cmd-tone,var(--amber,#9A5B00));--cmd-band-ink:var(--card,#fff);--cmd-mark:var(--cmd-tone,var(--amber,#9A5B00));',
    '  --cmd-wash:var(--card-2,#F8FAFB);--cmd-edge:var(--line,#D5DCE3);--cmd-chip:var(--card-2,#F8FAFB)}',
    '.cmd-tone--pale{--cmd-band:var(--card-2,#F8FAFB);--cmd-band-ink:var(--ink,#16212C)}',
    '.cmd-tone--ink,.cmd-tone--grey,.cmd-tone--pale{--cmd-link:var(--amber,#9A5B00)}',
    '@supports (color:color-mix(in srgb,red 50%,blue)){',
    '  .cmd-tone--blue{--cmd-tone:color-mix(in srgb,var(--teal,#0F6E8C) 52%,var(--ink,#16212C))}',
    '  [class*="cmd-tone--"]{--cmd-band:color-mix(in srgb,var(--cmd-tone,var(--amber,#9A5B00)) 88%,var(--ink,#16212C));',
    '    --cmd-mark:color-mix(in srgb,var(--cmd-tone,var(--amber,#9A5B00)) 88%,var(--ink,#16212C));',
    '    --cmd-wash:color-mix(in srgb,var(--cmd-tone,var(--amber,#9A5B00)) 9%,var(--card,#fff));',
    '    --cmd-edge:color-mix(in srgb,var(--cmd-tone,var(--amber,#9A5B00)) 30%,var(--card,#fff));',
    '    --cmd-chip:color-mix(in srgb,var(--cmd-tone,var(--amber,#9A5B00)) 13%,var(--card,#fff))}',
    '  .cmd-tone--pale{--cmd-band:color-mix(in srgb,var(--grey,#56636F) 18%,var(--card,#fff));--cmd-wash:color-mix(in srgb,var(--grey,#56636F) 5%,var(--card,#fff))}',
    '}',
    /* the row of buttons at the top: one a kind, its colour as a dot; a press goes to that panel */
    '.cmd-keys{display:flex;flex-wrap:wrap;gap:7px 7px;margin:0 0 16px}',
    '@media (max-width:600px){.cmd-keys{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:2px 2px 4px;margin:0 -2px 12px}.cmd-keys::-webkit-scrollbar{display:none}.cmd-key{flex:none}}',
    '.cmd-key{font:inherit;font-size:13px;font-weight:650;line-height:1.25;padding:5px 12px 5px 9px;border-radius:999px;cursor:pointer;color:var(--ink,#16212C);',
    '  background:var(--cmd-chip,var(--card-2,#F8FAFB));border:1px solid var(--cmd-edge,var(--line,#D5DCE3));display:inline-flex;align-items:center;gap:6px}',
    '.cmd-key::before{content:"";width:9px;height:9px;border-radius:50%;flex:none;background:var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)))}',
    '.cmd-key:hover{border-color:var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)))}',
    '.cmd-key:focus-visible{outline:2px solid var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)));outline-offset:2px}',
    /* a panel: the band with its name, then its lines on its own tinted ground */
    '.cmd-grp{margin:0 0 16px;border-radius:14px;overflow:hidden;background:var(--cmd-wash,var(--card-2,#F8FAFB));border:1px solid var(--cmd-edge,var(--line,#D5DCE3));scroll-margin-top:12px}',
    '.cmd-grp>h3{margin:0;padding:10px 16px 9px;font-size:14px;line-height:1.35;letter-spacing:.02em;font-weight:700;text-transform:none;font-family:inherit;',
    '  color:var(--cmd-band-ink,var(--card,#fff));background:var(--cmd-band,var(--cmd-tone,var(--amber,#9A5B00)))}',
    '.cmd-grp__sub{font-weight:500}',
    '.cmd-grp__rows{padding:10px 10px 2px}',
    /* a line: white, its colour on the left, a round + that says it opens */
    '.cmd-row{background:var(--card,#fff);border:1px solid var(--cmd-edge,var(--line,#D5DCE3));border-left:5px solid var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)));border-radius:10px;margin:0 0 8px;',
    '  box-shadow:var(--shadow,0 1px 2px rgba(22,33,44,.06))}',
    '.cmd-row:hover{box-shadow:var(--shadow-lg,0 6px 18px rgba(22,33,44,.10))}',
    '.cmd-row.is-lit{outline:2px solid var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)));outline-offset:2px}',
    '.cmd-row>summary{list-style:none;cursor:pointer;position:relative;padding:11px 50px 11px 14px;line-height:1.45}',
    '.cmd-row>summary::-webkit-details-marker{display:none}',
    '.cmd-row>summary::after{content:"+";position:absolute;right:12px;top:50%;transform:translateY(-50%);width:26px;height:26px;border-radius:50%;',
    '  display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:700;line-height:1;color:var(--card,#fff);background:var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)))}',
    '.cmd-row[open]>summary::after{content:"−"}',
    '.cmd-row>summary:focus-visible{outline:2px solid var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)));outline-offset:2px;border-radius:9px}',
    '.cmd-row__ph{font-weight:700;color:var(--ink,#16212C)}',
    '.cmd-row__g{color:var(--ink,#16212C)}',
    '.cmd-row__in{padding:10px 16px 12px 14px;border-top:1px solid var(--cmd-edge,var(--line,#D5DCE3))}',
    '.cmd-row__also{margin:0 0 6px;font-size:13.5px;color:var(--grey,#56636F)}',
    '.cmd-row__m{margin:0 0 6px}',
    '.cmd-row__in p{margin:0 0 7px}.cmd-row__in>:last-child{margin-bottom:0}',
    '.cmd-row .cmd-frame{border-left-color:var(--cmd-mark,var(--cmd-tone,var(--amber,#9A5B00)));margin:0 0 6px;background:var(--cmd-wash,var(--card-2,#F8FAFB))}',
    '.cmd-more{margin:14px 0 0;font-size:14.5px}',
    '.cmd-more a{color:var(--amber,#9A5B00);font-weight:650}'
  ].join('\n');
  var st = document.createElement('style'); st.id = 'cmd-style'; st.textContent = CSS; document.head.appendChild(st);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var byId = {}; D.phrases.forEach(function (p) { byId[p.id] = p; });
  var groupOf = {}; (D.groups || []).forEach(function (g) { groupOf[g.id] = g; });
  /* the number of the group named then in a pattern (make.mjs thenAt), found by reading it: no newer regular-expression flag */
  function thenAt(re) {
    var n = 0, cls = false;
    for (var i = 0; i < re.length; i++) {
      var c = re.charAt(i);
      if (c === '\\') { i++; continue; }
      if (cls) { if (c === ']') cls = false; continue; }
      if (c === '[') { cls = true; continue; }
      if (c !== '(') continue;
      if (re.charAt(i + 1) !== '?') { n++; continue; }
      if (re.charAt(i + 2) === '<' && re.charAt(i + 3) !== '=' && re.charAt(i + 3) !== '!') { n++; if (re.substr(i + 3, 5) === 'then>') return n; }
    }
    return -1;
  }
  var RES = D.phrases.map(function (p) { return p.match.map(function (re) { return { rx: new RegExp('^(?:' + re + ')', 'i'), then: thenAt(re) }; }); });

  /* ---------- find: make.mjs's rule. At each start of an instruction, the first phrase whose pattern matches, else a
     single command word. Each capturing group is one box, [start, end) in the text, except the group named then (the words
     that choose the row, "are adapted"); said is the card's title, "Explain how … are adapted". "to" starts a command only in
     an instruction that begins with Use or Complete ("Use the graph to describe"), never "Plan an investigation to determine" ---------- */
  function startsIn(text) {
    var out = [], STARTS = /(^|[.?!:][\u201d"\u2019)]*\s+|\bto\s+|,\s+)/g, m;
    while ((m = STARTS.exec(text))) {
      if (!m[0].length) { STARTS.lastIndex++; out.push(m.index); continue; }
      if (/^to\s/i.test(m[0])) {
        var open = /^(?:[\s\S]*[.?!:][\u201d"\u2019)]*\s+)?/.exec(text.slice(0, m.index))[0].length;
        if (!/^(?:use|complete)\b/i.test(text.slice(open))) continue;
      }
      out.push(m.index + m[0].length);
    }
    return out.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
  }
  function find(text) {
    var out = [];
    startsIn(text).forEach(function (at) {
      var rest = text.slice(at), hit = null;
      for (var i = 0; i < D.phrases.length && !hit; i++) {
        for (var j = 0; j < RES[i].length && !hit; j++) {
          var mm = RES[i][j].rx.exec(rest);
          if (mm) {
            var spans = [], from = 0, said = '', parts = 0;
            for (var g = 1; g < mm.length; g++) {
              if (!mm[g]) continue;
              var k = mm[0].toLowerCase().indexOf(mm[g].toLowerCase(), from);
              if (k < 0) continue;
              if (parts++) said += mm[0].slice(from, k).replace(/\s+/g, '') ? ' … ' : mm[0].slice(from, k);
              said += mm[g]; from = k + mm[g].length;
              if (g !== RES[i][j].then) spans.push([at + k, at + from]);
            }
            if (spans.length) hit = { id: D.phrases[i].id, spans: spans, said: said };
          }
        }
      }
      if (!hit) {
        var w = /^([A-Za-z]+)\b/.exec(rest);
        if (w) {
          var W = w[1].charAt(0).toUpperCase() + w[1].slice(1).toLowerCase();
          if (D.words[W] && W !== 'Use') hit = { id: 'word:' + W, spans: [[at, at + w[1].length]], said: w[1] };
        }
      }
      if (hit) out.push(hit);
    });
    return out;
  }
  window.CMD_FIND = find;   /* the check (tools/command-phrases.mjs) tests this against make.mjs's stems */

  /* ---------- the box: only inside one plain text node, never inside a link, a button or a form field ---------- */
  function textNodes(el) {
    var list = [], pos = 0;
    (function walk(n) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { list.push({ node: c, start: pos, end: pos + c.nodeValue.length }); pos += c.nodeValue.length; }
        else if (c.nodeType === 1) {
          var tag = c.tagName;
          if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || c.classList.contains('cmd-box')) {
            pos += (c.textContent || '').length;
          } else walk(c);
        }
      }
    })(el);
    return list;
  }
  var seq = 0;
  function boxIn(el) {
    if (el.getAttribute('data-cmd')) return;
    el.setAttribute('data-cmd', '1');
    var text = el.textContent || '', hits = find(text);
    hits.forEach(function (hit) {
      hit.spans.slice().reverse().forEach(function (sp) {
        var nodes = textNodes(el), t = null;
        for (var i = 0; i < nodes.length; i++) if (nodes[i].start <= sp[0] && sp[1] <= nodes[i].end) { t = nodes[i]; break; }
        if (!t) return;
        var a = sp[0] - t.start, b = sp[1] - t.start, mid = t.node.splitText(a);
        mid.splitText(b - a);
        var btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'cmd-box'; btn.setAttribute('data-cmd-id', hit.id);
        btn.setAttribute('data-cmd-said', hit.said || mid.nodeValue);
        btn.setAttribute('aria-expanded', 'false'); btn.id = 'cmdbox-' + (++seq);
        btn.title = 'What does “' + (hit.said || mid.nodeValue) + '” ask for?';
        mid.parentNode.insertBefore(btn, mid); btn.appendChild(mid);
      });
    });
  }
  function sweep(root) {
    if (!PROMPTS) return;
    var els = (root.querySelectorAll ? root : document).querySelectorAll(PROMPTS);
    for (var i = 0; i < els.length; i++) boxIn(els[i]);
    if (root.matches && root.matches(PROMPTS)) boxIn(root);
  }

  /* ---------- the card a box opens ---------- */
  var pop = null, popFor = null;
  /* {so that} in a frame or an answer: a joining word to write, in colour and underlined */
  function linked(s) { return esc(s).replace(/\{([^{}]+)\}/g, '<span class="cmd-link">$1</span>'); }
  function frameHtml(f) { return f ? '<p class="cmd-frame">' + linked(f) + '</p>' : ''; }
  function egHtml(eg) {
    if (!eg) return '';
    return '<p class="cmd-eg">Real question: <i>“' + esc(eg.q) + '”</i> [' + esc(eg.m) + '] → <b>' + linked(eg.a) + '</b> (' + esc(eg.src) + ')</p>';
  }
  function entryHtml(id, said) {
    if (id.indexOf('word:') === 0) {
      var W = id.slice(5), w = D.words[W] || {};
      return '<p class="cmd-pop__t">' + esc(W) + '</p><p>' + esc(w.plain) + '</p>' + frameHtml(w.frame) +
        (w.official ? '<p class="cmd-eg">The syllabus: ' + esc(W) + ' means “' + esc(w.official) + '”.</p>' : '');
    }
    var p = byId[id];
    return '<p class="cmd-pop__t">“' + esc(said) + '”</p><p>' + esc(p.means) + '</p>' + frameHtml(p.frame) + egHtml(p.eg);
  }
  /* the card sits under its box; when the page or the labs' panel scrolls it follows the box, and it closes once the box
     has left the screen (a card that stayed would float away from what it explains) */
  function place() {
    if (!pop || !popFor) return;
    if (!document.body.contains(popFor)) { closePop(false); return; }
    var r = popFor.getBoundingClientRect(), vh = document.documentElement.clientHeight, vw = document.documentElement.clientWidth;
    if (r.bottom < 0 || r.top > vh) { closePop(false); return; }
    var pw = pop.offsetWidth, left = Math.max(12, Math.min(r.left, vw - pw - 12));
    pop.style.left = (left + window.pageXOffset) + 'px';
    pop.style.top = (r.bottom + window.pageYOffset + 8) + 'px';
  }
  function closePop(back) {
    if (!pop) return;
    pop.parentNode && pop.parentNode.removeChild(pop);
    if (popFor) { popFor.setAttribute('aria-expanded', 'false'); if (back) popFor.focus(); }
    pop = null; popFor = null;
  }
  function openPop(btn) {
    if (popFor === btn) { closePop(true); return; }
    closePop(false);
    var id = btn.getAttribute('data-cmd-id'), said = btn.getAttribute('data-cmd-said') || btn.textContent;
    pop = document.createElement('div'); pop.className = 'cmd-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'What “' + said + '” asks for');
    var isWord = id.indexOf('word:') === 0, inSite = MORE.charAt(0) === '#';
    pop.innerHTML = '<button type="button" class="cmd-pop__x" aria-label="Close">×</button>' + entryHtml(id, said) +
      '<button type="button" class="cmd-pop__go">' + (isWord && inSite ? 'More about ' + esc(id.slice(5)) : 'All command phrases') + ' →</button>';
    document.body.appendChild(pop);
    popFor = btn; btn.setAttribute('aria-expanded', 'true');
    place();
    pop.querySelector('.cmd-pop__x').addEventListener('click', function () { closePop(true); });
    var go = pop.querySelector('.cmd-pop__go');
    if (go) go.addEventListener('click', function () {
      var pid = isWord ? '' : id, from = popFor;
      closePop(false);
      if (inSite) { location.hash = MORE + '/' + (isWord ? id.slice(5).toLowerCase() : 'phrase-' + pid); return; }
      openList(pid, from);
    });
    pop.querySelector('.cmd-pop__x').focus();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cmd-box');
    if (b) { e.preventDefault(); e.stopPropagation(); openPop(b); return; }
    if (pop && !pop.contains(e.target)) closePop(false);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (pop) { closePop(true); e.stopPropagation(); return; }
    if (dlg && !dlg.hidden) { closeList(); e.stopPropagation(); }
  }, true);
  window.addEventListener('resize', function () { place(); });
  var placing = false;
  document.addEventListener('scroll', function (e) {
    if (!pop || pop.contains(e.target) || placing) return;
    placing = true; requestAnimationFrame(function () { placing = false; place(); });
  }, true);

  /* ---------- the panel: every phrase, group by group ---------- */
  var dlg = null, opener = null;
  /* one line a phrase (Daniel: "you cannot vomit this"): the phrase and what to write; pressed, it opens what scores, the
     answer frame and a real question */
  function rowHtml(p) {
    return '<details class="cmd-row" id="cmd-row-' + esc(p.id) + '"><summary><span class="cmd-row__ph">' + esc(p.short) + '</span> ' +
      '<span class="cmd-row__g">→ ' + esc(p.gist) + '</span></summary><div class="cmd-row__in">' +
      (p.show !== p.short ? '<p class="cmd-row__also">Written as: ' + esc(p.show) + '</p>' : '') +
      '<p class="cmd-row__m">' + esc(p.means) + '</p>' + frameHtml(p.frame) + egHtml(p.eg) + '</div></details>';
  }
  function listHtml() {
    var order = D.panel || D.phrases.map(function (p) { return p.id; }), html = '', keys = '';
    (D.groups || []).forEach(function (g) {
      var rows = order.map(function (id) { return byId[id]; }).filter(function (p) { return p && p.group === g.id; });
      if (!rows.length) return;
      keys += '<button type="button" class="cmd-key cmd-tone--' + esc(g.tone) + '" data-cmd-go="cmd-grp-' + esc(g.id) + '">' + esc(g.tab || g.title) + '</button>';
      html += '<section class="cmd-grp cmd-tone--' + esc(g.tone) + '" id="cmd-grp-' + esc(g.id) + '"><h3>' + esc(g.title) +
        (g.sub ? ' <span class="cmd-grp__sub">(' + esc(g.sub) + ')</span>' : '') + '</h3><div class="cmd-grp__rows">' + rows.map(rowHtml).join('') + '</div></section>';
    });
    return '<nav class="cmd-keys" aria-label="Kinds of command phrase">' + keys + '</nav>' + html;
  }
  /* a button at the top goes to its panel (gently, unless the computer asks for less motion) */
  document.addEventListener('click', function (e) {
    var k = e.target.closest && e.target.closest('.cmd-key'); if (!k) return;
    var sec = document.getElementById(k.getAttribute('data-cmd-go')); if (!sec) return;
    e.preventDefault();
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  });
  function openRow(row) {
    if (!row) return;
    var lit = document.querySelectorAll('.cmd-row.is-lit'); for (var i = 0; i < lit.length; i++) lit[i].classList.remove('is-lit');
    row.open = true; row.classList.add('is-lit');
    setTimeout(function () { row.scrollIntoView({ block: 'center' }); }, 0);
  }
  /* a page's own list (Bio English's Command words page, #/commands): the same rows, in the page; open "phrase-<id>" (a boxed
     phrase's card goes to #/commands/phrase-<id>) opens and lights that row. A single word ("describe") is the page's own. */
  window.CMD_LIST = function (el, open) {
    el.innerHTML = listHtml();
    var m = /^phrase-([a-z-]+)$/.exec(String(open || '').toLowerCase());
    if (m) openRow(el.querySelector('#cmd-row-' + m[1]));
  };
  function build() {
    dlg = document.createElement('div');
    dlg.className = 'modal cmd-dlg'; dlg.id = 'cmdDlg'; dlg.hidden = true;
    dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Command phrases');
    var html = '<div class="modal__box"><button class="modal__close" type="button" aria-label="Close">×</button><h2>Command phrases</h2>' +
      '<p class="cmd-lead">The command word is the first word of a question. <b>The words after it can change what scores.</b> ' +
      'Press a line to see how to write it, with a real exam question.</p>';
    html += listHtml();
    if (MORE) html += '<p class="cmd-more"><a href="' + esc(MORE) + '" target="_blank" rel="noopener">' + esc((D.more && D.more.label) || 'More') + ' ↗</a></p>';
    dlg.innerHTML = html + '</div>';
    document.body.appendChild(dlg);
    dlg.querySelector('.modal__close').addEventListener('click', closeList);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeList(); });
  }
  function openList(id, from) {
    if (!dlg) build();
    opener = from || document.activeElement;
    dlg.hidden = false;
    var row = id && dlg.querySelector('#cmd-row-' + id);
    if (row) openRow(row);
    else dlg.querySelector('.modal__box').scrollTop = 0;
    dlg.querySelector('.modal__close').focus();
  }
  function closeList() { if (!dlg || dlg.hidden) return; dlg.hidden = true; if (opener && opener.focus) opener.focus(); opener = null; }
  window.CMD_OPEN = openList;

  /* ---------- the button, just before the Glossary ---------- */
  function addButton() {
    if (SITE.button === false || document.getElementById('btnCmd')) return;
    var gloss = document.getElementById('btnGloss');
    if (!gloss) return;
    var b = document.createElement('button');
    b.className = 'hbtn cmd-btn'; b.id = 'btnCmd'; b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<span class="hbtn__long">Command phrases</span><span class="hbtn__short" aria-hidden="true">Commands</span>';
    b.setAttribute('aria-label', 'Command phrases: what the mark scheme wants');
    b.addEventListener('click', function () { openList('', b); });
    gloss.parentNode.insertBefore(b, gloss);
  }

  /* a laptop of about 1000 to 1400 px (10 Dec 2026: at 1180 px the Plants Lab's name shrank to "P" and Daniel's byline was cut,
     with the button there and not without it): the header is already full in some labs, and the button must never squeeze the
     lab's name or the byline (CLAUDE.md: his name readable on the first screen). fit() measures whenever a size can change:
     the name clipped → the button says "Commands"; still clipped → every header button shows its own short label, the lab's
     own look below 1000 px. It changes only <html>'s classes, never the header, so the header's observer never answers itself. */
  var ROOT = document.documentElement;
  function clipped(hdr) {
    var mark = hdr.querySelector('.hdr__mark');
    return (mark && mark.scrollWidth > mark.clientWidth + 1) || hdr.scrollWidth > hdr.clientWidth + 1;
  }
  function fit() {
    var b = document.getElementById('btnCmd'); if (!b) return;
    var hdr = b.closest('header') || b.parentElement;
    ROOT.classList.remove('cmd-short', 'cmd-tight');
    if (!clipped(hdr)) return;
    ROOT.classList.add('cmd-short');
    if (!clipped(hdr)) return;
    ROOT.classList.add('cmd-tight');
  }
  var fitting = false;
  function fitSoon() { if (fitting) return; fitting = true; requestAnimationFrame(function () { fitting = false; fit(); }); }
  window.CMD_FIT = fit;   /* the check calls it after it changes the page's width */

  function start() {
    addButton();
    var cb = document.getElementById('btnCmd');
    if (cb) {
      fit();
      window.addEventListener('resize', fitSoon);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
      new MutationObserver(fitSoon).observe(cb.closest('header') || cb.parentElement, { childList: true, subtree: true, characterData: true });
    }
    sweep(document);
    if (!PROMPTS) return;
    var queued = false;
    new MutationObserver(function (list) {
      if (queued) return; queued = true;
      requestAnimationFrame(function () { queued = false; sweep(document); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
