/* Clause Lab (Dec 16, 2026): Reference → Clause Lab. Practice telling independent clauses from dependent clauses and phrases,
   then using that to choose the punctuation at a split. Data: clauses.json in the content zip (original AH&A sentences):
   A [{ s, a 'ic'|'dc'|'ph', why }]  label a word group
   B [{ l, r, L (left is an IC), R (right is an IC), a [accepted: 'full'|'partial'|'pause'|'pair'|'none'], why }]  label both sides, then the split
   Rounds of 10 (Label / Split / Mixed), with feedback after each. Black and white.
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
    return { mode: mode, items: items, i: 0, right: 0, ans: {}, checked: false };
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
    if (!done) box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-cl-check': '1', disabled: ready ? null : 'disabled', onclick: function () { R.checked = true; if (ok) R.right++; redraw(); }, text: 'Check' })]));
    else {
      box.appendChild(el('div', { class: 'cl-why' }, [el('b', { text: ok ? 'Right. ' : 'Not quite. ' }), el('span', { html: (it.t === 'A' ? cap(LAB[x.a]).replace(/ \(.*\)$/, '') + '. ' : '') + x.why })]));
      box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn', 'data-cl-next': '1', onclick: function () { R.i++; R.ans = {}; R.checked = false; redraw(); }, text: R.i + 1 < R.items.length ? 'Next question' : 'See score' })]));
    }
    wrap.appendChild(box);
  }
  root.ClauseLab = { renderPage: renderPage, load: load };
})(window);
