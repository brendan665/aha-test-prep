/* Six Tricks (Dec 18, 2026): Reference → Six Tricks, AH&A's SAT Math strategies:
   Algebraic mirroring · Backsolve · Desmos · Find and test coordinate points · Plug in concrete values · Draw it out.
   Data: tricks.json in the content zip (AH&A teaching content written by Claude from Brendan's list):
   tricks [{ key, short, what, signals [], steps [], ex [{ q, a }], watch }] · quiz [{ q, a [accepted tricks], why }]
   Views: The tricks (what, when to use it, steps, worked examples, and "Practice in the SAT bank": opens the bank in practice mode
   filtered to that trick, using the bank's Strategy tags; Draw it out = Geometry and Trigonometry questions with no figure),
   Which trick? (rounds of 10: pick the trick that fits a question; some accept two). A student's finished round is saved through
   window.AHASaveRound into practiceRounds as { kind: 'lab', lab: 'tricks', bank: 'Six Tricks', mode: 'which', checked, right, seconds,
   startedAt, endedAt, items [{ k (question), ok, pick, a }] }. studentSection(sid, rounds) shows the summary. Black and white.
   window.SixTricks = { renderPage(main, opts), studentSection(sid, rounds), load() } */
(function (root) {
  'use strict';
  var D = null, P = null, ui = { view: 'tricks', open: null, round: null };
  function load() {
    if (D) return Promise.resolve(D);
    if (!P) P = fetch('tricks.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D = j; return j; }, function (e) { P = null; throw e; });
    return P;
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x === 'html') n.innerHTML = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function css() {
    if (document.getElementById('trStyle')) return;
    var s = document.createElement('style'); s.id = 'trStyle';
    s.textContent = '.tr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}' +
      '.tr-card{border:1px solid var(--line);border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}' +
      '.tr-card h2{margin:0;font-size:19px}.tr-card ul,.tr-card ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:3px;line-height:1.45}' +
      '.tr-lab{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}' +
      '.tr-ex{border-left:3px solid var(--ink);padding:4px 12px;line-height:1.5}.tr-full{max-width:820px}' +
      '.tr-box{border:1px solid var(--line);border-radius:6px;padding:16px;max-width:760px;display:flex;flex-direction:column;gap:12px}' +
      '.tr-opts{display:flex;flex-direction:column;gap:6px}.tr-opts button{font:inherit;text-align:left;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:8px 10px;cursor:pointer}' +
      '.tr-opts button[data-st="right"]{border-color:var(--ink);font-weight:700}.tr-opts button[data-st="right"]::before{content:"✓ "}.tr-opts button[data-st="wrong"]{text-decoration:line-through}.tr-opts button[data-st="wrong"]::before{content:"✗ "}' +
      '.tr-why{border-left:3px solid var(--ink);padding:4px 12px;line-height:1.5}';
    document.head.appendChild(s);
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function isStudent() { return !!(root.AHA && root.AHA.isStudent && root.AHA.isStudent()); }
  function bankCount(key, hide) {
    var B = root.SATBank && root.SATBank.bank && root.SATBank.bank(); if (!B) return null;
    return B.items.filter(function (it) { return it.section === 'Math' && !(hide && hide[it.id]) && root.SATBank.hasStrat(it, key); }).length;
  }

  /* ---------- the tricks ---------- */
  function practiceBtn(t, opts) {
    var n = bankCount(t.key, opts && opts.hide);
    if (n === 0) return null;
    return el('button', { type: 'button', class: 'btn', 'data-tr-practice': t.key, onclick: function () {
      if (root.SATBank && root.SATBank.preset) root.SATBank.preset({ section: 'Math', strat: t.key });
      if (root.AHAOpenBank) root.AHAOpenBank();
    }, text: 'Practice in the SAT bank' + (n == null ? '' : ' (' + n + ' questions)') });
  }
  function full(wrap, t, opts, redraw) {
    wrap.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn ghost small', onclick: function () { ui.open = null; redraw(); }, text: '← All six tricks' })]));
    wrap.appendChild(el('div', { class: 'tr-card tr-full', 'data-tr-trick': t.key }, [
      el('h2', { style: 'font-size:24px', text: t.key }), el('div', { style: 'line-height:1.5', html: t.what }),
      el('div', { class: 'tr-lab', text: 'Use it when you see' }), el('ul', {}, t.signals.map(function (s) { return el('li', { html: s }); })),
      el('div', { class: 'tr-lab', text: 'Steps' }), el('ol', {}, t.steps.map(function (s) { return el('li', { html: s }); })),
      el('div', { class: 'tr-lab', text: 'Examples' })].concat(t.ex.map(function (e) { return el('div', { class: 'tr-ex' }, [el('div', { html: e.q }), el('div', { style: 'margin-top:4px', html: '→ ' + e.a })]); }))
      .concat([el('div', { class: 'tr-lab', text: 'Watch out' }), el('div', { style: 'line-height:1.5', html: t.watch }), el('div', {}, [practiceBtn(t, opts)])])));
  }
  function tricksView(wrap, opts, redraw) {
    var t = ui.open && D.tricks.filter(function (x) { return x.key === ui.open; })[0];
    if (t) { full(wrap, t, opts, redraw); return; }
    wrap.appendChild(el('div', { class: 'tr-grid' }, D.tricks.map(function (t, i) {
      return el('div', { class: 'tr-card' }, [el('h2', { text: (i + 1) + '. ' + t.key }), el('div', { style: 'line-height:1.45', html: t.what }),
        el('div', { class: 'tr-lab', text: 'Use it when you see' }), el('ul', {}, t.signals.slice(0, 2).map(function (s) { return el('li', { html: s }); })),
        el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin-top:auto' }, [el('button', { type: 'button', class: 'btn ghost small', 'data-tr-open': t.key, onclick: function () { ui.open = t.key; redraw(); root.scrollTo(0, 0); }, text: 'Steps and examples' })])]);
    })));
  }

  /* ---------- Which trick? ---------- */
  function newRound() { return { items: shuffle(D.quiz).slice(0, 10), i: 0, right: 0, pick: null, log: [], startedAt: new Date().toISOString(), saved: false }; }
  function whichView(wrap, redraw) {
    var R = ui.round;
    if (!R) {
      wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;align-items:center;flex-wrap:wrap' }, [el('button', { type: 'button', class: 'btn', 'data-tr-start': '1', onclick: function () { ui.round = newRound(); redraw(); }, text: 'Start: 10 questions' }),
        el('span', { class: 'note', text: 'Read each question and choose the trick you’d reach for first. Some questions have two good tricks; either counts.' })]));
      return;
    }
    if (R.i >= R.items.length) {
      if (!R.saved) { R.saved = true; var end = new Date();
        if (root.AHASaveRound && isStudent()) root.AHASaveRound({ kind: 'lab', lab: 'tricks', bank: 'Six Tricks', mode: 'which', checked: R.items.length, right: R.right, seconds: Math.round((end - Date.parse(R.startedAt)) / 1000), startedAt: R.startedAt, endedAt: end.toISOString(), items: R.log }); }
      wrap.appendChild(el('div', { class: 'tr-box' }, [el('b', { 'data-tr-score': '1', text: R.right + ' of ' + R.items.length + ' right.' }),
        el('div', { class: 'row', style: 'gap:8px' }, [el('button', { type: 'button', class: 'btn', onclick: function () { ui.round = newRound(); redraw(); }, text: 'Another 10' }), el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.round = null; redraw(); }, text: 'Done' })])]));
      return;
    }
    var q = R.items[R.i], done = R.pick != null;
    wrap.appendChild(el('div', { class: 'tr-box', 'data-tr-q': String(R.i) }, [el('div', { class: 'note', text: 'Question ' + (R.i + 1) + ' of ' + R.items.length + ' · ' + R.right + ' right so far' }),
      el('div', { style: 'line-height:1.5;font-size:16px', html: q.q }), el('b', { text: 'Which trick would you reach for first?' }),
      el('div', { class: 'tr-opts' }, D.tricks.map(function (t) {
        var st = !done ? null : q.a.indexOf(t.key) >= 0 ? 'right' : t.key === R.pick ? 'wrong' : null;
        return el('button', { type: 'button', 'data-st': st, disabled: done ? 'disabled' : null, onclick: function () { R.pick = t.key; var ok = q.a.indexOf(t.key) >= 0; if (ok) R.right++; R.log.push({ k: q.q.replace(/<[^>]+>/g, ''), ok: ok, pick: t.key, a: q.a }); redraw(); }, text: t.key });
      })),
      done ? el('div', { class: 'tr-why' }, [el('b', { text: (q.a.indexOf(R.pick) >= 0 ? 'Right. ' : 'Not quite. ') + (q.a.length > 1 ? 'Either ' + q.a.join(' or ') + '. ' : '') }), el('span', { html: q.why })]) : null,
      done ? el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-tr-next': '1', onclick: function () { R.i++; R.pick = null; redraw(); }, text: R.i + 1 < R.items.length ? 'Next question' : 'See score' })]) : null]));
  }

  function renderPage(main, opts) {
    css();
    var wrap = el('div', { class: 'stack', 'data-tr': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var y = root.scrollY; p.removeChild(wrap); renderPage(p, opts); root.scrollTo(0, y); }
    if (!D) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading…' }));
      load().then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The Six Tricks did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    if (root.SATBank && root.SATBank.whenLoaded && !root.SATBank.bank()) root.SATBank.whenLoaded(redraw);
    wrap.appendChild(el('div', {}, [el('h2', { style: 'margin:0', text: 'Six Tricks for SAT Math' }),
      el('p', { class: 'muted', style: 'margin:4px 0 0;max-width:80ch;line-height:1.5', text: 'Six ways to get to the answer without grinding through the algebra. Learn when each one fits, then practice it on real SAT questions where it works.' })]));
    wrap.appendChild(el('div', { class: 'sec-tabs', role: 'group' }, [['tricks', 'The six tricks'], ['which', 'Which trick?']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui.view === o[0]), onclick: function () { ui.view = o[0]; redraw(); }, text: o[1] });
    })));
    if (ui.view === 'tricks') tricksView(wrap, opts, redraw); else whichView(wrap, redraw);
  }

  /* ---------- the student page ---------- */
  function studentSection(sid, rounds) {
    var mine = (rounds || []).filter(function (r) { return r.studentId === sid && r.kind === 'lab' && r.lab === 'tricks'; });
    var box = el('div', { class: 'stack', style: 'gap:6px', 'data-tr-section': '1' }, [el('h2', { text: 'Six Tricks' })]);
    if (!mine.length) { box.appendChild(el('p', { class: 'muted', text: isStudent() ? 'No rounds yet. Open Reference → Six Tricks → Which trick? to practice.' : 'No rounds yet. Students practice choosing tricks in Reference → Six Tricks.' })); return box; }
    var all = []; mine.forEach(function (r) { (r.items || []).forEach(function (x) { all.push(x); }); });
    var right = all.filter(function (x) { return x.ok; }).length;
    box.appendChild(el('p', { style: 'margin:0', text: mine.length + (mine.length === 1 ? ' round' : ' rounds') + ' of Which trick? · ' + right + ' of ' + all.length + ' right (' + Math.round(100 * right / Math.max(1, all.length)) + '%)' }));
    var miss = {}; all.filter(function (x) { return !x.ok; }).forEach(function (x) { (x.a || []).forEach(function (k) { miss[k] = (miss[k] || 0) + 1; }); });
    var mk = Object.keys(miss).sort(function (a, b) { return miss[b] - miss[a]; });
    if (mk.length) box.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Tricks missed when they fit: ' }), mk.map(function (k) { return k + ' ×' + miss[k]; }).join(' · ')]));
    return box;
  }

  root.SixTricks = { renderPage: renderPage, studentSection: studentSection, load: load };
})(window);
