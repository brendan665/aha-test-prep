/* Clause Lab (Dec 16, 2026): Reference → Clause Lab. Practice telling independent clauses from dependent clauses and phrases,
   then using that to choose the punctuation at a split. Data: clauses.json in the content zip (original AH&A sentences):
   A [{ s, a 'ic'|'dc'|'ph', why }]  label a word group
   B [{ l, r, L (left is an IC), R (right is an IC), a [accepted: 'full'|'partial'|'pause'|'pair'|'none'], why }]  label both sides, then the split
   Rounds of 10 (Label / Split / Mixed), with feedback after each. Black and white.
   Dec 17: a student's finished round is saved through window.AHASaveRound into practiceRounds as
   { kind: 'lab', lab: 'clauses', bank: 'Clause Lab', mode 'A'|'B'|'M', checked, right, seconds, startedAt, endedAt,
     items: [{ t 'A'|'B', k (the sentence), ok, a (their label: A) | L, R, F (B: each part right?) }] }.
   studentSection(sid, rounds) shows the summary on the student page.
   window.ClauseLab = { renderPage(main) } */
(function (root) {
  'use strict';
  var D = null, P = null, ui = { mode: 'A', round: null };
  var LAB = { ic: 'Independent clause', dc: 'Dependent clause', ph: 'Phrase (no subject–verb pair that stands alone)' };
  var FAM = [['full', 'Full stop ( . ; or , + FANBOYS )'], ['partial', 'Partial stop ( : or single — )'], ['pause', 'Pause (one comma)'], ['pair', 'Close an interrupting pair (matching comma)'], ['none', 'No punctuation']];
  function load() {
    if (D) return Promise.resolve(D);
    if (!P) P = fetch('clauses.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D = j; return j; }, function (e) { P = null; throw e; });
    return P;
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x === 'html') n.innerHTML = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function css() {
    if (document.getElementById('clStyle')) return;
    var s = document.createElement('style'); s.id = 'clStyle';
    s.textContent = '.cl-q{border:1px solid var(--line);border-radius:6px;padding:16px;max-width:760px;display:flex;flex-direction:column;gap:12px}' +
      '.cl-s{font-size:18px;line-height:1.5}.cl-split{display:inline-block;border:1px dashed var(--ink);border-radius:3px;padding:0 6px;margin:0 4px;font-weight:700}' +
      '.cl-opts{display:flex;flex-wrap:wrap;gap:6px}.cl-opts button{font:inherit;font-size:14px;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:6px 10px;cursor:pointer}' +
      '.cl-opts button[aria-pressed="true"]{background:var(--strong);color:var(--paper);border-color:var(--strong)}' +
      '.cl-opts button[data-st="right"]{outline:2px solid var(--ink);font-weight:700}.cl-opts button[data-st="right"]::before{content:"✓ "}.cl-opts button[data-st="wrong"]{text-decoration:line-through}' +
      '.cl-why{border-left:3px solid var(--ink);padding:4px 12px;line-height:1.5}.cl-fs{border:none;padding:0;margin:0;display:flex;flex-direction:column;gap:6px}.cl-fs legend{font-weight:600;margin-bottom:4px}';
    document.head.appendChild(s);
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function newRound(mode) {
    var items = mode === 'A' ? shuffle(D.A).slice(0, 10).map(function (x) { return { t: 'A', x: x }; })
      : mode === 'B' ? shuffle(D.B).slice(0, 10).map(function (x) { return { t: 'B', x: x }; })
      : shuffle(shuffle(D.A).slice(0, 5).map(function (x) { return { t: 'A', x: x }; }).concat(shuffle(D.B).slice(0, 5).map(function (x) { return { t: 'B', x: x }; })));
    return { mode: mode, items: items, i: 0, right: 0, ans: {}, checked: false, log: [], startedAt: new Date().toISOString(), saved: false };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function renderPage(main) {
    css();
    var wrap = el('div', { class: 'stack', 'data-cl': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var y = root.scrollY; p.removeChild(wrap); renderPage(p); root.scrollTo(0, y); }
    if (!D) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading…' }));
      load().then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The Clause Lab did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    wrap.appendChild(el('div', {}, [el('h2', { style: 'margin:0', text: 'Clause Lab' }),
      el('p', { class: 'muted', style: 'margin:4px 0 0;max-width:75ch;line-height:1.5', text: 'Every punctuation question starts here: is each side of the split an independent clause (subject + main verb + complete thought, no subordinating word), a dependent clause, or a phrase? Label it, then choose the punctuation.' })]));
    wrap.appendChild(el('div', { class: 'sec-tabs', role: 'group', 'aria-label': 'Practice type' }, [['A', 'Label the word group'], ['B', 'Label the split'], ['M', 'Mixed']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui.mode === o[0]), onclick: function () { ui.mode = o[0]; ui.round = null; redraw(); }, text: o[1] });
    })));
    var R = ui.round;
    if (!R || R.mode !== ui.mode) {
      wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;align-items:center' }, [el('button', { type: 'button', class: 'btn', 'data-cl-start': ui.mode, onclick: function () { ui.round = newRound(ui.mode); redraw(); }, text: 'Start 10 questions' }),
        el('span', { class: 'note', text: ui.mode === 'A' ? D.A.length + ' word groups: decide whether each is an independent clause, a dependent clause or a phrase.' : ui.mode === 'B' ? D.B.length + ' sentences split in two: label each side, then choose what goes at the split.' : 'Five of each, shuffled.' })]));
      return;
    }
    if (R.i >= R.items.length) {
      if (!R.saved) {
        R.saved = true;
        var end = new Date();
        if (root.AHASaveRound && root.AHA && root.AHA.isStudent && root.AHA.isStudent()) root.AHASaveRound({ kind: 'lab', lab: 'clauses', bank: 'Clause Lab', mode: R.mode, checked: R.items.length, right: R.right,
          seconds: Math.round((end - Date.parse(R.startedAt)) / 1000), startedAt: R.startedAt, endedAt: end.toISOString(), items: R.log });
      }
      wrap.appendChild(el('div', { class: 'cl-q' }, [el('b', { 'data-cl-score': '1', text: R.right + ' of ' + R.items.length + ' right.' }),
        el('div', { class: 'row', style: 'gap:8px' }, [el('button', { type: 'button', class: 'btn', onclick: function () { ui.round = newRound(ui.mode); redraw(); }, text: 'Another 10' }),
          el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.round = null; redraw(); }, text: 'Done' })])]));
      return;
    }
    var it = R.items[R.i], x = it.x, A = R.ans, done = R.checked;
    function choice(key, opts, isRight) {
      return el('div', { class: 'cl-opts', role: 'group' }, opts.map(function (o) {
        var st = done ? (isRight(o[0]) ? 'right' : A[key] === o[0] ? 'wrong' : null) : null;
        return el('button', { type: 'button', 'aria-pressed': String(A[key] === o[0]), 'data-v': o[0], 'data-st': st, disabled: done ? 'disabled' : null, onclick: function () { A[key] = o[0]; redraw(); }, text: o[1] });
      }));
    }
    var box = el('div', { class: 'cl-q', 'data-cl-q': it.t }, [el('div', { class: 'note', text: 'Question ' + (R.i + 1) + ' of ' + R.items.length + ' · ' + R.right + ' right so far' })]);
    var ok, ready;
    if (it.t === 'A') {
      box.appendChild(el('div', { class: 'cl-s', text: '“' + x.s + '”' }));
      box.appendChild(el('fieldset', { class: 'cl-fs' }, [el('legend', { text: 'This word group is…' }), choice('a', [['ic', LAB.ic], ['dc', LAB.dc], ['ph', LAB.ph]], function (v) { return v === x.a; })]));
      ready = !!A.a; ok = A.a === x.a;
    } else {
      box.appendChild(el('div', { class: 'cl-s' }, [x.l, el('span', { class: 'cl-split', 'aria-label': 'split point', text: '?' }), x.r]));
      var lr = [['ic', 'Independent clause'], ['no', 'Not an independent clause']];
      box.appendChild(el('fieldset', { class: 'cl-fs' }, [el('legend', { text: 'Left side: “' + x.l + '”' }), choice('L', lr, function (v) { return (v === 'ic') === x.L; })]));
      box.appendChild(el('fieldset', { class: 'cl-fs' }, [el('legend', { text: 'Right side: “' + x.r.replace(/[.]$/, '') + '”' }), choice('R', lr, function (v) { return (v === 'ic') === x.R; })]));
      box.appendChild(el('fieldset', { class: 'cl-fs' }, [el('legend', { text: 'So the split needs…' }), choice('F', FAM, function (v) { return x.a.indexOf(v) >= 0; })]));
      ready = A.L && A.R && A.F;
      ok = ((A.L === 'ic') === x.L) && ((A.R === 'ic') === x.R) && x.a.indexOf(A.F) >= 0;
    }
    if (!done) box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-cl-check': '1', disabled: ready ? null : 'disabled', onclick: function () {
      R.checked = true; if (ok) R.right++;
      R.log.push(it.t === 'A' ? { t: 'A', k: x.s, ok: !!ok, a: A.a } : { t: 'B', k: x.l + ' | ' + x.r, ok: !!ok, L: (A.L === 'ic') === x.L, R: (A.R === 'ic') === x.R, F: x.a.indexOf(A.F) >= 0 });
      redraw(); }, text: 'Check' })]));
    else {
      box.appendChild(el('div', { class: 'cl-why' }, [el('b', { text: ok ? 'Right. ' : 'Not quite. ' }), el('span', { html: (it.t === 'A' ? cap(LAB[x.a]).replace(/ \(.*\)$/, '') + '. ' : '') + x.why })]));
      box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-cl-next': '1', onclick: function () { R.i++; R.ans = {}; R.checked = false; redraw(); }, text: R.i + 1 < R.items.length ? 'Next question' : 'See score' })]));
    }
    wrap.appendChild(box);
  }
  /* ---------- the student page (Dec 17) ---------- */
  function studentSection(sid, rounds) {
    css();
    var mine = (rounds || []).filter(function (r) { return r.studentId === sid && r.kind === 'lab' && r.lab === 'clauses'; }).sort(function (a, b) { return (b.endedAt || '').localeCompare(a.endedAt || ''); });
    var box = el('div', { class: 'stack', style: 'gap:8px', 'data-cl-section': '1' }, [el('h2', { text: 'Clause Lab' })]);
    var stu = root.AHA && root.AHA.isStudent && root.AHA.isStudent();
    if (!mine.length) { box.appendChild(el('p', { class: 'muted', text: stu ? 'No rounds yet. Open Reference → Clause Lab to practice.' : 'No rounds yet. Students practice in Reference → Clause Lab; finished rounds of 10 are saved here.' })); return box; }
    var all = []; mine.forEach(function (r) { (r.items || []).forEach(function (x) { all.push(x); }); });
    var A = all.filter(function (x) { return x.t === 'A'; }), B = all.filter(function (x) { return x.t === 'B'; });
    function pct(n, d) { return d ? Math.round(100 * n / d) + '%' : '–'; }
    function cnt(a, f) { return a.filter(f).length; }
    var wk = Date.now() - 7 * 864e5, recent = mine.filter(function (r) { return Date.parse(r.endedAt || 0) >= wk; }).length;
    box.appendChild(el('p', { style: 'margin:0', text: mine.length + (mine.length === 1 ? ' round' : ' rounds') + ' (' + recent + ' in the last 7 days) · ' + all.length + ' questions · ' + pct(cnt(all, function (x) { return x.ok; }), all.length) + ' right' }));
    var lines = [];
    if (A.length) {
      var miss = {}; A.filter(function (x) { return !x.ok; }).forEach(function (x) { miss[x.a] = (miss[x.a] || 0) + 1; });
      var nm = { ic: 'independent clause', dc: 'dependent clause', ph: 'phrase' };
      lines.push(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Labeling word groups: ' }), pct(cnt(A, function (x) { return x.ok; }), A.length) + ' of ' + A.length + ' right' +
        (Object.keys(miss).length ? ' · wrong answers called them: ' + Object.keys(miss).sort(function (a, b) { return miss[b] - miss[a]; }).map(function (k) { return (nm[k] || k) + ' ×' + miss[k]; }).join(', ') : '')]));
    }
    if (B.length) lines.push(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Labeling splits: ' }), pct(cnt(B, function (x) { return x.ok; }), B.length) + ' of ' + B.length + ' fully right · left side ' + pct(cnt(B, function (x) { return x.L; }), B.length) +
      ' · right side ' + pct(cnt(B, function (x) { return x.R; }), B.length) + ' · punctuation ' + pct(cnt(B, function (x) { return x.F; }), B.length)]));
    lines.forEach(function (l) { box.appendChild(l); });
    var missed = {}; all.forEach(function (x) { if (!x.ok) missed[x.k] = (missed[x.k] || 0) + 1; });
    var mk = Object.keys(missed).sort(function (a, b) { return missed[b] - missed[a]; }).slice(0, 6);
    if (mk.length) box.appendChild(el('div', { class: 'note' }, [el('b', { text: 'Missed most: ' }), el('ul', { style: 'margin:4px 0 0;padding-left:18px' }, mk.map(function (k) { return el('li', { text: '“' + k.replace(' | ', ' ? ') + '”' + (missed[k] > 1 ? ' (×' + missed[k] + ')' : '') }); }))]));
    var MODE = { A: 'Label the word group', B: 'Label the split', M: 'Mixed' };
    box.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Date', 'Practice', 'Right', 'Time'].map(function (h) { return el('th', { text: h }); }))]),
      el('tbody', {}, mine.slice(0, 8).map(function (r) {
        var d = new Date(r.endedAt), s = r.seconds || 0;
        return el('tr', {}, [el('td', { text: isNaN(d) ? '' : d.toLocaleDateString() }), el('td', { text: MODE[r.mode] || r.mode }), el('td', { text: (r.right || 0) + ' of ' + (r.checked || 0) }), el('td', { text: Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2) })]);
      }))])]));
    return box;
  }
  root.ClauseLab = { renderPage: renderPage, load: load, studentSection: studentSection };
})(window);
