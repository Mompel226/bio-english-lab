/* ============================================================
   app.js — the pages, the progress, the sign-in.

   Pages (the address after # says which):
     #/            the front: why short answers score, the three methods, the topics
     #/y10         the front, open at one year group
     #/u/t7        one topic: its Keywords, Describe, Explain and Plan sets
     #/s/<set>     one set, question by question (#/s/<set>/4 opens question 4)
     #/hw/<id>     one piece of homework, for a signed-in student
     #/w/<unit>    a topic's keyword list, with the word parts its keywords are built from
     #/roots       etymology: every word part, group by group
     #/review      what is due again
     #/my          My words: the pupil's own keyword list (9 Nov 2026), from the keyword pages' ＋ and their reflections
     #/my/cards    its flashcards (/all: with the words they know)
     #/commands[/<word>]  the command-word guide (the reflection's 6_QuestionGuide.gs links
                   here — do not rename it)

   Progress lives in this browser under bio-english-lab.v1, keyed by each question's own
   fingerprint, so changing a question's wording resets that one question and nothing else.
   A signed-in student's progress is also sent to the teacher's spreadsheet (when the site
   has one — AL_CONFIG.submitUrl), which is what lets homework be set and checked.
   ============================================================ */
(function () {
  'use strict';
  var T = window.AText, E = window.AEngine, CFG = window.AL_CONFIG || {};
  var AL = window.AL || { meta: { years: [], units: {}, sets: {} }, sets: {} };
  var META = AL.meta;
  var main = document.getElementById('main');
  var STORE = 'bio-english-lab.v1';

  /* every keyword the site knows: a typed answer that lands on one of these is never
     forgiven as a spelling slip of another */
  T.know(META.known || []);

  /* ---------- the scrambled sets, opened only when needed ---------- */
  var opened = {};
  function openSet(id) {
    if (opened[id]) return opened[id];
    var raw = AL.sets[id];
    if (!raw) return null;
    try {
      var key = AL.k || '', bin = atob(raw), out = '';
      for (var i = 0; i < bin.length; i++) out += String.fromCharCode(bin.charCodeAt(i) ^ key.charCodeAt(i % key.length));
      opened[id] = JSON.parse(decodeURIComponent(escape(out)));
    } catch (e) { opened[id] = null; }
    return opened[id];
  }

  /* ---------- progress ---------- */
  var P = load();
  function load() {
    try { var v = JSON.parse(localStorage.getItem(STORE) || 'null'); if (v && v.sets) return v; } catch (e) {}
    return { sets: {}, year: null };
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch (e) {} }
  function rec(setId) { return P.sets[setId] || (P.sets[setId] = { items: {} }); }

  /* ---------- goes (September 2026) ----------
     Start again clears the PAGE, never the record (the labs' model, labs-shared/engine/sync.js). A set on
     its 2nd go or later keeps `go`, its FIRST go as it stood when go 2 began (`g1`) and the best each
     question has ever been (`best`): both keyed by question, like `items`, so a rebuilt set keeps them for
     every question that did not change. Letters: 0 untouched · t tried · s answer shown · 1 right ·
     f right first time. The lists, the topic and year bars and homework show the best ever; a set's own
     page shows the go it is on. Students read "round" (Round 2), never "go": one word, the same in every lab. */
  var EN_RANK = { '0': 0, t: 1, s: 2, '1': 3, f: 4 };
  function letter(st) { return !st ? '0' : st.first ? 'f' : st.ok ? '1' : st.shown ? 's' : st.t ? 't' : '0'; }
  function goOf(r) { return r && r.go > 1 ? Math.floor(r.go) : 1; }
  function better(a, b) { return (EN_RANK[b] || 0) > (EN_RANK[a] || 0) ? b : a; }
  function recordsOf(sid) {
    var m = META.sets[sid], r = P.sets[sid] || { items: {} }, g = goOf(r), here = {}, first = {}, best = {};
    ((m && m.keys) || []).forEach(function (k) {
      var h0 = letter(r.items[k]), f0 = g === 1 ? h0 : ((r.g1 || {})[k] || '0');
      here[k] = h0; first[k] = f0; best[k] = better(better(h0, f0), (r.best || {})[k] || '0');
    });
    return { go: g, here: here, first: first, best: best };
  }
  function lettersOf(sid, map) { return ((META.sets[sid] || {}).keys || []).map(function (k) { return map[k] || '0'; }).join(''); }
  function tallyBest(setId) {
    var m = META.sets[setId]; if (!m) return { done: 0, first: 0, firstTried: 0, here: 0, total: 0, go: 1 };
    var R = recordsOf(setId), done = 0, first = 0, firstTried = 0, here = 0;
    (m.keys || []).forEach(function (k) {
      var b = R.best[k]; if (b === 'f' || b === '1' || b === 's') done++;
      if (R.first[k] === 'f') first++;
      if (R.first[k] !== '0') firstTried++;
      if (R.here[k] !== '0') here++;
    });
    /* firstTried: questions answered in the first round; here: questions touched in this round */
    return { done: done, first: first, firstTried: firstTried, here: here, total: (m.keys || []).length, go: R.go };
  }
  /* Homework (Daniel, 29 Sep 2026): a set given as homework is marked in the lists the way the labs mark their homework
     stations — red not started, orange part done, green done — by the teacher's rule (the labs script's _hwScoreOne_:
     done when every question has been answered). '' when the set is not homework, or nobody is signed in. */
  var HW_WORDS = { none: 'not started', partly: 'part done', done: 'done' };
  function hwStateOf(sid) {
    var on = !!(server && server.homework && server.homework.some(function (hw) { return (hw.sets || []).indexOf(sid) >= 0; }));
    if (!on) return '';
    var x = hwDoneOf(sid);
    return (x.total && x.done >= x.total) ? 'done' : (x.done > 0 ? 'partly' : 'none');
  }
  /* What homework counts for a set: the larger of this browser's count and the spreadsheet's (8 Oct 2026: `most` is the
     best of ANY version of the set, so a set rebuilt since never turns a finished homework red here while the teacher's
     page says done). Every homework colour and count on the site reads this. */
  function hwDoneOf(sid) {
    var t = tallyBest(sid), srv = server && server.sets && server.sets[sid] ? Number(server.sets[sid].most) || 0 : 0;
    return { done: Math.max(t.done, t.total ? Math.min(srv, t.total) : srv), total: t.total };
  }
  function hwPill(st) { return st ? '<span class="hwpill hwpill--' + st + '">Homework: ' + HW_WORDS[st] + '</span>' : ''; }
  /* a key gives each dot its words, never colour words (10 Dec 2026, colour-blind pupils); with the switch "✓ ~ ✗ for colour
     blindness" on, each dot carries ✗ ~ ✓ (labs-shared/marks/marks.js) */
  var HW_KEY = '<p class="hw__key">Your homework sets are marked: <span class="hwdot hwdot--none"></span> not started; ' +
    '<span class="hwdot hwdot--partly"></span> part done; <span class="hwdot hwdot--done"></span> done.</p>';
  /* Start again: only a set with something answered on this go moves on */
  function newGo(sid) {
    var r = P.sets[sid], m = META.sets[sid]; if (!r || !m) return false;
    var R = recordsOf(sid), any = false, g1 = {}, best = {};
    (m.keys || []).forEach(function (k) {
      if (R.here[k] !== '0') any = true;
      if (R.first[k] !== '0') g1[k] = R.first[k];
      if (R.best[k] !== '0') best[k] = R.best[k];
    });
    if (!any) return false;
    r.g1 = g1; r.best = best; r.items = {}; r.go = R.go + 1;
    if (P.work) (m.keys || []).forEach(function (k) { delete P.work[k]; });   /* a new round starts with empty cards */
    return true;
  }
  /* the records' letters (key order of the set as it is now) folded into one of this browser's maps: adds only */
  function foldLetters(sid, map, letters) {
    var keys = (META.sets[sid] || {}).keys || [], n = 0;
    keys.forEach(function (k, i) { var c = String(letters || '').charAt(i); if (!c || c === '0' || EN_RANK[c] == null) return; var was = map[k] || '0'; if (better(was, c) !== was) { map[k] = c; n++; } });
    return n;
  }
  function key(it) { return it.id + '@' + it.h; }
  /* ---------- answers kept on this computer (26 Nov 2026) ----------
     Daniel: "questions with multiple steps, sometimes when they go back, they lose their marks, and then they have to restart
     everything … it should be locally saved". Each card hands over its work as the pupil goes (engine.js: the answer, the
     step an exam question is on, whether it was checked right or its answer shown); it is kept here with the rest of P, so
     a question opened again (a dot, Back, a reload, the next day) shows the pupil's own answer as they left it. P.work =
     { "<id>@<h>": { a | x, c, at } }: a reworded question has a new key and starts empty. Never sent to the records; gone
     with P when another pupil claims this computer (clearHere), and a set's answers go when its next round starts. */
  var WORK_MAX = 600;
  function workOf(k) { return (P.work && P.work[k]) || null; }
  function keepWork(k, w) {
    if (!w) return;
    P.work = P.work || {};
    w.at = Date.now(); P.work[k] = w;
    var ks = Object.keys(P.work);
    if (ks.length > WORK_MAX) ks.sort(function (a, b) { return (P.work[a].at || 0) - (P.work[b].at || 0); })
      .slice(0, ks.length - WORK_MAX).forEach(function (x) { delete P.work[x]; });
    save();
  }
  function workDone(w) { return !!(w && (w.c === 'ok' || w.c === 'shown' || (w.x && w.x.d))); }
  /* The numbers a set shows — worked out from META (no need to open the set) when possible */
  function tally(setId) {
    var m = META.sets[setId]; if (!m) return { done: 0, first: 0, total: 0 };
    var r = P.sets[setId], done = 0, first = 0;
    if (r) (m.keys || []).forEach(function (k) { var s = r.items[k]; if (s && (s.ok || s.shown)) done++; if (s && s.first) first++; });
    return { done: done, first: first, total: (m.keys || []).length };
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  /* how far a student is through a topic, or a whole year: answered, out of all its questions */
  function unitTally(uid) { var u = META.units[uid], d = 0, t = 0; if (u) u.sets.forEach(function (s) { var x = tallyBest(s); d += x.done; t += x.total; }); return { done: d, total: t }; }
  function yearTally(Y) { var d = 0, t = 0; (Y.units || []).forEach(function (uid) { var x = unitTally(uid); d += x.done; t += x.total; }); return { done: d, total: t }; }

  /* ---------- small helpers ---------- */
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function toast(msg, ms) {
    var t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, ms || 4200);
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  function unitOf(setId) { var m = META.sets[setId]; return m && META.units[m.unit]; }
  var KIND_NAME = { kw: 'Keywords', describe: 'Describe', explain: 'Explain', plan: 'Plan', method: 'Method' };
  var KIND_BLURB = {
    kw: 'The words the mark scheme is looking for. First choose them, then write them.',
    describe: 'Say what happens: no reasons, unless the words after Describe ask for them. From theory: a process or a structure, step by step. From data: the trend, the numbers with units, the comparison.',
    explain: 'Give the reason. From theory: each feature linked to what it does, with “so” or “because”. From data: what the data shows, then why.',
    plan: 'A short method, like a mini lab report: the independent variable and its values, the dependent variable and how you measure it, the control variables, then the steps, repeats and safety.'
  };

  /* ============================================================
     THE FRONT PAGE
     ============================================================ */
  function viewHome(year) {
    main.innerHTML = '';
    var hero = META.hero;
    var top = h('section', 'hero wrap');
    top.innerHTML = '<p class="eyebrow">For Cambridge IGCSE Biology 0610</p>' +
      '<h1 class="hero__h">Write less. <em>Score more.</em></h1>' +
      '<p class="hero__p">Practice in writing exam answers. An examiner gives a mark for each idea, not for a long sentence: the right keyword, which way something changes, a comparison, a number. Here you learn to write answers like that, then practise them topic by topic, marked as you go.</p>';
    if (hero) {
      /* the example is framed and labelled as one, so nobody takes it for the first exercise */
      var ex = h('section', 'example');
      ex.setAttribute('aria-label', 'An example');
      ex.innerHTML = '<p class="example__tag">An example \u00b7 a real exam question, answered twice</p>' +
        '<p class="example__p">Every question on this site works like this: the question, an answer that scores little, and the same ideas written to score. <span class="waste">Red</span> is what scores nothing; <span class="example__tick">\u2713</span> is one mark.</p>' +
        (window.CMD_DATA ? '<p class="example__p">In every question, the command word or phrase has a box around it. Press the box to see what to write.</p>' : '');
      ex.appendChild(h('p', 'hero__q', T.tags(hero.q) + ' <span class="q__marks">[' + hero.marks + ']</span><small>' + T.esc(hero.src) + '</small>'));
      var sc = h('div', 'scripts');
      sc.appendChild(script('before', hero.before));
      sc.appendChild(script('after', hero.after));
      ex.appendChild(sc);
      if (hero.note) sc.lastChild.appendChild(h('p', 'script-card__note', T.tags(hero.note)));
      top.appendChild(ex);
    }
    main.appendChild(top);

    /* homework, for a signed-in student who has some */
    var hwHost = h('div', 'wrap'); main.appendChild(hwHost); paintHomework(hwHost);

    /* My words to practise (9 Nov 2026): the same banner as Review, under it */
    var mwHost = h('div', 'wrap'); mwHost.id = 'mwBanner'; main.appendChild(mwHost);

    /* questions due for review */
    var due = dueList(0).length;
    if (due) {
      var rv = h('div', 'wrap');
      rv.innerHTML = '<a class="review" href="#/review"><b>Review · ' + Math.min(due, 12) + ' question' + (due === 1 ? '' : 's') + '</b><span>You got these wrong before. Try them again now, without help.</span><span class="review__go">Start →</span></a>';
      main.appendChild(rv);
    }

    /* the three methods */
    var band1 = h('section', 'band band--learn');
    var ms = h('div', 'sec wrap');
    band1.appendChild(ms);
    ms.innerHTML = '<p class="eyebrow"><span class="step">Step 1</span>Learn the method</p><h2 class="sec__h">Three kinds of question, three ways to answer</h2>' +
      '<p class="sec__p">Describe, explain and plan an investigation carry the most marks in a Biology paper, and they are where most marks are lost. Each answer has a shape. Learn the shape once here, then use it in every topic.</p>' +
      '<p class="rec" id="recLine" hidden></p>';
    var grid = h('div', 'methods');
    (META.methods || []).forEach(function (m, i) {
      var t = tallyBest(m.set);
      var a = h('a', 'method');
      a.href = '#/s/' + m.set;
      a.innerHTML = '<span class="method__n">0' + (i + 1) + ' · ' + T.esc(m.when) + '</span><span class="method__h">' + T.esc(m.title) + '</span>' +
        '<p class="method__f">' + T.esc(m.formula) + '</p>' +
        ((m.kinds || []).length ? '<ul class="method__kinds">' + m.kinds.map(function (k) { return '<li><b>' + T.esc(k.k) + '</b> ' + T.esc(k.f) + '</li>'; }).join('') + '</ul>' : '') +
        '<p class="method__ex">' + T.tags(m.example) + '</p>' +
        '<span class="method__go">' + (t.done ? (t.done >= t.total ? 'Done — go again' : 'Carry on (' + t.done + '/' + t.total + ')') : 'Learn it') + ' →</span>';
      grid.appendChild(a);
    });
    ms.appendChild(grid);
    /* the rest, as cards a student will see rather than a row of links under the fold */
    var more = h('div', 'explore');
    more.innerHTML = '<p class="explore__h">Also worth knowing</p>';
    var grid2 = h('div', 'explore__g');
    var cards = [];
    if (META.guide) cards.push({ href: '#/commands', t: 'Every command word and phrase', b: 'State, suggest, compare, evaluate and the rest, and the phrases that change what scores (State why …, Describe the importance of …): what each one asks for, with a real example.' });
    cards.push({ href: '#/my', t: 'My words: your flashcards', b: 'Your own list of keywords: press \uff0b beside any word on a topic\u2019s keyword list, and the words you rate in your reflections come too. Practise them as flashcards.' });
    if (META.roots) cards.push({ href: '#/roots', t: 'Etymology: word parts', b: 'cardi- means heart, hepat- means liver, -cyte means cell. Learn the parts, then work out words you have never been taught.' });
    (META.extras || []).forEach(function (x) { cards.push({ href: '#/s/' + x.set, t: x.title, b: x.blurb || '' }); });
    cards.forEach(function (c) {
      var a = h('a', 'explore__c'); a.href = c.href;
      a.innerHTML = '<span class="explore__t">' + T.esc(c.t) + '</span><span class="explore__b">' + T.esc(c.b) + '</span><span class="explore__go">Open \u2192</span>';
      grid2.appendChild(a);
    });
    more.appendChild(grid2);
    ms.appendChild(more);
    main.appendChild(band1);
    paintRecord();
    paintMwBanner(); wantWords();

    /* practise by topic */
    var band2 = h('section', 'band band--practise');
    var ts = h('div', 'sec wrap'); ts.id = 'topics';
    band2.appendChild(ts);
    ts.innerHTML = '<p class="eyebrow"><span class="step">Step 2</span>Practise by topic</p><h2 class="sec__h">Your year, topic by topic</h2>' +
      '<p class="sec__p">The topics each year group studies at NLCS. Every topic has keyword tests and its own describe, explain and plan questions, all marked as you go.</p>';
    var years = h('div', 'years'); years.setAttribute('role', 'tablist');
    var mineY = server && server.cls ? parseInt(String(server.cls).match(/\d+/) || '', 10) : null;
    /* the class in the teacher's spreadsheet says whose exams are when: the labs and the hub read the same key */
    if (mineY >= 9 && mineY <= 11) { try { localStorage.setItem('labs.examYear', String(examYearOf(mineY))); } catch (e) {} }
    var y = year || P.year || (META.years.some(function (Y) { return Y.y === mineY; }) ? mineY : null) || (META.years[0] && META.years[0].y);
    var ledger = h('div', 'ledger');
    META.years.forEach(function (Y) {
      var b = h('button', 'ytab' + (Y.y === y ? ' is-on' : ''), T.esc(Y.title));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', Y.y === y ? 'true' : 'false');
      b.addEventListener('click', function () { P.year = Y.y; save(); history.replaceState(null, '', '#/y' + Y.y); years.querySelectorAll('.ytab').forEach(function (x) { x.classList.toggle('is-on', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); paintLedger(ledger, Y.y); });
      years.appendChild(b);
    });
    ts.appendChild(years); ts.appendChild(ledger);
    paintLedger(ledger, y);
    main.appendChild(band2);
    if (year && !keepScroll) setTimeout(function () { ts.scrollIntoView({ block: 'start' }); }, 0);
  }
  function script(kind, s) {
    var c = h('div', 'script-card script-card--' + kind);
    var marks = 0, words = 0;
    s.lines.forEach(function (l) { marks += l.m || 0; words += T.words(l.t.replace(/\[\[|\]\]/g, '')); });
    c.innerHTML = '<div class="script-card__head"><span>' + (kind === 'before' ? 'A typical answer' : 'The same ideas, written to score') + '</span><b>' + words + ' words · ' + marks + ' mark' + (marks === 1 ? '' : 's') + '</b></div>';
    var ol = h('ol', 'ruled');
    s.lines.forEach(function (l) {
      var txt = T.tags(l.t).replace(/\[\[([^\]]*)\]\]/g, '<span class="waste">$1</span>');
      ol.appendChild(h('li', '', '<span>' + txt + '</span><span class="margin' + (l.m ? '' : ' margin--none') + '">' + (l.m ? '✓' : '·') + '</span>'));
    });
    c.appendChild(ol);
    return c;
  }
  /* Each year group's IGCSE exams, and so its syllabus (Daniel, 28 Sep 2026: "make very clear ... which syllabus is
     for what year"). The school year turns over on 1 August, so 2026–27 ends with the June 2027 exams. A student is
     kept as the year of their exams ('labs.examYear', shared with the hub and the labs' IGCSE 0610 badge), so next
     August a Year 9 becomes a Year 10 by itself. */
  function schoolYearEnd() { var d = new Date(); return d.getMonth() >= 7 ? d.getFullYear() + 1 : d.getFullYear(); }
  function examYearOf(g) { return schoolYearEnd() + (11 - g); }
  function examLine(g) {
    var e = examYearOf(g), L = META.sylYears || [], hit = null, newest = null;
    L.forEach(function (v) {
      var m = /^(\d{4})(?:-(\d{4}))?$/.exec(v.id); if (!m) return;
      var a = +m[1], b = +(m[2] || m[1]);
      if (e >= a && e <= b) hit = v;
      if (!newest || b > newest.b) newest = { v: v, b: b };
    });
    var lab = function (id) { return String(id).replace('-', '\u2013'); };
    var s = 'Year ' + g + ' in ' + (schoolYearEnd() - 1) + '\u2013' + String(schoolYearEnd()).slice(2) + ': IGCSE exams in ' + e;
    if (hit) return s + ' \u2192 the syllabus for ' + lab(hit.id) + (hit.same ? ', word for word the same as ' + lab(hit.same) : '') + '.';
    return s + (newest ? ' \u2192 Cambridge has not published that syllabus yet; until it does, the newest is for ' + lab(newest.v.id) + '.' : '.');
  }
  function paintLedger(host, y) {
    host.innerHTML = '';
    var Y = META.years.filter(function (x) { return x.y === y; })[0];
    if (!Y) return;
    host.appendChild(h('p', 'ledger__exam', T.esc(examLine(Y.y))));
    var yt = yearTally(Y);
    host.appendChild(h('p', 'ledger__sum', '<b>' + T.esc(Y.title) + ':</b> ' + yt.done + ' of ' + yt.total + ' questions answered (' + pct(yt.done, yt.total) + '%)' +
      (me ? '' : ' \u00b7 <span class="ledger__note">Kept in this browser. Sign in with your school account and it is recorded for your teacher.' +
        (hasWork() ? ' Not your work? <button type="button" class="ledger__clear">Clear this computer</button>' : '') + '</span>')));
    var clr = host.querySelector('.ledger__clear');
    if (clr) clr.addEventListener('click', function () {
      if (!confirm('Clear this computer?\n\nThe answers kept in this browser are removed. Nothing in anybody\u2019s record changes.')) return;
      clearHere();
      try { localStorage.removeItem(OWNER_KEY); } catch (e) {}
      route();
      toast('Cleared. This computer keeps no answers now.');
    });
    Y.units.forEach(function (uid) {
      var u = META.units[uid]; if (!u) return;
      var a = h('a', 'unit' + (u.sets.length ? '' : ' is-soon'));
      a.href = '#/u/' + uid;
      var bars = '';
      ['kw', 'describe', 'explain', 'plan'].forEach(function (k) {
        var ids = u.sets.filter(function (s) { return META.sets[s] && META.sets[s].kind === k; });
        if (!ids.length) return;
        var d = 0, t = 0; ids.forEach(function (s) { var x = tallyBest(s); d += x.done; t += x.total; });
        bars += '<span class="mini mini--' + k + '"><span class="mini__l">' + KIND_NAME[k] + '</span><span class="mini__b"><i style="width:' + pct(d, t) + '%"></i></span></span>';
      });
      var ut = unitTally(uid);
      a.innerHTML = '<span class="unit__n">' + T.esc(u.n) + '</span><span><span class="unit__t">' + T.esc(u.title) + '</span><span class="unit__s">' +
        (u.sets.length ? u.sets.length + ' sets · ' + u.count + ' questions' : 'Coming soon') + '</span></span>' +
        '<span class="unit__bars">' + bars + '<span class="unit__pct">' + (ut.done ? ut.done + ' of ' + ut.total + ' · ' + pct(ut.done, ut.total) + '%' : 'Not started') + '</span></span>';
      host.appendChild(a);
    });
  }

  /* ============================================================
     ONE TOPIC
     ============================================================ */
  function viewUnit(uid) {
    var u = META.units[uid];
    if (!u) { go('#/'); return; }
    main.innerHTML = '';
    var w = h('div', 'wrap unitpage');
    var Y = u.year;
    w.appendChild(h('a', 'back', '← Year ' + Y + ' topics')).href = '#/y' + Y;
    var head = h('header', 'uhead');
    head.innerHTML = '<p class="eyebrow">Topic ' + T.esc(u.n) + ' · Year ' + Y + (u.syl ? ' · syllabus ' + T.esc(u.syl) : '') + '</p><h1 class="uhead__t">' + T.esc(u.title) + '</h1>';
    var ut = unitTally(uid);
    if (ut.total) head.appendChild(h('p', 'uprog', '<span class="pbar pbar--big"><i style="width:' + pct(ut.done, ut.total) + '%"></i></span><b>' + ut.done + ' of ' + ut.total + '</b> questions answered in this topic · ' + pct(ut.done, ut.total) + '%'));
    w.appendChild(head);
    var W = (META.words || {})[uid];
    var FR = (META.frames || {})[uid] || [];
    if (W && W.length) { var wl = h('p', 'sec__p', '<a class="wordslink" href="#/w/' + uid + '">All ' + W.length + ' keywords of this topic, with their definitions' +
      (FR.length ? ', and its ' + FR.length + ' sentence frames' : '') + ' →</a>'); w.appendChild(wl); }
    var LN = ((META.later || {})[uid] || []).length;
    if (LN) w.appendChild(h('p', 'sec__p later__p', 'The questions of this topic use ' + LN + ' word' + (LN === 1 ? '' : 's') + ' from later topics, with a dotted line under them. ' +
      '<a class="wordslink" href="#/w/' + uid + '/later">Learn what they mean →</a>'));
    var kinds = h('div', 'kinds'), anyHw = false;
    ['kw', 'describe', 'explain', 'plan'].forEach(function (k) {
      var ids = u.sets.filter(function (s) { return META.sets[s] && META.sets[s].kind === k; });
      if (!ids.length) return;
      var sec = h('section', 'kind kind--' + k);   /* one colour per kind, the same on every topic */
      sec.innerHTML = '<div class="kind__h"><h2>' + KIND_NAME[k] + '</h2></div><p class="kind__p">' + KIND_BLURB[k] + '</p>';
      ids.forEach(function (sid) {
        var m = META.sets[sid], t = tallyBest(sid), now = t.go > 1 ? tally(sid) : null, hws = hwStateOf(sid);
        if (hws) anyHw = true;
        var a = h('a', 'set' + (hws ? ' set--hw set--hw-' + hws : '')); a.href = '#/s/' + sid;
        /* two rows: what the set is; then how big it is and how far you are */
        var mo = m.modes && (m.modes.data || m.modes.theory) ? (m.modes.theory ? ' · ' + m.modes.theory + ' from theory' : '') + (m.modes.data ? ' · ' + m.modes.data + ' from data' : '') : '';
        a.innerHTML = '<span class="set__main"><span class="set__t">' + T.esc(m.title) + '</span>' +
          (m.blurb ? '<span class="set__s">' + T.esc(m.blurb) + '</span>' : '') +
          '<span class="set__meta">' + hwPill(hws) + '<span class="set__n">' + t.total + ' questions' + mo + '</span>' +
          '<span class="set__bar"><span class="pbar"><i style="width:' + pct(t.done, t.total) + '%"></i></span><span class="set__pct">' + (t.done ? t.done + ' of ' + t.total + ' · ' + pct(t.done, t.total) + '%' : 'not started') + (now ? ' · round ' + t.go + ': ' + now.done + ' of ' + now.total : '') + '</span></span></span></span>' +
          '<span class="set__go">' + (t.done ? (t.done >= t.total ? 'Again' : 'Carry on') : 'Start') + ' →</span>';
        sec.appendChild(a);
      });
      kinds.appendChild(sec);
    });
    if (!u.sets.length) kinds.appendChild(h('p', 'sec__p', 'The questions for this topic are being written.'));
    if (anyHw) { var hk = h('div', ''); hk.innerHTML = HW_KEY; w.appendChild(hk.firstChild); }
    w.appendChild(kinds);
    main.appendChild(w);
  }

  /* ============================================================
     REVIEW — what you got wrong comes back: after a day, then after a week.
     A question answered right first time never comes back. One answered wrong, or whose answer
     was shown, is due again a day later; right then, a week later; right again, it is done.
     Wrong at a review sends it back to the start. (Why: ../bio-english-lab-source/research/pedagogy.md §3.)
     ============================================================ */
  var DAY = 864e5;
  function dueList(max) {
    var now = Date.now(), out = [];
    Object.keys(P.sets).forEach(function (sid) {
      var m = META.sets[sid], r = P.sets[sid]; if (!m || !r) return;
      m.keys.forEach(function (k) {
        var s = r.items[k]; if (!s || s.first || !(s.t || s.shown)) return;
        var rv = s.rv || 0; if (rv >= 2) return;
        var since = s.rat || s.at || 0;
        if (now - since >= (rv ? 7 : 1) * DAY) out.push({ sid: sid, key: k, since: since });
      });
    });
    out.sort(function (a, b) { return a.since - b.since; });
    return max ? out.slice(0, max) : out;
  }
  function viewReview() {
    var list = dueList(12);
    main.innerHTML = '';
    var w = h('div', 'col player');
    w.appendChild(h('a', 'back', '← Front page')).href = '#/';
    w.appendChild(h('p', 'ptop__t', 'Review'));
    if (!list.length) { w.appendChild(h('p', 'sec__p', 'Nothing to review today. Questions you get wrong come back here a day later, then a week later.')); main.appendChild(w); return; }
    var stage = h('div', 'stage'), n = 0;
    var info = h('p', 'hint', list.length + ' question' + (list.length === 1 ? '' : 's') + ' from earlier sets. Answer each one without help.');
    w.appendChild(info); w.appendChild(stage); main.appendChild(w);
    function show(i) {
      stage.innerHTML = '';
      if (i >= list.length) { stage.appendChild(h('div', 'done', '<h2>Review done.</h2><p class="sec__p">What you got right will come back once more in a week, to make sure it stays.</p>')); return; }
      var x = list[i], set = openSet(x.sid), it = null;
      (set ? set.items : []).forEach(function (q) { if (key(q) === x.key) it = q; });
      if (!it) { show(i + 1); return; }
      var m = META.sets[x.sid], u = unitOf(x.sid);
      stage.appendChild(h('p', 'eyebrow', (i + 1) + ' of ' + list.length + ' · ' + (u ? 'Topic ' + T.esc(u.n) + ' · ' : '') + T.esc(m.title)));
      var rv = E.render(it, {
        onResult: function (res) {
          if (res.ok || res.shown) rv.dataset.done = '1';
          if (res.learn) return;
          var s = rec(x.sid).items[x.key] || (rec(x.sid).items[x.key] = {});
          if (res.ok && !res.shown) { s.rv = (s.rv || 0) + 1; s.ok = 1; } else { s.rv = 0; if (res.shown) s.shown = 1; }
          s.rat = Date.now(); save(); queueSync(x.sid);
        },
        onNext: function () { show(i + 1); window.scrollTo({ top: 0 }); }
      });
      dressCard(rv, it, m.unit, false);
      stage.appendChild(rv);
    }
    show(0);
  }

  /* ============================================================
     COMMAND WORDS — what each question word asks for. One master file builds this guide and the reflection's
     6_QuestionGuide.gs (each word's line); My assessments shows a pupil's costliest command words with that line and
     links each to #/commands/<word> here (reflection §40.142; the old page and its "How to answer" tab went, §40.146).
     ============================================================ */
  var CMD_GROUPS = [
    { title: 'Say it briefly', words: ['State', 'Name', 'Identify', 'Give', 'List', 'Choose', 'Complete', 'Define', 'Outline'] },
    { title: 'Describe', words: ['Describe', 'Compare', 'Distinguish', 'Use'] },
    { title: 'Explain', words: ['Explain', 'Suggest', 'Predict', 'Discuss', 'Evaluate', 'Deduce'] },
    { title: 'Practical and data', words: ['Plan', 'Investigate', 'Calculate', 'Determine', 'Estimate', 'Measure', 'Convert', 'Sketch', 'Draw', 'Plot', 'Prepare', 'Construct', 'Label', 'Classify'] }
  ];
  var METHOD_SET = { describe: 'm.describe', explain: 'm.explain', plan: 'm.plan' };
  function patternCard(p) {
    var h2 = '<div class="pat"><p class="pat__t">' + T.esc(p.title) + '</p>';
    if (p.strategy) h2 += '<p class="pat__s">' + T.esc(p.strategy) + '</p>';
    if (p.signature) h2 += '<p class="pat__sig"><span>Looks like</span> ' + T.esc(p.signature) + '</p>';
    if (p.steps.length) h2 += '<ol class="pat__steps">' + p.steps.map(function (x) { return '<li>' + T.esc(x) + '</li>'; }).join('') + '</ol>';
    if (p.pitfalls.length) h2 += '<p class="pat__h">Where marks are lost</p><ul class="pat__pit">' + p.pitfalls.map(function (x) { return '<li>' + T.esc(x) + '</li>'; }).join('') + '</ul>';
    var ex = p.example;
    if (ex) {
      h2 += '<div class="pat__ex"><p class="pat__h">A real question</p><p class="pat__stem">' + T.esc(ex.stem) + (ex.marks ? ' <b>[' + ex.marks + ']</b>' : '') + '</p>' +
        (ex.figureNote ? '<p class="pat__fig">' + T.esc(ex.figureNote) + '</p>' : '') + '<p class="pat__src">' + T.esc(ex.source) + '</p>';
      if (ex.scheme.length && CFG.showSchemes !== false) h2 += '<details class="pat__ms"><summary>What the mark scheme credits</summary><ul>' + ex.scheme.map(function (x) { return '<li>' + T.esc(x) + '</li>'; }).join('') + '</ul>' +
        (ex.guidance.length ? '<p class="pat__g">' + ex.guidance.map(T.esc).join('<br>') + '</p>' : '') + '</details>';
      if (ex.model) h2 += '<div class="pat__model"><span>Model answer</span>' + T.esc(ex.model) + '</div>';
      h2 += '</div>';
    }
    if (p.note) h2 += '<p class="pat__note">' + T.esc(p.note) + '</p>';
    return h2 + '</div>';
  }
  function viewGuide(open) {
    var G = META.guide; if (!G) { go('#/'); return; }
    main.innerHTML = '';
    var w = h('div', 'wrap guide');
    w.appendChild(h('a', 'back', '← Front page')).href = '#/';
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">How to answer</p><h1 class="uhead__t">Command words</h1>'));
    /* the three that carry the marks come first, each a way into its method */
    var big = h('div', 'bigthree');
    [['Describe', 'm.describe', 'Say what happens. No reasons, unless the words after Describe ask for them.'], ['Explain', 'm.explain', 'Give the reason.'], ['Plan', 'm.plan', 'A short method: the variables, then the steps.']].forEach(function (x) {
      var a = h('a', 'bigthree__c'); a.href = '#/s/' + x[1];
      a.innerHTML = '<span class="bigthree__w">' + x[0] + '</span><span class="bigthree__b">' + T.esc(x[2]) + '</span><span class="bigthree__go">Learn the method \u2192</span>';
      big.appendChild(a);
    });
    w.appendChild(h('p', 'sec__p', 'The first word of a question tells you what kind of answer scores.'));
    var rl = h('p', 'rec'); rl.id = 'recLine'; rl.hidden = true; w.appendChild(rl);
    w.appendChild(h('p', 'sec__p bigthree__h', 'The three that carry the most marks:'));
    w.appendChild(big);
    /* the command phrases (10 Dec 2026; the audit of every 0610 paper, IGCSE/Past Papers/COMMAND-PHRASES-AUDIT.md): the words
       after the command word can change what scores. One line a phrase, the labs' Command phrases list (labs-shared/commands/,
       js/commands.js); a boxed phrase's card comes to #/commands/phrase-<id>, which opens its line. */
    if (window.CMD_LIST) {
      w.appendChild(h('h2', 'guide__h', 'Command phrases: the words after the command word'));
      w.appendChild(h('p', 'sec__p', 'The first word can mislead: “State why” asks for a reason, and “Describe the results” wants none. Press a line to see how to write it, with a real exam question. In every question on this site, the command word or phrase has a box around it: press the box.'));
      var cl = h('div', 'cmdphrases'); w.appendChild(cl); window.CMD_LIST(cl, open);
    }
    w.appendChild(h('h2', 'guide__h guide__h--all', 'Every command word, in four groups. Open one for what it asks and a real example.'));
    /* the four signals, after the words: worth reading, not the first thing */
    var dec = h('section', 'dec');
    dec.innerHTML = '<h2 class="guide__h">Before you write: four signals</h2>' + '<ol class="dec__list">' + G.decoder.map(function (d) {
      return '<li><b>' + T.esc(d.name) + '</b><span>' + T.esc(d.what) + '</span><em>' + T.esc(d.cue) + '</em></li>'; }).join('') + '</ol>';
    var pById = {}; G.patterns.forEach(function (p) { pById[p.id] = p; });
    var cByWord = {}; G.commands.forEach(function (c) { cByWord[c.word] = c; });
    /* two columns that flow on their own: groups 1 and 3 on the left, 2 and 4 on the right, so a short
       group never leaves a hole under itself; --o keeps the reading order when they fold into one */
    var groups = h('div', 'cmdgroups'); w.appendChild(groups);
    var cols = [h('div', 'cmdcol'), h('div', 'cmdcol')]; cols.forEach(function (c) { groups.appendChild(c); });
    CMD_GROUPS.forEach(function (grp, gi) {
      var sec = h('section', 'cgrp'); sec.style.setProperty('--o', gi); sec.appendChild(h('h2', 'guide__h', T.esc(grp.title)));
      grp.words.forEach(function (wd) {
        var c = cByWord[wd]; if (!c) return;
        var d = document.createElement('details'); d.className = 'cmd'; d.id = 'cmd-' + wd.toLowerCase();
        if (open && open.toLowerCase() === wd.toLowerCase()) d.open = true;
        var body = '<summary><span class="cmd__w">' + T.esc(c.word) + '</span><span class="cmd__p">' + T.esc(c.plain) + '</span></summary><div class="cmd__b">';
        if (c.official) body += '<p class="cmd__off"><span>Syllabus definition</span> ' + T.esc(c.official) + '</p>';
        if (c.shape) body += '<p><b>What the answer looks like.</b> ' + T.esc(c.shape) + '</p>';
        if (c.frame) body += '<p class="frame">' + T.esc(c.frame) + '</p>';
        if (c.note) body += '<p class="cmd__note">' + T.esc(c.note) + '</p>';
        if (c.method && METHOD_SET[c.method]) body += '<p><a class="wordslink" href="#/s/' + METHOD_SET[c.method] + '">Practise the ' + c.method + ' method →</a></p>';
        if (pById[c.pattern]) body += patternCard(pById[c.pattern]);
        d.innerHTML = body + '</div>';
        sec.appendChild(d);
      });
      cols[gi % 2].appendChild(sec);
    });
    w.appendChild(dec);
    var sy = h('section', 'cgrp');
    sy.innerHTML = '<h2 class="guide__h">Reading a mark scheme</h2><table class="fig__table syms"><thead><tr><th>Symbol</th><th>Means</th><th>In plain words</th></tr></thead><tbody>' +
      G.symbols.map(function (x) { return '<tr><td><b>' + T.esc(x.symbol) + '</b></td><td>' + T.esc(x.official) + '</td><td>' + T.esc(x.plain) + '</td></tr>'; }).join('') + '</tbody></table>';
    w.appendChild(sy);
    var mk = h('section', 'cgrp');
    mk.innerHTML = '<h2 class="guide__h">Mistakes examiners flag year after year</h2>' + G.mistakes.map(function (m) {
      return '<div class="mist"><p class="mist__t">' + T.esc(m.title) + '</p><p>' + T.esc(m.body) + '</p><p class="pat__src">' + T.esc(m.source) + '</p></div>'; }).join('');
    w.appendChild(mk);
    main.appendChild(w);
    paintRecord();
    if (open && !keepScroll) { var el = document.getElementById('cmd-' + open.toLowerCase()); if (el) setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 0); }
  }

  /* ============================================================
     A TOPIC'S KEYWORDS — to read before a test (the same list as the flashcards)
     ============================================================ */
  function viewWords(uid, at) {
    var u = META.units[uid], W = (META.words || {})[uid];
    if (!u || !W) { go('#/'); return; }
    main.innerHTML = '';
    var w = h('div', 'wrap wordsp');
    w.appendChild(h('a', 'back', '← Topic ' + T.esc(u.n) + ': ' + T.esc(u.title))).href = '#/u/' + uid;
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">Topic ' + T.esc(u.n) + ' · ' + W.length + ' keywords</p><h1 class="uhead__t">Keywords: ' + T.esc(u.title) + '</h1>'));
    w.appendChild(h('p', 'sec__p', 'Read them, cover the definition, say it, check. Then test yourself: the Keywords sets ask for every one of them. These are the same definitions as the flashcards on your dashboard.'));
    /* My words (9 Nov 2026): a word the pupil wants to learn goes to their own flashcards with one press */
    var mwl = h('p', 'mw__line'); mwl.id = 'mwLine'; w.appendChild(mwl); paintMwLine();
    var RB = rootsBox(uid); if (RB) w.appendChild(RB);
    var dl = h('dl', 'words');
    W.forEach(function (x) {
      var g = h('div', 'words__i');   /* a word and its definition stay together across the columns */
      /* a word the 2026–2029 syllabus does not name: its chip opens a line saying which syllabus had it, or that the idea
         is in the syllabus in other words (meta.past; a button, because a hover tip reaches no phone and no keyboard) */
      var p = E.pastOfId ? E.pastOfId(x.id) : null;
      var chip = !p ? '' : ' <button type="button" class="words__past words__past--' + (p.old ? 'old' : p.beyond ? 'beyond' : 'word') + '" aria-expanded="false">' +
        (p.old ? 'old syllabus \u00b7 until ' + T.esc(((META.past.st || {})[p.old] || {}).until || '') : p.beyond ? 'beyond 0610' : 'word not in 0610') + '</button>';
      g.appendChild(h('dt', 'words__t', T.esc(x.t) + (x.sup ? ' <span class="words__sup">Supplement</span>' : '') + chip + (x.ko && CFG.koreanGloss !== false ? ' <span class="words__ko" lang="ko">' + T.esc(x.ko) + '</span>' : '') +
        addBtn(x.id) + (window.Say ? window.Say.html(sayTerm(x.t)) : '')));
      g.appendChild(h('dd', 'words__d', T.esc(x.d) + '<span class="words__kodef kogloss" lang="ko" data-kid="' + T.esc(x.id) + '" hidden></span>' +
        (META.roots ? E.rootsHTML(x.id) : '') + (p ? '<span class="words__pnote' + (p.old ? '' : ' words__pnote--plain') + '" hidden>' + E.pastText(p) + '</span>' : '')));
      dl.appendChild(g);
    });
    dl.addEventListener('click', function (e) {
      var ad = e.target.closest('.mw__add'); if (ad) { toggleWord(ad.getAttribute('data-add')); return; }
      var b = e.target.closest('.words__past'); if (!b) return;
      var n = b.closest('.words__i').querySelector('.words__pnote'); if (!n) return;
      n.hidden = !n.hidden; b.setAttribute('aria-expanded', n.hidden ? 'false' : 'true');
    });
    w.appendChild(dl);
    paintKo(dl);
    /* the words of LATER topics that this topic's questions use (meta.later, 26 Nov 2026): learnt here for now, taught there */
    var LT = ((META.later || {})[uid] || []).filter(function (id) { return kwAll()[id]; });
    if (LT.length) {
      var lh = h('h2', 'sec__h2', 'Words from later topics'); lh.id = 'later'; w.appendChild(lh);
      w.appendChild(h('p', 'sec__p', 'This topic\u2019s questions also use these ' + LT.length + ' words. A later topic teaches them; for now, learn what they mean. On a question they have a dotted line under them: tap one to see its meaning.'));
      var dl2 = h('dl', 'words words--later');
      LT.forEach(function (id) {
        var x = kwAll()[id], lu = taughtIn(id, uid), g2 = h('div', 'words__i');
        g2.appendChild(h('dt', 'words__t', T.esc(x.t) + (lu ? ' <span class="words__from">Topic ' + T.esc(lu.n) + '</span>' : '') +
          (x.ko && CFG.koreanGloss !== false ? ' <span class="words__ko" lang="ko">' + T.esc(x.ko) + '</span>' : '') + addBtn(id) + (window.Say ? window.Say.html(sayTerm(x.t)) : '')));
        g2.appendChild(h('dd', 'words__d', T.esc(x.d) + '<span class="words__kodef kogloss" lang="ko" data-kid="' + T.esc(id) + '" hidden></span>' +
          (lu ? '<span class="words__fromt">You will learn it in Topic ' + T.esc(lu.n) + ': ' + T.esc(lu.title) + ' (Year ' + T.esc(String(lu.year)) + ').</span>' : '')));
        dl2.appendChild(g2);
      });
      dl2.addEventListener('click', function (e) { var ad = e.target.closest('.mw__add'); if (ad) toggleWord(ad.getAttribute('data-add')); });
      w.appendChild(dl2);
      paintKo(dl2);
      if (at === 'later' && !keepScroll) setTimeout(function () { lh.scrollIntoView({ block: 'start' }); }, 0);
    }
    wantWords();
    /* The sentence frames this topic teaches, gathered from its own questions: the shapes to
       revise before a test. The same sentences the cards use, one after another. */
    var FR = (META.frames || {})[uid] || [];
    if (FR.length) {
      var KINDS = [['describe', 'Describe'], ['explain', 'Explain'], ['plan', 'Plan an investigation'], ['kw', 'Keywords']];
      w.appendChild(h('h2', 'sec__h2', 'Sentence frames'));
      w.appendChild(h('p', 'sec__p', 'Every sentence shape this topic practises, in one place. Read one, cover it, write it with your own topic words. Colour shows what each part does: ' +
        '<span class="pt pt--k">keyword</span>, <span class="pt pt--d">direction</span>, <span class="pt pt--c">comparison</span>, <span class="pt pt--n">data</span>, <span class="pt pt--l">link</span>.'));
      KINDS.forEach(function (k) {
        var mine = FR.filter(function (x) { return x.k === k[0]; });
        if (!mine.length) return;
        var box = h('section', 'frames');
        box.appendChild(h('h3', 'frames__h', T.esc(k[1]) + ' <span class="frames__n">' + mine.length + '</span>'));
        var ul = h('ul', 'frames__l');
        mine.forEach(function (x) {
          if (x.g) {
            var li = h('li', 'frame frame--set');
            li.innerHTML = '<span class="frame__k">A whole answer, one line one mark</span><ol class="frame__o">' +
              x.g.map(function (t) { return '<li>' + T.tags(t) + '</li>'; }).join('') + '</ol>';
            ul.appendChild(li);
          } else ul.appendChild(h('li', 'frame', T.tags(x.t)));
        });
        box.appendChild(ul);
        w.appendChild(box);
      });
    }
    main.appendChild(w);
  }

  /* ============================================================
     ETYMOLOGY — the word parts (meta.roots, from wordparts.master.js through the build)
     One block per part: the part, what it means, where it comes from, the keywords that have it,
     and words outside the keyword list that a student can now work out. The same block on a topic's
     keyword page (that topic's parts) and on #/roots (every part, group by group).
     ============================================================ */
  /* a keyword as it is written inside a sentence: "Hepatic artery" → "hepatic artery", "DNA" and "Benedict's test" as they are */
  function lcWord(t) {
    t = String(t).replace(/\s*\(.*$/, '');
    return /^[A-Z][a-z]/.test(t) && !/^(Benedict|Bowman|Krebs|Punnett|Visking|Calvin)/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  }
  function partBlock(pid, uid) {
    var R = META.roots, p = R.parts[pid]; if (!p) return null;
    var g = h('div', 'part');
    var mine = [];
    if (uid) ((META.words || {})[uid] || []).forEach(function (x) {
      var k = R.kw[x.id]; if (!k) return;
      var own = (k.p || []).some(function (q) { return q[1] === pid; }), pro = (k.pp || []).some(function (q) { return q[1] === pid; });
      if (own) mine.push(lcWord(x.t)); else if (pro) mine.push(lcWord(k.pn));
    });
    var words = uid ? mine : (p.x || []);
    g.appendChild(h('dt', 'part__t', '<b>' + T.esc(p.p) + '</b> <span class="part__m">' + T.esc(p.m) + '</span>' +
      (p.ko && CFG.koreanGloss !== false ? ' <span class="words__ko" lang="ko">' + T.esc(p.ko) + '</span>' : '')));
    var dd = '<span class="part__o">' + T.esc(p.o) + (p.n ? ' ' + T.esc(p.n) + '.' : '') + '</span>';
    if (words.length) dd += '<span class="part__l"><span class="part__k">' + (uid ? 'In this topic' : 'In your keywords') + '</span>' + T.esc(words.slice(0, 6).join(', ')) + '</span>';
    if ((p.w || []).length) dd += '<span class="part__l"><span class="part__k">You may also meet</span>' + p.w.map(function (m) { return '<b>' + T.esc(m[0]) + '</b> ' + T.esc(m[1]); }).join('; ') + '</span>';
    if (!uid && (p.u || []).length) dd += '<span class="part__l part__l--u"><span class="part__k">Topics</span>' + p.u.slice(0, 8).map(function (u) {
      return META.units[u] ? '<a class="part__u" href="#/u/' + u + '">' + T.esc(META.units[u].n) + '</a>' : ''; }).join(' ') + '</span>';
    g.appendChild(h('dd', 'part__d', dd));
    return g;
  }
  /* a topic's parts, folded away on its keyword page: the list is long, and the keywords come first */
  function rootsBox(uid) {
    var R = META.roots, ids = R && R.units[uid];
    if (!ids || !ids.length) return null;
    var box = h('details', 'rootsbox');
    box.appendChild(h('summary', 'rootsbox__s', 'Etymology: the ' + ids.length + ' word parts in this topic’s keywords'));
    var inn = h('div', 'rootsbox__b');
    inn.appendChild(h('p', 'sec__p', 'Many biology words are built from Greek and Latin parts, and a part usually keeps its meaning from word to word. ' +
      'Each part below shows what it means, where it comes from and the words of this topic that have it.'));
    inn.appendChild(h('p', 'rootsbox__links', (R.set[uid] ? '<a class="wordslink" href="#/s/' + R.set[uid] + '">Practise them: Keywords: etymology →</a>' : '') +
      '<a class="wordslink" href="#/roots">Every word part, group by group →</a>'));
    var dl = h('dl', 'parts');
    ids.forEach(function (pid) { var b = partBlock(pid, uid); if (b) dl.appendChild(b); });
    inn.appendChild(dl);
    box.appendChild(inn);
    return box;
  }
  function viewRoots() {
    var R = META.roots;
    if (!R) { go('#/'); return; }
    main.innerHTML = '';
    var w = h('div', 'wrap rootsp');
    w.appendChild(h('a', 'back', '← Bio English Lab')).href = '#/';
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">Etymology · ' + Object.keys(R.parts).length + ' word parts</p><h1 class="uhead__t">How biology words are built</h1>'));
    w.appendChild(h('p', 'sec__p', 'Etymology is the study of where words come from. Most long biology words are built from Greek and Latin parts, and a part usually keeps its meaning from word to word. Learn a part once, and you can often work out a word you have never been taught.'));
    /* one word, taken apart: from the list itself, so it can never disagree with it */
    var exId = ['phagocytosis', 'photosynthesis', 'haemoglobin'].filter(function (id) { return R.kw[id] && (R.kw[id].p || []).length > 1; })[0];
    if (exId) {
      var ex = h('section', 'rootsex'), name = '';
      Object.keys(META.words || {}).forEach(function (u) { META.words[u].forEach(function (x) { if (x.id === exId) name = lcWord(x.t); }); });
      ex.innerHTML = '<p class="example__tag">An example</p><p class="rootsex__w">' + T.esc(name) + '</p>' + E.rootsHTML(exId) +
        (R.kw[exId].l ? '<p class="rootsex__l">Read part by part: ' + T.esc(R.kw[exId].l) + '.</p>' : '');
      w.appendChild(ex);
    }
    w.appendChild(h('p', 'sec__p', 'A <b>prefix</b> comes at the start of a word (de-, anti-, hyper-). A <b>root</b> carries the main meaning (cardi-, hepat-). A <b>suffix</b> comes at the end (-cyte, -osis, -ase). The hyphen shows where the rest of the word joins. ' +
      'Each topic has a set called <b>Keywords: etymology</b> that tests the parts of that topic.'));
    w.appendChild(h('p', 'sec__p', 'A part is shown under a word only when you can see it in the word and it has its usual meaning there. Letters that only look like a part are not one: the bi in recombinant is not bi- (two), and the di- of digestion is not di- (two). Where an older part is hidden inside a word, the line <b>Origin</b> says so.'));
    var find = h('div', 'rootsfind');
    find.innerHTML = '<label class="rootsfind__l" for="rootsq">Find a part or a meaning</label><input id="rootsq" class="gap gap--wide" type="search" autocomplete="off" spellcheck="false" placeholder="hepat, liver, cell …"><span class="rootsfind__n" role="status" aria-live="polite"></span>';
    w.appendChild(find);
    var groups = h('div', 'rootsgroups'), secs = [];
    R.groups.forEach(function (gname, gi) {
      var ids = Object.keys(R.parts).filter(function (pid) { return R.parts[pid].g === gi; });
      if (!ids.length) return;
      var d = h('details', 'rootsbox rootsbox--group');
      d.appendChild(h('summary', 'rootsbox__s', T.esc(gname) + ' <span class="frames__n">' + ids.length + '</span>'));
      var dl = h('dl', 'parts'), blocks = [];
      ids.forEach(function (pid) {
        var b = partBlock(pid, null); if (!b) return;
        var p = R.parts[pid];
        b.setAttribute('data-q', (p.p + ' ' + p.m + ' ' + (p.x || []).join(' ') + ' ' + (p.w || []).map(function (m) { return m[0]; }).join(' ')).toLowerCase());
        dl.appendChild(b); blocks.push(b);
      });
      var inn = h('div', 'rootsbox__b'); inn.appendChild(dl); d.appendChild(inn);
      /* one group open at a time: the list is long, and a reader wants one kind of part */
      d.addEventListener('toggle', function () { if (d.open && !searching) secs.forEach(function (s) { if (s.d !== d) s.d.open = false; }); });
      groups.appendChild(d); secs.push({ d: d, blocks: blocks });
    });
    var searching = false;
    var inp = find.querySelector('input'), nOut = find.querySelector('.rootsfind__n');
    inp.addEventListener('input', function () {
      var q = inp.value.trim().toLowerCase().replace(/-/g, ''), n = 0;
      searching = !!q;
      secs.forEach(function (s) {
        var any = false;
        s.blocks.forEach(function (b) { var hit = !q || b.getAttribute('data-q').replace(/-/g, '').indexOf(q) >= 0; b.hidden = !hit; if (hit) { any = true; if (q) n++; } });
        s.d.hidden = !any; s.d.open = !!q && any;
      });
      nOut.textContent = q ? (n ? n + ' part' + (n === 1 ? '' : 's') : 'No part matches.') : '';
    });
    w.appendChild(groups);
    w.appendChild(h('p', 'sec__p rootsp__src', 'Every meaning and origin on this page was checked in a dictionary' + ((R.dicts || []).length ? ': ' + R.dicts.map(function (d) { return T.esc(/^(Online|American)/.test(d) ? 'the ' + d : d); }).join(', ') : '') + '. A question in a topic’s etymology set names its dictionary with the answer.'));
    main.appendChild(w);
  }

  /* ============================================================
     THE PLAYER — one set, question by question
     ============================================================ */
  function viewSet(sid, at) {
    var m = META.sets[sid], set = openSet(sid);
    if (!m || !set) { toast('That set could not be opened.'); go('#/'); return; }
    main.innerHTML = '';
    var w = h('div', 'col player player--' + (m.kind || 'method'));
    var u = unitOf(sid);
    var back = h('a', 'back', u ? '← Topic ' + T.esc(u.n) + ': ' + T.esc(u.title) : '← All topics');
    back.href = u ? '#/u/' + u.id : '#/';
    w.appendChild(back);
    var top = h('div', 'ptop');
    top.appendChild(h('p', 'ptop__t', T.esc(m.title)));
    var prog = h('p', 'ptop__p'); top.appendChild(prog);
    w.appendChild(top);
    var dots = h('div', 'dots'); w.appendChild(dots);
    var stage = h('div', 'stage'); w.appendChild(stage);
    main.appendChild(w);
    var r = rec(sid);
    var items = set.items;
    var n = Math.max(0, Math.min(items.length, at == null ? firstOpen() : at));
    function firstOpen() {
      for (var i = 0; i < items.length; i++) { var s = r.items[key(items[i])]; if (!s || !(s.ok || s.shown || s.seen)) return i; }
      return items.length;     /* all done: the summary */
    }
    function paintDots() {
      var pt = tally(sid), pb = tallyBest(sid);
      /* from round 2 on, right first time is round 1's, out of the questions answered in round 1: this round's
         would count questions already seen */
      prog.innerHTML = (pb.go > 1 ? 'Round ' + pb.go + ' · ' : '') + '<b>' + pt.done + ' of ' + pt.total + '</b> answered' +
        (pb.go === 1 && pt.first ? ' · ' + pt.first + ' right first time' : '') + ' · ' + pct(pt.done, pt.total) + '%' +
        (pb.go > 1 && pb.firstTried ? ' · round 1: ' + pb.first + ' of ' + pb.firstTried + ' right first time' : '');
      dots.innerHTML = '';
      items.forEach(function (it, i) {
        var s = r.items[key(it)] || {};
        var b = h('button', 'dot' + (it.type === 'learn' ? ' is-learn' : '') + (i === n ? ' is-now' : '') +
          (s.first ? ' is-first' : s.ok ? ' is-ok' : s.shown ? ' is-shown' : s.seen && it.type === 'learn' ? ' is-ok' : ''), String(i + 1));
        b.type = 'button'; b.setAttribute('aria-label', 'Question ' + (i + 1) + (s.ok ? ', right' : s.shown ? ', answer shown' : ''));
        b.addEventListener('click', function () { show(i); });
        dots.appendChild(b);
      });
      var d = h('button', 'dot' + (n === items.length ? ' is-now' : ''), '✓'); d.type = 'button'; d.setAttribute('aria-label', 'Summary');
      d.addEventListener('click', function () { show(items.length); });
      dots.appendChild(d);
    }
    function show(i) {
      n = i;
      history.replaceState(null, '', '#/s/' + sid + '/' + (i + 1));
      paintDots();
      stage.innerHTML = '';
      if (i >= items.length) { stage.appendChild(summary()); return; }
      var it = items[i], k = key(it), work = workOf(k);
      var card = E.render(it, {
        state: r.items[k],
        work: work,
        onWork: function (w) { keepWork(k, w); },
        onResult: function (res) {
          if (res.ok || res.shown) card.dataset.done = '1';
          var s = r.items[k] || (r.items[k] = {});
          if (res.learn) { s.seen = 1; }
          else {
            s.t = (s.t || 0) + 1;
            if (res.ok) s.ok = 1;
            if (res.first && !s.shown && s.t === 1) s.first = 1;
            if (res.shown) s.shown = 1;
            s.at = Date.now();
          }
          r.at = Date.now(); save(); paintDots(); queueSync(sid);
        },
        onNext: function () { show(i + 1); window.scrollTo({ top: 0 }); }
      });
      var st0 = r.items[k];
      dressCard(card, it, m.unit, workDone(work) || !!(st0 && (st0.ok || st0.shown)));
      stage.appendChild(card);
      var f = card.querySelector('input.gap, .opt, .slot, .tile, .kwopt');
      if (f && !matchMedia('(pointer: coarse)').matches && it.type !== 'learn') { try { f.focus({ preventScroll: true }); } catch (e) {} }
    }
    function summary() {
      var t = tally(sid), tb = tallyBest(sid);
      if (t.done >= t.total) queueSync(sid, true);   /* finished: the records hear at once */
      var d = h('div', 'done');
      var firstNums = tb.go > 1
        ? (tb.firstTried ? '<div>' + tb.first + '/' + tb.firstTried + '<span>right first time in round 1</span></div>' : '')
        : '<div>' + t.first + '/' + t.total + '<span>right first time</span></div>';
      d.innerHTML = '<p class="eyebrow">' + T.esc(m.title) + (tb.go > 1 ? ' \u00b7 round ' + tb.go : '') + '</p><h2>' + (t.done >= t.total ? 'Set finished.' : 'Not finished yet.') + '</h2>' +
        '<div class="done__nums"><div>' + t.done + '/' + t.total + '<span>answered</span></div>' + firstNums + '</div>';
      var row = h('div', 'card__foot');
      /* only a round with answers in it can be started again */
      var again = tb.here ? h('button', 'btn', 'Start again') : null;
      if (again) {
        again.type = 'button';
        again.addEventListener('click', function () {
          if (!confirm('Start this set again?\n\nYour answers will be cleared from this page, so you can practise the questions again. Your record keeps everything you have already done.')) return;
          if (!newGo(sid)) return;
          r = rec(sid); save(); queueSync(sid, true); show(0);
          toast('Round ' + goOf(r) + ' has started. Your record keeps everything you did before.');
        });
      }
      var next = nextSet(sid);
      if (next) { var nx = h('a', 'btn btn--go', 'Next set: ' + T.esc(META.sets[next].title) + ' →'); nx.href = '#/s/' + next; row.appendChild(nx); }
      var bk = h('a', 'btn', u ? 'Back to the topic' : 'Back to the front'); bk.href = u ? '#/u/' + u.id : '#/';
      row.appendChild(bk); if (again) row.appendChild(again);
      /* Redo the ones you missed (Daniel, 8 Oct 2026): the questions of this round that were not right at the first try,
         again, as practice. Nothing a redo does is kept: the record, the dots and the teacher's page stay as they are. */
      var missed = missedNow();
      if (missed.length) {
        var rd = h('button', 'btn', 'Redo the ' + missed.length + ' you missed'); rd.type = 'button';
        rd.addEventListener('click', function () { redo(missed); });
        row.insertBefore(rd, row.firstChild);
      }
      d.appendChild(row);
      if (missed.length) d.appendChild(h('p', 'hint', 'Redo: practise again the ' + (missed.length === 1 ? 'question' : missed.length + ' questions') +
        ' you did not get right the first time. A redo does not change your record.'));
      if (t.done < t.total) d.appendChild(h('p', 'hint', 'Questions still open are shown as empty circles above.'));
      return d;
    }
    /* the questions of this round answered, but not right at the first try (answers shown count as missed) */
    function missedNow() {
      return items.filter(function (it) { if (it.type === 'learn') return false; var s = r.items[key(it)]; return s && (s.ok || s.shown || s.t) && !s.first; });
    }
    /* the redo: the same cards, fresh, one after another; right first time is counted here and shown at the end, never saved */
    function redo(list) {
      var j = 0, firstRight = 0;
      history.replaceState(null, '', '#/s/' + sid + '/' + (items.length + 1));
      function step() {
        stage.innerHTML = '';
        prog.innerHTML = '<b>Redo</b> · question ' + Math.min(j + 1, list.length) + ' of ' + list.length + ' · practice: your record does not change';
        dots.hidden = true;
        if (j >= list.length) {
          var e = h('div', 'done');
          e.innerHTML = '<p class="eyebrow">' + T.esc(m.title) + ' · redo</p><h2>Redo finished.</h2>' +
            '<div class="done__nums"><div>' + firstRight + '/' + list.length + '<span>right first time in this redo</span></div></div>';
          var row2 = h('div', 'card__foot');
          var more = missedRedo.length ? h('button', 'btn btn--go', 'Redo the ' + missedRedo.length + ' still missed') : null;
          if (more) { more.type = 'button'; var again2 = missedRedo.slice(); more.addEventListener('click', function () { redo(again2); }); row2.appendChild(more); }
          var back2 = h('button', 'btn', 'Back to the summary'); back2.type = 'button';
          back2.addEventListener('click', function () { dots.hidden = false; show(items.length); });
          row2.appendChild(back2);
          e.appendChild(row2); stage.appendChild(e);
          return;
        }
        var it = list[j], counted = false;
        var rc = E.render(it, {
          /* a card reports every check: its FIRST report says whether it was right at the first try */
          onResult: function (res) { if (res.ok || res.shown) rc.dataset.done = '1'; if (res.learn || counted) return; counted = true;
            if (res.first) firstRight++; else missedRedo.push(it); },
          onNext: function () { j++; step(); window.scrollTo({ top: 0 }); }
        });
        dressCard(rc, it, m.unit, false);
        stage.appendChild(rc);
      }
      var missedRedo = [];
      step();
    }
    show(n);
  }
  function nextSet(sid) {
    var m = META.sets[sid], u = m && META.units[m.unit];
    var list = u ? u.sets : (META.methodOrder || []);
    var i = list.indexOf(sid);
    return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  }

  /* ============================================================
     SIGNING IN — one sign-in for the whole site (js/signin.js, shared)
     ============================================================ */
  var SI = window.SignIn || null, CID = CFG.googleClientId || '';
  var me = SI ? SI.who() : null;
  var server = null;     /* what the teacher's spreadsheet said about this student */

  /* Accommodation (Daniel, 8 Oct 2026): a pupil the teacher gave it (the Students tab; english.mine says acc: 1, for this
     pupil only) gets two kinds of help nobody else gets. The engine explains what they got wrong after their SECOND wrong
     check of a card (AL_HELP.acc). And a choice of two languages, 한국어 or 中文 (Daniel: "most struggling students are
     chinese"; the pupil chooses), shows the meaning of the keywords on the screen in that language (AL_HELP.lang): on the
     Keywords pages and on a keyword card after it is answered (never before an answer: 142 Korean definitions name the
     keyword the English prompt hides, and the Chinese ones as often; the audit, 8 Oct 2026). The meanings come from
     js/data/ko.js and js/data/zh.js, which only these pupils fetch, each only when chosen. Off at first. The choice is kept
     under the pupil's own address: the next pupil on the computer never inherits it, however they signed in. */
  var LANG_PREF = 'bio-english-lab.lang', langAsked = {};
  var LANGS = {
    ko: { file: 'js/data/ko.js', g: 'AL_KO', tag: 'ko', name: '한국어', en: 'Korean', said: '한국어 뜻을 보여 줍니다. Korean meanings are on.' },
    zh: { file: 'js/data/zh.js', g: 'AL_ZH', tag: 'zh-Hans', name: '中文', en: 'Chinese', said: '显示中文意思。Chinese meanings are on.' } };
  function accOn() { return !!(me && server && server.ok && server.acc); }
  function langPref() {
    try {
      var o = JSON.parse(localStorage.getItem(LANG_PREF) || 'null');
      return o && me && o.who === String(me.email || '').toLowerCase() && LANGS[o.lang] ? o.lang : '';
    } catch (e) { return ''; }
  }
  function setLangPref(l) {
    try { if (l && me) localStorage.setItem(LANG_PREF, JSON.stringify({ who: String(me.email || '').toLowerCase(), lang: l })); else localStorage.removeItem(LANG_PREF); } catch (e) {}
  }
  window.AL_HELP = {
    get acc() { return accOn(); },
    get lang() { var l = accOn() ? langPref() : ''; return l && window[LANGS[l].g] ? l : ''; },
    get ko() { return this.lang === 'ko'; } };
  function paintKo(root) {          /* AL_KO_PAINT, the name the engine calls: it paints the chosen language, or none */
    var l = window.AL_HELP.lang, M = l ? window[LANGS[l].g] || {} : {};
    Array.prototype.forEach.call((root || document).querySelectorAll('.kogloss'), function (el) {
      var t = l ? M[el.getAttribute('data-kid')] : '';
      el.textContent = t || ''; el.hidden = !t;
      if (t) el.lang = LANGS[l].tag;   /* a Korean computer draws Chinese characters in Chinese shapes */
    });
  }
  window.AL_KO_PAINT = paintKo;
  function loadLang(l) {
    if (window[LANGS[l].g] || langAsked[l]) { paintKo(); return; }
    langAsked[l] = true;
    var sc = document.createElement('script');
    sc.src = LANGS[l].file + '?v=' + encodeURIComponent((window.AL && window.AL.v) || '');
    sc.onload = function () { paintKo(); };
    sc.onerror = function () { langAsked[l] = false; };
    document.head.appendChild(sc);
  }
  function accChanged() { var l = accOn() ? langPref() : ''; if (l) loadLang(l); else paintKo(); }
  function markLangs(group) {
    Array.prototype.forEach.call(group.querySelectorAll('.who__ko'), function (b) {
      var l = b.getAttribute('data-lang'), on = langPref() === l;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', LANGS[l].name + ': ' + LANGS[l].en + ' meanings of the keywords, ' + (on ? 'on' : 'off'));
    });
  }
  function paintWho() {
    var btn = document.getElementById('signinBtn'), card = document.getElementById('whoCard');
    if (!SI || !CID) { btn.hidden = true; card.hidden = true; return; }
    if (me) {
      card.hidden = false;
      card.innerHTML = '<span>Signed in as <b>' + T.esc((me.name || me.email).split(' ')[0]) + '</b></span><span class="' + syncClass() + '" id="syncState">' + T.esc(syncText()) + '</span>' +
        (server && server.teacher && server.teacherPage ? '<a class="who__t" href="' + T.esc(server.teacherPage) + '" target="_blank" rel="noopener">Teacher page</a>' : '');
      if (accOn()) {
        /* 한국어 · 中文: one press turns a language on, the same press again turns it off, the other one changes language */
        var langs = h('span', 'who__langs'); langs.setAttribute('role', 'group'); langs.setAttribute('aria-label', 'Meanings of the keywords in your language');
        Object.keys(LANGS).forEach(function (l) {
          var b = h('button', 'who__ko', LANGS[l].name); b.type = 'button'; b.lang = LANGS[l].tag; b.setAttribute('data-lang', l);
          b.addEventListener('click', function () {
            var on = langPref() !== l;
            setLangPref(on ? l : '');
            markLangs(langs);
            accChanged();
            toast(on ? LANGS[l].said : LANGS[l].en + ' meanings are off.');
          });
          langs.appendChild(b);
        });
        markLangs(langs);
        card.appendChild(langs);
      }
      var out = h('button', 'who__out', 'Sign out'); out.type = 'button';
      out.addEventListener('click', function () {
        /* send what is still waiting while this account's sign-in works: once signed out, it cannot be sent */
        if (Object.keys(pending).length && sendCreds()) flush();
        SI.out();
      });
      card.appendChild(out);
      /* the sign-in has expired and Google would not renew it without a click: its button stands beside the line that
         says so, and one press sends everything waiting (SI.on below; 6 Oct 2026) */
      if (syncState === 'stale') googleButton(btn); else { btn.hidden = true; btn.innerHTML = ''; }
    } else {
      card.hidden = true; googleButton(btn);
    }
  }
  function googleButton(btn) {
    btn.hidden = false; btn.innerHTML = '';
    SI.loaded(function (ok) {
      if (!ok || btn.hidden || (me && syncState !== 'stale')) return;
      /* on a phone, Google's small round button: the full one would push the site's name onto two lines */
      var small = window.matchMedia && matchMedia('(max-width: 560px)').matches;
      SI.button(btn, CID, small ? { type: 'icon', theme: 'filled_black', size: 'large', shape: 'circle', locale: 'en-GB' }
                                : { theme: 'filled_black', size: 'medium', text: 'signin_with', shape: 'pill', locale: 'en-GB' });
    }, 10000);
  }
  /* ---------- a shared computer ----------
     This browser's work belongs to the account it was last saved for. Another account signing in must not
     have it pushed into THEIR record (it is safe in its owner's already), so it leaves this browser first.
     Work done signed out, before anybody signed in here, has no owner yet and goes to the first account
     that signs in. "Clear this computer" (the front page, signed out) empties the browser by hand.
     It is safe in its owner's record only if every answer reached it: UNSENT_KEY says whether some has not
     (every answer sets it; a save the records took, with nothing left waiting, clears it), so the message
     the next account sees is true either way (30 Sep 2026). */
  var OWNER_KEY = 'bio-english-lab.owner', UNSENT_KEY = 'bio-english-lab.unsent';
  function markUnsent(on) { try { if (on) localStorage.setItem(UNSENT_KEY, '1'); else localStorage.removeItem(UNSENT_KEY); } catch (e) {} }
  function unsentHere() { try { return !!localStorage.getItem(UNSENT_KEY); } catch (e) { return true; } }
  function hasWork() { return Object.keys(P.sets).some(function (sid) { var r = P.sets[sid]; return r && ((r.items && Object.keys(r.items).length) || goOf(r) > 1); }) ||
    !!(P.words && Object.keys(P.words).length) || !!(P.work && Object.keys(P.work).length); }
  /* the pupil's words (P.words, P.wr) go with the rest: they belong to the same pupil (My words, 9 Nov 2026) */
  function clearHere() { P = { sets: {}, year: P.year }; save(); pending = {}; wordsServer = null; markUnsent(false); }
  /* Whose work THIS page holds in memory: the stored owner it was loaded with, then each pupil it is claimed for; a
     sign-out never clears it. Two tabs of the site share the stored owner, so another tab that has already claimed this
     browser for the next pupil hid the last pupil's work still in this page's memory, and it was sent with the next
     pupil's sign-in (the sign-in audit, 7 Oct 2026). */
  var pageOwner = '';
  try { pageOwner = localStorage.getItem(OWNER_KEY) || ''; } catch (e) {}
  function claimFor(email) {
    var was = '';
    try { was = localStorage.getItem(OWNER_KEY) || ''; } catch (e) {}
    if (email && pageOwner && pageOwner !== email && was === email) {
      /* another tab has claimed this browser for them already, and keeps their copy here: this page takes that copy, and
         lets the last pupil's go (it is in their record, or waits in their own tab) */
      P = load(); pending = {}; pageOwner = email;
      return;
    }
    if (email) pageOwner = email;
    if (was && email && was !== email && hasWork()) {
      var unsent = unsentHere() || Object.keys(pending).length > 0;
      clearHere();
      toast(unsent ? 'This computer had another student\u2019s work, and some of it may not have been saved to their record. It has been removed from this computer, and none of it was added to yours.'
                   : 'This computer had another student\u2019s work. It stays in their record; it was not added to yours.');
    }
    try { if (email) localStorage.setItem(OWNER_KEY, email); } catch (e) {}
  }
  /* The sign-in changed, here or in another tab of the site. Another account, or nobody, starts afresh. The same pupil with a
     new sign-in (Google's button pressed again, a renewal, the hub in another tab) sends what could not be sent while the
     old one had expired: the records first, then everything this browser holds (fetchMine). Until 6 Oct 2026 only another
     account did, so a pupil whose sign-in had expired had to sign out and in again before their teacher had their answers. */
  if (SI) SI.on(function (v) {
    var was = me && me.email, other = !v || v.email !== was;
    var again = !other && SI.fresh(v) && (syncState === 'stale' || !server || Object.keys(pending).length > 0 || unsentHere());
    me = v;
    /* another account, or nobody: the last pupil's answer goes BEFORE the corner is drawn, or the next pupil sees the last
       one's 한국어 switch until their own answer comes (the verification audit, 8 Oct 2026) */
    if (other) { server = null; record = null; wordsServer = null; wordsAskedAt = 0; }
    if (other || (again && syncState === 'stale')) syncState = 'idle';
    paintWho();
    if (v && other) {
      notListedSaid = false; claimFor(v.email);
      try { localStorage.removeItem(LANG_PREF); } catch (e) {}   /* the language is a pupil's own (kept under their address): the last one's goes */
      paintKo();
      redraw();         /* an open set holds the last pupil's record: draw it again on this pupil's (the audit, 8 Oct 2026) */
      fetchMine(); fetchRecord();
    }
    else if (again) { fetchMine(); if (!record) fetchRecord(); }
    if (!v) { server = null; record = null; paintKo(); redraw(); }
  });

  /* ---------- the student's own dashboard (the reflection system's record page) ----------
     Asked, never assumed: the labs' script says whether this student has reflected yet. */
  var REC = CFG.record || null, record = null;   /* null = not asked; {has:false} = nothing yet */
  /* Where My assessments lives now (reflection spec §40.78): each assessment has its own reflection copy, and the
     labs script hands over the newest copy's address with the record answer as `myAssessments`, as it does to the
     Biology Hub. Only an Apps Script student page is followed (the same test as the hub's js/hub.js newest());
     anything else, or no answer, keeps REC.url. */
  function newest(u) {
    u = String(u || '');
    return /^https:\/\/script\.google\.com\/(?:a\/macros\/[a-z0-9.-]+\/|macros\/)s\/[A-Za-z0-9_-]{20,}\/exec\?page=student$/.test(u) ? u : '';
  }
  function fetchRecord() {
    if (!REC || !REC.askUrl || !me || !SI) return;
    var live = SI.live();
    if (!live) { SI.renew(CID, function (v) { if (v) fetchRecord(); }); return; }
    fetch(REC.askUrl, { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'record', token: live.token }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return;
        if (!j.ok) { record = { has: false, why: j.why || '' }; }
        else {
          var reflected = Number(j.reflected != null ? j.reflected : j.count) || 0, unfinished = (j.unfinishedNames || []).length || Number(j.incomplete) || 0;
          record = { has: reflected + unfinished > 0, reflected: reflected, assessments: Number(j.assessments) || reflected, teacher: !!j.teacher,
                     practice: !!j.practice, onList: !!j.onList, url: newest(j.myAssessments) };
        }
        paintRecord();
      }).catch(function () {});
  }
  function recordLine() {
    if (!REC || !me || !record) return '';
    var url = record.url || REC.url;
    if (record.why === 'not a school account') return 'Your dashboard needs your …' + T.esc(REC.domain || 'school') + ' account.';
    /* practice (the labs, and this site) shows on the dashboard before any reflection (Sept 2026) */
    if (!record.has && record.practice) return 'Your practice so far is on <a href="' + T.esc(url) + '" target="_blank" rel="noopener">your dashboard</a>. After your first assessment reflection, it also shows which command words cost you marks.';
    /* on the class list: the dashboard is theirs from day one, with their homework and topics (2 Dec 2026, the labs script's
       `onList`; the hub's door opens it for the same pupil). Before 4 Dec 2026 this pupil read "You do not have a dashboard yet". */
    if (!record.has && record.onList) return 'Your homework and your topics are on <a href="' + T.esc(url) + '" target="_blank" rel="noopener">your dashboard</a>. After your first assessment reflection, it also shows which command words cost you marks.';
    if (!record.has) return 'You do not have a dashboard yet: it appears after your first assessment reflection. Until then, start with the three methods below.';
    /* straight to the Commands tab, which is the one that says which command words cost marks */
    return 'Your dashboard shows which command words cost you the most marks' +
      (record.assessments ? ' (' + record.reflected + ' of ' + record.assessments + ' assessments reflected)' : '') +
      '. <a href="' + T.esc(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'tab=commands') + '" target="_blank" rel="noopener">Open its Exam skills tab</a>, then practise those here first.';
  }
  function paintRecord() {
    var el = document.getElementById('recLine');
    if (el) { var t = recordLine(); el.innerHTML = t; el.hidden = !t; }
  }

  /* ---------- the teacher's spreadsheet ---------- */
  function syncOn() { return !!(CFG.submitUrl && SI); }
  /* What a call to the records carries: Google's sign-in while it is fresh, and the labs script's own pass (6 Oct 2026,
     js/signin.js), which goes on after Google's hour. Only ever for the pupil signed in here; null when there is neither. */
  function sendCreds() { var c = SI && SI.creds ? SI.creds() : null; return (c && me && c.email === me.email) ? c : null; }
  function post(body, leaving) {
    var opts = { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) };
    if (leaving) opts.keepalive = true;          /* the page is going: let the request outlive it */
    return fetch(CFG.submitUrl, opts)
      .then(function (r) { return r.ok ? r.json() : null; });
  }
  /* what a set looks like as one short string: per question 0 untouched, t tried, 1 right,
     f right first time, s answer shown */
  function snap(sid) {
    var m = META.sets[sid], r = P.sets[sid] || { items: {} };
    return (m.keys || []).map(function (k) { var s = r.items[k]; return !s ? '0' : s.first ? 'f' : s.ok ? '1' : s.shown ? 's' : s.t ? 't' : '0'; }).join('');
  }
  var pending = {}, syncTimer = null;
  /* what the sign-in card says about recording: a student must be able to see that their work
     reaches their teacher — there is no hand-in button, saving is automatic */
  var syncState = 'idle';   /* idle · saving · saved · failed · stale (the sign-in has expired: nothing can be sent) */
  function syncText() {
    if (!syncOn()) return 'progress kept in this browser';
    if (syncState === 'stale') return 'not sent yet: sign in again';
    if (!server) return syncState === 'failed' ? 'could not reach your teacher\u2019s records: kept in this browser' : 'recording…';
    if (!server.onList) return 'not on a class list yet — kept in this browser';
    if (syncState === 'saving') return 'saving…';
    if (syncState === 'failed') return 'could not save — will retry';
    /* "saved" only when the records have everything done here: answers waiting for their save say so (6 Oct 2026) */
    if (Object.keys(pending).length) return 'saving…';
    return syncState === 'saved' ? 'saved for your teacher \u2713' : 'saves as you go';
  }
  function syncClass() { return 'who__sync' + (syncState === 'stale' ? ' is-no' : ''); }
  function paintSync() { var el = document.getElementById('syncState'); if (el) { el.textContent = syncText(); el.className = syncClass(); } }
  /* into or out of "stale" draws the card again, because Google's button comes or goes with it */
  function setSync(st) { var flip = (syncState === 'stale') !== (st === 'stale'); syncState = st; if (flip) paintWho(); else paintSync(); }
  /* The sign-in has expired (Google's lasts an hour) and Google would not give a new one without a click. Nothing can be
     sent: the card says so, Google's button stands beside it (paintWho), and a message says it once, because the card is
     small. One press sends everything waiting (SI.on). Until 6 Oct 2026 the card went on saying "saved for your teacher". */
  function spent() {
    if (!me || !syncOn()) return;
    var first = syncState !== 'stale';
    setSync('stale');
    if (first) toast('Your sign-in has expired, so your teacher does not have your latest answers. Sign in again with your school Google account (at the top of the page) and your answers are sent. Nothing is lost.', 9000);
  }
  /* Two minutes after the last answer, one save carries everything since (`now` sends at once:
     a set finished, a sign-in, the page being left). Forty pupils on one script is comfortable
     at that pace; a save the records could not take goes again a minute later. */
  var SAVE_AFTER = 120000;
  /* the records said this account is not on a class list: nothing is sent until the next sign-in asks again
     (fetchMine), and it is said once — it used to be tried, and a message shown, every minute */
  var notListedSaid = false, answeredGen = 0;
  function notListed() { return !!(server && server.onList === false); }
  function queueSync(sid, now) {
    answeredGen++; markUnsent(true);           /* until a save the records take: see flush */
    if (!syncOn() || !me || notListed()) return;
    pending[sid] = true; paintSync();
    if (now) { clearTimeout(syncTimer); syncTimer = null; flush(); return; }
    if (!syncTimer) syncTimer = setTimeout(function () { syncTimer = null; flush(); }, SAVE_AFTER);
  }
  function flush(leaving) {
    var ids = Object.keys(pending); if (!ids.length) return;
    /* signed out: it waits for this browser's owner to sign in again (a new sign-in is never asked for here) */
    if (!me || notListed()) return;
    var c = sendCreds(), gen = answeredGen;
    if (!c) { SI.renew(CID, function (v) { if (v && sendCreds()) flush(); else spent(); }); return; }   /* never round again on nothing */
    pending = {};
    setSync('saving');
    var sets = {};
    /* this go's letters (snap) with its go, the first go (snap1) and the best ever: the records keep all three */
    ids.forEach(function (sid) {
      var t = tallyBest(sid), R = recordsOf(sid);
      sets[sid] = { done: t.done, first: t.first, total: t.total, snap: snap(sid), v: META.sets[sid].v,
                    go: R.go, snap1: lettersOf(sid, R.first), best: lettersOf(sid, R.best) };
    });
    post({ action: 'english.save', token: c.token, pass: c.pass, sets: sets, at: new Date().toISOString() }, leaving)
      .then(function (j) {
        if (j && !j.ok && /^not on your teacher/.test(String(j.why || ''))) {
          server = server || {}; server.onList = false; setSync('failed'); paintWho();
          if (!notListedSaid) { notListedSaid = true; toast('Your progress was not recorded: ' + j.why); }
          return;
        }
        if (!j || !j.ok) {
          ids.forEach(function (s) { pending[s] = true; });
          /* the records turned the sign-in away (its hour is up by Google's clock): sign in again. Tried again in a minute too,
             because Google's check can also fail for a moment */
          /* a refused pass (🔑) is dropped; then "sign in again" unless something good is left to send with */
          if (j && j.why === 'not signed in') { if (c.pass && SI.dropPass) SI.dropPass(c.pass); if (sendCreds()) setSync('failed'); else spent(); } else setSync('failed');
          clearTimeout(syncTimer); syncTimer = setTimeout(function () { syncTimer = null; flush(); }, 60000);
          if (j && j.why && j.why !== 'not signed in') toast('Your progress was not recorded: ' + j.why);
        }
        else { setSync('saved'); if (!Object.keys(pending).length && !Object.keys(WD()).length && gen === answeredGen) markUnsent(false); }
      })
      .catch(function () {
        ids.forEach(function (s) { pending[s] = true; }); setSync('failed');
        clearTimeout(syncTimer); syncTimer = setTimeout(function () { syncTimer = null; flush(); }, 60000);   /* "will retry" is true */
      });
  }
  addEventListener('pagehide', function () { if (Object.keys(pending).length) flush(true); if (Object.keys(WD()).length) flushWords(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && Object.keys(pending).length) flush(true); if (document.visibilityState === 'hidden' && Object.keys(WD()).length) flushWords(true); if (document.visibilityState === 'visible') wantWords(); });
  var mineAsking = '';     /* the account a records call is out for: one call at a time, and an answer for another account is dropped */
  function fetchMine() {
    if (!syncOn() || !me) return;
    var c = sendCreds();
    if (!c) { SI.renew(CID, function (v) { if (v && sendCreds()) fetchMine(); else spent(); }); return; }
    if (mineAsking === c.email) return;
    var asked = mineAsking = c.email;
    post({ action: 'english.mine', token: c.token, pass: c.pass }).then(function (j) {
      if (mineAsking === asked) mineAsking = '';
      if (!me || me.email !== asked) return;
      if (!j || !j.ok) { if (j && j.why === 'not signed in') { if (c.pass && SI.dropPass) SI.dropPass(c.pass); if (sendCreds()) setSync('failed'); else spent(); } else setSync('failed'); return; }
      server = j;
      setSync(syncState === 'saving' ? 'saving' : 'saved');
      paintWho(); accChanged(); fcLangLate();
      /* bring back progress made on another computer: only ever adds. A set the records hold on a NEWER
         go was started again elsewhere: this browser moves on too, keeping what it had in its first go and
         best. An OLDER go (or an older script that knows no goes) never reaches the page — its answers
         still count for the first go and the best. */
      var added = 0, newer = 0;
      Object.keys(j.sets || {}).forEach(function (sid) {
        var m = META.sets[sid], s = j.sets[sid]; if (!m || !s || s.v !== m.v) return;
        var r = rec(sid), sg = s.go > 1 ? Math.floor(s.go) : 1, lg = goOf(r);
        if (sg > lg) {
          var R0 = recordsOf(sid), g1 = {}, bst = {};
          m.keys.forEach(function (k) { if (R0.first[k] !== '0') g1[k] = R0.first[k]; if (R0.best[k] !== '0') bst[k] = R0.best[k]; });
          r.g1 = g1; r.best = bst; r.items = {}; r.go = sg; lg = sg; newer++;
        }
        r.best = r.best || {};
        if (s.best) foldLetters(sid, r.best, s.best);
        var here = s.here != null ? String(s.here) : String(s.snap || '');   /* this round */
        if (s.snap1) { if (lg > 1) { r.g1 = r.g1 || {}; foldLetters(sid, r.g1, s.snap1); } else foldLetters(sid, r.best, s.snap1); }
        /* an older round's letters count for the best only: only snap1 is ever the first round (the lab's rule too) */
        if (sg < lg) { foldLetters(sid, r.best, here); return; }
        if (!here) return;
        m.keys.forEach(function (k, i) {
          var c = here.charAt(i); if (!c || c === '0') return;
          var cur = r.items[k] || {};
          if (c === 'f' && !cur.first) { cur.first = 1; cur.ok = 1; added++; }
          else if (c === '1' && !cur.ok) { cur.ok = 1; added++; }
          else if (c === 's' && !cur.shown && !cur.ok) { cur.shown = 1; added++; }
          else if (c === 't' && !cur.t) { cur.t = 1; }
          r.items[k] = cur;
        });
      });
      if (added || newer) { save(); toast(newer ? 'Your record is back. A set was started again on another computer, so it is on its new round here too.' : 'Your answers from another computer are back.'); }
      else save();
      /* and the other way: work done in this browser before signing in has never been sent —
         queue every set with an answer in it (the server merge only ever adds, so nothing is lost) */
      var toSend = Object.keys(P.sets).filter(function (sid) { var r = P.sets[sid]; return META.sets[sid] && r && ((r.items && Object.keys(r.items).length) || goOf(r) > 1); });
      toSend.forEach(function (sid, i) { queueSync(sid, i === toSend.length - 1); });
      if (!/^#\/my\/cards/.test(location.hash)) redraw();   /* never in the middle of a round of My words' cards */
    }).catch(function () { if (mineAsking === asked) mineAsking = ''; if (me && me.email === asked) setSync('failed'); });
  }
  function paintHomework(host) {
    host.innerHTML = '';
    if (!server || !server.homework || !server.homework.length) return;
    var box = h('section', 'hw');
    box.appendChild(h('h2', 'hw__h', 'Your homework'));
    box.appendChild(h('p', 'hw__p', 'Your answers are saved for your teacher as you go. There is nothing to hand in: when a set reaches 100%, it is done.'));
    server.homework.forEach(function (hw) {
      var row = h('div', 'hw__row');
      var d = 0, t = 0;
      (hw.sets || []).forEach(function (s) { var x = hwDoneOf(s); d += x.done; t += x.total; });
      row.innerHTML = '<a href="#/hw/' + encodeURIComponent(hw.id) + '"><b>' + T.esc(hw.title) + '</b></a><span class="hw__due">due ' + T.esc(hw.due || '') + '</span><span>' + d + '/' + t + ' done</span>';
      box.appendChild(row);
    });
    host.appendChild(box);
  }
  function viewHomework(id) {
    main.innerHTML = '';
    var w = h('div', 'wrap');
    w.appendChild(h('a', 'back', '← Front page')).href = '#/';
    var hw = server && (server.homework || []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (!me) { w.appendChild(h('p', 'sec__p', 'Sign in with your school Google account (top right) to see this homework.')); main.appendChild(w); return; }
    if (!hw) { w.appendChild(h('p', 'sec__p', server ? 'This homework was not found for your account.' : 'Loading your homework…')); main.appendChild(w); return; }
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">Homework · due ' + T.esc(hw.due || '') + '</p><h1 class="uhead__t">' + T.esc(hw.title) + '</h1>'));
    var key = h('div', ''); key.innerHTML = HW_KEY; w.appendChild(key.firstChild);
    var sec = h('section', 'kind');
    (hw.sets || []).forEach(function (sid) {
      var m = META.sets[sid]; if (!m) return;
      var t = hwDoneOf(sid), u = META.units[m.unit], hws = hwStateOf(sid);   /* the homework count: the same as its colour */
      var a = h('a', 'set' + (hws ? ' set--hw set--hw-' + hws : '')); a.href = '#/s/' + sid;
      a.innerHTML = '<span><span class="set__t">' + (u ? 'Topic ' + T.esc(u.n) + ' · ' : '') + T.esc(m.title) + '</span><br>' + hwPill(hws) + ' <span class="set__s">' + t.total + ' questions</span><span class="pbar"><i style="width:' + pct(t.done, t.total) + '%"></i></span></span><span class="set__go">' + (t.done >= t.total ? 'Done' : t.done ? 'Carry on' : 'Start') + ' →</span>';
      sec.appendChild(a);
    });
    w.appendChild(sec); main.appendChild(w);
  }


  /* ============================================================
     MY WORDS — the pupil's own keywords and their flashcards (9 Nov 2026)
     Daniel: "the idea is to allow them to generate and personalise the lists of keyword/flashcards", from the words they
     choose while they study, not only the words their reflections rate. Three lists, the reflection's own names: I do not
     know these yet (n), I partly know these (r), I know these (y).
       · P.words  { <keyword id>: [list n|r|y|x, when (s), from] }: the pupil's moves; x = taken out of the list. from = where the
                  word first came from: "w" a topic's keyword list (＋), "q" a word looked up on a question (26 Nov 2026), "r" a
                  reflection. Kept in this browser with the rest
                  of P (so a shared computer's next pupil never inherits it: claimFor, clearHere) and, signed in, in the labs
                  script (words.save / words.mine; the ✍️ Bio English tab's My words column), so every computer has it.
       · P.wd     { <keyword id>: true }: the moves not yet in the records (sent next time if the page closed first).
       · P.wr     { refl: [[word as written, n|r|y, when (ms)]], on, at, who, onList, skew }: the words their reflections rated, as words.mine
                  read them from the Student Progress Tracker (kept here for the next visit; asked again after ten minutes).
     A reflection's word goes on its keyword card by _vocabCardIndex_/_vocabCardsFor_ below: a COPY of the reflection's
     own (its Code.gs; harness check_vocab_lists.mjs keeps the two the same), over EVERY keyword (the topic pages' and
     meta.wordsMore), as the reflection reads them. Between a reflection's rating and a move the newest wins, the rule
     of My assessments (Daniel, 8 Oct 2026: "The newest choice wins").
     The flashcards: the word first, with its sounds (js/say.js: Cambridge Dictionary's UK and US recordings, played from
     Cambridge, Daniel's choice of 8 Nov 2026; Daniel, 9 Nov 2026: "link the audios from the cambridge website to the
     flashcards too"); the pupil says what it means, turns the card, and says how well they knew it, which moves the word.
     A word they did not know comes again three cards later (three times at most), a word they partly knew once more at
     the end, so the round ends with the words they know.
     ============================================================ */
  var MW_LISTS = [['n', 'I do not know these yet'], ['r', 'I partly know these'], ['y', 'I know these']];
  /* Quick, and few reads (the audit of 9 Nov 2026; Daniel: "readily and quickly saved … resyncing with the spreadsheet, but that
     doesn't happen all the time"): a move goes to the records 3 s later at most (later moves join it), and as the page is
     hidden or left; the moves not yet sent are kept with P (P.wd), so a page closed too soon sends them next time; a failure
     tries again 30 s later and says so. words.mine is asked when this browser has not asked for ten minutes (P.wr.at, kept
     with P, so a new page or a reload does not ask again), for another account, after the browser was emptied (cookies
     cleared: everything comes back from the records), or when a lab saved a move since ("biology.mywords.saved", { who, t,
     by }: each side writes it after a save, the other reads it). Times use the server's clock (P.wr.skew). */
  var wordsTimer = null, wordsServer = null, wordsAsking = '', wordsAskedAt = 0, WORDS_SAVE_AFTER = 3000, wordsFailed = false, WORDS_SAID = 'biology.mywords.saved';
  function WD() { if (!P.wd || typeof P.wd !== 'object' || Array.isArray(P.wd)) P.wd = {}; return P.wd; }   /* the moves not yet in the records */
  function wordsSaid() { try { var o = JSON.parse(localStorage.getItem(WORDS_SAID) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  /* seconds to add to this computer's clock (the server's `now`); under two minutes counts as none */
  function wordsSkew(j) { var k = j && j.now > 1500000000 ? Math.round(j.now - Date.now() / 1000) : 0; return Math.abs(k) < 120 ? 0 : k; }
  var KWX = null, KWI = null;
  /* every keyword the site has, by id: the topic pages' lists, then the ones on no topic page */
  function kwAll() {
    if (KWX) return KWX;
    KWX = {};
    Object.keys(META.words || {}).forEach(function (uid) {
      var u = META.units[uid];
      (META.words[uid] || []).forEach(function (x) { if (!KWX[x.id]) KWX[x.id] = { id: x.id, t: x.t, d: x.d, ko: x.ko, sup: x.sup, uid: uid, n: u ? String(u.n) : '' }; });
    });
    (META.wordsMore || []).forEach(function (x) { if (!KWX[x.id]) KWX[x.id] = { id: x.id, t: x.t, d: x.d, ko: x.ko, sup: x.sup, uid: '', n: x.tp ? String(x.tp) : '', ib: !!x.ib }; });
    /* part 2: the labs' glossary words that are no keyword, each a card of its own (meta.gloss, "g.<word>") */
    Object.keys(META.gloss || {}).forEach(function (id) { var g = META.gloss[id]; if (!KWX[id]) KWX[id] = { id: id, t: g.t, d: g.d, ko: '', sup: g.sup, uid: '', n: '', gl: true }; });
    /* the Write-Up Lab's own keyword cards (10 Dec 2026, meta.wu): in My words only, never found by Look up a word */
    Object.keys(META.wu || {}).forEach(function (id) { var g = META.wu[id]; if (!KWX[id]) KWX[id] = { id: id, t: g.t, d: g.d, ko: '', sup: false, uid: '', n: '', gl: true, wu: true, ib: !!g.ib }; });
    return KWX;
  }
  /* the topic to name for a keyword met in topic `here`: its card's topic, unless that comes after `here` and an earlier
     topic's syllabus statements already teach it (meta.firstAt, from tools/build.mjs; Daniel, 26 Nov 2026: root hair cells
     are Topic 2's specialised cells, though their card is in Topic 8). Null for a word with no topic (IB, glossary). */
  var UPLACE = null;
  function taughtIn(id, here) {
    var x = kwAll()[id]; if (!x || !x.uid) return null;
    if (!UPLACE) { UPLACE = {}; var i = 0; (META.years || []).forEach(function (Y) { (Y.units || []).forEach(function (u) { UPLACE[u] = i++; }); }); }
    var f = (META.firstAt || {})[id], at = f && here && UPLACE[x.uid] > UPLACE[here] ? f : x.uid;
    return META.units[at] || null;
  }
  /* the name a word is said by: "Alveoli (singular: alveolus)" is said "alveoli" */
  function sayTerm(t) { return String(t).replace(/\s*\(.*$/, '').trim(); }

  /* ---- the reflection's matcher: a COPY of the reflection's Code.gs, kept the same by check_vocab_lists.mjs ---- */
  function _vocabCardIndex_(cards) {
    function low(x) { return String(x || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim(); }
    function one(x) { return x.replace(/ies$/, "y").replace(/([^s])s$/, "$1"); }
    function head(en) { return low(en).replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim(); }
    function brackets(en) {   // the brackets that END the name; "Ethanol (emulsion) test": "emulsion" is part of the name, not another one
      var s = low(en), out = [], re = /\(([^)]*)\)/g, m;
      while ((m = re.exec(s))) if (/^(?:\s*\([^)]*\))*\s*$/.test(s.slice(re.lastIndex))) out.push(m[1].trim());
      return out;
    }
    var exact = {}, alias = {}, bracketUse = {}, headUse = {};
    function add(map, k, id) { if (!k) return; if (!map[k]) map[k] = []; if (map[k].indexOf(id) < 0) map[k].push(id); }
    (cards || []).forEach(function (c) {
      if (!c || !c.id) return;
      var h = one(head(c.en)); headUse[h] = (headUse[h] || 0) + 1;
      brackets(c.en).forEach(function (t) { var k = one(t); bracketUse[k] = (bracketUse[k] || 0) + 1; });
    });
    (cards || []).forEach(function (c) {
      if (!c || !c.id) return;
      var h = head(c.en);
      add(exact, one(h), c.id);
      add(exact, one(low(c.id).replace(/_/g, " ")), c.id);
      brackets(c.en).forEach(function (t) {
        var m = t.match(/^(?:singular|plural)\s*:\s*(.+)$/);
        if (m) { add(alias, one(m[1].trim()), c.id); return; }
        if (/[\/:]/.test(t) || t === "ib" || /^(?:in|of|on|at|to|for|from|with|between|and|or|the|a|an|e\.g\.?|eg|types?)\b/.test(t)) return;
        if (bracketUse[one(t)] > 1 || headUse[one(h)] > 1) return;
        add(alias, one(t), c.id);
      });
    });
    return { exact: exact, alias: alias };
  }
  function _vocabCardsFor_(word, index) {
    var w = String(word || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
    if (!w || !index) return [];
    var k = w.replace(/ies$/, "y").replace(/([^s])s$/, "$1");
    return (index.exact[k] || index.alias[k] || []).slice();
  }
  /* over the keywords only, as the reflection matches (never the glossary's own cards) */
  function kwIndex() { if (!KWI) { var K = kwAll(); KWI = _vocabCardIndex_(Object.keys(K).filter(function (id) { return !K[id].gl; }).map(function (id) { return { id: id, en: K[id].t }; })); } return KWI; }
  /* "l:gas-exchange-lab" → "Gas Exchange Lab"; the Write-Up Lab keeps its hyphen (10 Dec 2026: "Gas-exchange Lab" before) */
  function labName(from) {
    var l = String(from || '').replace(/^l:/, '').replace(/-lab$/, '');
    if (!l) return 'a lab';
    return l === 'write-up' ? 'Write-Up Lab' : l.split('-').map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join(' ') + ' Lab';
  }
  /* the reflections' words on their cards: [[id, n|r|y, ms]], and the words with no card */
  function reflWords() {
    var out = [], none = [], wr = P.wr && P.wr.refl ? P.wr.refl : [];
    if (!wr.length) return { ids: out, none: none };
    var idx = kwIndex();
    wr.forEach(function (r) {
      var ids = _vocabCardsFor_(r[0], idx);
      if (!ids.length) none.push(r[0]);
      ids.forEach(function (id) { out.push([id, r[1], +r[2] || 0]); });
    });
    return { ids: out, none: none };
  }
  /* the pupil's words now: { id: { b, at (ms), from } }, the newest choice of each, without the words taken out */
  function myWords() {
    var K = kwAll(), out = {}, mine = P.words || {};
    Object.keys(mine).forEach(function (id) { var x = mine[id]; if (x) out[id] = { b: x[0], at: (+x[1] || 0) * 1000, from: x[2] || '' }; });
    reflWords().ids.forEach(function (r) { var cur = out[r[0]]; if (!cur || cur.at < r[2]) out[r[0]] = { b: r[1], at: r[2], from: 'r' }; });
    Object.keys(out).forEach(function (id) { if (out[id].b === 'x' || !K[id] || !/^[nry]$/.test(out[id].b)) delete out[id]; });
    return out;
  }
  function mwCount(lists) { var m = myWords(); return Object.keys(m).filter(function (id) { return lists.indexOf(m[id].b) >= 0; }).length; }
  /* one move: the time never goes backwards for a word, so two quick presses keep their order on the server too */
  function setWord(id, b, from) {
    if (!kwAll()[id]) return;
    P.words = P.words || {};
    var was = P.words[id], cur = myWords()[id], now = Math.floor(Date.now() / 1000) + ((P.wr && P.wr.skew) || 0);
    var t = Math.min(now + 250, Math.max(now, was ? (+was[1] || 0) + 1 : 0, cur ? Math.floor(cur.at / 1000) + 1 : 0));   /* the records take no time far ahead */
    P.words[id] = [b, t, from || (cur && cur.from) || (was && was[2]) || 'w'];
    WD()[id] = true; save(); markUnsent(true);   /* the move and its "not sent yet" kept together */
    queueWords(false);
  }
  function toggleWord(id) {
    var cur = myWords()[id];
    if (cur) { setWord(id, 'x'); toast('Removed from My words.'); }
    else { setWord(id, 'n', 'w'); toast('Added to My words: “I do not know these yet”.'); }
    paintAdds(); paintMwLine();
  }
  function addBtn(id) {
    var on = !!myWords()[id];
    return ' <button type="button" class="mw__add" data-add="' + T.esc(id) + '" aria-pressed="' + on + '">' + (on ? '✓ In My words' : '＋ My words') + '</button>';
  }
  function paintAdds() {
    var m = myWords();
    Array.prototype.forEach.call(document.querySelectorAll('.mw__add'), function (b) {
      var on = !!m[b.getAttribute('data-add')];
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '✓ In My words' : '＋ My words';
    });
  }
  function paintMwLine() {
    var el = document.getElementById('mwLine'); if (!el) return;
    var n = Object.keys(myWords()).length;
    el.innerHTML = 'Press <b>＋ My words</b> beside a word to learn it with your own flashcards. ' +
      '<a class="wordslink" href="#/my">My words' + (n ? ' (' + n + ')' : '') + ' →</a>';
  }
  function paintMwBanner() {
    var el = document.getElementById('mwBanner'); if (!el) return;
    var n = mwCount(['n', 'r']);
    el.innerHTML = n ? '<a class="review review--mw" href="#/my/cards"><b>My words · ' + n + ' to practise</b><span>Read the word, say what it means, then turn the card.</span><span class="review__go">Start →</span></a>' : '';
  }
  /* ============================================================
     WORDS ON THE CARDS (26 Nov 2026) — dressCard(card, item, unit, done) on every question card (a set, a redo, Review).
     1. A word from a LATER topic (meta.later, from tools/build.mjs: Topic 1's questions use MRSA, Topic 15's keyword) has a
        dotted line under it where the card's own text uses it (its first use on the card); a tap shows what it means, the
        topic that teaches it, its sounds and ＋ My words. Daniel: "terms from future topics like MRSA … add an explanation
        … so that they can use them and understand them". Only in plain text: in a button a tap still chooses the answer.
     2. "Look up a word" on every card (pupils: "I cannot select any of the words here and add them to my word list";
        Daniel: "you cannot highlight all of the words. That would be very annoying"): one press, and every word on the
        card can be tapped, the options' words too (a tap then chooses nothing). A keyword shows its meaning and ＋ My words;
        any other word, the Cambridge Dictionary (English, and English–Korean), since only keywords have checked meanings
        for the flashcards. "Done", Check or any button under the card ends it.
     Never the answer: until the card is checked or its answer shown, a word that IS its answer (a keyword card's keyword and
     its options, a gap's words) shows no meaning and no Korean name, only ＋ My words.
     ============================================================ */
  var LU_INDEX = null, LU_POP = null;
  /* the same words in the same order as tools/build.mjs's finder, so the page marks what the build found */
  function luIndex() {
    if (!LU_INDEX) { var K = kwAll(); LU_INDEX = T.termIndex(Object.keys(K).filter(function (id) { return !K[id].wu; }).map(function (id) { return { id: id, t: K[id].t }; })); }
    return LU_INDEX;
  }
  function answerOf(item) {
    var words = [];
    if (item.type === 'kw') words = [item.key].concat(item.accept || [], item.input === 'choose' ? (item.opts || []) : []);
    (String(item.text || '') + ' ' + (item.frames || []).join(' ')).replace(/\{\{([^}]+)\}\}/g, function (_, a) { words = words.concat(a.split('|')); return ''; });
    var ids = {};
    words.forEach(function (w) { T.findTerms(String(w), luIndex()).forEach(function (hit) { hit.ids.forEach(function (id) { ids[id] = 1; }); }); });
    return { ids: ids, words: words.map(function (w) { return T.norm(w); }) };
  }
  /* text the pupil reads, never what they type or press under the card */
  var LU_SKIP = 'input,textarea,select,option,script,style,.card__top,.card__foot,.card__next,.verdict,.lu-bar,.lu-hint,.lu-later,.lu-t,.mw__add,.say,.kogloss,.spell';
  function luTextNodes(root, inButtons) {
    var out = [], tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = tw.nextNode())) {
      if (!/[A-Za-z]/.test(n.nodeValue)) continue;
      var el = n.parentNode;
      if (!el || !el.closest || el.closest(LU_SKIP)) continue;
      if (!inButtons && el.closest('button,label,[role="button"],a')) continue;
      out.push(n);
    }
    return out;
  }
  function luQuiet(card, fn) { var L = card.__lu; if (L.mo) L.mo.disconnect(); try { fn(); } finally { if (L.mo) L.mo.observe(card, { childList: true, subtree: true }); } }
  /* 1. the later topic's words, each at its first use on the card */
  function luMarkLater(card) {
    var L = card.__lu; if (!L.later) return;
    luTextNodes(card, false).forEach(function (n) {
      var hits = T.findTerms(n.nodeValue, luIndex()).filter(function (hit) {
        return hit.ids.some(function (id) { return L.later[id]; }) && !card.querySelector('.lu-later[data-id="' + hit.id + '"]');
      });
      if (!hits.length) return;
      var text = n.nodeValue, frag = document.createDocumentFragment(), from = 0, used = {};
      hits.forEach(function (hit) {
        if (used[hit.id]) return; used[hit.id] = 1;
        frag.appendChild(document.createTextNode(text.slice(from, hit.at)));
        var sp = document.createElement('span');
        sp.className = 'lu-later'; sp.tabIndex = 0; sp.setAttribute('role', 'button');
        sp.setAttribute('data-id', hit.id); sp.setAttribute('data-ids', hit.ids.join(' '));
        sp.setAttribute('aria-label', hit.text + ': a word from a later topic. Show its meaning');
        sp.textContent = text.slice(hit.at, hit.end);
        frag.appendChild(sp); from = hit.end;
      });
      frag.appendChild(document.createTextNode(text.slice(from)));
      n.parentNode.replaceChild(frag, n);
    });
  }
  /* 2. look-up: every word of the card made tappable, a keyword (of one or more words) as one piece */
  function luWrap(card) {
    /* a drop-down's choices cannot be tapped inside it: while look-up is on they are written out under its sentence */
    Array.prototype.forEach.call(card.querySelectorAll('select'), function (sel, i) {
      if (sel.getAttribute('data-lu')) return;
      var opts = Array.prototype.filter.call(sel.options, function (o) { return o.value !== ''; }).map(function (o) { return o.text; });
      if (!opts.length) return;
      sel.setAttribute('data-lu', '1');
      var box = sel.closest('p,li') || sel.parentNode, line = document.createElement('p'), after = box;
      while (after.nextSibling && after.nextSibling.classList && after.nextSibling.classList.contains('lu-opts')) after = after.nextSibling;   /* in order: 1, 2 … */
      line.className = 'lu-opts lu-tmp';
      line.textContent = 'Choice ' + (i + 1) + ': ' + opts.join(' · ');
      box.parentNode.insertBefore(line, after.nextSibling);
    });
    var re = /[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*[A-Za-zÀ-ÿ]|[A-Za-z]/g;
    luTextNodes(card, true).forEach(function (n) {
      var text = n.nodeValue, hits = T.findTerms(text, luIndex()), wrap = document.createElement('span'), from = 0;
      wrap.className = 'lu-t';
      function piece(str, ids) {
        var w = document.createElement('span');
        w.className = 'lu-w' + (ids ? ' lu-k' : ''); w.tabIndex = 0; w.setAttribute('role', 'button');
        if (ids) w.setAttribute('data-ids', ids.join(' '));
        w.textContent = str; wrap.appendChild(w);
      }
      function plain(str) {
        var last = 0, m; re.lastIndex = 0;
        while ((m = re.exec(str))) {
          if (m.index > last) wrap.appendChild(document.createTextNode(str.slice(last, m.index)));
          piece(m[0], null); last = m.index + m[0].length;
        }
        if (last < str.length) wrap.appendChild(document.createTextNode(str.slice(last)));
      }
      hits.forEach(function (hit) { plain(text.slice(from, hit.at)); piece(text.slice(hit.at, hit.end), hit.ids); from = hit.end; });
      plain(text.slice(from));
      n.parentNode.replaceChild(wrap, n);
    });
  }
  function luUnwrap(card) {
    Array.prototype.forEach.call(card.querySelectorAll('.lu-tmp'), function (x) { x.parentNode.removeChild(x); });
    Array.prototype.forEach.call(card.querySelectorAll('select[data-lu]'), function (x) { x.removeAttribute('data-lu'); });
    Array.prototype.forEach.call(card.querySelectorAll('.lu-t'), function (x) {
      var p = x.parentNode; p.replaceChild(document.createTextNode(x.textContent), x); p.normalize();
    });
  }
  function luSet(card, on) {
    var L = card.__lu; if (!!L.on === !!on) return;
    L.on = !!on;
    luQuiet(card, function () {
      L.btn.textContent = on ? 'Look-up is on' : 'Look up a word';
      L.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      L.hint.hidden = !on;
      card.classList.toggle('is-lookup', !!on);
      if (on) luWrap(card); else { luUnwrap(card); luClose(); }
    });
  }
  function luCloseOnOutside(e) { if (LU_POP && !LU_POP.contains(e.target) && !(e.target.closest && e.target.closest('.lu-w,.lu-later'))) luClose(); }
  function luKey(e) { if (e.key === 'Escape') luClose(); }
  function luClose() {
    if (LU_POP && LU_POP.parentNode) LU_POP.parentNode.removeChild(LU_POP);
    LU_POP = null;
    document.removeEventListener('keydown', luKey); document.removeEventListener('click', luCloseOnOutside, true);
  }
  /* the meaning box's choice of list (Daniel, 26 Nov 2026: "you can't choose where to place it into the i don't know or half
     way know sections"): the three lists in the words and order of My words' own page, the chosen one pressed */
  function rateHTML(id) {
    var cur = myWords()[id];
    return '<span class="lu-rate__l">' + (cur ? 'In My words:' : 'Put it in My words:') + '</span>' +
      [['y', '\u2713 I know it'], ['r', '~ I partly know it'], ['n', '\u2715 I do not know it']].map(function (o) {
        return '<button type="button" class="lu-rate__b lu-rate__b--' + o[0] + '" data-rate="' + o[0] + '" aria-pressed="' + (!!cur && cur.b === o[0]) + '">' + o[1] + '</button>';
      }).join('') + (cur ? '<button type="button" class="lu-rate__x" data-rate="x">Remove</button>' : '');
  }
  function dict(word, kind) { return 'https://dictionary.cambridge.org/search/direct/?datasetsearch=' + kind + '&q=' + encodeURIComponent(String(word).toLowerCase()); }
  /* the meaning box: at the foot of the screen, over nothing the pupil needs while reading it */
  function luShow(card, word, ids) {
    luClose();
    var L = card.__lu, K = kwAll(), done = card.dataset.done === '1';
    var secret = !done && (ids.some(function (id) { return L.secret.ids[id]; }) || L.secret.words.indexOf(T.norm(word)) >= 0);
    var box = h('div', 'lu-pop'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'The meaning of ' + word);
    var html = '<button type="button" class="lu-pop__x" aria-label="Close">✕</button>';
    var known = ids.filter(function (id) { return K[id]; });
    known.forEach(function (id) {
      var x = K[id], u = taughtIn(id, L.unit), later = L.later && L.later[id];
      var where = u ? 'Topic ' + T.esc(u.n) + ': ' + T.esc(u.title) + ' (Year ' + T.esc(String(u.year)) + ')' : x.ib ? 'Beyond IGCSE: an IB word' : x.gl ? 'From the labs’ glossary' : '';
      html += '<div class="lu-pop__w"><p class="lu-pop__t"><b>' + T.esc(x.t) + '</b>' +
        (!secret && x.ko && CFG.koreanGloss !== false ? ' <span class="words__ko" lang="ko">' + T.esc(x.ko) + '</span>' : '') +
        (window.Say ? window.Say.html(sayTerm(x.t)) : '') + '</p>' +
        (later ? '<p class="lu-pop__from">A word from a later topic. You will learn it in ' + where + '. For now, this is what it means:</p>'
               : where ? '<p class="lu-pop__from">' + where + '</p>' : '') +
        (secret ? '<p class="lu-pop__d">This word is part of the answer to this question, so its meaning shows after you check your answer.</p>'
                : '<p class="lu-pop__d">' + T.esc(x.d) + '<span class="words__kodef kogloss" lang="ko" data-kid="' + T.esc(id) + '" hidden></span></p>') +
        '<div class="lu-rate" role="group" aria-label="Put ' + T.esc(x.t) + ' in My words" data-id="' + T.esc(id) + '">' + rateHTML(id) + '</div></div>';
    });
    if (!known.length) {
      html += '<div class="lu-pop__w"><p class="lu-pop__t"><b>' + T.esc(word) + '</b></p>' +
        (secret ? '<p class="lu-pop__d">This word is part of the answer to this question. Look it up after you check your answer.</p>'
                : '<p class="lu-pop__d">This word is not in the keyword list, so it cannot go on your flashcards. The Cambridge Dictionary explains it:</p>' +
                  '<p class="lu-pop__links"><a href="' + dict(word, 'english') + '" target="_blank" rel="noopener">English ↗</a>' +
                  '<a href="' + dict(word, 'english-korean') + '" target="_blank" rel="noopener" lang="ko">English–Korean ↗</a></p>') + '</div>';
    }
    box.innerHTML = html;
    box.addEventListener('click', function (e) {
      if (e.target.closest('.lu-pop__x')) { luClose(); return; }
      var rb = e.target.closest('[data-rate]'); if (!rb) return;
      var row = rb.closest('.lu-rate'), id = row.getAttribute('data-id'), mv = rb.getAttribute('data-rate'), had = !!myWords()[id];
      if (mv === 'x') { setWord(id, 'x'); toast('Removed from My words.'); }
      else {
        setWord(id, mv, had || (P.words && P.words[id]) ? undefined : 'q');   /* a word met on a question; one already listed keeps where it came from */
        toast('In My words: \u201c' + MW_LISTS.filter(function (l) { return l[0] === mv; })[0][1] + '\u201d.');
      }
      row.innerHTML = rateHTML(id);
      paintAdds(); paintMwLine();
    });
    document.body.appendChild(box); LU_POP = box;
    paintKo(box);
    setTimeout(function () { document.addEventListener('click', luCloseOnOutside, true); }, 0);
    document.addEventListener('keydown', luKey);
    try { box.querySelector('.lu-pop__x').focus({ preventScroll: true }); } catch (e) {}
  }
  function dressCard(card, item, unit, done) {
    if (!card || !card.querySelector) return;
    var top = card.querySelector('.card__top');
    var laterIds = ((META.later || {})[unit] || []), later = null;
    if (laterIds.length) { later = {}; laterIds.forEach(function (id) { later[id] = 1; }); }
    var L = card.__lu = { later: later, secret: answerOf(item), on: false, mo: null, unit: unit };
    if (done) card.dataset.done = '1';
    if (top) {
      var bar = h('span', 'lu-bar'), b = h('button', 'lu-btn', 'Look up a word');
      b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      bar.appendChild(b); top.appendChild(bar); L.btn = b;
      /* The top button only turns look-up ON; Done, in the line under it, turns it off (Daniel, 26 Nov 2026: "when pressing
         look up the word many times it blinks back to not showing the terms underlined and it is very annoying": the same
         button used to say Done and switch it off at every second press). */
      L.hint = h('div', 'lu-hint', '<span>Tap a word to see what it means, and to put it in My words.</span>');
      var done = h('button', 'lu-done', 'Done'); done.type = 'button'; done.setAttribute('aria-label', 'Done looking up words: answer the question');
      L.hint.appendChild(done);
      L.hint.hidden = true; top.parentNode.insertBefore(L.hint, top.nextSibling);
      b.addEventListener('click', function (e) { e.stopPropagation(); luSet(card, true); });
      done.addEventListener('click', function (e) { e.stopPropagation(); luSet(card, false); try { b.focus({ preventScroll: true }); } catch (x) {} });
    }
    function open(el) {
      var ids = (el.getAttribute('data-ids') || '').split(' ').filter(Boolean);
      luShow(card, el.textContent, ids);
    }
    card.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('.lu-bar,.lu-hint')) return;
      var lw = t.closest('.lu-later') || (L.on && t.closest('.lu-w'));
      if (lw) { e.preventDefault(); e.stopPropagation(); open(lw); return; }
      if (!L.on) return;
      if (t.closest('.card__foot,.card__next')) { luSet(card, false); return; }   /* Check, Next …: the question again */
      if (t.closest('input,textarea')) return;
      e.preventDefault(); e.stopPropagation();                                      /* while looking up, a tap chooses nothing */
    }, true);
    card.addEventListener('mousedown', function (e) { if (L.on && e.target && e.target.closest && e.target.closest('select')) e.preventDefault(); }, true);
    card.addEventListener('keydown', function (e) {
      var t = e.target;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && (t.classList.contains('lu-later') || (L.on && t.classList.contains('lu-w')))) { e.preventDefault(); open(t); }
    });
    luQuiet(card, function () { luMarkLater(card); });
    /* a check writes its feedback, an exam question its next step: mark the new text too (and, while looking up, wrap it) */
    if (window.MutationObserver) {
      var pend = false;
      L.mo = new MutationObserver(function () {
        if (pend) return; pend = true;
        setTimeout(function () { pend = false; luQuiet(card, function () { luMarkLater(card); if (L.on) luWrap(card); }); }, 0);
      });
      L.mo.observe(card, { childList: true, subtree: true });
    }
  }

  /* ---- the records: words.save and words.mine (the labs script) ---- */
  function wordsOnList() { return !(wordsServer && wordsServer.onList === false) && !notListed(); }
  function queueWords(now) {
    if (!syncOn() || !me || !wordsOnList()) return;
    if (now) { clearTimeout(wordsTimer); wordsTimer = null; flushWords(); return; }
    if (!wordsTimer) wordsTimer = setTimeout(function () { wordsTimer = null; flushWords(); }, WORDS_SAVE_AFTER);
  }
  /* the server's list joins this browser's, word by word, the newest move winning (the rule words.save keeps) */
  function adoptWords(sw) {
    var changed = 0; P.words = P.words || {};
    Object.keys(sw || {}).forEach(function (id) {
      var x = sw[id], here = P.words[id];
      if (!Array.isArray(x) || !/^[nryx]$/.test(String(x[0]))) return;
      if (!here || (+x[1] || 0) > (+here[1] || 0)) { P.words[id] = [String(x[0]), +x[1] || 0, String(x[2] || '')]; changed++; }
    });
    return changed;
  }
  function flushWords(leaving) {
    var ids = Object.keys(WD()); if (!ids.length) return;
    if (!me || !syncOn() || !wordsOnList()) return;
    var c = sendCreds();
    if (!c) { SI.renew(CID, function (v) { if (v && sendCreds()) flushWords(); else spent(); }); return; }
    ids = ids.slice(0, 500);
    var body = {}, sent = {};
    ids.forEach(function (id) { if (P.words && P.words[id]) { body[id] = P.words[id]; sent[id] = P.words[id][1]; } delete WD()[id]; });
    var asked = c.email;
    post({ action: 'words.save', token: c.token, pass: c.pass, words: body }, leaving).then(function (j) {
      if (!me || me.email !== asked) return;
      if (j && !j.ok && /^not on your teacher/.test(String(j.why || ''))) { wordsServer = wordsServer || {}; wordsServer.onList = false; redrawWords(); return; }
      if (!j || !j.ok) {
        /* a move made since stays newer; the ones sent wait for the next try */
        Object.keys(sent).forEach(function (id) { WD()[id] = true; }); save(); wordsFailed = true;
        if (j && j.why === 'not signed in') { if (c.pass && SI.dropPass) SI.dropPass(c.pass); if (!sendCreds()) { spent(); return; } }
        clearTimeout(wordsTimer); wordsTimer = setTimeout(function () { wordsTimer = null; flushWords(); }, 30000);
        redrawWords(); return;
      }
      adoptWords(j.words); wordsFailed = false;
      if (P.wr) P.wr.skew = wordsSkew(j) || P.wr.skew || 0;
      save();
      try { localStorage.setItem(WORDS_SAID, JSON.stringify({ who: asked.toLowerCase(), t: Date.now(), by: 'en' })); } catch (eS) {}
      if (Object.keys(WD()).length) queueWords(false);
      else if (!Object.keys(pending).length) markUnsent(false);
      redrawWords();
    }).catch(function () {
      Object.keys(sent).forEach(function (id) { WD()[id] = true; }); save(); wordsFailed = true;
      clearTimeout(wordsTimer); wordsTimer = setTimeout(function () { wordsTimer = null; flushWords(); }, 30000);
      redrawWords();
    });
  }
  /* asked once a page needs it, and again after ten minutes: the reflections' words, and the moves made on another computer;
     not again within ten minutes, even after a reload, unless a lab saved a move since (the list in this browser is right) */
  function wantWords() {
    if (!syncOn() || !me) return;
    var em = String(me.email || '').toLowerCase(), wr = P.wr || {}, k = wordsSaid();
    if (wr.who === em && wr.at && Date.now() - wr.at < 600000 && !(k.who === em && k.by !== 'en' && +k.t > wr.at)) {
      if (!wordsServer) wordsServer = { ok: true, onList: wr.onList !== false, reflOn: !!wr.on, kept: 1 };
      if (Object.keys(WD()).length) { markUnsent(true); queueWords(false); }   /* moves a page closed too soon could not send */
      return;
    }
    var c = sendCreds();
    if (!c) { SI.renew(CID, function (v) { if (v && sendCreds()) wantWords(); }); return; }
    if (wordsAsking === c.email) return;
    var asked = wordsAsking = c.email;
    post({ action: 'words.mine', token: c.token, pass: c.pass }).then(function (j) {
      if (wordsAsking === asked) wordsAsking = '';
      if (!me || me.email !== asked || !j) return;
      if (!j.ok) { if (j.why === 'not signed in' && c.pass && SI.dropPass) SI.dropPass(c.pass); return; }
      wordsServer = j; wordsAskedAt = Date.now();
      P.wr = { refl: j.onList && Array.isArray(j.refl) ? j.refl : [], on: !!j.reflOn, at: Date.now(), who: String(asked).toLowerCase(), onList: !!j.onList, skew: wordsSkew(j) };
      if (!j.onList) save();
      if (j.onList) {
        adoptWords(j.words);
        adoptWords(j.moves);   /* part 3: the moves made on My assessments (the tracker); a newer one wins, and goes to the records below */
        /* and the other way: a move this browser made that the records do not have yet (made signed out, or not sent) */
        Object.keys(P.words || {}).forEach(function (id) { var s = (j.words || {})[id]; if (!s || (+P.words[id][1] || 0) > (+s[1] || 0)) WD()[id] = true; });
        save();
        if (Object.keys(WD()).length) { markUnsent(true); queueWords(true); }
      }
      redrawWords();
    }).catch(function () { if (wordsAsking === asked) wordsAsking = ''; });
  }
  /* the page that shows words is drawn again where the pupil is (never in the middle of a round of cards) */
  function redrawWords() {
    var hs = location.hash.replace(/^#\/?/, '');
    if (hs === 'my') { var y = window.scrollY; viewMy(true); window.scrollTo(0, y); }
    else if (/^w\//.test(hs)) { paintAdds(); paintMwLine(); }
    else if (hs === '' || /^y\d+$/.test(hs)) paintMwBanner();
  }
  function mwDate(ms) { try { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function mwNote() {
    if (!syncOn()) return 'Your words are kept in this browser.';
    if (!me) return 'Your words are kept on this computer only. Sign in with your school Google account (at the top of the page) to keep them on every computer and to add the words from your assessment reflections.';
    if (!wordsServer) return 'Bringing your words…';
    if (!wordsServer.onList) return 'You are not on a class list yet, so your words are kept on this computer only.';
    if (wordsFailed && Object.keys(WD()).length) return 'Not saved yet: it will try again.';
    return 'Your words are saved for you on every computer' + (wordsServer.reflOn ? ', with the words you rated in your assessment reflections.' : '.');
  }
  var mwOpen = null;
  function viewMy(again) {
    if (!again) mwOpen = null;
    main.innerHTML = '';
    var K = kwAll(), m = myWords(), w = h('div', 'wrap mw');
    w.appendChild(h('a', 'back', '← Front page')).href = '#/';
    var total = Object.keys(m).length, learn = mwCount(['n', 'r']);
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">Your keywords' + (total ? ' · ' + total + ' word' + (total === 1 ? '' : 's') : '') + '</p><h1 class="uhead__t">My words</h1>'));
    w.appendChild(h('p', 'sec__p', 'Your own list of keywords, to learn as flashcards. Every topic’s keyword list has <b>＋ My words</b> beside each word: press it to add the word here. The words you rate in your assessment reflections come here too.'));
    w.appendChild(h('p', 'mw__note', T.esc(mwNote())));
    var gobox = h('div', 'mw__go');
    if (learn) gobox.innerHTML = '<a class="btn btn--go" href="#/my/cards">Practise my words (' + learn + ')</a>' +
      (total > learn ? '<a class="btn btn--quiet" href="#/my/cards/all">Practise all ' + total + ', with the words I know</a>' : '');
    else if (total) gobox.innerHTML = '<a class="btn btn--go" href="#/my/cards/all">Practise all ' + total + ' again</a><span class="mw__done">You know every word in your list.</span>';
    else {
      var yy = P.year || (server && server.cls ? parseInt(String(server.cls).match(/\d+/) || '', 10) : 0) || (META.years[0] && META.years[0].y) || '';
      gobox.innerHTML = '<p class="sec__p">You have no words yet. Open a topic, then <b>All the keywords of this topic</b>, and press <b>＋ My words</b> beside a word.</p><a class="btn" href="#/y' + T.esc(String(yy)) + '">Choose a topic</a>';
    }
    w.appendChild(gobox);
    if (total) {
      var cols = h('div', 'wcols');
      MW_LISTS.forEach(function (L) {
        var ids = Object.keys(m).filter(function (id) { return m[id].b === L[0]; }).sort(function (a, b) { return String(K[a].t).localeCompare(String(K[b].t)); });
        var col = h('section', 'wcol wcol--' + L[0]);
        col.appendChild(h('h2', 'wcol__h', '<span>' + T.esc(L[1]) + '</span><span class="wcol__n">' + ids.length + '</span>'));
        var box = h('div', 'wcol__w');
        box.innerHTML = ids.length ? ids.map(function (id) { return '<button type="button" class="mw__w" data-w="' + T.esc(id) + '" aria-expanded="' + (mwOpen === id) + '">' + T.esc(sayTerm(K[id].t)) + '</button>'; }).join('') : '<span class="mw__none">None</span>';
        col.appendChild(box);
        cols.appendChild(col);
      });
      w.appendChild(cols);
      var card = h('div', 'mw__open'); card.id = 'mwOpen'; w.appendChild(card);
      var none = reflWords().none;
      if (none.length) w.appendChild(h('p', 'mw__also', 'Also in your reflections, but not in the keyword list: ' + T.esc(none.join(', ')) + '.'));
      cols.addEventListener('click', function (e) {
        var b = e.target.closest('.mw__w'); if (!b) return;
        mwOpen = mwOpen === b.getAttribute('data-w') ? null : b.getAttribute('data-w');
        Array.prototype.forEach.call(cols.querySelectorAll('.mw__w'), function (x) { x.setAttribute('aria-expanded', x.getAttribute('data-w') === mwOpen ? 'true' : 'false'); });
        paintOpen();
      });
    }
    main.appendChild(w);
    paintOpen();
    if (!again) wantWords();
  }
  /* one word open at a time, under the lists: what it means, its sounds, where it came from, and the moves */
  function paintOpen() {
    var el = document.getElementById('mwOpen'); if (!el) return;
    var K = kwAll(), m = myWords(), x = mwOpen && K[mwOpen], cur = mwOpen && m[mwOpen];
    if (!x || !cur) { el.innerHTML = ''; return; }
    var from = cur.from === 'r' ? 'From your assessment reflection' + (cur.at ? ' (the assessment of ' + T.esc(mwDate(cur.at)) + ')' : '') + '.'
             : cur.from === 'w' ? 'You added it from a topic’s keyword list.'
             : cur.from === 'q' ? 'You added it from a question.'
             : cur.from === 'l:write-up-lab' ? 'You marked it in the Write-Up Lab.'   /* its glossary, a keyword's meaning or a keyword card */
             : /^l:/.test(cur.from) ? 'You marked it in the ' + T.esc(labName(cur.from)) + '’s glossary.' : '';
    el.innerHTML = '<div class="mwc"><h3 class="mwc__t">' + T.esc(x.t) + (x.ko && CFG.koreanGloss !== false ? ' <span class="words__ko" lang="ko">' + T.esc(x.ko) + '</span>' : '') + '</h3>' +
      (window.Say ? window.Say.html(sayTerm(x.t)) : '') +
      '<p class="mwc__d">' + T.esc(x.d) + '<span class="words__kodef kogloss" lang="ko" data-kid="' + T.esc(x.id) + '" hidden></span></p>' +
      '<p class="mwc__f">' + (x.n ? 'Topic ' + T.esc(x.n) + (x.uid ? ' · <a href="#/w/' + T.esc(x.uid) + '">its keyword list</a>' : '') + '. ' : '') + from + '</p>' +
      '<div class="mwc__mv" role="group" aria-label="Move this word">' + [['y', '✓ I know it'], ['r', '~ I partly know it'], ['n', '✕ I do not know it']].map(function (o) {
        return '<button type="button" class="btn mwc__b" data-mv="' + o[0] + '" aria-pressed="' + (cur.b === o[0]) + '">' + o[1] + '</button>'; }).join('') +
      '<button type="button" class="btn btn--quiet mwc__x" data-mv="x">Remove from My words</button></div></div>';
    paintKo(el);
    el.querySelector('.mwc__mv').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mv]'); if (!b) return;
      var mv = b.getAttribute('data-mv'), id = mwOpen;
      setWord(id, mv);
      if (mv === 'x') { mwOpen = null; toast('Removed from My words.'); }
      var y = window.scrollY; viewMy(true); window.scrollTo(0, y);
    });
  }

  /* ---- the flashcards ---- */
  var FC = null;
  /* Moving between cards without answering (Daniel, 9 Nov 2026: "I should be able to move to the next card without revealing
     it … there's no way for you to move without answering that"): ← Back and Next card →, the ← → keys, or a swipe across the
     card. The round's cards turn like a wheel: a card passed over comes again, and nothing is saved for it. */
  function navFC(d) {
    if (!FC || FC.q.length < 2 || !document.getElementById('fcCard')) return;
    if (d > 0) FC.q.push(FC.q.shift()); else FC.q.unshift(FC.q.pop());
    paintCard();
    var nc = document.getElementById('fcCard'); if (nc) try { nc.focus({ preventScroll: true }); } catch (e) { nc.focus(); }
  }
  document.addEventListener('keydown', function (e) {
    if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || !FC || !document.getElementById('fcCard') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault(); navFC(e.key === 'ArrowRight' ? 1 : -1);
  });
  function viewCards(all) {
    main.innerHTML = '';
    var m = myWords(), order = all ? ['n', 'r', 'y'] : ['n', 'r'];
    var q = [];
    order.forEach(function (b) {
      var ids = Object.keys(m).filter(function (id) { return m[id].b === b; });
      for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
      q = q.concat(ids);
    });
    FC = { q: q, all: all, seen: {}, last: {}, n: q.length, up: false };
    var w = h('div', 'wrap mw fcw');
    w.appendChild(h('a', 'back', '← My words')).href = '#/my';
    w.appendChild(h('header', 'uhead', '<p class="eyebrow">My words · flashcards</p><h1 class="uhead__t">Say what it means</h1>'));
    w.appendChild(h('p', 'sec__p', 'Read the word and say what it means, aloud or in your head. Then turn the card and check. A word you did not know comes again later in the round.'));
    var stage = h('div', 'fc__stage'); stage.id = 'fcStage'; w.appendChild(stage);
    main.appendChild(w);
    if (!q.length) { stage.innerHTML = '<p class="sec__p">There are no words to practise. <a class="wordslink" href="#/my">My words →</a></p>'; return; }
    paintCard();
  }
  /* Daniel, 10 Nov 2026 (a pupil with the accommodation asked for it): "it should be a toggle … choose between English,
     Korean, Chinese, and Japanese if it's available already". For an accommodation pupil, under each flashcard: Meaning
     in English · 한국어 · 中文, the same choice as the 한국어 · 中文 switch at the top (kept under the pupil's own
     address). The card's back then shows the English meaning AND the one chosen (js/data/ko.js or zh.js, fetched only
     when chosen), never before the card is turned. No Japanese: the keyword list has no Japanese meanings, only the
     glossary's Japanese names. Everyone else: as before, English only. */
  function fcLangRow() {
    if (!accOn()) return '';
    var cur = langPref();
    return '<div class="fc__lang" role="group" aria-label="The meaning in your language"><span class="fc__langl">Meaning in</span>' +
      [['', 'English']].concat(Object.keys(LANGS).map(function (l) { return [l, LANGS[l].name]; })).map(function (x) {
        return '<button type="button" class="fc__lb" data-fl="' + x[0] + '"' + (x[0] ? ' lang="' + LANGS[x[0]].tag + '"' : '') +
          ' aria-pressed="' + (cur === x[0] ? 'true' : 'false') + '">' + x[1] + '</button>';
      }).join('') + '</div>';
  }
  function fcLangLate() {   /* the answer came after the card was drawn: put the row under it now, or take it away */
    var st = document.getElementById('fcStage'), card = document.getElementById('fcCard'), row = st && st.querySelector('.fc__lang');
    if (!st || !card) return;
    if (row) { if (!accOn()) row.parentNode.removeChild(row); return; }
    if (!accOn()) return;
    card.insertAdjacentHTML('afterend', fcLangRow()); wireFcLang(st);
  }
  function wireFcLang(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-fl]'), function (b) {
      b.addEventListener('click', function () {
        var l = b.getAttribute('data-fl');
        setLangPref(l);
        Array.prototype.forEach.call(root.querySelectorAll('[data-fl]'), function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        var top = document.querySelector('.who__langs'); if (top) markLangs(top);   /* the switch at the top says the same */
        accChanged();
        toast(l ? LANGS[l].said : 'English only.');
      });
    });
  }
  function paintCard() {
    var st = document.getElementById('fcStage'); if (!st || !FC) return;
    var K = kwAll();
    if (!FC.q.length) {
      var c = { y: 0, r: 0, n: 0 }; Object.keys(FC.last).forEach(function (id) { c[FC.last[id]]++; });
      st.innerHTML = '<div class="fc fc--end"><h2 class="fc__end">Round done</h2><p class="sec__p">You practised ' + FC.n + ' word' + (FC.n === 1 ? '' : 's') + '. ' +
        '<span class="fc__k fc__k--y">✓ ' + c.y + ' you knew</span> <span class="fc__k fc__k--r">~ ' + c.r + ' you partly knew</span> <span class="fc__k fc__k--n">✕ ' + c.n + ' you did not know</span></p>' +
        '<p class="sec__p">Each word is now in the list you chose for it.</p>' +
        '<div class="mw__go"><button type="button" class="btn btn--go" id="fcAgain">Practise again</button><a class="btn btn--quiet" href="#/my">Back to My words</a></div></div>';
      document.getElementById('fcAgain').addEventListener('click', function () { viewCards(FC.all); });
      queueWords(true);
      return;
    }
    var id = FC.q[0], x = K[id];
    if (!x) { FC.q.shift(); paintCard(); return; }
    FC.up = false;
    var one = FC.q.length < 2 ? ' disabled' : '', pct = Math.round(100 * Math.max(0, FC.n - FC.q.length) / Math.max(1, FC.n));
    st.innerHTML = '<div class="fc__nav"><button type="button" class="fc__nb" data-nav="-1" aria-label="The card before"' + one + '>← Back</button>' +
        '<p class="fc__left">' + FC.q.length + ' card' + (FC.q.length === 1 ? '' : 's') + ' left</p>' +
        '<button type="button" class="fc__nb" data-nav="1" aria-label="The next card, without answering this one"' + one + '>Next card →</button></div>' +
      '<div class="fc__bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
      '<div class="fc" id="fcCard" role="button" tabindex="0" aria-label="' + T.esc(sayTerm(x.t)) + ': turn the card">' +
      '<p class="fc__topic">' + (x.n ? 'Topic ' + T.esc(x.n) : x.wu ? 'The Write-Up Lab' : x.gl ? 'The labs’ glossary' : 'Keyword') + (x.sup ? ' · Supplement' : '') + (x.ib ? ' · beyond 0610' : '') + '</p>' +
      '<p class="fc__term">' + T.esc(x.t) + '</p>' +
      (window.Say ? window.Say.html(sayTerm(x.t)) : '') +
      '<div class="fc__back" id="fcBack" hidden><p class="fc__d">' + T.esc(x.d) + '</p>' +
        (x.ko && CFG.koreanGloss !== false ? '<p class="fc__ko"><span class="fc__lab">한국어</span> <span lang="ko">' + T.esc(x.ko) + '</span></p>' : '') +
        '<p class="fc__kodef kogloss" lang="ko" data-kid="' + T.esc(x.id) + '" hidden></p></div>' +
      '<button type="button" class="btn btn--go fc__turn" id="fcTurn">Turn the card</button>' +
      '</div>' + fcLangRow() +
      '<div class="fc__rate" id="fcRate" role="group" aria-label="How well did you know it?" hidden>' +
        '<button type="button" class="btn fc__r fc__r--y" data-r="y">✓ I knew it</button>' +
        '<button type="button" class="btn fc__r fc__r--r" data-r="r">~ I partly knew it</button>' +
        '<button type="button" class="btn fc__r fc__r--n" data-r="n">✕ I did not know it</button></div>';
    var card = document.getElementById('fcCard');
    wireFcLang(st);
    function turn() {
      if (FC.up) return; FC.up = true;
      document.getElementById('fcBack').hidden = false; document.getElementById('fcTurn').hidden = true;
      document.getElementById('fcRate').hidden = false; card.setAttribute('aria-label', sayTerm(x.t)); card.removeAttribute('role'); card.removeAttribute('tabindex');
      paintKo(card);
      var first = document.querySelector('#fcRate .fc__r'); if (first) try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
      try { document.getElementById('fcRate').scrollIntoView({ block: 'nearest' }); } catch (e) {}   /* on a phone the answers are under the card */
    }
    var swipe = null, swiped = 0;
    st.querySelectorAll('[data-nav]').forEach(function (b) { b.addEventListener('click', function () { navFC(+b.getAttribute('data-nav')); }); });
    card.addEventListener('pointerdown', function (e) { swipe = { x: e.clientX, y: e.clientY }; });
    card.addEventListener('pointerup', function (e) {
      if (!swipe) return; var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) { swiped = Date.now(); navFC(dx < 0 ? 1 : -1); }   /* to the left: the next card */
    });
    card.addEventListener('click', function (e) {
      if (swiped && Date.now() - swiped < 400) { swiped = 0; return; }   /* the end of a swipe is not a press (that one click only) */
      if (e.target.closest('a')) return; turn();
    });
    card.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !FC.up && e.target === card) { e.preventDefault(); turn(); } });
    document.getElementById('fcRate').addEventListener('click', function (e) {
      var b = e.target.closest('[data-r]'); if (!b || !FC.up) return;
      var r = b.getAttribute('data-r');
      setWord(id, r);
      FC.last[id] = r; FC.seen[id] = (FC.seen[id] || 0) + 1;
      FC.q.shift();
      if (r === 'n' && FC.seen[id] < 3) FC.q.splice(Math.min(3, FC.q.length), 0, id);
      else if (r === 'r' && FC.seen[id] < 2) FC.q.push(id);
      paintCard();
      var nc = document.getElementById('fcCard'); if (nc) try { nc.focus({ preventScroll: true }); } catch (e2) { nc.focus(); }
    });
  }

  /* ============================================================
     ROUTING
     ============================================================ */
  function route() {
    luClose();
    var hs = location.hash.replace(/^#\/?/, '');
    var p = hs.split('/');
    document.title = 'Bio English Lab — write IGCSE Biology answers that score';
    if (p[0] === 'u' && p[1]) { viewUnit(p[1]); }
    else if (p[0] === 's' && p[1]) { viewSet(decodeURIComponent(p[1]), p[2] ? (parseInt(p[2], 10) - 1) : null); }
    else if (p[0] === 'hw' && p[1]) { viewHomework(decodeURIComponent(p[1])); }
    else if (p[0] === 'w' && p[1]) { viewWords(p[1], p[2]); }
    else if (p[0] === 'review') { viewReview(); }
    else if (p[0] === 'roots') { viewRoots(); }
    else if (p[0] === 'my') { if (p[1] === 'cards') viewCards(p[2] === 'all'); else viewMy(); }
    else if (p[0] === 'commands') { viewGuide(p[1] ? decodeURIComponent(p[1]) : ''); }
    else if (/^y\d+$/.test(p[0])) { viewHome(parseInt(p[0].slice(1), 10)); }
    else { viewHome(null); }
    if (!keepScroll && p[0] !== 'y' && !/^y\d+$/.test(p[0])) window.scrollTo(0, 0);
  }
  /* The same page drawn again because something arrived from the server (the pupil's record, the sign-in), not because
     the pupil opened a page: the pupil stays where they are. Until 25 Nov 2026 every arrival jumped to the top, so a pupil
     who scrolled while the page loaded was thrown back up several times (Daniel). */
  var keepScroll = false;
  function redraw() {
    var y = window.scrollY;
    keepScroll = true;
    try { route(); } finally { keepScroll = false; }
    window.scrollTo(0, y);
  }
  addEventListener('hashchange', route);
  paintWho();
  route();
  if (SI && SI.passFrom && syncOn()) SI.passFrom(CFG.submitUrl);   /* the labs script's pass, when it is due */
  if (me) { claimFor(me.email); fetchMine(); fetchRecord(); }
})();
