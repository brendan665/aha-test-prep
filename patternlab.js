/* Passage Patterns Lab (Dec 17, 2026): Reference → Passage Patterns Lab, for SAT Reading and Writing questions other than
   Standard English Conventions. Built from Brendan's docs "SAT Structure and Purpose Passage Patterns [DRAFT]" and
   "SAT Common Passage Patterns". Data: patterns.json in the content zip (original practice passages by Claude):
   roles [[key, label, meaning]] · patterns [[key, name, shape, signal words]] · passages [{ p (pattern key), s [[sentence, [accepted roles]]], why }]
   terms [[term, meaning, example]] (the language of studies and experiments)
   Three views: Label the passage (name each sentence's job, then the pattern; rounds of 5 passages), Study language
   (10-question rounds: term → meaning, and sentence → term), Patterns and terms (reference).
   A student's finished round is saved through window.AHASaveRound into practiceRounds as
   { kind: 'lab', lab: 'patterns', bank: 'Passage Patterns Lab', mode 'label'|'terms', checked, right, seconds, startedAt, endedAt,
     items [{ t 'label'|'term', k, ok, roles (sentences right), of (sentences), pat (pattern right) }] }.
   studentSection(sid, rounds) shows the summary on the student page. Black and white.
   window.PatternLab = { renderPage(main), studentSection(sid, rounds), load() } */
(function (root) {
  'use strict';
  var D = null, P = null, ui = { view: 'label', round: null };
  function load() {
    if (D) return Promise.resolve(D);
    if (!P) P = fetch('patterns.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D = j; return j; }, function (e) { P = null; throw e; });
    return P;
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function css() {
    if (document.getElementById('plStyle')) return;
    var s = document.createElement('style'); s.id = 'plStyle';
    s.textContent = '.pl-box{border:1px solid var(--line);border-radius:6px;padding:16px;max-width:860px;display:flex;flex-direction:column;gap:12px}' +
      '.pl-sent{display:grid;grid-template-columns:2em minmax(0,1fr) minmax(190px,240px);gap:6px 12px;align-items:start;border-top:1px dotted var(--line);padding-top:10px}' +
      '.pl-n{font-weight:700}.pl-t{line-height:1.5}.pl-sent select,.pl-pat select{font:inherit;font-size:14px;width:100%}' +
      '.pl-mark{font-size:13px;line-height:1.4}.pl-mark b{font-weight:700}.pl-why{border-left:3px solid var(--ink);padding:4px 12px;line-height:1.5}' +
      '.pl-opts{display:flex;flex-direction:column;gap:6px}.pl-opts button{font:inherit;text-align:left;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:8px 10px;cursor:pointer;line-height:1.4}' +
      '.pl-opts button[data-st="right"]{border-color:var(--ink);font-weight:700}.pl-opts button[data-st="right"]::before{content:"✓ "}.pl-opts button[data-st="wrong"]{text-decoration:line-through}.pl-opts button[data-st="wrong"]::before{content:"✗ "}' +
      '.pl-ref{border-top:1px dotted var(--line);padding:8px 0;display:grid;grid-template-columns:minmax(150px,240px) minmax(0,1fr);gap:4px 14px}' +
      '@media (max-width:700px){.pl-sent{grid-template-columns:2em 1fr}.pl-sent>div:last-child{grid-column:2}.pl-ref{grid-template-columns:1fr}}';
    document.head.appendChild(s);
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function roleName(k) { var r = (D.roles || []).filter(function (x) { return x[0] === k; })[0]; return r ? r[1] : k; }
  function patName(k) { var r = (D.patterns || []).filter(function (x) { return x[0] === k; })[0]; return r ? r[1] : k; }
  function isStudent() { return !!(root.AHA && root.AHA.isStudent && root.AHA.isStudent()); }
  function save(R, mode) {
    if (R.saved) return; R.saved = true;
    var end = new Date();
    if (root.AHASaveRound && isStudent()) root.AHASaveRound({ kind: 'lab', lab: 'patterns', bank: 'Passage Patterns Lab', mode: mode, checked: R.items.length, right: R.right,
      seconds: Math.round((end - Date.parse(R.startedAt)) / 1000), startedAt: R.startedAt, endedAt: end.toISOString(), items: R.log });
  }
  function score(R, redraw, again) {
    return el('div', { class: 'pl-box' }, [el('b', { 'data-pl-score': '1', text: R.right + ' of ' + R.items.length + (R.mode === 'label' ? ' passages fully right' : ' right') + (R.mode === 'label' ? ' · ' + R.sentRight + ' of ' + R.sentAll + ' sentence jobs · ' + R.patRight + ' of ' + R.items.length + ' patterns' : '') + '.' }),
      el('div', { class: 'row', style: 'gap:8px' }, [el('button', { type: 'button', class: 'btn', onclick: function () { ui.round = again(); redraw(); }, text: 'Another round' }),
        el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.round = null; redraw(); }, text: 'Done' })])]);
  }

  /* ---------- Label the passage ---------- */
  function newLabel() { return { mode: 'label', items: shuffle(D.passages).slice(0, 5), i: 0, right: 0, sentRight: 0, sentAll: 0, patRight: 0, ans: {}, checked: false, log: [], startedAt: new Date().toISOString(), saved: false }; }
  function labelView(wrap, redraw) {
    var R = ui.round && ui.round.mode === 'label' ? ui.round : null;
    if (!R) {
      wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;align-items:center;flex-wrap:wrap' }, [el('button', { type: 'button', class: 'btn', 'data-pl-start': 'label', onclick: function () { ui.round = newLabel(); redraw(); }, text: 'Start: 5 passages' }),
        el('span', { class: 'note', text: 'Name each sentence’s job, then the pattern of the whole passage. ' + D.passages.length + ' practice passages.' })]));
      return;
    }
    if (R.i >= R.items.length) { save(R, 'label'); wrap.appendChild(score(R, redraw, newLabel)); return; }
    var x = R.items[R.i], A = R.ans, done = R.checked;
    var box = el('div', { class: 'pl-box', 'data-pl-q': 'label' }, [el('div', { class: 'note', text: 'Passage ' + (R.i + 1) + ' of ' + R.items.length + ' · ' + R.right + ' fully right so far' })]);
    x.s.forEach(function (s, k) {
      var pick = A['s' + k], ok = pick && s[1].indexOf(pick) >= 0;
      box.appendChild(el('div', { class: 'pl-sent' }, [el('span', { class: 'pl-n', text: (k + 1) + '.' }), el('span', { class: 'pl-t', text: s[0] }),
        el('div', { class: 'stack', style: 'gap:4px' }, [
          el('select', { 'aria-label': 'Job of sentence ' + (k + 1), 'data-pl-sel': String(k), disabled: done ? 'disabled' : null, onchange: function (e) { A['s' + k] = e.target.value; redraw(); } },
            [el('option', { value: '', text: 'Sentence ' + (k + 1) + ' is…' })].concat(D.roles.map(function (r) { return el('option', { value: r[0], selected: pick === r[0] ? 'selected' : null, text: r[1] }); }))),
          done ? el('div', { class: 'pl-mark' }, [el('b', { text: ok ? '✓ ' : '✗ ' }), ok ? (s[1].length > 1 ? 'Also accepted: ' + s[1].filter(function (r) { return r !== pick; }).map(roleName).join(', ') : '') : 'Answer: ' + s[1].map(roleName).join(' or ')]) : null])]));
    });
    var patOk = A.pat === x.p;
    box.appendChild(el('div', { class: 'pl-pat stack', style: 'gap:4px;border-top:1px dotted var(--line);padding-top:10px' }, [el('b', { text: 'The whole passage follows which pattern?' }),
      el('select', { 'aria-label': 'Pattern', 'data-pl-pat': '1', disabled: done ? 'disabled' : null, onchange: function (e) { A.pat = e.target.value; redraw(); } },
        [el('option', { value: '', text: 'Choose a pattern…' })].concat(D.patterns.map(function (p) { return el('option', { value: p[0], selected: A.pat === p[0] ? 'selected' : null, text: p[1] }); }))),
      done ? el('div', { class: 'pl-mark' }, [el('b', { text: patOk ? '✓ ' : '✗ ' }), patOk ? '' : 'Answer: ' + patName(x.p)]) : null]));
    var ready = x.s.every(function (s, k) { return A['s' + k]; }) && A.pat;
    if (!done) box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-pl-check': '1', disabled: ready ? null : 'disabled', onclick: function () {
      var sr = x.s.filter(function (s, k) { return s[1].indexOf(A['s' + k]) >= 0; }).length;
      var all = sr === x.s.length && patOk;
      R.checked = true; R.sentRight += sr; R.sentAll += x.s.length; if (patOk) R.patRight++; if (all) R.right++;
      R.log.push({ t: 'label', k: x.s[0][0], ok: all, roles: sr, of: x.s.length, pat: patOk, p: x.p });
      redraw(); }, text: 'Check' })]));
    else {
      box.appendChild(el('div', { class: 'pl-why' }, [el('b', { text: patName(x.p) + '. ' }), x.why]));
      box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-pl-next': '1', onclick: function () { R.i++; R.ans = {}; R.checked = false; redraw(); }, text: R.i + 1 < R.items.length ? 'Next passage' : 'See score' })]));
    }
    wrap.appendChild(box);
  }

  /* ---------- Study language ---------- */
  function newTerms() {
    var T = D.terms, qs = shuffle(T).slice(0, 10).map(function (t, i) {
      var others = shuffle(T.filter(function (u) { return u !== t; })).slice(0, 3);
      if (i % 2 === 0) { var opts = shuffle([t].concat(others)); return { prompt: ['What does ', el('b', { text: t[0] }), ' mean in a study?'], opts: opts.map(function (o) { return o[1]; }), a: opts.indexOf(t), why: t[0] + ': ' + t[1] + '. Example: “' + t[2] + '”', k: t[0] }; }
      var o2 = shuffle([t].concat(others)); return { prompt: ['Which term fits this sentence? “', el('i', { text: t[2] }), '”'], opts: o2.map(function (o) { return o[0]; }), a: o2.indexOf(t), why: t[0] + ': ' + t[1] + '.', k: t[0] };
    });
    return { mode: 'terms', items: qs, i: 0, right: 0, picked: null, log: [], startedAt: new Date().toISOString(), saved: false };
  }
  function termsView(wrap, redraw) {
    var R = ui.round && ui.round.mode === 'terms' ? ui.round : null;
    if (!R) {
      wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;align-items:center;flex-wrap:wrap' }, [el('button', { type: 'button', class: 'btn', 'data-pl-start': 'terms', onclick: function () { ui.round = newTerms(); redraw(); }, text: 'Start: 10 questions' }),
        el('span', { class: 'note', text: 'The language of studies and experiments: hypothesis, method, results, limitations and more.' })]));
      return;
    }
    if (R.i >= R.items.length) { save(R, 'terms'); wrap.appendChild(score(R, redraw, newTerms)); return; }
    var q = R.items[R.i];
    wrap.appendChild(el('div', { class: 'pl-box', 'data-pl-q': 'terms' }, [el('div', { class: 'note', text: 'Question ' + (R.i + 1) + ' of ' + R.items.length + ' · ' + R.right + ' right so far' }),
      el('div', { style: 'line-height:1.5' }, q.prompt.map(function (p) { return typeof p === 'string' ? p : p.cloneNode(true); })),
      el('div', { class: 'pl-opts' }, q.opts.map(function (o, k) {
        var st = R.picked == null ? null : k === q.a ? 'right' : k === R.picked ? 'wrong' : null;
        return el('button', { type: 'button', 'data-st': st, disabled: R.picked != null ? 'disabled' : null, onclick: function () { R.picked = k; if (k === q.a) R.right++; R.log.push({ t: 'term', k: q.k, ok: k === q.a }); redraw(); }, text: o });
      })),
      R.picked != null ? el('div', { class: 'pl-why' }, [el('b', { text: R.picked === q.a ? 'Right. ' : 'Not quite. ' }), q.why]) : null,
      R.picked != null ? el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-pl-next': '1', onclick: function () { R.i++; R.picked = null; redraw(); }, text: R.i + 1 < R.items.length ? 'Next question' : 'See score' })]) : null]));
  }

  /* ---------- reference ---------- */
  function refView(wrap) {
    wrap.appendChild(el('h2', { style: 'margin:6px 0 0', text: 'Nonfiction patterns' }));
    D.patterns.forEach(function (p, i) {
      wrap.appendChild(el('div', { class: 'pl-ref' }, [el('b', { text: (i + 1) + '. ' + p[1] }), el('div', { class: 'stack', style: 'gap:2px' }, [el('div', { text: p[2] }), el('div', { class: 'note', text: 'Signal words: ' + p[3] })])]));
    });
    wrap.appendChild(el('h2', { style: 'margin:10px 0 0', text: 'Sentence jobs' }));
    D.roles.forEach(function (r) { wrap.appendChild(el('div', { class: 'pl-ref' }, [el('b', { text: r[1] }), el('div', { text: r[2] })])); });
    wrap.appendChild(el('h2', { style: 'margin:10px 0 0', text: 'The language of studies and experiments' }));
    D.terms.forEach(function (t) { wrap.appendChild(el('div', { class: 'pl-ref' }, [el('b', { text: t[0] }), el('div', { class: 'stack', style: 'gap:2px' }, [el('div', { text: t[1] }), el('div', { class: 'note', text: '“' + t[2] + '”' })])])); });
  }

  function renderPage(main) {
    css();
    var wrap = el('div', { class: 'stack', 'data-pl': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var y = root.scrollY; p.removeChild(wrap); renderPage(p); root.scrollTo(0, y); }
    if (!D) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading…' }));
      load().then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The Passage Patterns Lab did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    wrap.appendChild(el('div', {}, [el('h2', { style: 'margin:0', text: 'Passage Patterns Lab' }),
      el('p', { class: 'muted', style: 'margin:4px 0 0;max-width:78ch;line-height:1.5', text: 'SAT Reading and Writing passages follow a small set of patterns. Name what each sentence is doing (background, hypothesis, method, result, limitation…) and the pattern usually tells you the answer before you read the choices. Practice passages are written for AH&A.' })]));
    wrap.appendChild(el('div', { class: 'sec-tabs', role: 'group' }, [['label', 'Label the passage'], ['terms', 'Study language'], ['ref', 'Patterns and terms']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui.view === o[0]), onclick: function () { ui.view = o[0]; redraw(); }, text: o[1] });
    })));
    if (ui.view === 'label') labelView(wrap, redraw); else if (ui.view === 'terms') termsView(wrap, redraw); else refView(wrap);
  }

  /* ---------- the student page ---------- */
  function studentSection(sid, rounds) {
    css();
    var mine = (rounds || []).filter(function (r) { return r.studentId === sid && r.kind === 'lab' && r.lab === 'patterns'; }).sort(function (a, b) { return (b.endedAt || '').localeCompare(a.endedAt || ''); });
    var box = el('div', { class: 'stack', style: 'gap:8px', 'data-pl-section': '1' }, [el('h2', { text: 'Passage Patterns Lab' })]);
    if (!mine.length) { box.appendChild(el('p', { class: 'muted', text: isStudent() ? 'No rounds yet. Open Reference → Passage Patterns Lab to practice.' : 'No rounds yet. Students practice in Reference → Passage Patterns Lab; finished rounds are saved here.' })); return box; }
    var L = [], T = []; mine.forEach(function (r) { (r.items || []).forEach(function (x) { (x.t === 'label' ? L : T).push(x); }); });
    function pct(n, d) { return d ? Math.round(100 * n / d) + '%' : '–'; }
    var parts = [mine.length + (mine.length === 1 ? ' round' : ' rounds')];
    if (L.length) {
      var sr = L.reduce(function (s, x) { return s + (x.roles || 0); }, 0), sa = L.reduce(function (s, x) { return s + (x.of || 0); }, 0);
      parts.push(L.length + ' passages labeled: sentence jobs ' + pct(sr, sa) + ' right, patterns ' + pct(L.filter(function (x) { return x.pat; }).length, L.length) + ' right');
    }
    if (T.length) parts.push('study language ' + pct(T.filter(function (x) { return x.ok; }).length, T.length) + ' right (' + T.length + ' questions)');
    box.appendChild(el('p', { style: 'margin:0', text: parts.join(' · ') }));
    var missP = {}; L.filter(function (x) { return !x.pat && x.p; }).forEach(function (x) { missP[x.p] = (missP[x.p] || 0) + 1; });
    var missT = {}; T.filter(function (x) { return !x.ok; }).forEach(function (x) { missT[x.k] = (missT[x.k] || 0) + 1; });
    var load2 = D ? Promise.resolve(D) : load();
    var note = el('div', { class: 'stack', style: 'gap:2px' }); box.appendChild(note);
    load2.then(function () {
      if (Object.keys(missP).length) note.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Patterns missed: ' }), Object.keys(missP).sort(function (a, b) { return missP[b] - missP[a]; }).map(function (k) { return patName(k) + (missP[k] > 1 ? ' ×' + missP[k] : ''); }).join(' · ')]));
      if (Object.keys(missT).length) note.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Terms missed: ' }), Object.keys(missT).sort(function (a, b) { return missT[b] - missT[a]; }).map(function (k) { return k + (missT[k] > 1 ? ' ×' + missT[k] : ''); }).join(' · ')]));
    }, function () {});
    return box;
  }

  root.PatternLab = { renderPage: renderPage, studentSection: studentSection, load: load };
})(window);
