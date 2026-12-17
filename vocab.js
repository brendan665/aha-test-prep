/* Vocab (Dec 16, 2026): Reference → Vocab. Data: vocab.json in the content zip (built by /home/claude/vocab/build_vocab.py):
   words  [{ h, p, d, r (roots), e (AH&A example), f (other forms), b (1 = basic), src 'bank'|'passages'|'standard', diff,
             ctx { q (question ID), s (sentence; [[word]] marks the word), ans (true = it was the right answer), p (from a passage) } }]
   roots [{ part, kind, m, x, bank [headwords] }] · families [{ suf, to, m, fam [[base, derived]], tip }] · borrowed [{ w, field, lit, sat, e }]
   Five views (Brendan's four activities, Dec 16): Word bank and Flashcards (a: new words), Roots (b), Word forms (c: suffixes that
   change the part of speech but keep the meaning), Borrowed meanings (d: math and science words used in a general sense).
   Students mark words ★ Know it / ⚠ Shaky / ✕ Unfamiliar. Marks are saved like the grammar checklist ratings, in
   grammarRatings/{studentId}_VOCAB (test 'VOCAB'), so no new database rule is needed; "first" keeps each word's first mark.
   Context sentences from SAT questions in a student's unfinished assignments are hidden (opts.hide from index.html bankOpts).
   window.VocabRef = { load(), renderPage(main, opts), studentSection(sid), setStore(s) } */
(function (root) {
  'use strict';
  var D = null, P = null, store = { list: function () { return []; }, save: null, err: null };
  var ui = { view: 'bank', q: '', src: 'all', lvl: 'all', pos: 'all', mine: 'all', shown: 40, card: 0, flip: false, deck: null, quiz: null };
  var R = { know: ['★', 'Know it'], shaky: ['⚠', 'Shaky'], 'new': ['✕', 'Unfamiliar'] };
  function load() {
    if (D) return Promise.resolve(D);
    if (!P) P = fetch('vocab.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D = j; return j; }, function (e) { P = null; throw e; });
    return P;
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  /* a sentence with [[word]] marked and *italics* from the bank */
  function marked(s) {
    var span = el('span');
    String(s || '').split(/(\[\[[^\]]+\]\])/).forEach(function (part) {
      var m = /^\[\[(.+)\]\]$/.exec(part);
      if (m) span.appendChild(el('b', { text: m[1] }));
      else part.split(/(\*[^*]+\*)/).forEach(function (p2) { var mi = /^\*(.+)\*$/.exec(p2); span.appendChild(mi ? el('i', { text: mi[1] }) : document.createTextNode(p2)); });
    });
    return span;
  }
  function css() {
    if (document.getElementById('vbStyle')) return;
    var s = document.createElement('style'); s.id = 'vbStyle';
    s.textContent =
      '.vb-list{display:flex;flex-direction:column;gap:10px}.vb-word{border:1px solid var(--line);border-radius:6px;padding:10px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 14px}' +
      '.vb-h{font-size:17px;font-weight:700}.vb-p{font-style:italic;color:var(--muted);margin-left:6px;font-weight:400;font-size:14px}.vb-d{line-height:1.45}' +
      '.vb-meta{font-size:13px;color:var(--muted);line-height:1.45}.vb-meta b{color:var(--ink)}.vb-ctx{font-size:13px;line-height:1.45;border-left:2px solid var(--line);padding-left:10px}' +
      '.vb-rate{display:flex;gap:4px;align-items:flex-start}.vb-rate button{font:inherit;font-size:13px;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:2px 8px;cursor:pointer;min-width:2.2em}' +
      '.vb-rate button[aria-pressed="true"]{background:var(--strong);color:var(--paper);border-color:var(--strong)}' +
      '.vb-card{border:1px solid var(--ink);border-radius:8px;min-height:230px;padding:24px;display:flex;flex-direction:column;justify-content:center;gap:10px;cursor:pointer;max-width:640px}' +
      '.vb-card .vb-h{font-size:28px}.vb-q{border:1px solid var(--line);border-radius:6px;padding:14px;max-width:720px;display:flex;flex-direction:column;gap:10px}' +
      '.vb-opts{display:flex;flex-direction:column;gap:6px}.vb-opts button{font:inherit;text-align:left;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:8px 10px;cursor:pointer;line-height:1.4}' +
      '.vb-opts button[data-st="right"]{border-color:var(--ink);font-weight:700}.vb-opts button[data-st="right"]::before{content:"✓ "}.vb-opts button[data-st="wrong"]{text-decoration:line-through}.vb-opts button[data-st="wrong"]::before{content:"✗ "}' +
      '.vb-root{border-top:1px dotted var(--line);padding:8px 0;display:grid;grid-template-columns:minmax(120px,200px) minmax(0,1fr);gap:4px 14px}' +
      '@media (max-width:700px){.vb-word{grid-template-columns:1fr}.vb-root{grid-template-columns:1fr}}';
    document.head.appendChild(s);
  }
  function isStudent() { return !!(root.AHA && root.AHA.isStudent && root.AHA.isStudent() && root.AHA.studentId); }
  function myRec() { var sid = root.AHA && root.AHA.studentId; return store.list().filter(function (r) { return r.studentId === sid && r.test === 'VOCAB'; })[0] || null; }
  function rate(h, val, redraw) {
    var sid = root.AHA.studentId, old = myRec() || {};
    var rec = { studentId: sid, test: 'VOCAB', ratings: Object.assign({}, old.ratings || {}), first: Object.assign({}, old.first || {}), updatedAt: new Date().toISOString() };
    if (rec.ratings[h] === val) delete rec.ratings[h]; else rec.ratings[h] = val;
    if (rec.ratings[h] && !rec.first[h]) rec.first[h] = val;
    if (store.save) store.save(sid + '_VOCAB', rec, redraw);
  }
  function rateBox(w, redraw) {
    if (!isStudent()) return null;
    var r = ((myRec() || {}).ratings || {})[w.h];
    return el('div', { class: 'vb-rate', role: 'group', 'aria-label': 'Mark ' + w.h }, ['know', 'shaky', 'new'].map(function (k) {
      return el('button', { type: 'button', 'aria-pressed': String(r === k), title: R[k][1], 'aria-label': R[k][1], disabled: !!store.err || !store.save, onclick: function (ev) { ev.stopPropagation(); rate(w.h, k, redraw); }, text: R[k][0] });
    }));
  }
  function seg(items, key, cb) {
    return el('div', { class: 'sec-tabs', role: 'group' }, items.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui[key] === o[0]), onclick: function () { ui[key] = o[0]; cb(); }, text: o[1] });
    }));
  }
  function sel(label, key, opts, cb) {
    return el('label', { class: 'note', style: 'display:flex;flex-direction:column;gap:2px' }, [label, el('select', { onchange: function (e) { ui[key] = e.target.value; cb(); } },
      opts.map(function (o) { return el('option', { value: o[0], selected: ui[key] === o[0] ? 'selected' : null, text: o[1] }); }))]);
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a, n, not) { return shuffle(a.filter(function (x) { return not.indexOf(x) < 0; })).slice(0, n); }

  /* ---------- filtering ---------- */
  function filtered() {
    var q = ui.q.trim().toLowerCase(), rt = ((myRec() || {}).ratings) || {};
    return D.words.filter(function (w) {
      if (ui.src !== 'all' && w.src !== ui.src) return false;
      if (ui.lvl === 'basic' && !w.b) return false;
      if (ui.lvl === 'adv' && w.b) return false;
      if (ui.pos !== 'all' && (w.p || '').indexOf(ui.pos) < 0) return false;
      if (ui.mine === 'none' && rt[w.h]) return false;
      if (ui.mine === 'study' && !(rt[w.h] === 'shaky' || rt[w.h] === 'new')) return false;
      if (ui.mine === 'know' && rt[w.h] !== 'know') return false;
      return !q || (w.h + ' ' + w.d + ' ' + (w.f || '') + ' ' + (w.r || '')).toLowerCase().indexOf(q) >= 0;
    });
  }
  function filters(wrap, redraw) {
    var search = el('input', { type: 'search', id: 'vb-search', placeholder: 'Search words, meanings, roots', value: ui.q, style: 'min-width:220px',
      oninput: function (e) { ui.q = e.target.value; ui.shown = 40; ui.deck = null; clearTimeout(search._t); search._t = setTimeout(redraw, 200); } });
    var ch = function () { ui.shown = 40; ui.deck = null; ui.card = 0; ui.flip = false; redraw(); };
    wrap.appendChild(el('div', { class: 'row', style: 'gap:12px;flex-wrap:wrap;align-items:flex-end' }, [
      el('label', { class: 'note', style: 'display:flex;flex-direction:column;gap:2px' }, ['Search', search]),
      sel('Source', 'src', [['all', 'All words'], ['bank', 'From SAT Words in Context questions'], ['passages', 'From SAT and ACT passages'], ['standard', 'Standard SAT/ACT list']], ch),
      sel('Level', 'lvl', [['all', 'All'], ['basic', 'Basic'], ['adv', 'Advanced']], ch),
      sel('Part of speech', 'pos', [['all', 'All'], ['noun', 'Nouns'], ['verb', 'Verbs'], ['adjective', 'Adjectives'], ['adverb', 'Adverbs']], ch),
      isStudent() ? sel('My marks', 'mine', [['all', 'All'], ['none', 'Not marked yet'], ['study', 'Shaky or Unfamiliar'], ['know', 'Know it']], ch) : null]));
  }

  /* ---------- word bank ---------- */
  function ctxLine(w, opts) {
    var c = w.ctx; if (!c || !c.s) return null;
    if (opts && opts.hide && opts.hide[c.q]) return el('div', { class: 'vb-meta', text: 'In the SAT: hidden until you finish the assignment that uses this question.' });
    /* locked Dec 16: the SAT question a bank word came from shows only after the student has answered it; instructors always see it */
    if (opts && opts.student && !c.p && !(opts.answered && opts.answered[c.q])) return el('div', { class: 'vb-meta', text: 'Tested in an SAT Words in Context question: the sentence appears here after you answer that question.' });
    var lab = c.p ? (c.act ? 'In an ACT passage: ' : 'In an SAT passage: ') : c.ans ? 'In the SAT, the right answer here: ' : 'In the SAT, an answer choice for this blank: ';
    return el('div', { class: 'vb-ctx' }, [el('span', { class: 'note', text: lab }), marked(c.s), isStudent() ? null : el('span', { class: 'note', text: ' · ' + c.q })]);
  }
  function wordCard(w, opts, redraw) {
    return el('div', { class: 'vb-word', 'data-word': w.h }, [
      el('div', { class: 'stack', style: 'gap:4px' }, [
        el('div', {}, [el('span', { class: 'vb-h', text: w.h }), el('span', { class: 'vb-p', text: w.p }), w.b ? el('span', { class: 'note', text: ' · basic' }) : null]),
        el('div', { class: 'vb-d', text: w.d }),
        w.r ? el('div', { class: 'vb-meta' }, [el('b', { text: 'Parts: ' }), w.r]) : null,
        w.e ? el('div', { class: 'vb-meta' }, [el('b', { text: 'Example: ' }), w.e]) : null,
        w.f ? el('div', { class: 'vb-meta' }, [el('b', { text: 'Related forms: ' }), w.f]) : null,
        ctxLine(w, opts)]),
      rateBox(w, redraw)]);
  }
  function bankView(wrap, opts, redraw) {
    filters(wrap, redraw);
    var list = filtered();
    wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: list.length + (list.length === 1 ? ' word' : ' words') + (isStudent() ? ' · ★ Know it · ⚠ Shaky · ✕ Unfamiliar: your marks are saved and shape your flashcards.' : '') }));
    var box = el('div', { class: 'vb-list' });
    list.slice(0, ui.shown).forEach(function (w) { box.appendChild(wordCard(w, opts, redraw)); });
    wrap.appendChild(box);
    if (list.length > ui.shown) wrap.appendChild(el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.shown += 60; redraw(); }, text: 'Show more (' + (list.length - ui.shown) + ' left)' }));
  }

  /* ---------- flashcards ---------- */
  function cardsView(wrap, opts, redraw) {
    filters(wrap, redraw);
    if (!ui.deck) { ui.deck = filtered().map(function (w) { return w.h; }); ui.card = 0; ui.flip = false; }
    var byH = {}; D.words.forEach(function (w) { byH[w.h] = w; });
    var deck = ui.deck.filter(function (h) { return byH[h]; });
    if (!deck.length) { wrap.appendChild(el('p', { class: 'muted', text: 'No words match. Change the filters above.' })); return; }
    if (ui.card >= deck.length) ui.card = 0;
    var w = byH[deck[ui.card]];
    wrap.appendChild(el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, [
      el('span', { class: 'note', text: 'Card ' + (ui.card + 1) + ' of ' + deck.length }),
      el('button', { type: 'button', class: 'btn ghost small', onclick: function () { ui.deck = shuffle(deck); ui.card = 0; ui.flip = false; redraw(); }, text: 'Shuffle' }),
      el('button', { type: 'button', class: 'btn ghost small', onclick: function () { ui.deck = null; redraw(); }, text: 'Restart in order' })]));
    var card = el('div', { class: 'vb-card', role: 'button', tabindex: '0', 'aria-label': ui.flip ? 'Card back; click to flip' : 'Card front; click to see the meaning', 'data-card': w.h,
      onclick: function () { ui.flip = !ui.flip; redraw(); }, onkeydown: function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); ui.flip = !ui.flip; redraw(); } } },
      ui.flip ? [el('div', {}, [el('span', { class: 'vb-h', style: 'font-size:20px', text: w.h }), el('span', { class: 'vb-p', text: w.p })]), el('div', { class: 'vb-d', style: 'font-size:17px', text: w.d }),
          w.r ? el('div', { class: 'vb-meta' }, [el('b', { text: 'Parts: ' }), w.r]) : null, w.e ? el('div', { class: 'vb-meta' }, [el('b', { text: 'Example: ' }), w.e]) : null, ctxLine(w, opts)]
        : [el('div', { class: 'vb-h', text: w.h }), el('div', { class: 'vb-p', style: 'margin:0', text: w.p }), el('div', { class: 'note', text: 'Say what it means, then tap or press Space to check.' })]);
    wrap.appendChild(card);
    var next = function () { ui.card = (ui.card + 1) % deck.length; ui.flip = false; redraw(); };
    wrap.appendChild(el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;align-items:center' }, [
      el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.card = (ui.card - 1 + deck.length) % deck.length; ui.flip = false; redraw(); }, text: '← Previous' }),
      el('button', { type: 'button', class: 'btn', onclick: next, text: 'Next →' })].concat(isStudent() ? [el('span', { class: 'note', text: 'Mark it:' }),
      el('div', { class: 'vb-rate', role: 'group', 'aria-label': 'Mark ' + w.h }, ['know', 'shaky', 'new'].map(function (k) {
        var r = ((myRec() || {}).ratings || {})[w.h];
        return el('button', { type: 'button', 'aria-pressed': String(r === k), 'aria-label': R[k][1], title: R[k][1], disabled: !!store.err || !store.save, onclick: function () { rate(w.h, k, function () {}); next(); }, text: R[k][0] + ' ' + R[k][1] });
      }))] : [])));
  }

  /* ---------- quizzes (roots, word forms, borrowed meanings) ---------- */
  function quiz(wrap, kind, make, redraw, intro) {
    var Q = ui.quiz && ui.quiz.kind === kind ? ui.quiz : null;
    if (!Q) {
      wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;align-items:center' }, [el('button', { type: 'button', class: 'btn', 'data-quiz': kind, onclick: function () { ui.quiz = { kind: kind, qs: make(10), i: 0, right: 0, picked: null }; redraw(); }, text: 'Practice: 10 questions' }),
        el('span', { class: 'note', text: intro })]));
      return;
    }
    if (Q.i >= Q.qs.length) {
      wrap.appendChild(el('div', { class: 'vb-q' }, [el('b', { text: Q.right + ' of ' + Q.qs.length + ' right.' }),
        el('div', { class: 'row', style: 'gap:8px' }, [el('button', { type: 'button', class: 'btn', onclick: function () { ui.quiz = { kind: kind, qs: make(10), i: 0, right: 0, picked: null }; redraw(); }, text: 'Another 10' }),
          el('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.quiz = null; redraw(); }, text: 'Done' })])]));
      return;
    }
    var q = Q.qs[Q.i];
    wrap.appendChild(el('div', { class: 'vb-q', 'data-qi': String(Q.i) }, [el('div', { class: 'note', text: 'Question ' + (Q.i + 1) + ' of ' + Q.qs.length + ' · ' + Q.right + ' right so far' }),
      el('div', { style: 'line-height:1.5' }, [typeof q.prompt === 'string' ? q.prompt : q.prompt]),
      el('div', { class: 'vb-opts' }, q.opts.map(function (o, k) {
        var st = Q.picked == null ? null : k === q.a ? 'right' : k === Q.picked ? 'wrong' : null;
        return el('button', { type: 'button', 'data-st': st, disabled: Q.picked != null ? 'disabled' : null, onclick: function () { Q.picked = k; if (k === q.a) Q.right++; redraw(); }, text: o });
      })),
      Q.picked != null ? el('div', { class: 'vb-meta', style: 'color:var(--ink)' }, [el('b', { text: Q.picked === q.a ? 'Right. ' : 'Not quite. ' }), q.why || '']) : null,
      Q.picked != null ? el('div', {}, [el('button', { type: 'button', class: 'btn', onclick: function () { Q.i++; Q.picked = null; redraw(); }, text: Q.i + 1 < Q.qs.length ? 'Next question' : 'See score' })]) : null]));
  }
  function mc(prompt, right, wrongs, why) { var opts = shuffle([right].concat(wrongs)); return { prompt: prompt, opts: opts, a: opts.indexOf(right), why: why }; }

  function rootsView(wrap, redraw) {
    var byH = {}; D.words.forEach(function (w) { byH[w.h] = w; });
    quiz(wrap, 'roots', function (n) {
      var out = [], rs = D.roots, ms = rs.map(function (r) { return r.m; });
      var withR = D.words.filter(function (w) { return w.r && w.r.indexOf('+') > 0; });
      for (var i = 0; i < n; i++) {
        if (i % 2 === 0) { var r = rs[Math.floor(Math.random() * rs.length)]; out.push(mc(el('span', {}, ['What does ', el('b', { text: r.part }), ' mean?']), r.m, pick(ms, 3, [r.m]), r.part + ' means “' + r.m + '”, as in ' + r.x + '.')); }
        else {
          var w = withR[Math.floor(Math.random() * withR.length)];
          var same = D.words.filter(function (x) { return x.p === w.p && x.h !== w.h; }).map(function (x) { return x.d; });
          out.push(mc(el('span', {}, ['Use the parts to estimate the meaning of ', el('b', { text: w.h }), ': ' + w.r + '.']), w.d, pick(same, 3, [w.d]), w.h + ': ' + w.d + '.'));
        }
      }
      return out;
    }, redraw, 'Alternates root meanings with estimating a word’s meaning from its parts.');
    var q = ui.q.trim().toLowerCase();
    var search = el('input', { type: 'search', id: 'vb-search', placeholder: 'Search roots (e.g. spec, bene)', value: ui.q, style: 'min-width:220px',
      oninput: function (e) { ui.q = e.target.value; clearTimeout(search._t); search._t = setTimeout(redraw, 200); } });
    wrap.appendChild(search);
    ['prefix', 'root'].forEach(function (kind) {
      var list = D.roots.filter(function (r) { return (r.kind === kind || (kind === 'root' && r.kind !== 'prefix')) && (!q || (r.part + ' ' + r.m + ' ' + r.x).toLowerCase().indexOf(q) >= 0); });
      if (!list.length) return;
      wrap.appendChild(el('h2', { style: 'margin:10px 0 0', text: kind === 'prefix' ? 'Prefixes' : 'Roots' }));
      list.forEach(function (r) {
        wrap.appendChild(el('div', { class: 'vb-root' }, [el('div', {}, [el('b', { text: r.part })]),
          el('div', { class: 'stack', style: 'gap:2px' }, [el('div', { text: r.m }), el('div', { class: 'vb-meta', text: 'Examples: ' + r.x }),
            r.bank && r.bank.length ? el('details', { class: 'vb-meta' }, [el('summary', { style: 'cursor:pointer', text: r.bank.length + ' word' + (r.bank.length === 1 ? '' : 's') + ' in the bank' }),
              el('div', { style: 'margin-top:4px', text: r.bank.map(function (h) { return h + (byH[h] ? ' (' + byH[h].d + ')' : ''); }).join(' · ') })]) : null])]));
      });
    });
  }
  function formsView(wrap, redraw) {
    quiz(wrap, 'forms', function (n) {
      var all = []; D.families.forEach(function (f) { f.fam.forEach(function (p) { all.push({ f: f, base: p[0], d: p[1] }); }); });
      return shuffle(all).slice(0, n).map(function (it) {
        var others = shuffle(all.filter(function (x) { return x.f !== it.f && x.f.to !== it.f.to; })).slice(0, 2).map(function (x) { return x.d; });
        return mc(el('span', {}, ['Which word is the ', el('b', { text: it.f.to }), ' form of ', el('b', { text: it.base }), ', with the same core meaning?']), it.d, [it.base].concat(others),
          it.f.suf + ' makes a ' + it.f.to + ': ' + it.f.m + '. ' + it.base + ' → ' + it.d + '.');
      });
    }, redraw, 'Pick the form a sentence needs, then keep the same meaning.');
    D.families.forEach(function (f) {
      wrap.appendChild(el('div', { class: 'vb-word' }, [el('div', { class: 'stack', style: 'gap:4px' }, [
        el('div', {}, [el('span', { class: 'vb-h', text: f.suf }), el('span', { class: 'vb-p', text: 'makes a ' + f.to })]),
        el('div', { class: 'vb-d', text: f.m }),
        el('div', { class: 'vb-meta', text: f.fam.map(function (p) { return p[0] + ' → ' + p[1]; }).join(' · ') }),
        f.tip ? el('div', { class: 'vb-meta' }, [el('b', { text: 'On the test: ' }), f.tip]) : null])]));
    });
  }
  function borrowedView(wrap, redraw) {
    quiz(wrap, 'borrowed', function (n) {
      return shuffle(D.borrowed).slice(0, n).map(function (b) {
        var others = pick(D.borrowed.map(function (x) { return x.sat; }), 2, [b.sat]);
        var s = b.e.replace(new RegExp('\\b(' + b.w + '\\w*)', 'i'), '[[$1]]');
        return mc(el('span', {}, ['In this sentence, what does ', el('b', { text: b.w }), ' mean? “', marked(s), '”']), b.sat, [b.lit].concat(others),
          'In ' + b.field + ', ' + b.w + ' means “' + b.lit + '”. In general writing it means “' + b.sat + '”.');
      });
    }, redraw, 'Words from math and science used in a general sense: use the technical meaning to estimate the everyday one.');
    D.borrowed.forEach(function (b) {
      wrap.appendChild(el('div', { class: 'vb-word' }, [el('div', { class: 'stack', style: 'gap:4px' }, [
        el('div', {}, [el('span', { class: 'vb-h', text: b.w }), el('span', { class: 'vb-p', text: b.field })]),
        el('div', { class: 'vb-meta' }, [el('b', { text: 'In ' + b.field + ': ' }), b.lit]),
        el('div', { class: 'vb-d' }, [el('b', { text: 'In general writing: ' }), b.sat]),
        el('div', { class: 'vb-meta' }, [el('b', { text: 'Example: ' }), b.e])])]));
    });
  }

  /* ---------- Reference → Vocab ---------- */
  function renderPage(main, opts) {
    css();
    var wrap = el('div', { class: 'stack', 'data-vb': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var foc = document.activeElement && document.activeElement.id, y = root.scrollY; p.removeChild(wrap); renderPage(p, opts); if (foc === 'vb-search') { var s = document.getElementById('vb-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } } root.scrollTo(0, y); }
    if (!D) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading vocab…' }));
      load().then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The vocab bank did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    wrap.appendChild(seg([['bank', 'Word bank'], ['cards', 'Flashcards'], ['roots', 'Roots'], ['forms', 'Word forms'], ['borrowed', 'Borrowed meanings']], 'view', function () { ui.quiz = null; ui.q = ''; ui.deck = null; redraw(); }));
    var intro = { bank: D.words.length + ' words: the SAT bank’s Hard and Medium Words in Context words (right answers and wrong choices), words from SAT and ACT passages, and a standard SAT/ACT list. Each has an AH&A definition and example, its word parts, and where it appears on the test.',
      cards: 'Flashcards for the words matching the filters. ' + (isStudent() ? 'Mark each card; then filter by “Shaky or Unfamiliar” to study those again.' : 'Students mark each card ★ / ⚠ / ✕.'),
      roots: 'Prefixes and roots that unlock many SAT words. Learn the meaning, then use it to estimate words you haven’t seen.',
      forms: 'Suffixes change a word’s part of speech but keep its core meaning: if you know “mitigate,” you know “mitigation.”',
      borrowed: 'Math and science words that the SAT uses in a general sense. The technical meaning points to the everyday one.' }[ui.view];
    wrap.appendChild(el('p', { class: 'note', style: 'margin:0;max-width:80ch;line-height:1.5', text: intro }));
    if (isStudent() && store.err) wrap.appendChild(el('p', { class: 'note', text: 'Marks can’t be saved yet. Ask your instructor.' }));
    if (ui.view === 'bank') bankView(wrap, opts, redraw);
    else if (ui.view === 'cards') cardsView(wrap, opts, redraw);
    else if (ui.view === 'roots') rootsView(wrap, redraw);
    else if (ui.view === 'forms') formsView(wrap, redraw);
    else borrowedView(wrap, redraw);
  }

  /* ---------- the student page ---------- */
  function studentSection(sid) {
    css();
    var box = el('div', { class: 'stack', style: 'gap:6px' }, [el('h2', { text: 'Vocab' })]);
    var rec = store.list().filter(function (r) { return r.studentId === sid && r.test === 'VOCAB'; })[0];
    if (!rec || !Object.keys(rec.ratings || {}).length) { box.appendChild(el('p', { class: 'muted', text: isStudent() ? 'No words marked yet. Open Reference → Vocab to start.' : 'No words marked yet. Students mark words in Reference → Vocab.' })); return box; }
    var c = { know: 0, shaky: 0, 'new': 0 }, moved = 0, study = [];
    Object.keys(rec.ratings).forEach(function (h) { var r = rec.ratings[h]; if (c[r] != null) c[r]++; if (r === 'know' && rec.first && rec.first[h] && rec.first[h] !== 'know') moved++; if (r !== 'know') study.push(h); });
    box.appendChild(el('p', { style: 'margin:0', text: (c.know + c.shaky + c['new']) + ((c.know + c.shaky + c['new']) === 1 ? ' word' : ' words') + ' marked · ★ ' + c.know + ' · ⚠ ' + c.shaky + ' · ✕ ' + c['new'] + ' · ✓ ' + moved + ' moved to Know it' + (rec.updatedAt ? ' · last marked ' + new Date(rec.updatedAt).toLocaleDateString() : '') }));
    if (study.length) box.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: 'Still studying: ' }), study.sort().slice(0, 40).join(' · ') + (study.length > 40 ? ' …' : '')]));
    return box;
  }

  root.VocabRef = { load: load, renderPage: renderPage, studentSection: studentSection, setStore: function (s) { Object.assign(store, s); } };
})(window);
