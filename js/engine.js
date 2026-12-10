/* ============================================================
   engine.js — every kind of question on the site, drawn and marked.

   One card per question. Every card has the same bones:
     the exam question (as it would be printed, with its [marks]),
     the task (what to do here, in one line),
     the work area, then Check · Try again · Show the model answer,
     and, once checked, the model answer — ONE LINE, ONE MARK — with the reason.

   Two rules carried over from the Biology Labs:
     • "Try again" never throws the student's work away. Only the marking is cleared.
     • Where a whole arrangement is marked as one answer (build, order, sort, trim, mark),
       the card does not say which piece is wrong: working it out is the learning.
       Where each gap is its own answer (choose, gap, fix), each is marked on its own.

   Scoring, kept by app.js from what each card reports:
     first  right at the first check, before the model answer was shown
     done   right at some point, or the model answer was shown
   ============================================================ */
(function (global) {
  'use strict';
  var T = global.AText;

  var KIND = {
    learn: 'Learn', pick: 'Which answer scores?', choose: 'Choose the words', build: 'Build the sentence',
    fix: 'Fix the weak words', trim: 'Cut the words that score nothing', order: 'Put in order',
    gap: 'Write the keyword', sort: 'Sort', mark: 'Be the examiner', exam: 'Exam question', kw: 'Keyword'
  };

  /* ---------- small helpers ---------- */
  function h(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function btn(label, cls) { var b = h('button', 'btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; return b; }
  function shuffle(a, seed) {
    a = a.slice();
    var s = 0; seed = String(seed || Math.random());
    for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    for (var j = a.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  /* a fresh order on every visit, but never the answer's own order when that can be avoided */
  function mixed(n, seed, avoid) {
    var idx = []; for (var i = 0; i < n; i++) idx.push(i);
    for (var tries = 0; tries < 6; tries++) {
      var o = shuffle(idx, seed + ':' + tries + ':' + Date.now());
      if (!avoid || o.join() !== avoid.join() || n < 2) return o;
    }
    return idx.slice().reverse();
  }
  function marksTag(m) { return m ? '<span class="q__marks">[' + m + ']</span>' : ''; }

  /* ---------- a forgiven spelling slip, SHOWN (26 Nov 2026) ----------
     Pupils: "make sure that you highlight that I have made a typo", because a misspelt word marked plain green looked spelt
     right. The answer still counts as right (one slip in a long word is forgiven: text.js says how many), but its box turns
     amber, "Spelling: <the right word>" sits beside it, and the card's line says "check the spelling". */
  function spellClear(inp) {
    inp.classList.remove('is-near');
    var nx = inp.nextSibling && inp.nextSibling.classList && inp.nextSibling.classList.contains('mk') ? inp.nextSibling.nextSibling : inp.nextSibling;   /* past the ✓ ~ ✗ badge (marks.js) */
    var w = inp.parentNode, t = w && w.classList && w.classList.contains('gapw') ? w.querySelector('.spell') : nx;
    if (t && t.classList && t.classList.contains('spell')) t.parentNode.removeChild(t);
  }
  function spellMark(inp, r) {
    spellClear(inp);
    inp.classList.add('is-near');
    var tag = h('span', 'spell', 'Spelling: <b>' + T.esc(r.to) + '</b>'), w = inp.parentNode;
    if (w.classList && w.classList.contains('gapw')) w.appendChild(tag); else w.insertBefore(tag, inp.nextSibling && inp.nextSibling.classList && inp.nextSibling.classList.contains('mk') ? inp.nextSibling.nextSibling : inp.nextSibling);
    return '“' + T.esc(inp.value.trim()) + '” is accepted, but the right spelling is <b>' + T.esc(r.to) + '</b>.';
  }

  /* ---------- letter hints (26 Nov 2026) ----------
     Each press shows one more letter of the answer in the empty box (a space or hyphen comes with the next letter). The
     button says what its next press does and how many letters are shown: pupils read "First letter" on every press and did
     not know that more letters were there. It stops one letter before the end, so a hint never types the whole answer:
     that is "Show the model answer". wide: a button with words (keyword cards); else the small ? of a gap. */
  var LETTER = /[A-Za-z0-9À-ÿµ]/;
  function letterHint(b, inp, word, wide) {
    word = String(word || '');
    var total = word.split('').filter(function (c) { return LETTER.test(c); }).length, max = Math.max(1, total - 1), shown = 0;
    var cnt = wide ? h('span', 'hintn') : null;
    if (cnt) cnt.setAttribute('aria-live', 'polite');
    function prefix(n) { var out = '', c = 0; for (var i = 0; i < word.length && c < n; i++) { out += word.charAt(i); if (LETTER.test(word.charAt(i))) c++; } return out; }
    function paint() {
      var label = shown >= max ? 'No more letters' : shown ? 'Show the next letter' : 'Show the first letter';
      var count = shown ? shown + ' of ' + total + ' letters shown' : '';
      if (wide) { b.textContent = label; cnt.textContent = count; }
      b.setAttribute('aria-label', label + (count ? ' (' + count + ')' : ''));
      b.title = label + (count ? ' (' + count + ')' : '');
      b.disabled = shown >= max;
    }
    b.addEventListener('click', function () { if (shown < max) shown++; inp.placeholder = prefix(shown) + '…'; paint(); inp.focus(); });
    paint();
    return { count: cnt };
  }

  /* ---------- the model answer: one line, one mark ----------
     A "gap" question's text and an "exam" question's frames ARE the model answer, with blanks; what this block lists for
     them is one marking point a line: the mark scheme, and it says so (Daniel, 20 Nov 2026: "you see below model answer.
     And then it actually doesn't show the model answer. It shows the mark scheme. The model answer is what is shown above
     … you should be very clear that this is the mark scheme"), with no word count (a mark scheme is not written to a length). */
  function modelBlock(item) {
    var lines = item.model || [];
    if (!lines.length) return null;
    var scheme = !item.modelTitle && (item.type === 'gap' || item.type === 'exam');
    var box = h('div', 'model' + (scheme ? ' model--scheme' : ''));
    var total = 0, words = 0;
    var head = h('div', 'model__head', '<span class="model__title">' + (item.modelTitle || (scheme ? 'Mark scheme' : 'Model answer')) + '</span>' +
      (scheme ? '<span class="model__sub">One mark for each line. The model answer is your filled-in answer above.</span>' : ''));
    box.appendChild(head);
    var list = h('ol', 'model__lines');
    lines.forEach(function (ln) {
      var text = typeof ln === 'string' ? ln : ln.t;
      var m = typeof ln === 'string' ? 1 : (ln.m == null ? 1 : ln.m);
      total += m; words += T.words(text);
      var li = h('li', 'mline' + (m ? '' : ' mline--nomark'));
      li.innerHTML = '<span class="mline__text">' + T.tags(text) + '</span>' +
        (m ? '<span class="mline__tick" aria-label="' + m + ' mark' + (m > 1 ? 's' : '') + '">✓<b>' + m + '</b></span>' : '<span class="mline__tick mline__tick--none" aria-label="no mark">—</span>');
      list.appendChild(li);
    });
    box.appendChild(list);
    var foot = h('div', 'model__foot', (scheme ? '<span></span>' : '<span>' + words + ' words</span>') + '<span>' + total + ' mark' + (total === 1 ? '' : 's') + '</span>');
    box.appendChild(foot);
    if (item.note) box.appendChild(h('p', 'model__note', T.tags(item.note)));
    var ex = extrasHTML(item); if (ex) box.appendChild(h('div', 'model__extra', ex));
    if (item.src) box.appendChild(h('p', 'model__src', 'Based on ' + T.esc(item.src)));
    return box;
  }

  /* Two things a question may carry beside its model answer.
     older:  the question comes from an older syllabus, and what has changed since. Shown as a
             chip on the card BEFORE it is answered as well, so nobody learns the old rule first.
     deeper: the biology behind the answer the examiner wants. Folded away, because the exam
             answer comes first: "name another part of the small intestine" wants ileum or
             duodenum, and the jejunum — real, but not in this syllabus — belongs in here. */
  /* A keyword the 2026–2029 syllabus (2026–2028, and 2029, which is the same) does not name (Daniel, 28 Sep 2026): meta.past, from the build. It is display only
     and never part of a question, so nothing resets; a card says it after it is answered, never before, so it can
     never hint at the answer. The Keywords page shows the same words (app.js). */
  function pastMeta() { return (global.AL && global.AL.meta && global.AL.meta.past) || null; }
  var pastByTerm = null;
  function pastOfId(id) { var P = pastMeta(); return P && id ? P.id[id] || null : null; }
  /* the keyword of the list a keyword card is about: a meanings question by its id, an authored one by its word.
     An etymology question (kwr.…) is about a word part, not a keyword. */
  function kwIdOfItem(item) {
    if (item.type !== 'kw' || String(item.id || '').indexOf('kwr.') === 0) return null;
    var id = String(item.id || '').indexOf('kwm.') === 0 ? String(item.id).slice(4) : null;
    if (!id && item.key && global.AL && global.AL.meta) {
      if (!pastByTerm) {
        pastByTerm = {};
        var W = (global.AL.meta.words) || {};
        Object.keys(W).forEach(function (u) { W[u].forEach(function (x) { if (x.id) pastByTerm[String(x.t).toLowerCase()] = x.id; }); });
      }
      id = pastByTerm[String(item.key).toLowerCase()];
    }
    return id || null;
  }
  function pastOfItem(item) { return pastMeta() ? pastOfId(kwIdOfItem(item)) : null; }
  /* Etymology (2 Oct 2026): the parts a keyword is built from, and where the word comes from. meta.roots, from the
     build; display only and never part of a question, so nothing resets. A card shows it after it is answered,
     never before; the Keywords page and the #/roots page show the same words (app.js). */
  function rootsMeta() { return (global.AL && global.AL.meta && global.AL.meta.roots) || null; }
  function rootsHTML(id) {
    var R = rootsMeta(), x = R && id ? R.kw[id] : null;
    if (!x) return '';
    function line(pairs) {
      return pairs.map(function (q) { var p = R.parts[q[1]] || {}; return '<span class="wp"><b>' + T.esc(q[0]) + '</b> ' + T.esc(p.sh || p.m || '') + '</span>'; }).join('<span class="wp__plus">+</span>');
    }
    var out = '';
    if (x.p) out += '<span class="wroot__l"><span class="wroot__k">Word parts</span><span class="wroot__v">' + line(x.p) + '</span></span>';
    if (x.pp) out += '<span class="wroot__l"><span class="wroot__k">' + T.esc(x.pn) + '</span><span class="wroot__v">' + line(x.pp) + '</span></span>';
    if (x.o) out += '<span class="wroot__l"><span class="wroot__k">Origin</span><span class="wroot__v">' + T.esc(x.o) + '</span></span>';
    return out ? '<span class="wroot">' + out + '</span>' : '';
  }
  function pastText(p) {
    var P = pastMeta() || { st: {} };
    if (p.old) {
      var s = P.st[p.old] || {};
      return '<b>From an older syllabus.</b> In the 0610 syllabus until ' + T.esc(s.until || '') + (s.tier ? ' (' + T.esc(s.tier) + ')' : '') +
        ': \u201c' + T.esc(s.text || '') + '\u201d. ' +
        T.esc(s.note || ('It is not in the 2026\u20132029 syllabus, but an exam question can still use it, and past papers up to ' + (s.until || '') + ' may ask it directly.'));
    }
    if (p.beyond) return '<b>Beyond the 0610 syllabus.</b> The syllabus does not include this, but it is worth knowing: an exam question can still use it.';
    return '<b>A word the syllabus does not use.</b> The idea is in the syllabus (' + T.esc(p.word || '') + '), in other words. Questions and mark schemes can still use this word.';
  }
  function extrasHTML(item) {
    var out = '';
    if (item.older) out += '<p class="model__old"><b>From an older syllabus.</b> ' + T.tags(item.older) + '</p>';
    var pk = pastOfItem(item);
    if (pk) out += '<p class="model__old' + (pk.old ? '' : ' model__old--plain') + '">' + pastText(pk) + '</p>';
    if (item.deeper) out += '<details class="deep"><summary>The fuller biology</summary>' +
      '<div class="deep__b">' + T.tags(item.deeper) + '</div></details>';
    return out;
  }

  /* ---------- the card and its footer ---------- */
  function shell(item, opts) {
    var card = h('article', 'card card--' + item.type);
    var top = h('div', 'card__top');
    top.appendChild(h('span', 'card__kind', KIND[item.type] || item.type));
    if (item.cmd) top.appendChild(h('span', 'card__cmd', T.esc(item.cmd)));
    /* which kind of describe or explain this is, because the two want different sentences */
    if (item.mode) top.appendChild(h('span', 'card__mode card__mode--' + item.mode, item.mode === 'data' ? 'from data' : 'from theory'));
    if (item.older) top.appendChild(h('span', 'card__old', 'Older syllabus'));
    card.appendChild(top);
    if (item.q) {
      var q = h('div', 'q');
      q.innerHTML = '<p class="q__text">' + T.tags(item.q) + ' ' + marksTag(item.marks) + '</p>';
      if (item.figure) q.appendChild(figure(item.figure));
      card.appendChild(q);
    }
    if (item.task) card.appendChild(h('p', 'task', T.tags(item.task)));
    var body = h('div', 'card__body');
    card.appendChild(body);
    return { card: card, body: body };
  }

  /* A small data figure: a table, or a line graph drawn from numbers (never a drawing of
     an organism — the site shows words and data, not pictures of biology). */
  function figure(f) {
    var wrap = h('figure', 'fig');
    if (f.table) {
      var tb = '<table class="fig__table"><thead><tr>' + f.table.head.map(function (c) { return '<th>' + T.esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
      f.table.rows.forEach(function (r) { tb += '<tr>' + r.map(function (c) { return '<td>' + T.esc(c) + '</td>'; }).join('') + '</tr>'; });
      wrap.innerHTML = tb + '</tbody></table>';
    } else if (f.graph) {
      wrap.innerHTML = graphSvg(f.graph);
    }
    if (f.cap) wrap.appendChild(h('figcaption', 'fig__cap', T.esc(f.cap)));
    return wrap;
  }
  function graphSvg(g) {
    var W = 520, H = 300, L = 62, R = 18, TOP = 16, B = 52;
    var xs = [], ys = [];
    g.series.forEach(function (s) { s.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    var x0 = g.xmin != null ? g.xmin : Math.min.apply(null, xs), x1 = g.xmax != null ? g.xmax : Math.max.apply(null, xs);
    var y0 = g.ymin != null ? g.ymin : 0, y1 = g.ymax != null ? g.ymax : Math.max.apply(null, ys);
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    function Y(v) { return H - B - (v - y0) / (y1 - y0) * (H - TOP - B); }
    var s = '<svg class="fig__graph" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + T.esc(g.alt || 'graph') + '">';
    var xt = g.xticks || [], yt = g.yticks || [];
    yt.forEach(function (v) { s += '<line class="gx" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="tk" x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
    xt.forEach(function (v) { s += '<line class="gy" y1="' + TOP + '" y2="' + (H - B) + '" x1="' + X(v) + '" x2="' + X(v) + '"/><text class="tk" y="' + (H - B + 18) + '" x="' + X(v) + '" text-anchor="middle">' + v + '</text>'; });
    s += '<line class="ax" x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/><line class="ax" x1="' + L + '" x2="' + L + '" y1="' + TOP + '" y2="' + (H - B) + '"/>';
    s += '<text class="lab" x="' + ((L + W - R) / 2) + '" y="' + (H - 10) + '" text-anchor="middle">' + T.esc(g.x) + '</text>';
    s += '<text class="lab" transform="translate(16,' + ((TOP + H - B) / 2) + ') rotate(-90)" text-anchor="middle">' + T.esc(g.y) + '</text>';
    g.series.forEach(function (se, i) {
      var d = se.pts.map(function (p, j) { return (j ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(' ');
      s += '<path class="ln ln--' + i + '" d="' + d + '"/>';
      se.pts.forEach(function (p) { s += '<circle class="gpt ln--' + i + '" cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="3.2"/>'; });
      if (se.name) { var lp = se.pts[se.pts.length - 1]; s += '<text class="sname ln--' + i + '" x="' + (X(lp[0]) - 4) + '" y="' + (Y(lp[1]) - 9) + '" text-anchor="end">' + T.esc(se.name) + '</text>'; }
    });
    return s + '</svg>';
  }

  /* The footer every markable card shares.
       check()  → { ok, parts? } or null when the answer is not complete yet
       clear()  → remove the red/green marking, keep the work
       lock(b)  → stop / allow editing                                              */
  /* Accommodation (Daniel, 8 Oct 2026): a pupil the teacher gave the accommodation (Students tab; the page learns it from
     english.mine and sets window.AL_HELP) sees, after their SECOND wrong check of a card, why what they did is wrong: the
     card's `help` (the explanations of the pieces they got wrong) or, where a card has none of its own, the question's
     why. Never after the first wrong check, and never for anyone else: finding the answer by reading again is the work. */
  function helpOn() { return !!(global.AL_HELP && global.AL_HELP.acc); }
  /* a keyword's meaning as help: the keyword is hidden, and so is every word built on one of its distinctive words (the
     audit, 8 Oct 2026: "vertebral column" gave away vertebrae, "mammary glands" mammal, "metabolic" metabolism). Whole words
     only, never inside another word ("AI" in "chain"), and the common word of a two-word keyword stays ("energy" in
     "kinetic energy": hiding it left "The ___ of movement"; the verification audit). */
  var KW_COMMON = /^(air|DNA|energy|water|cells?|blood|light|plants?|animals?|carbon|dioxide|oxygen|systems?|tissues?|organs?|body|food|heart|roots?|leaf|leaves|acids?|rate|muscles?|growth|proteins?|sugars?|gas|gases|pressure|surface|area|volume|concentration|movement|transport|structure|function|vessels?|membrane|walls?|chain|levels?|reactions?|response|changes?|number|test|cycle|factors?|population|community|species|humans?|diseases?|enzymes?)$/i;
  var KW_STOP = /^(and|the|for|with|from|into|its|per|via|non|off|out|not|one|two|all|of|in|to|by|on|at|as|or|an|is|it|be|up|so|no|if|a)$/i;
  var KW_IRREGULAR = { tooth: 'teeth', foot: 'feet', mouse: 'mice', child: 'children', man: 'men', woman: 'women' };
  function kwMeaning(item) {
    /* a word part's story often says its meaning ("having two seed leaves"), and its near note already explains a wrong choice */
    if (!item.def || String(item.id || '').indexOf('kwr.') === 0) return '';
    var d = T.plain(item.def), L = 'A-Za-zÀ-ÿ', typed = item.input !== 'choose';
    var re = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var hide = function (pattern) { d = d.replace(new RegExp('(^|[^' + L + '])(?:' + pattern + ')(?![' + L + '])', 'gi'), '$1___'); };
    /* a word with its plurals: -s, -es, and the Latin, Greek and old English ones (atria, villi, testes, arteries, teeth) */
    var plurals = function (w) {
      var out = [re(w) + '(?:e?s)?'], low = w.toLowerCase();
      if (KW_IRREGULAR[low]) out.push(KW_IRREGULAR[low]);
      if (/(um|on)$/i.test(w)) out.push(re(w.slice(0, -2)) + 'a');
      if (/us$/i.test(w)) out.push(re(w.slice(0, -2)) + 'i');
      if (/is$/i.test(w)) out.push(re(w.slice(0, -2)) + 'es');
      if (/[^aeiou]y$/i.test(w)) out.push(re(w.slice(0, -1)) + 'ies');
      return out.join('|');
    };
    /* a short word with its other forms: pull → pulling, high → higher, fat → fatty, use → used, using */
    var forms = function (w) {
      var base = w.length >= 4 && /[^s]s$/i.test(w) ? w.slice(0, -1) : w;
      return plurals(w) + '|' + re(base) + '(?:e?s|e?d|ing|e?r|est)' + '|' + re(base + base.slice(-1)) + '(?:ing|ed|er|est|y)' +
             (/e$/i.test(base) ? '|' + re(base.slice(0, -1)) + 'ing' : '');
    };
    /* the answer: the keyword, and on a TYPED card every accepted form, since each is an answer there ("bicuspid valve" for
       "atrioventricular valve"); a chosen answer is marked by its option alone, so its accepted forms stay ("fats and oils"
       in the meaning of "lipid"), except an abbreviation or its full name, the answer in other letters ("µm", "mRNA") */
    var abbr = function (x) { return /[A-Z]{2}|µ/.test(String(x || '')); };
    var answers = [item.key].concat((item.accept || []).filter(function (a) { return typed || abbr(a) || abbr(item.key); }))
                    .map(function (k) { return String(k || '').trim(); }).filter(function (k) { return k.length >= 2; });
    /* 1. each whole, with its plurals */
    answers.forEach(function (k) { hide(plurals(k)); });
    /* 2. an abbreviation spelled out: "Human immunodeficiency virus" for HIV, "follicle-stimulating hormone" for FSH */
    answers.forEach(function (k) {
      if (!/^[A-Z]{3,6}$/.test(k)) return;               /* three letters at least: two ("GM") match ordinary pairs of words */
      var toks = [], m, wre = new RegExp('[' + L + ']+', 'g'), spans = [];
      while ((m = wre.exec(d))) toks.push({ w: m[0], at: m.index });
      for (var i = 0; i + k.length <= toks.length; i++) {
        var run = toks.slice(i, i + k.length), span = d.slice(run[0].at, run[run.length - 1].at + run[run.length - 1].w.length);
        if (run.every(function (t, j) { return t.w.length >= 3 && t.w.charAt(0).toUpperCase() === k.charAt(j); }) && /^[A-Za-zÀ-ÿ\s-]+$/.test(span))
          spans.push([run[0].at, span.length]);
      }
      for (var s = spans.length - 1; s >= 0; s--) d = d.slice(0, spans[s][0]) + '___' + d.slice(spans[s][0] + spans[s][1]);
    });
    /* 3. their own words. A long word goes by its stem, so its other forms go too (denaturation → denatured, phagocytosis →
       phagocyte, clotting → clot); a short word of a longer keyword goes whole, with its other forms ("vein" in "renal vein",
       "pH" in "optimum pH"). The little words stay, and so does the common word of a longer keyword ("energy" in "kinetic
       energy"), unless every word is common ("organ system": then they ARE the answer). On a choose card such a word stays
       when a wrong option has it too ("cell" beside the option "cell membrane"): it points to no one option. */
    var wrongs = typed ? [] : (item.opts || []).filter(function (o) { return T.norm(o) !== T.norm(item.key); });
    var inWrong = function (w) { var r = new RegExp('(^|[^' + L + '])(?:' + plurals(w) + ')(?![' + L + '])', 'i'); return wrongs.some(function (o) { return r.test(String(o)); }); };
    (typed ? answers : [String(item.key).trim()]).forEach(function (k) {   /* on a choose card, the keyword's words only */
      var words = k.split(/[^A-Za-zÀ-ÿ]+/).filter(Boolean), many = words.length > 1;
      var allCommon = words.filter(function (w) { return !KW_STOP.test(w); }).every(function (w) { return KW_COMMON.test(w); });
      words.forEach(function (w) {
        var common = KW_COMMON.test(w);
        if (many && (KW_STOP.test(w) || (common && (!allCommon || inWrong(w))))) return;
        if (w.length >= 5 && !(many && common)) {
          /* the word's base: its ending off (denaturation → denatur, clotting → clot, linkage → link, filtration → filt, the e
             that English puts back in "filter"), or a gentler cut when that leaves too little (mutation → mutat, osmosis → osmo) */
          var b = w.replace(/(?:ications?|ifying|ified|ations?|itions?|ptions?|tions?|sions?|ities|ity|osis|ings?|ated|ed|ances?|ences?|ments?|age)$/i, '')
                   .replace(/([bdgklmnprt])\1$/i, '$1');
          if (b.length >= 5) b = b.replace(/([^aeiour])r$/i, '$1');
          if (b.length < 4) b = w.replace(/(?:ion|sis|ing|ed)$/i, '');
          if (b.length < 4) b = w;
          hide(re(b.slice(0, Math.max(4, Math.min(Math.ceil(w.length * 0.7), b.length)))) + '[' + L + '-]*|' + plurals(w));
        } else if (many && w.length >= 2) hide(forms(w));
      });
    });
    return 'The keyword you need means: ' + T.esc(d);
  }
  function helpBox(html) { return html ? '<div class="helpbox"><p class="helpbox__h">Why</p>' + html + '</div>' : ''; }
  function foot(card, item, ctx, api) {
    var bar = h('div', 'card__foot');
    var bCheck = btn('Check', 'btn--go'), bAgain = btn('Try again', 'btn--quiet'), bShow = btn('Show the model answer', 'btn--quiet'), bNext = btn('Next →', 'btn--go');
    bAgain.hidden = true; bShow.hidden = true; bNext.hidden = true;
    bar.appendChild(bCheck); bar.appendChild(bAgain); bar.appendChild(bShow);
    var verdict = h('p', 'verdict'); verdict.setAttribute('role', 'status'); verdict.setAttribute('aria-live', 'polite');
    var fb = h('div', 'feedback'); fb.hidden = true;
    var modelHost = h('div', 'model-host');
    var after = h('div', 'card__next'); after.appendChild(bNext);
    card.appendChild(bar); card.appendChild(verdict); card.appendChild(fb); card.appendChild(modelHost); card.appendChild(after);
    var shown = false, tries = 0, wrongs = 0, changed = false, lastWrong = null, done = '', keepT = null;
    /* Answers kept (26 Nov 2026; Daniel: "once they have completed a question, they should not have to go back and then when
       they return, have lost all of the information"): the card hands app.js its work, { a: api.snap(), the answer as the
       pupil left it; c: 'ok' checked right, 'shown' answer shown, '' not finished }, after every check and a moment after
       every change, and draws it again from ctx.work when the pupil comes back to the question (only on this computer). */
    function keep() {
      clearTimeout(keepT); keepT = null;
      if (!ctx.onWork || !api.snap) return;
      try { ctx.onWork({ a: api.snap(), c: done }); } catch (e) {}
    }
    function keepSoon() { if (ctx.onWork && api.snap && !keepT) keepT = setTimeout(keep, 400); }
    /* what the pupil does on the card (not its Check, Try again or Show buttons): a wrong check after a change is a new try;
       the same answer checked again is not (the audit, 8 Oct 2026: two presses of Check reached the help) */
    function touched(e) {
      var t = e.target;
      if (!t || !t.closest || t.closest('.card__foot')) return;
      if (e.type === 'click' && !t.closest('button,input,select,label,[role="button"],[tabindex]')) return;
      changed = true; keepSoon();
    }
    card.addEventListener('input', touched, true); card.addEventListener('change', touched, true); card.addEventListener('click', touched, true);

    function reveal() {
      if (modelHost.firstChild) return;
      var m = modelBlock(item);
      if (m) modelHost.appendChild(m);
    }
    function finish() { bNext.hidden = !ctx.onNext; }

    /* replay: a question checked right on an earlier visit, drawn again (its marks, line and model answer), and counted
       nowhere a second time */
    function check(replay) {
      var res = api.check();
      if (replay && !(res && res.ok)) { api.clear(); return; }
      if (!res) { verdict.className = 'verdict verdict--wait'; verdict.textContent = api.incomplete || 'Finish the answer first.'; return; }
      if (!replay) tries++;
      api.lock(true);
      card.classList.remove('is-right', 'is-wrong');
      card.classList.add(res.ok ? 'is-right' : 'is-wrong');
      verdict.className = 'verdict ' + (res.ok ? 'verdict--ok' : 'verdict--no') + (res.ok && res.near ? ' verdict--near' : '');
      verdict.textContent = res.ok ? (res.say || '✓ Correct') : (res.say || '✗ Not yet');
      /* why  = words, escaped and tagged here;  whyHTML = already-built markup (a keyword card,
         a list of lines). Running the second through T.tags printed the markup at the reader. */
      var why = res.ok ? (res.why || item.why || '') : (res.why || '');
      var whyHTML = res.whyHTML || '';
      if (!res.ok && !why && !whyHTML) why = api.wholeAnswer ? 'Your answer is kept as you left it. Change only what you want, then check again.' : 'Look again at the parts marked wrong, then try once more.';
      var sig = api.sig ? api.sig() : null;
      if (res.ok) wrongs = 0;
      else if (!wrongs || (sig != null ? sig !== lastWrong : changed)) wrongs++;   /* the same answer checked again is no new try */
      if (!res.ok) lastWrong = sig;
      changed = false;
      var help = !res.ok && wrongs >= 2 && helpOn() ? (res.help != null ? res.help : (item.why ? T.tags(item.why) : '')) : '';
      fb.hidden = !(why || whyHTML || help);
      fb.className = 'feedback ' + (res.ok ? 'feedback--ok' : 'feedback--no');
      fb.innerHTML = (whyHTML || T.tags(why)) + helpBox(help);
      if (global.AL_KO_PAINT) global.AL_KO_PAINT(fb);
      bCheck.hidden = true;
      if (res.ok) { reveal(); finish(); bAgain.hidden = true; bShow.hidden = true; if (!res.partial) done = 'ok'; }
      else { bAgain.hidden = false; bShow.hidden = shown || !(item.model && item.model.length) && !api.showAnswer; }
      if (replay) return;
      if (ctx.onResult) ctx.onResult({ ok: !!res.ok, first: !!res.ok && tries === 1 && !shown, shown: shown });
      keep();
    }
    bCheck.addEventListener('click', function () { check(false); });
    bAgain.addEventListener('click', function () {
      api.clear(); api.lock(false);
      card.classList.remove('is-right', 'is-wrong');
      verdict.textContent = ''; verdict.className = 'verdict'; fb.hidden = true;
      bAgain.hidden = true; bCheck.hidden = false;
      if (api.focus) api.focus();
    });
    bShow.addEventListener('click', function () {
      shown = true; done = 'shown';
      if (api.showAnswer) api.showAnswer();
      reveal(); finish(); bShow.hidden = true;
      if (ctx.onResult) ctx.onResult({ ok: false, first: false, shown: true });
      keep();
    });
    bNext.addEventListener('click', function () { if (ctx.onNext) ctx.onNext(); });
    /* the pupil's work on this question from an earlier visit, as they left it */
    var W = ctx.work;
    if (W && api.put) {
      try { api.put(W.a); } catch (e) {}
      if (W.c === 'ok') check(true);
      else if (W.c === 'shown') {
        shown = true; done = 'shown';
        if (api.showAnswer) api.showAnswer();
        reveal(); finish(); bCheck.hidden = true; bShow.hidden = true;
        verdict.className = 'verdict verdict--wait'; verdict.textContent = 'The answer is shown.';
      }
    }
    /* a question already answered on an earlier visit moves on freely; answered on another computer (or before answers were
       kept), it says so, so nobody thinks their answer was lost */
    if (ctx.state && (ctx.state.ok || ctx.state.shown)) {
      bNext.hidden = !ctx.onNext;
      if (!(W && W.c)) { verdict.className = 'verdict verdict--wait'; verdict.textContent = 'You have answered this question before, and it counts. Answer it again to practise, or go to the next one.'; }
    }
    return { bar: bar };
  }

  /* ============================================================
     learn — a teaching card: nothing to mark
     ============================================================ */
  function learn(item, ctx) {
    var sh = shell(item);
    var b = sh.body;
    if (item.title) b.appendChild(h('h3', 'learn__title', T.tags(item.title)));
    (item.body || []).forEach(function (p) {
      if (typeof p === 'string') b.appendChild(h('p', 'learn__p', T.tags(p)));
      else if (p.frame) b.appendChild(h('p', 'frame', T.tags(p.frame)));
      else if (p.ex) b.appendChild(h('p', 'learn__ex', T.tags(p.ex)));
      else if (p.bad) {
        var pair = h('div', 'pair');
        pair.appendChild(h('p', 'pair__bad', '<span class="pair__tag">Scores nothing</span>' + T.tags(p.bad)));
        pair.appendChild(h('p', 'pair__good', '<span class="pair__tag">Scores</span>' + T.tags(p.good)));
        if (p.why) pair.appendChild(h('p', 'pair__why', T.tags(p.why)));
        b.appendChild(pair);
      } else if (p.steps) {
        /* a step is a string, or { t, ex }: the example folds away behind "Example", so the list stays short */
        var ol = h('ol', 'steps');
        p.steps.forEach(function (s) {
          if (typeof s === 'string') { ol.appendChild(h('li', '', T.tags(s))); return; }
          ol.appendChild(h('li', '', T.tags(s.t) + (s.ex ? '<details class="exfold"><summary>Example</summary><p class="exfold__p">' + T.tags(s.ex) + '</p></details>' : '')));
        });
        b.appendChild(ol);
      } else if (p.legend) {
        b.appendChild(legend());
      } else if (p.table) {
        var tf = figure({ table: p.table, cap: p.cap }); tf.classList.add('fig--list'); b.appendChild(tf);
      }
    });
    var m = modelBlock(item); if (m) b.appendChild(m);
    else { var lex = extrasHTML(item); if (lex) b.appendChild(h('div', 'model__extra', lex)); }
    var bar = h('div', 'card__foot'), next = btn(item.next || 'Got it →', 'btn--go');
    next.addEventListener('click', function () { if (ctx.onResult) ctx.onResult({ ok: true, first: true, learn: true }); if (ctx.onNext) ctx.onNext(); });
    bar.appendChild(next); sh.card.appendChild(bar);
    return sh.card;
  }
  function legend() {
    var d = h('div', 'legend');
    [['k', 'Keyword', 'the biology word the mark needs'], ['d', 'Direction', 'from … to …, increases, decreases'],
     ['c', 'Compare', 'higher than, more … than'], ['n', 'Data', 'a number with its unit'], ['l', 'Link', 'so, because, which']]
      .forEach(function (x) { d.appendChild(h('span', 'legend__i', '<span class="pt pt--' + x[0] + '">' + x[1] + '</span> ' + T.esc(x[2]))); });
    return d;
  }

  /* ============================================================
     pick — which of these answers scores?  (one choice, a reason for each)
     item.options = [{ t, ok, why }]
     ============================================================ */
  function pick(item, ctx) {
    var sh = shell(item);
    var order = mixed(item.options.length, item.id);
    var chosen = -1, locked = false, buttons = [];
    var list = h('div', 'opts');
    order.forEach(function (i) {
      var o = item.options[i];
      var b = h('button', 'opt', '<span class="opt__t">' + T.esc(T.plain(o.t)) + '</span>');   /* plain: colouring only the right answer would give it away */
      b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        if (locked) return;
        chosen = i;
        buttons.forEach(function (x) { x.el.classList.toggle('is-on', x.i === i); x.el.setAttribute('aria-pressed', x.i === i ? 'true' : 'false'); });
      });
      buttons.push({ el: b, i: i });
      list.appendChild(b);
    });
    sh.body.appendChild(list);
    foot(sh.card, item, ctx, {
      incomplete: 'Choose one answer first.',
      check: function () {
        if (chosen < 0) return null;
        var o = item.options[chosen];
        buttons.forEach(function (x) { if (x.i === chosen) x.el.classList.add(o.ok ? 'is-right' : 'is-wrong'); });
        return { ok: !!o.ok, why: o.why, help: '' };
      },
      clear: function () { buttons.forEach(function (x) { x.el.classList.remove('is-right', 'is-wrong', 'is-on'); x.el.setAttribute('aria-pressed', 'false'); }); chosen = -1; },
      lock: function (b) { locked = b; },
      snap: function () { return chosen; },
      put: function (i) {
        if (typeof i !== 'number' || !item.options[i]) return;
        chosen = i;
        buttons.forEach(function (x) { x.el.classList.toggle('is-on', x.i === i); x.el.setAttribute('aria-pressed', x.i === i ? 'true' : 'false'); });
      }
    });
    return sh.card;
  }

  /* ============================================================
     choose — a sentence with choices in it.
     item.text: "Oxygen [[diffuses|moves~'Moves' names no process|goes]] from …"
     The first choice in [[…]] is right; ~ adds the reason a wrong one scores nothing.
     Each choice is its own answer and is marked on its own.
     ============================================================ */
  function parseChoices(text) {
    var parts = [], re = /\[\[([^\]]+)\]\]/g, last = 0, m;
    while ((m = re.exec(text))) {
      parts.push({ s: text.slice(last, m.index) });
      var opts = m[1].split('|').map(function (x) { var p = x.split('~'); return { t: p[0].trim(), why: (p[1] || '').trim() }; });
      parts.push({ slot: opts });
      last = re.lastIndex;
    }
    parts.push({ s: text.slice(last) });
    return parts;
  }
  function choose(item, ctx) {
    var sh = shell(item);
    var line = h('p', 'sent');
    var slots = [];
    parseChoices(item.text).forEach(function (p, k) {
      if (p.s != null) { line.appendChild(h('span', '', T.tags(p.s))); return; }
      var sel = document.createElement('select');
      sel.className = 'slot';
      sel.setAttribute('aria-label', 'Choice ' + (slots.length + 1));
      sel.appendChild(new Option('choose…', ''));
      mixed(p.slot.length, item.id + ':' + k).forEach(function (i) { sel.appendChild(new Option(p.slot[i].t, String(i))); });
      sel.addEventListener('change', function () { sel.classList.remove('is-right', 'is-wrong'); sel.classList.toggle('is-set', sel.value !== ''); });
      slots.push({ el: sel, opts: p.slot });
      line.appendChild(sel);
    });
    sh.body.appendChild(line);
    foot(sh.card, item, ctx, {
      incomplete: 'Make a choice in every box first.',
      check: function () {
        if (slots.some(function (s) { return s.el.value === ''; })) return null;
        var wrong = 0, whys = [];
        slots.forEach(function (s) {
          var i = +s.el.value, ok = i === 0;
          s.el.classList.add(ok ? 'is-right' : 'is-wrong');
          if (!ok) { wrong++; if (s.opts[i].why) whys.push('<b>' + T.esc(s.opts[i].t) + '</b> — ' + T.esc(s.opts[i].why)); }
        });
        return { ok: !wrong, say: wrong ? '✗ ' + (slots.length - wrong) + ' of ' + slots.length + ' right' : '✓ Every choice scores', whyHTML: whys.join('<br>'), help: '' };
      },
      clear: function () { slots.forEach(function (s) { if (s.el.classList.contains('is-wrong')) s.el.classList.remove('is-wrong'); s.el.classList.remove('is-right'); }); },
      lock: function (b) { slots.forEach(function (s) { s.el.disabled = b; }); },
      snap: function () { return slots.map(function (s) { return s.el.value; }); },
      put: function (a) { (a || []).forEach(function (v, k) { var s = slots[k]; if (!s || v === '' || v == null || !s.opts[+v]) return; s.el.value = String(v); s.el.classList.add('is-set'); }); },
      showAnswer: function () { slots.forEach(function (s) { s.el.value = '0'; s.el.classList.remove('is-wrong'); s.el.classList.add('is-right'); s.el.disabled = true; }); }
    });
    return sh.card;
  }

  /* ============================================================
     build — tap the pieces into the answer line, in order. Some pieces score nothing
     and must be left out. item.chunks (in the right order), item.extra (the waste),
     item.orders (other right orders, as index lists; optional).
     ============================================================ */
  function build(item, ctx) {
    var sh = shell(item);
    var pieces = item.chunks.map(function (t, i) { return { t: t, i: i }; })
      .concat((item.extra || []).map(function (t, j) { return { t: t, i: 100 + j }; }));
    var answer = h('div', 'line'); answer.setAttribute('aria-label', 'Your answer');
    var ph = h('span', 'line__ph', 'Tap the pieces in the order you would write them.');
    answer.appendChild(ph);
    var pool = h('div', 'pool');
    var locked = false, placed = [];
    var tiles = {};
    mixed(pieces.length, item.id).forEach(function (k) {
      var p = pieces[k];
      var b = h('button', 'tile', T.esc(T.plain(p.t))); b.type = 'button';
      b.dataset.i = p.i;
      b.addEventListener('click', function () {
        if (locked) return;
        var at = placed.indexOf(p.i);
        if (at >= 0) { placed.splice(at, 1); pool.appendChild(b); }
        else { placed.push(p.i); answer.appendChild(b); }
        ph.hidden = placed.length > 0;
        answer.classList.remove('is-right', 'is-wrong');
      });
      tiles[p.i] = b;
      pool.appendChild(b);
    });
    sh.body.appendChild(answer);
    sh.body.appendChild(h('p', 'hint', 'Tap a piece again to take it back.'));
    sh.body.appendChild(pool);
    var right = [item.chunks.map(function (_, i) { return i; })].concat(item.orders || []);
    foot(sh.card, item, ctx, {
      wholeAnswer: true,
      incomplete: 'Tap some pieces into the answer line first.',
      check: function () {
        if (!placed.length) return null;
        var got = placed.join(',');
        var ok = right.some(function (o) { return o.join(',') === got; });
        answer.classList.add(ok ? 'is-right' : 'is-wrong');
        var extra = placed.filter(function (i) { return i >= 100; }).length;
        var why = '';
        if (!ok && extra) why = 'Something in your line scores no mark. Every piece you write must earn its place.';
        else if (!ok && placed.length < item.chunks.length) why = 'A piece that carries a mark is still in the pool.';
        else if (!ok) why = 'The right pieces, in an order an examiner would not follow. Read it aloud: what happens first?';
        return { ok: ok, why: why };
      },
      clear: function () { answer.classList.remove('is-right', 'is-wrong'); },
      lock: function (b) { locked = b; },
      snap: function () { return placed.slice(); },
      put: function (a) {
        (a || []).forEach(function (i) { if (tiles[i] && placed.indexOf(i) < 0) { placed.push(i); answer.appendChild(tiles[i]); } });
        ph.hidden = placed.length > 0;
      },
      showAnswer: function () {
        placed.slice().forEach(function (i) { pool.appendChild(tiles[i]); });
        placed = item.chunks.map(function (_, i) { return i; });
        placed.forEach(function (i) { answer.appendChild(tiles[i]); });
        ph.hidden = true; locked = true; answer.classList.add('is-right');
      }
    });
    return sh.card;
  }

  /* ============================================================
     fix — a weak answer with its weak words underlined. Tap one, choose the word that scores.
     item.text: "The {food} {goes} into the blood."   item.flaws: [{ fix, opts:[…], why }] in order.
     Set item.find to make the student FIND the weak words first (no underlines).
     ============================================================ */
  function fix(item, ctx) {
    var sh = shell(item);
    var line = h('p', 'sent sent--fix');
    var flaws = [], n = 0;
    var re = /\{([^{}:]+)\}/g, last = 0, m, text = item.text;
    function words(str) {
      str.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (/^\s+$/.test(w)) { line.appendChild(document.createTextNode(w)); return; }
        var s = h('span', item.find ? 'w w--any' : 'w', T.esc(w));
        if (item.find) { s.tabIndex = 0; s.setAttribute('role', 'button'); s.addEventListener('click', function () { toggleSuspect(s, null); }); }
        line.appendChild(s);
      });
    }
    var found = {};
    function toggleSuspect(el, fl) {
      if (lockedAll || phase !== 'find') return;
      el.classList.toggle('is-suspect');
      if (fl) found[fl.k] = el.classList.contains('is-suspect');
      else el.dataset.miss = el.classList.contains('is-suspect') ? '1' : '';
    }
    while ((m = re.exec(text))) {
      words(text.slice(last, m.index));
      var fl = item.flaws[n];
      var el = h('button', 'flaw' + (item.find ? ' flaw--hidden' : ''), '<span class="flaw__was">' + T.esc(m[1]) + '</span><span class="flaw__now"></span>');
      el.type = 'button';
      var rec = { k: n, el: el, was: m[1], fl: fl, val: null };
      (function (rec) {
        el.addEventListener('click', function () {
          if (lockedAll) return;
          if (item.find && phase === 'find') { toggleSuspect(el, rec); return; }
          openPicker(rec);
        });
      })(rec);
      flaws.push(rec); line.appendChild(el);
      last = re.lastIndex; n++;
    }
    words(text.slice(last));
    sh.body.appendChild(line);
    var picker = h('div', 'picker'); picker.hidden = true;
    sh.body.appendChild(picker);
    var phase = item.find ? 'find' : 'fix', lockedAll = false;
    var tip = h('p', 'hint', item.find ? 'Tap every word that would not score. Then press Check.' : 'Tap an underlined word, then choose the word that scores.');
    if (item.find || !item.task) sh.body.insertBefore(tip, line);

    function openPicker(rec) {
      if (phase !== 'fix') return;
      picker.innerHTML = '';
      picker.hidden = false;
      picker.appendChild(h('p', 'picker__q', 'Replace <b>' + T.esc(rec.was) + '</b> with:'));
      var row = h('div', 'picker__row');
      mixed(rec.fl.opts.length, item.id + ':' + rec.k).forEach(function (i) {
        var o = rec.fl.opts[i];
        var b = btn(T.esc(o), 'chip'); if (rec.val === i) b.classList.add('is-on');
        b.addEventListener('click', function () {
          rec.val = i; rec.el.classList.add('is-set'); rec.el.classList.remove('is-right', 'is-wrong');
          rec.el.querySelector('.flaw__now').textContent = o;
          picker.hidden = true;
        });
        row.appendChild(b);
      });
      picker.appendChild(row);
    }
    var api = {
      incomplete: item.find ? 'Tap the words you would change first.' : 'Choose a replacement for every underlined word first.',
      check: function () {
        if (phase === 'find') {
          var any = flaws.some(function (r) { return found[r.k]; }) || line.querySelector('[data-miss="1"]');
          if (!any) return null;
          var missed = flaws.filter(function (r) { return !found[r.k]; }).length;
          var false_ = line.querySelectorAll('[data-miss="1"]').length;
          var ok = !missed && !false_;
          if (ok) {
            /* found them all: now they become fixable */
            phase = 'fix';
            flaws.forEach(function (r) { r.el.classList.remove('flaw--hidden', 'is-suspect'); });
            tip.textContent = 'You found them. Now tap each one and choose the word that scores.';
            return { ok: true, partial: true, say: '✓ You found every weak word', why: 'Now replace each one.' };
          }
          return { ok: false, say: '✗ Not yet', why: missed && false_ ? 'Some weak words are still unmarked, and something you marked is fine as it is.' : missed ? 'There are still weak words you have not marked.' : 'You marked a word that is fine as it is.',
                   help: flaws.filter(function (r) { return !found[r.k] && r.fl.why; }).map(function (r) { return '<b>' + T.esc(r.was) + '</b>: ' + T.esc(r.fl.why); }).join('<br>') };
        }
        if (flaws.some(function (r) { return r.val == null; })) return null;
        var wrong = 0, whys = [], helps = [];
        flaws.forEach(function (r) {
          var ok = r.fl.opts[r.val] === r.fl.fix;
          r.el.classList.add(ok ? 'is-right' : 'is-wrong');
          if (!ok) { wrong++; if (r.fl.why) helps.push('<b>' + T.esc(r.was) + '</b>: ' + T.esc(r.fl.why)); }
          if (r.fl.why) whys.push('<b>' + T.esc(r.was) + '</b> → <b>' + T.esc(r.fl.fix) + '</b>: ' + T.esc(r.fl.why));
        });
        return { ok: !wrong, say: wrong ? '✗ ' + (flaws.length - wrong) + ' of ' + flaws.length + ' right' : '✓ Every word now scores', whyHTML: wrong ? '' : whys.join('<br>'), help: helps.join('<br>') };
      },
      sig: function () { return phase + ':' + flaws.map(function (r) { return (found[r.k] ? 'f' : '') + (r.val == null ? '' : r.val); }).join(',') + ':' + line.querySelectorAll('[data-miss="1"]').length; },
      clear: function () { flaws.forEach(function (r) { if (r.el.classList.contains('is-wrong')) { r.el.classList.remove('is-wrong'); } r.el.classList.remove('is-right'); }); },
      lock: function (b) { lockedAll = b; },
      /* the find step's marks (found flaws, and other words marked by mistake, by their place), then the replacements */
      snap: function () {
        var ws = Array.prototype.slice.call(line.querySelectorAll('.w'));
        return { p: phase, f: flaws.filter(function (r) { return found[r.k]; }).map(function (r) { return r.k; }),
                 m: ws.map(function (w, i) { return w.dataset.miss === '1' ? i : -1; }).filter(function (i) { return i >= 0; }),
                 v: flaws.map(function (r) { return r.val; }) };
      },
      put: function (a) {
        if (!a) return;
        if (item.find && a.p === 'fix') {
          phase = 'fix';
          flaws.forEach(function (r) { r.el.classList.remove('flaw--hidden', 'is-suspect'); });
          tip.textContent = 'You found them. Now tap each one and choose the word that scores.';
        } else if (item.find) {
          (a.f || []).forEach(function (k) { var r = flaws[k]; if (r) { found[k] = true; r.el.classList.add('is-suspect'); } });
          var ws = line.querySelectorAll('.w');
          (a.m || []).forEach(function (i) { var w = ws[i]; if (w) { w.classList.add('is-suspect'); w.dataset.miss = '1'; } });
        }
        if (phase === 'fix') (a.v || []).forEach(function (v, k) {
          var r = flaws[k]; if (!r || v == null || r.fl.opts[v] == null) return;
          r.val = v; r.el.classList.add('is-set'); r.el.querySelector('.flaw__now').textContent = r.fl.opts[v];
        });
      },
      showAnswer: function () {
        phase = 'fix';
        flaws.forEach(function (r) { r.el.classList.remove('flaw--hidden', 'is-suspect', 'is-wrong'); r.el.classList.add('is-set', 'is-right'); r.el.querySelector('.flaw__now').textContent = r.fl.fix; });
        lockedAll = true;
      }
    };
    /* the find step passes straight into the fix step without a Try again */
    var f = foot(sh.card, item, ctx, api);
    sh.card.addEventListener('click', function (e) {
      if (phase === 'fix' && item.find && sh.card.classList.contains('is-right') && !flaws.every(function (r) { return r.val != null; })) {
        sh.card.classList.remove('is-right');
        var bar = f.bar; bar.querySelectorAll('button').forEach(function (b) { b.hidden = true; });
        bar.querySelector('.btn--go').hidden = false;
        lockedAll = false;
        sh.card.querySelector('.verdict').textContent = '';
        sh.card.querySelector('.feedback').hidden = true;
      }
    }, true);
    return sh.card;
  }

  /* ============================================================
     trim — strike out every piece that scores no mark. Keep every piece that does.
     item.chunks: [{ t, x:true (waste), why }]
     ============================================================ */
  function trim(item, ctx) {
    var sh = shell(item);
    var line = h('p', 'sent sent--trim');
    var els = [], locked = false;
    var counter = h('p', 'counter');
    function count() {
      var w = 0; els.forEach(function (e) { if (!e.el.classList.contains('is-cut')) w += T.words(e.c.t); });
      var all = 0; item.chunks.forEach(function (c) { all += T.words(c.t); });
      counter.innerHTML = '<b>' + w + '</b> of ' + all + ' words left';
    }
    item.chunks.forEach(function (c, i) {
      var b = h('button', 'cut', T.esc(T.plain(c.t))); b.type = 'button';
      b.addEventListener('click', function () { if (locked) return; b.classList.toggle('is-cut'); line.classList.remove('is-right', 'is-wrong'); count(); });
      els.push({ el: b, c: c });
      line.appendChild(b); line.appendChild(document.createTextNode(' '));
    });
    sh.body.appendChild(h('p', 'hint', 'Tap a piece to strike it out. Tap again to bring it back.'));
    sh.body.appendChild(line);
    sh.body.appendChild(counter); count();
    foot(sh.card, item, ctx, {
      wholeAnswer: true,
      incomplete: 'Strike out at least one piece first.',
      check: function () {
        if (!els.some(function (e) { return e.el.classList.contains('is-cut'); })) return null;
        var lostMark = els.some(function (e) { return !e.c.x && e.el.classList.contains('is-cut'); });
        var keptWaste = els.some(function (e) { return e.c.x && !e.el.classList.contains('is-cut'); });
        var ok = !lostMark && !keptWaste;
        line.classList.add(ok ? 'is-right' : 'is-wrong');
        var why = ok ? els.filter(function (e) { return e.c.x && e.c.why; }).map(function (e) { return '<s>' + T.esc(T.plain(e.c.t)) + '</s> — ' + T.esc(e.c.why); }).join('<br>') :
          lostMark && keptWaste ? 'You struck out a piece that earns a mark, and kept a piece that does not.' :
          lostMark ? 'You struck out a piece that earns a mark. Bring it back.' : 'Something that scores nothing is still there.';
        var help = els.filter(function (e) { return e.c.x && e.c.why && !e.el.classList.contains('is-cut'); }).map(function (e) { return '<s>' + T.esc(T.plain(e.c.t)) + '</s> — ' + T.esc(e.c.why); })
          .concat(els.filter(function (e) { return !e.c.x && e.el.classList.contains('is-cut'); }).map(function (e) { return '“' + T.esc(T.plain(e.c.t)) + '” earns a mark: keep it.'; })).join('<br>');
        return ok ? { ok: ok, whyHTML: why } : { ok: ok, why: why, help: help || null };
      },
      sig: function () { return els.map(function (e) { return e.el.classList.contains('is-cut') ? 1 : 0; }).join(''); },
      clear: function () { line.classList.remove('is-right', 'is-wrong'); },
      lock: function (b) { locked = b; },
      snap: function () { return els.map(function (e) { return e.el.classList.contains('is-cut') ? 1 : 0; }); },
      put: function (a) { if (!Array.isArray(a)) return; els.forEach(function (e, i) { e.el.classList.toggle('is-cut', !!a[i]); }); count(); },
      showAnswer: function () { els.forEach(function (e) { e.el.classList.toggle('is-cut', !!e.c.x); }); count(); locked = true; line.classList.add('is-right'); }
    });
    return sh.card;
  }

  /* The numbers of an order list are PLACES (1 = first) and never move: only the cards beside them move.
     Until 21 Oct 2026 the number sat inside the card and the list was redrawn at once, so after a press it still
     read 1, 2, 3 … and a pupil thought nothing had moved (only the words had changed). Now each card slides from
     where it was, and the card pressed is outlined for a moment. */
  var still = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)');
  function tops(list) {
    var t = {};
    Array.prototype.forEach.call(list.querySelectorAll('.orow__c'), function (c) { t[c.dataset.i] = c.getBoundingClientRect().top; });
    return t;
  }
  function slid(list, was, moved) {
    Array.prototype.forEach.call(list.querySelectorAll('.orow__c'), function (c) {
      var dy = was[c.dataset.i] != null ? was[c.dataset.i] - c.getBoundingClientRect().top : 0;
      if (dy && c.animate && !(still && still.matches)) c.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      if (c.dataset.i === String(moved)) { c.classList.add('is-moved'); setTimeout(function () { c.classList.remove('is-moved'); }, 900); }
    });
  }
  /* a kept order is used only when it is still an order of these same pieces */
  function samePieces(a, n) {
    if (!Array.isArray(a) || a.length !== n) return false;
    var s = a.slice().sort(function (x, y) { return x - y; });
    for (var i = 0; i < n; i++) if (s[i] !== i) return false;
    return true;
  }
  /* one place in an order list: the number (CSS), then the card that moves */
  function orow(text, i, up, dn) {
    var li = h('li', 'orow'), c = h('div', 'orow__c');
    c.dataset.i = String(i);
    c.appendChild(h('span', 'orow__t', T.esc(T.plain(text))));
    var ctl = h('span', 'orow__ctl'); ctl.appendChild(up); ctl.appendChild(dn);
    c.appendChild(ctl); li.appendChild(c);
    return li;
  }

  /* ============================================================
     order — put the steps in the order an examiner reads them. ↑ ↓ buttons (keyboard too).
     item.steps in the right order; item.orders, other right orders as lists of step indexes (optional, as on build:
     7 Oct 2026, Daniel: "when a different order is possible, but still correct, that is still accepted").
     ============================================================ */
  function order(item, ctx) {
    var sh = shell(item);
    var list = h('ol', 'olist');
    var right = item.steps.map(function (_, i) { return i; });
    var rights = [right].concat(item.orders || []);
    function isRight(o) { var s = o.join(); return rights.some(function (r) { return r.join() === s; }); }
    var cur = mixed(item.steps.length, item.id, right);
    for (var tries = 0; tries < 6 && isRight(cur); tries++) cur = mixed(item.steps.length, item.id + ':' + tries, right);   /* never start on a right order */
    var locked = false;
    function draw(moved) {
      var was = tops(list);
      list.innerHTML = '';
      cur.forEach(function (i, pos) {
        var up = btn('↑', 'mv'), dn = btn('↓', 'mv');
        up.setAttribute('aria-label', 'Move up'); dn.setAttribute('aria-label', 'Move down');
        up.disabled = pos === 0 || locked; dn.disabled = pos === cur.length - 1 || locked;
        up.addEventListener('click', function () { if (pos > 0) { var t = cur[pos - 1]; cur[pos - 1] = cur[pos]; cur[pos] = t; list.classList.remove('is-right', 'is-wrong'); draw(i); list.children[pos - 1].querySelector('.mv').focus(); } });
        dn.addEventListener('click', function () { if (pos < cur.length - 1) { var t = cur[pos + 1]; cur[pos + 1] = cur[pos]; cur[pos] = t; list.classList.remove('is-right', 'is-wrong'); draw(i); list.children[pos + 1].querySelectorAll('.mv')[1].focus(); } });
        list.appendChild(orow(item.steps[i], i, up, dn));
      });
      slid(list, was, moved);
    }
    draw();
    sh.body.appendChild(list);
    foot(sh.card, item, ctx, {
      wholeAnswer: true,
      check: function () { var ok = isRight(cur); list.classList.add(ok ? 'is-right' : 'is-wrong'); return { ok: ok }; },
      clear: function () { list.classList.remove('is-right', 'is-wrong'); },
      lock: function (b) { locked = b; draw(); },
      snap: function () { return cur.slice(); },
      put: function (a) { if (samePieces(a, item.steps.length)) { cur = a.slice(); draw(); } },
      showAnswer: function () { cur = right.slice(); locked = true; draw(); list.classList.add('is-right'); }
    });
    return sh.card;
  }

  /* ============================================================
     gap — type the keyword into the sentence. Each gap is its own answer.
     item.text: "Water moves by {{osmosis}} through a {{partially permeable|selectively permeable}} membrane."
     item.anyOrder (optional): groups of gap indexes, from 0, whose words are a list and may come in any order.
     ============================================================ */
  function parseGaps(text) {
    var parts = [], re = /\{\{([^}]+)\}\}/g, last = 0, m;
    while ((m = re.exec(text))) { parts.push({ s: text.slice(last, m.index) }); parts.push({ acc: m[1].split('|').map(function (x) { return x.trim(); }) }); last = re.lastIndex; }
    parts.push({ s: text.slice(last) });
    return parts;
  }
  /* every order of a few items (a list group of 2–4 gaps) */
  function perms(a) {
    if (a.length < 2) return [a.slice()];
    var out = [];
    a.forEach(function (x, i) { perms(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (p) { out.push([x].concat(p)); }); });
    return out;
  }
  function gap(item, ctx) {
    var sh = shell(item);
    var line = h('p', 'sent sent--gap');
    var gaps = [];
    parseGaps(item.text).forEach(function (p) {
      if (p.s != null) { line.appendChild(h('span', '', T.tags(p.s))); return; }
      var wrap = h('span', 'gapw');
      var inp = document.createElement('input');
      inp.type = 'text'; inp.className = 'gap'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('autocapitalize', 'off');
      inp.setAttribute('aria-label', 'Gap ' + (gaps.length + 1));
      inp.size = Math.max(6, Math.min(26, p.acc[0].length + 2));
      var hb = btn('?', 'hintbtn');
      var g = { el: inp, acc: p.acc };
      letterHint(hb, inp, p.acc[0], false);
      inp.addEventListener('input', function () { inp.classList.remove('is-right', 'is-wrong'); spellClear(inp); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var c = sh.card.querySelector('.card__foot .btn--go:not([hidden])'); if (c) c.click(); } });
      wrap.appendChild(inp); wrap.appendChild(hb);
      gaps.push(g); line.appendChild(wrap);
    });
    sh.body.appendChild(line);
    foot(sh.card, item, ctx, {
      incomplete: 'Fill every gap first.',
      focus: function () { var w = gaps.filter(function (g) { return g.el.classList.contains('is-wrong'); })[0] || gaps[0]; if (w) w.el.focus(); },
      check: function () {
        if (gaps.some(function (g) { return !g.el.value.trim(); })) return null;
        var wrong = 0, near = [], accOf = gaps.map(function (g) { return g.acc; }), twice = {};
        /* Gaps listed together in item.anyOrder are the items of a list, and may be typed in any order (7 Oct 2026,
           Daniel: "when a different order is possible, but still correct, that is still accepted"): each group's words
           are matched to its gaps' accepted words the way that marks the most of them right. */
        (item.anyOrder || []).forEach(function (grp) {
          var best = grp, most = -1;
          perms(grp).forEach(function (pm) {
            var n = 0; grp.forEach(function (gi, k) { if (T.match(gaps[gi].el.value, gaps[pm[k]].acc).ok) n++; });
            if (n > most) { most = n; best = pm; }
          });
          grp.forEach(function (gi, k) { accOf[gi] = gaps[best[k]].acc; });
          /* a list names each thing once: the same word twice in one group scores once ("survive and survive") */
          var seen = {};
          grp.forEach(function (gi) { var w = T.norm(gaps[gi].el.value); if (seen[w]) twice[gi] = true; seen[w] = true; });
        });
        var slips = 0;
        gaps.forEach(function (g, i) {
          var acc = accOf[i], r = twice[i] ? { ok: false } : T.match(g.el.value, acc);
          g.el.classList.add(r.ok ? 'is-right' : 'is-wrong');
          if (!r.ok) { wrong++; spellClear(g.el); }
          else if (r.near) { slips++; near.push(spellMark(g.el, r)); }
          else { spellClear(g.el); var cn = T.caseNote(g.el.value, acc); if (cn) near.push(cn); }
        });
        /* a slip is said even when another gap is wrong: the amber box would otherwise go unexplained */
        return { ok: !wrong, near: slips > 0,
                 say: wrong ? '✗ ' + (gaps.length - wrong) + ' of ' + gaps.length + ' right' : slips ? '✓ Correct, but check the spelling' : '✓ Correct',
                 whyHTML: wrong ? (near.length ? 'Look again at the parts marked wrong, then try once more.<br>' + near.join('<br>') : '')
                                : near.join('<br>') + (near.length && item.why ? '<br>' : '') + (item.why ? T.tags(item.why) : '') };
      },
      clear: function () { gaps.forEach(function (g) { g.el.classList.remove('is-right'); }); },
      lock: function (b) { gaps.forEach(function (g) { g.el.readOnly = b; }); },
      snap: function () { return gaps.map(function (g) { return g.el.value; }); },
      put: function (a) { (a || []).forEach(function (v, i) { if (gaps[i] && typeof v === 'string') gaps[i].el.value = v; }); },
      showAnswer: function () { gaps.forEach(function (g) { g.el.value = g.acc[0]; g.el.classList.remove('is-wrong'); g.el.classList.add('is-right'); g.el.readOnly = true; }); }
    });
    return sh.card;
  }

  /* ============================================================
     sort — put each piece in its group. Marked as one whole answer.
     item.bins: ["…", "…"], item.items: [{ t, b }]
     ============================================================ */
  function sort(item, ctx) {
    var sh = shell(item);
    var rows = h('div', 'srows'), locked = false, picks = [];
    mixed(item.items.length, item.id).forEach(function (i) {
      var it = item.items[i];
      var row = h('div', 'srow');
      row.appendChild(h('p', 'srow__t', T.esc(T.plain(it.t))));
      var seg = h('div', 'seg'); seg.setAttribute('role', 'group');
      var rec = { i: i, v: -1, btns: [] };
      item.bins.forEach(function (b, k) {
        var x = btn(T.esc(b), 'seg__b'); x.setAttribute('aria-pressed', 'false');
        x.addEventListener('click', function () {
          if (locked) return;
          rec.v = k; rec.btns.forEach(function (y, j) { y.classList.toggle('is-on', j === k); y.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
          rows.classList.remove('is-right', 'is-wrong');
        });
        rec.btns.push(x); seg.appendChild(x);
      });
      row.appendChild(seg); rows.appendChild(row); picks.push(rec);
    });
    sh.body.appendChild(rows);
    foot(sh.card, item, ctx, {
      wholeAnswer: true,
      incomplete: 'Put every piece in a group first.',
      check: function () {
        if (picks.some(function (p) { return p.v < 0; })) return null;
        var ok = picks.every(function (p) { return p.v === item.items[p.i].b; });
        rows.classList.add(ok ? 'is-right' : 'is-wrong');
        return { ok: ok };
      },
      clear: function () { rows.classList.remove('is-right', 'is-wrong'); },
      lock: function (b) { locked = b; },
      snap: function () { return picks.map(function (p) { return [p.i, p.v]; }); },
      put: function (a) {
        (a || []).forEach(function (x) {
          var p = picks.filter(function (q) { return Array.isArray(x) && q.i === x[0]; })[0];
          if (!p || !(x[1] >= 0) || item.bins[x[1]] == null) return;
          p.v = x[1]; p.btns.forEach(function (y, j) { y.classList.toggle('is-on', j === x[1]); y.setAttribute('aria-pressed', j === x[1] ? 'true' : 'false'); });
        });
      },
      showAnswer: function () { picks.forEach(function (p) { var k = item.items[p.i].b; p.v = k; p.btns.forEach(function (y, j) { y.classList.toggle('is-on', j === k); }); }); locked = true; rows.classList.add('is-right'); }
    });
    return sh.card;
  }

  /* ============================================================
     mark — be the examiner. A student's answer and the mark scheme: tick the points it earns.
     item.answer (the student's words), item.scheme: [{ t, got:true|false, why }]
     ============================================================ */
  function mark(item, ctx) {
    var sh = shell(item);
    sh.body.appendChild(h('div', 'script', '<span class="script__tag">A student wrote</span><p>' + T.esc(item.answer) + '</p>'));
    sh.body.appendChild(h('p', 'hint', 'Tick each point of the mark scheme this answer earns. Leave the others.'));
    var list = h('ul', 'scheme'), boxes = [], locked = false;
    item.scheme.forEach(function (p, i) {
      var li = h('li', 'scheme__p');
      var id = 'mk_' + String(item.id).replace(/\W/g, '_') + '_' + i;
      li.innerHTML = '<input type="checkbox" id="' + id + '"><label for="' + id + '">' + T.tags(p.t) + '</label>';
      var cb = li.querySelector('input');
      cb.addEventListener('change', function () { list.classList.remove('is-right', 'is-wrong'); });
      boxes.push({ cb: cb, p: p, li: li });
      list.appendChild(li);
    });
    sh.body.appendChild(list);
    var total = h('p', 'counter');
    function sum() { var n = boxes.filter(function (b) { return b.cb.checked; }).length; total.innerHTML = 'You award <b>' + n + '</b> mark' + (n === 1 ? '' : 's'); }
    boxes.forEach(function (b) { b.cb.addEventListener('change', sum); }); sum();
    sh.body.appendChild(total);
    foot(sh.card, item, ctx, {
      wholeAnswer: true,
      check: function () {
        var ok = boxes.every(function (b) { return b.cb.checked === !!b.p.got; });
        list.classList.add(ok ? 'is-right' : 'is-wrong');
        var got = boxes.filter(function (b) { return b.p.got; }).length;
        var why = ok ? boxes.map(function (b) { return (b.p.got ? '✓ ' : '✗ ') + T.esc(T.plain(b.p.t)) + (b.p.why ? ' — ' + T.esc(b.p.why) : ''); }).join('<br>') :
          'An examiner would give a different total. Read each point again: is the idea really in the student’s words?';
        var help = boxes.filter(function (b) { return b.cb.checked !== !!b.p.got && b.p.why; }).map(function (b) { return T.esc(T.plain(b.p.t)) + ' — ' + T.esc(b.p.why); }).join('<br>');
        return ok ? { ok: ok, say: '✓ Right: ' + got + ' mark' + (got === 1 ? '' : 's'), whyHTML: why }
                  : { ok: ok, say: '✗ Not the examiner’s mark', why: why, help: help || null };
      },
      clear: function () { list.classList.remove('is-right', 'is-wrong'); },
      lock: function (b) { locked = b; boxes.forEach(function (x) { x.cb.disabled = b; }); },
      sig: function () { return boxes.map(function (b) { return b.cb.checked ? 1 : 0; }).join(''); },
      snap: function () { return boxes.map(function (b) { return b.cb.checked ? 1 : 0; }); },
      put: function (a) { if (!Array.isArray(a)) return; boxes.forEach(function (b, i) { b.cb.checked = !!a[i]; }); sum(); },
      showAnswer: function () { boxes.forEach(function (b) { b.cb.checked = !!b.p.got; b.cb.disabled = true; }); sum(); list.classList.add('is-right'); }
    });
    return sh.card;
  }

  /* ============================================================
     kw — one keyword question: a definition, a situation, or an exam sentence with a gap.
     item.prompt, item.key (the keyword), item.accept, item.opts (for choose), item.input
     ============================================================ */
  function kw(item, ctx) {
    if (!item.task) item = Object.assign({}, item, { task: item.input === 'choose' ? 'Which keyword is this?' : 'Write the keyword.' });
    var sh = shell(item);
    var p = h('p', 'kw__prompt', T.tags(item.prompt));
    sh.body.appendChild(p);
    var api;
    /* the keyword card also appears when the answer is shown */
    function showKeyCard() {
      var fb = sh.card.querySelector('.feedback'); if (!fb) return;
      fb.hidden = false; fb.className = 'feedback feedback--ok'; fb.innerHTML = keyCard(item);
      if (global.AL_KO_PAINT) global.AL_KO_PAINT(fb);
    }
    if (item.input === 'choose') {
      var chosen = -1, locked = false, bs = [];
      var row = h('div', 'kw__opts');
      mixed(item.opts.length, item.id).forEach(function (i) {
        var b = btn(T.esc(item.opts[i]), 'kwopt'); b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () { if (locked) return; chosen = i; bs.forEach(function (x) { x.b.classList.toggle('is-on', x.i === i); x.b.setAttribute('aria-pressed', x.i === i ? 'true' : 'false'); }); });
        bs.push({ b: b, i: i }); row.appendChild(b);
      });
      sh.body.appendChild(row);
      api = {
        incomplete: 'Choose one keyword first.',
        check: function () {
          if (chosen < 0) return null;
          var ok = T.norm(item.opts[chosen]) === T.norm(item.key);
          bs.forEach(function (x) { if (x.i === chosen) x.b.classList.add(ok ? 'is-right' : 'is-wrong'); });
          return ok ? { ok: ok, whyHTML: keyCard(item) }
                    : { ok: ok, why: (item.near && item.near[item.opts[chosen]]) || '', help: kwMeaning(item) };
        },
        sig: function () { return 'c' + chosen; },
        clear: function () { bs.forEach(function (x) { x.b.classList.remove('is-right', 'is-wrong', 'is-on'); }); chosen = -1; },
        lock: function (b) { locked = b; },
        snap: function () { return chosen; },
        put: function (i) {
          if (typeof i !== 'number' || item.opts[i] == null) return;
          chosen = i; bs.forEach(function (x) { x.b.classList.toggle('is-on', x.i === i); x.b.setAttribute('aria-pressed', x.i === i ? 'true' : 'false'); });
        },
        showAnswer: function () { bs.forEach(function (x) { x.b.classList.remove('is-wrong', 'is-on'); if (T.norm(item.opts[x.i]) === T.norm(item.key)) x.b.classList.add('is-right'); }); locked = true; showKeyCard(); }
      };
    } else {
      var wrap = h('div', 'kw__type');
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'gap gap--wide'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('aria-label', 'The keyword');
      inp.placeholder = 'type the keyword';
      var hb = btn('', 'btn--quiet hintbtn--wide'), lh = letterHint(hb, inp, item.key, true);
      inp.addEventListener('input', function () { inp.classList.remove('is-right', 'is-wrong'); spellClear(inp); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var c = sh.card.querySelector('.card__foot .btn--go:not([hidden])'); if (c) c.click(); } });
      wrap.appendChild(inp); wrap.appendChild(hb); wrap.appendChild(lh.count);
      sh.body.appendChild(wrap);
      api = {
        incomplete: 'Type the keyword first.',
        focus: function () { inp.focus(); },
        check: function () {
          if (!inp.value.trim()) return null;
          var r = T.match(inp.value, [item.key].concat(item.accept || []));
          inp.classList.add(r.ok ? 'is-right' : 'is-wrong');
          var slip = r.ok && r.near ? spellMark(inp, r) : '';
          if (!slip) spellClear(inp);
          /* right, but written with the wrong capitals: say how it is written, never refuse it */
          var cap = r.ok && !r.near ? T.caseNote(inp.value, [item.key].concat(item.accept || [])) : '';
          return { ok: r.ok, near: !!slip, say: slip ? '✓ Correct, but check the spelling' : '', whyHTML: r.ok
            ? (slip ? slip + '<br>' : '') + (cap ? cap + '<br>' : '') + keyCard(item)
            : '', help: kwMeaning(item) };
        },
        sig: function () { return 't' + T.norm(inp.value); },
        clear: function () {},
        lock: function (b) { inp.readOnly = b; },
        snap: function () { return inp.value; },
        put: function (v) { if (typeof v === 'string') inp.value = v; },
        showAnswer: function () { inp.value = item.key; spellClear(inp); inp.classList.remove('is-wrong'); inp.classList.add('is-right'); inp.readOnly = true; showKeyCard(); }
      };
    }
    foot(sh.card, item, ctx, api);
    return sh.card;
  }
  function keyCard(item) {
    return '<span class="kcard"><b class="kcard__t">' + T.esc(item.full || item.key) + '</b>' + (item.def ? '<span class="kcard__d">' + T.esc(item.def) + '</span>' : '') +
      (item.ko && (global.AL_CONFIG || {}).koreanGloss !== false ? '<span class="kcard__ko" lang="ko">' + T.esc(item.ko) + '</span>' : '') +
      (kwIdOfItem(item) ? '<span class="kcard__kodef kogloss" lang="ko" data-kid="' + T.esc(kwIdOfItem(item)) + '" hidden></span>' : '') +
      (item.rsrc ? '<span class="kcard__src">Checked in: ' + T.esc(item.rsrc) + '</span>' : '') + '</span>' +
      rootsHTML(kwIdOfItem(item)) + extrasHTML(item);
  }

  /* ============================================================
     exam — a real exam question, answered the way the site teaches:
       1  think: which ideas earn marks? (tick them — some score nothing)
       2  order: in what order would you write them?
       3  write: complete each sentence (the keywords are typed)
     then the finished answer, one line, one mark, against the model.
     item.ideas: [{ t, ok:true|false, why }], item.frames: ["… {{keyword}} …"] (in the right order)
     ============================================================ */
  function exam(item, ctx) {
    var sh = shell(item);
    var stepBox = h('div', 'esteps');
    var steps = ['Think', 'Order', 'Write'];
    var pills = steps.map(function (s, i) { var p = h('span', 'estep', '<b>' + (i + 1) + '</b> ' + s); stepBox.appendChild(p); return p; });
    sh.body.appendChild(stepBox);
    var stage = h('div', 'estage'); sh.body.appendChild(stage);
    var marksNeeded = item.marks || item.frames.length;
    var state = { step: 0, firstAll: true, tries: 0, wrongAt: [0, 0, 0], changed: false };
    /* Kept as the pupil goes (26 Nov 2026; pupils lost their first two steps when they went back to another question and
       came back to this one): the step they are on, its answer, and how far they got, handed to app.js after every check
       and a moment after every change; drawn again from ctx.work.x when they return. */
    var isDone = false, keepT = null;
    function keep() {
      clearTimeout(keepT); keepT = null;
      if (!ctx.onWork) return;
      try { ctx.onWork({ x: { st: state.step, m: mode, fa: state.firstAll, sh: !!state.shown, w: state.wrongAt.slice(), t: state.tries, ss: !!state.stepShown, a: cur && cur.snap ? cur.snap() : null, d: isDone } }); } catch (e) {}
    }
    function keepSoon() { if (ctx.onWork && !keepT) keepT = setTimeout(keep, 400); }
    sh.card.addEventListener('input', function () { state.changed = true; keepSoon(); }, true);
    sh.card.addEventListener('change', function () { state.changed = true; keepSoon(); }, true);
    sh.card.addEventListener('click', function (e) {       /* a row moved, a box ticked: never the card's own buttons */
      var t = e.target;
      if (t && t.closest && !t.closest('.card__foot') && t.closest('button,input,select,label,[role="button"],[tabindex]')) { state.changed = true; keepSoon(); }
    }, true);
    var goodIdx = item.ideas.map(function (x, i) { return x.ok ? i : -1; }).filter(function (i) { return i >= 0; });

    function setStep(n) { state.step = n; pills.forEach(function (p, i) { p.classList.toggle('is-on', i === n); p.classList.toggle('is-done', i < n); }); }

    var bar = h('div', 'card__foot'), bGo = btn('Check', 'btn--go'), bAgain = btn('Try again', 'btn--quiet'), bShow = btn('Show the model answer', 'btn--quiet'), bNext = btn('Next →', 'btn--go');
    bAgain.hidden = bShow.hidden = bNext.hidden = true;
    [bGo, bAgain, bShow].forEach(function (b) { bar.appendChild(b); });
    var verdict = h('p', 'verdict'); verdict.setAttribute('role', 'status');
    var fb = h('div', 'feedback'); fb.hidden = true;
    var modelHost = h('div', 'model-host');
    var after = h('div', 'card__next'); after.appendChild(bNext);
    sh.card.appendChild(bar); sh.card.appendChild(verdict); sh.card.appendChild(fb); sh.card.appendChild(modelHost); sh.card.appendChild(after);
    var cur = null;       /* the api of the step on screen */

    function say(ok, text, why, near) {
      verdict.className = 'verdict ' + (ok ? 'verdict--ok' : 'verdict--no') + (ok && near ? ' verdict--near' : ''); verdict.textContent = text;
      fb.hidden = !why; fb.className = 'feedback ' + (ok ? 'feedback--ok' : 'feedback--no'); fb.innerHTML = why || '';
    }
    function quiet() { verdict.textContent = ''; verdict.className = 'verdict'; fb.hidden = true; }

    /* step 1 — think */
    function think() {
      setStep(0); stage.innerHTML = '';
      stage.appendChild(h('p', 'hint', 'This question is worth <b>' + marksNeeded + ' mark' + (marksNeeded === 1 ? '' : 's') + '</b>. Tick the ideas that would earn them. Leave out anything that scores nothing.'));
      var list = h('ul', 'ideas'), boxes = [];
      mixed(item.ideas.length, item.id + ':i').forEach(function (i) {
        var li = h('li', 'idea'), id = 'ex_' + String(item.id).replace(/\W/g, '_') + '_' + i;
        li.innerHTML = '<input type="checkbox" id="' + id + '"><label for="' + id + '">' + T.esc(T.plain(item.ideas[i].t)) + '</label>';
        boxes.push({ cb: li.querySelector('input'), i: i, li: li }); list.appendChild(li);
      });
      stage.appendChild(list);
      cur = {
        check: function () {
          var on = boxes.filter(function (b) { return b.cb.checked; });
          if (!on.length) return null;
          var ok = boxes.every(function (b) { return b.cb.checked === !!item.ideas[b.i].ok; });
          list.classList.add(ok ? 'is-right' : 'is-wrong');
          var why = '';
          if (ok) why = boxes.filter(function (b) { return !item.ideas[b.i].ok && item.ideas[b.i].why; }).map(function (b) { return '✗ ' + T.esc(T.plain(item.ideas[b.i].t)) + ' — ' + T.esc(item.ideas[b.i].why); }).join('<br>');
          else {
            var extra = on.filter(function (b) { return !item.ideas[b.i].ok; }).length, missing = goodIdx.length - on.filter(function (b) { return item.ideas[b.i].ok; }).length;
            why = extra && missing ? 'One idea you ticked scores nothing, and an idea that scores is not ticked.' : extra ? 'One of the ideas you ticked scores nothing here.' : 'An idea that earns a mark is not ticked yet.';
          }
          var help = on.filter(function (b) { return !item.ideas[b.i].ok && item.ideas[b.i].why; }).map(function (b) { return '✗ ' + T.esc(T.plain(item.ideas[b.i].t)) + ' — ' + T.esc(item.ideas[b.i].why); }).join('<br>');
          return { ok: ok, why: why, help: help };
        },
        clear: function () { list.classList.remove('is-right', 'is-wrong'); },
        lock: function (b) { boxes.forEach(function (x) { x.cb.disabled = b; }); },
        sig: function () { return boxes.map(function (b) { return b.cb.checked ? 1 : 0; }).join(''); },
        snap: function () { var on = {}; boxes.forEach(function (b) { if (b.cb.checked) on[b.i] = 1; }); return item.ideas.map(function (_, i) { return on[i] ? 1 : 0; }); },
        put: function (a) { if (Array.isArray(a)) boxes.forEach(function (b) { b.cb.checked = !!a[b.i]; }); },
        show: function () { boxes.forEach(function (b) { b.cb.checked = !!item.ideas[b.i].ok; b.cb.disabled = true; }); list.classList.add('is-right'); }
      };
    }
    /* step 2 — order (skipped when the answer has only one idea, or order does not matter) */
    function orderStep() {
      setStep(1); stage.innerHTML = '';
      if (item.anyOrder || item.frames.length < 2) { writeStep(); return; }
      stage.appendChild(h('p', 'hint', 'Put the ideas in the order you would write them. Cause first, then what it leads to.'));
      var right = item.frames.map(function (_, i) { return i; });
      var cur2 = mixed(item.frames.length, item.id + ':o', right), list = h('ol', 'olist'), locked = false;
      var labels = item.frames.map(function (f) { return f.replace(/\{\{([^}|]+)[^}]*\}\}/g, '$1'); });
      function draw(moved) {
        var was = tops(list);
        list.innerHTML = '';
        cur2.forEach(function (i, pos) {
          var up = btn('↑', 'mv'), dn = btn('↓', 'mv'); up.disabled = pos === 0 || locked; dn.disabled = pos === cur2.length - 1 || locked;
          up.setAttribute('aria-label', 'Move up'); dn.setAttribute('aria-label', 'Move down');
          up.addEventListener('click', function () { var t = cur2[pos - 1]; cur2[pos - 1] = cur2[pos]; cur2[pos] = t; list.classList.remove('is-right', 'is-wrong'); draw(i); list.children[pos - 1].querySelector('.mv').focus(); });
          dn.addEventListener('click', function () { var t = cur2[pos + 1]; cur2[pos + 1] = cur2[pos]; cur2[pos] = t; list.classList.remove('is-right', 'is-wrong'); draw(i); list.children[pos + 1].querySelectorAll('.mv')[1].focus(); });
          list.appendChild(orow(labels[i], i, up, dn));
        });
        slid(list, was, moved);
      }
      draw(); stage.appendChild(list);
      cur = {
        check: function () { var ok = cur2.join() === right.join(); list.classList.add(ok ? 'is-right' : 'is-wrong'); return { ok: ok, why: ok ? '' : 'Not the order an examiner follows. What has to happen first for the next idea to be true?' }; },
        clear: function () { list.classList.remove('is-right', 'is-wrong'); },
        lock: function (b) { locked = b; draw(); },
        snap: function () { return cur2.slice(); },
        put: function (a) { if (samePieces(a, item.frames.length)) { cur2 = a.slice(); draw(); } },
        show: function () { cur2 = right.slice(); locked = true; draw(); list.classList.add('is-right'); }
      };
    }
    /* step 3 — write: each idea as a sentence, keywords typed */
    function writeStep() {
      setStep(2); stage.innerHTML = '';
      stage.appendChild(h('p', 'hint', 'Now write it. Type the missing keyword in each sentence.'));
      var gaps = [], lines = h('ol', 'wlines');
      item.frames.forEach(function (f) {
        var li = h('li', 'wline');
        parseGaps(f).forEach(function (p) {
          if (p.s != null) { li.appendChild(h('span', '', T.tags(p.s))); return; }
          var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'gap'; inp.autocomplete = 'off'; inp.spellcheck = false;
          inp.setAttribute('autocapitalize', 'off'); inp.size = Math.max(6, Math.min(24, p.acc[0].length + 2));
          inp.addEventListener('input', function () { inp.classList.remove('is-right', 'is-wrong'); spellClear(inp); });
          gaps.push({ el: inp, acc: p.acc }); li.appendChild(inp);
        });
        lines.appendChild(li);
      });
      stage.appendChild(lines);
      cur = {
        check: function () {
          if (gaps.some(function (g) { return !g.el.value.trim(); })) return null;
          var wrong = 0, near = [];
          gaps.forEach(function (g) {
            var r = T.match(g.el.value, g.acc);
            g.el.classList.add(r.ok ? 'is-right' : 'is-wrong');
            if (!r.ok) { wrong++; spellClear(g.el); } else if (r.near) near.push(spellMark(g.el, r)); else spellClear(g.el);
          });
          return { ok: !wrong, near: near.length > 0,
                   say: wrong ? '✗ ' + (gaps.length - wrong) + ' of ' + gaps.length + ' keywords right' : near.length ? '✓ Full marks, but check the spelling' : '✓ Full marks',
                   why: near.join('<br>') };
        },
        clear: function () { gaps.forEach(function (g) { g.el.classList.remove('is-right'); }); },
        lock: function (b) { gaps.forEach(function (g) { g.el.readOnly = b; }); },
        snap: function () { return gaps.map(function (g) { return g.el.value; }); },
        put: function (a) { (a || []).forEach(function (v, i) { if (gaps[i] && typeof v === 'string') gaps[i].el.value = v; }); },
        show: function () { gaps.forEach(function (g) { g.el.value = g.acc[0]; g.el.classList.remove('is-wrong'); g.el.classList.add('is-right'); g.el.readOnly = true; }); }
      };
    }

    var nextStep = [orderStep, writeStep, null];
    /* One button, two jobs: "Check" marks the step on screen; after a right step it becomes
       "Next step →" and only moves on. Never both on one press. */
    var mode = 'check';
    function advanceMode() { mode = 'advance'; bGo.textContent = 'Next step →'; bGo.hidden = false; }
    bGo.addEventListener('click', function () {
      if (mode === 'advance') { mode = 'check'; bGo.textContent = 'Check'; quiet(); state.stepShown = false; nextStep[state.step](); keep(); return; }
      var r = cur.check();
      if (!r) { verdict.className = 'verdict verdict--wait'; verdict.textContent = 'Finish this step first.'; return; }
      state.tries++;
      cur.lock(true);
      if (!r.ok) {
        state.firstAll = false;
        var sg = cur.sig ? cur.sig() : null;
        if (!state.wrongAt[state.step] || (sg != null ? sg !== state.lastWrong : state.changed)) state.wrongAt[state.step]++;   /* the same ticks checked again are not a new try */
        state.lastWrong = sg; state.changed = false;
        var help = state.wrongAt[state.step] >= 2 && helpOn() && r.help ? helpBox(r.help) : '';   /* accommodation: after the 2nd wrong check of this step */
        say(false, r.say || '✗ Not yet', (r.why || '') + help); bGo.hidden = true; bAgain.hidden = false; bShow.hidden = false; keep(); return;
      }
      say(true, r.say || '✓ Right', r.why, r.near);
      if (state.step < 2) { advanceMode(); keep(); return; }
      done();
    });
    bAgain.addEventListener('click', function () { cur.clear(); cur.lock(false); quiet(); bAgain.hidden = true; bShow.hidden = true; bGo.hidden = false; bGo.textContent = 'Check'; mode = 'check'; });
    bShow.addEventListener('click', function () {
      state.shown = true; state.stepShown = true;
      cur.show(); bShow.hidden = true; bAgain.hidden = true;
      if (state.step < 2) { advanceMode(); keep(); }
      else done();
    });
    /* silent: the finished question drawn again on a later visit, counted nowhere a second time */
    function done(silent) {
      bGo.hidden = true; bAgain.hidden = true; bShow.hidden = true;
      var m = modelBlock(item); if (m && !modelHost.firstChild) modelHost.appendChild(m);
      bNext.hidden = !ctx.onNext;
      isDone = true;
      if (silent) return;
      if (ctx.onResult) ctx.onResult({ ok: !state.shown, first: state.firstAll && !state.shown, shown: !!state.shown });
      keep();
    }
    bNext.addEventListener('click', function () { if (ctx.onNext) ctx.onNext(); });
    /* the pupil's work from an earlier visit: the step they reached, its answer, and whether it was checked */
    var W = ctx.work && ctx.work.x;
    if (W && W.st >= 0 && W.st <= 2) {
      state.firstAll = W.fa !== false; state.shown = !!W.sh; state.tries = +W.t || 0;
      if (Array.isArray(W.w)) state.wrongAt = [0, 1, 2].map(function (i) { return +W.w[i] || 0; });
      [think, orderStep, writeStep][W.st]();
      if (W.st === state.step) {
        try { if (cur.put) cur.put(W.a); } catch (e) {}
        if (W.d || W.m === 'advance') {
          /* checked right then (its marks come back), or its answer was shown */
          var r0 = W.ss ? null : cur.check();
          cur.lock(true);
          if (r0 && r0.ok) say(true, r0.say || '✓ Right', r0.why, r0.near);
          else { cur.clear(); cur.show(); state.stepShown = true; verdict.className = 'verdict verdict--wait'; verdict.textContent = 'The answer is shown.'; }
          if (W.d) done(true); else advanceMode();
        }
      }
    } else {
      think();
      if (ctx.state && (ctx.state.ok || ctx.state.shown)) {
        bNext.hidden = !ctx.onNext;
        verdict.className = 'verdict verdict--wait'; verdict.textContent = 'You have answered this question before, and it counts. Answer it again to practise, or go to the next one.';
      }
    }
    return sh.card;
  }

  var MAKERS = { learn: learn, pick: pick, choose: choose, build: build, fix: fix, trim: trim, order: order, gap: gap, sort: sort, mark: mark, kw: kw, exam: exam };
  function render(item, ctx) {
    var mk = MAKERS[item.type];
    if (!mk) { var e = h('article', 'card', '<p>Unknown question type: ' + T.esc(item.type) + '</p>'); return e; }
    return mk(item, ctx || {});
  }
  global.AEngine = { render: render, KIND: KIND, modelBlock: modelBlock, legend: legend, parseChoices: parseChoices, parseGaps: parseGaps,
                     pastOfId: pastOfId, pastText: pastText, rootsHTML: rootsHTML };
})(window);
