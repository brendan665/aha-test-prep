/* Parts of speech (Dec 15, 2026), from Brendan's "Parts of Speech Lab" draft (artifact BPVZNV2n9zCQXqeWJGjmEy):
   every word of 191 SAT Boundaries and Form, Structure, and Sense passages tagged by part of speech (posdata.json, in the
   content zip because it holds College Board text). Two uses:
   1. A "Parts of speech" switch on those questions in drills and the SAT question bank. While the question is open the blank
      stays a blank (the tagged text has the answer filled in); once the answer is shown, the answer's words are filled in and shaded.
   2. Reference → Parts of Speech Lab (renamed Dec 16): the Lab itself (Study: colors and labels on every word; Practice: find every noun, verb, …).
   Colors (Brendan, Dec 15): this tool keeps the Lab's color coding, with a text label under each word as well.
   The switch is remembered per browser (localStorage, wrapped in try/catch).
   window.POS = { load(cb), ready(), has(id), on(), set(on), toggle(id, revealed, redraw), passage(id, revealed), renderLab(main, opts) } */
(function (root) {
  'use strict';
  var D = null, byId = {}, loading = null, failed = false;
  var CAT = [
    { k: 'Noun', ab: 'N', d: 'Names a person, place, thing or idea.', sat: 'Subjects and objects; find the subject to check subject–verb agreement.' },
    { k: 'Pronoun', ab: 'PRO', d: 'Stands in for a noun (it, they, which, who, its).', sat: 'Pronoun agreement and relative (subordinate) pronouns: who, whom, whose, which, that. A relative pronoun starts a dependent clause that describes a noun, so that clause can’t stand alone as a sentence.' },
    { k: 'Verb', ab: 'V', d: 'Shows an action or a state of being.', sat: 'Every sentence needs a main verb; tense and agreement questions test these. Past tense stands alone (she wrote); the past participle needs has/have/had or a form of be (she has written, it was written). The ACT asks this directly: had went ✗, had gone ✓.' },
    { k: 'Adjective', ab: 'ADJ', d: 'Describes a noun.', sat: 'Modifiers; participles (-ing, -ed words) often act as adjectives.' },
    { k: 'Adverb', ab: 'ADV', d: 'Describes a verb, an adjective or another adverb (quickly, very, however).', sat: 'Transition words like “however” are adverbs: they cannot join two sentences with a comma alone.' },
    { k: 'Preposition', ab: 'PREP', d: 'Links a noun to the rest of the sentence (in, of, by, among).', sat: 'A prepositional phrase never holds the subject: skip it when checking agreement.' },
    { k: 'Conjunction', ab: 'CONJ', d: 'Joins words or clauses (and, but, because, although).', sat: 'Coordinating (FANBOYS) vs. subordinating conjunctions decide the punctuation between clauses. Subordinating conjunctions (because, although, while, since, unless, if, when, after, before, until, whereas) start a dependent clause.' },
    { k: 'Determiner', ab: 'DET', d: 'Points to a noun (the, a, this, every).', sat: 'Usually no punctuation between a determiner and its noun.' },
    { k: 'Interjection', ab: 'INTJ', d: 'An exclamation (oh, wow).', sat: 'Rare on the SAT.' }
  ];
  var COLORS = [['#1d63c4', '#e3eefc'], ['#0b7f86', '#dcf3f3'], ['#c2321f', '#fde5e0'], ['#a35f00', '#fbecd2'], ['#7a3fb8', '#efe4fb'], ['#2f7d32', '#e1f2df'], ['#b5226e', '#fbe1ee'], ['#6b6257', '#ece8e2'], ['#8a6d00', '#f6efc8']];
  var SUBTXT = {
    'article': 'article', 'common': 'common noun', 'past': 'past tense, main verb', 'common · used as modifier': 'noun used to describe another noun',
    'number': 'number', 'proper': 'proper noun', 'compound (hyphenated)': 'hyphenated compound', 'subordinating': 'subordinating conjunction: starts a dependent clause',
    'helping · past': 'helping verb, past tense', 'past participle': 'past participle', '-ing (participle)': '-ing participle', 'coordinating': 'coordinating conjunction (FANBOYS)',
    'helping · present': 'helping verb, present tense', 'possessive': 'possessive', 'helping · modal': 'modal helping verb (can, may, would…)',
    'base': 'base form (follows a helping verb or another verb)', 'relative': 'relative: starts a clause that describes a noun', 'present': 'present tense, main verb',
    'participial (verb form used as adjective)': 'participle used as an adjective', 'personal': 'personal pronoun', 'proper · possessive': 'possessive proper noun',
    'linking · present': 'linking verb, present tense', 'linking · past participle': 'linking verb, past participle', 'infinitive marker “to”': 'infinitive marker “to” (part of the verb, not a preposition)',
    'infinitive': 'infinitive (to + verb), not a tense on its own', 'correlative': 'correlative conjunction (both…and, either…or)', 'particle': 'particle that completes a phrasal verb (set up, point out)',
    'introduces a clause': 'adverb that introduces a clause (how, why)', 'linking · past': 'linking verb, past tense', 'expletive “there”': '“there” as a placeholder subject; the real subject comes after the verb',
    'helping · -ing (participle)': 'helping verb, -ing form', 'indefinite': 'indefinite pronoun', 'helping · past participle': 'helping verb, past participle', 'negation': 'negation',
    'conjunctive (transition)': 'transition (conjunctive adverb): cannot join clauses with a comma alone', '-ing (gerund)': '-ing gerund: acts as a noun', 'helping · base': 'helping verb, base form',
    'introduces a noun clause': 'starts a clause that acts as a noun', 'reflexive / intensive': 'reflexive or intensive (-self)', 'linking · infinitive': 'linking verb, infinitive',
    'transitional phrase “that is”': 'part of the transitional phrase “that is”', 'demonstrative': 'demonstrative pronoun', 'foreign / other': 'foreign or technical term',
    'linking · -ing (participle)': 'linking verb, -ing form', 'common (-ing form)': '-ing word used as a plain noun', 'linking · base': 'linking verb, base form'
  };
  function abbr(c, s) {
    if (c === 2) { if (s.indexOf('helping') === 0) return 'HV'; if (s.indexOf('linking') === 0) return 'LV'; if (s.indexOf('infinitive marker') === 0) return 'V·to'; return 'V'; }
    if (c === 4 && s.indexOf('conjunctive') === 0) return 'ADV·TR';
    if (c === 6) { if (s === 'coordinating') return 'CC'; if (s.indexOf('subord') === 0) return 'SC'; if (s === 'correlative') return 'COR'; }
    return CAT[c] ? CAT[c].ab : '';
  }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('aha-pos-' + k)); localStorage.setItem('aha-pos-' + k, JSON.stringify(v)); } catch (e) { return null; } }
  var ON = !!store('on');

  function load(cb) {
    if (D) { if (cb) cb(); return Promise.resolve(); }
    if (!loading) loading = fetch('posdata.json').then(function (r) { if (!r.ok) throw new Error('posdata ' + r.status); return r.json(); })
      .then(function (d) { D = d; D.Q.forEach(function (q) { byId[q.id] = q; }); }, function () { failed = true; });
    return loading.then(function () { if (cb) cb(); });
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v === true ? '' : v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function css() {
    if (document.getElementById('posStyle')) return;
    var s = document.createElement('style'); s.id = 'posStyle';
    var v = COLORS.map(function (c, i) { return '.pos-w.c' + i + '{--c:' + c[0] + ';--cb:' + c[1] + '}'; }).join('');
    s.textContent = v +
      '.pos-txt{font-family:var(--font-serif,Georgia,serif);font-size:17px;line-height:1.6;overflow-wrap:break-word}' +
      '.pos-w{display:inline-flex;flex-direction:column;align-items:center;vertical-align:top;margin-block:2px;border-radius:3px;padding:0 1px;cursor:pointer;border-bottom:2px solid transparent;line-height:1.35}' +
      '.pos-w::after{content:attr(data-ab);font-family:var(--font-sans,system-ui);font-size:10px;line-height:1;letter-spacing:.06em;font-weight:600;color:var(--c);padding-bottom:2px;white-space:nowrap}' +
      '.pos-nolab .pos-w::after{content:none}.pos-nolab .pos-txt{line-height:1.9}' +
      '.pos-w.lit{background:var(--cb);color:var(--c);border-bottom-color:var(--c)}.pos-w.dim::after{opacity:0}' +
      '.pos-w.sel{outline:2px solid var(--ink);outline-offset:1px}.pos-w:focus-visible{outline:2px solid var(--ink);outline-offset:2px}' +
      '.pos-ans{background:#fff4b8;box-shadow:0 0 0 2px #fff4b8}.pos-w.pos-ans{box-shadow:0 0 0 2px #d4a800}.pos-blank{display:inline-block;min-width:4em;border-bottom:2px solid var(--ink);margin:0 2px}' +
      '.pos-bar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:0 0 10px}' +
      '.pos-key{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12px;color:var(--muted)}.pos-key span{display:inline-flex;gap:4px;align-items:center}' +
      '.pos-sw{width:10px;height:10px;border-radius:2px;display:inline-block}' +
      '.pos-insp{font-size:13px;color:var(--muted);min-height:1.4em;margin-top:8px}.pos-insp b{color:var(--ink)}' +
      '.pos-chip{border:1px solid var(--line);background:var(--bg,#fff);font:inherit;font-size:13px;padding:4px 9px 4px 7px;border-radius:999px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}' +
      '.pos-chip[aria-pressed="false"]{opacity:.45}.pos-chip.target[aria-pressed="true"]{outline:2px solid var(--ink);outline-offset:1px}' +
      '.pos-w.pick{background:var(--ink);color:#fff}.pos-w.right{background:#dff1e6;border-bottom-color:#1f7a4a}.pos-w.wrong{text-decoration:line-through 2px #b3261e;background:#fbe3e1}' +
      '.pos-w.missed{border-bottom:2px dashed #b26b00;background:#fbecd2}' +
      '.pos-slip{border:1px solid var(--line);border-radius:6px;padding:14px 16px;margin-bottom:14px}';
    document.head.appendChild(s);
  }

  /* the passage as tagged words; the answer's words (b = 1) stay a blank until revealed */
  function passage(id, revealed, opts) {
    css(); opts = opts || {};
    var q = byId[id], txt = el('div', { class: 'pos-txt' }), insp = el('div', { class: 'pos-insp', 'aria-live': 'polite', text: 'Tap a word to see its full tag.' });
    var on = opts.on || null;
    var chunk = null, inBlank = false;
    function flush() { if (chunk) { txt.appendChild(chunk); chunk = null; } }
    q.t.forEach(function (t, ti) {
      var w = t[0], sp = t[1], c = t[2], s = t[3], b = t[4];
      if (b && !revealed) {
        if (!inBlank) { flush(); txt.appendChild(el('span', { class: 'pos-blank', 'aria-label': 'blank', text: ' ' })); inBlank = true; }
        if (sp) { var nb = q.t[ti + 1]; if (!(nb && nb[4])) txt.appendChild(document.createTextNode(' ')); }
        return;
      }
      inBlank = false;
      chunk = chunk || el('span', { style: 'white-space:nowrap' });
      if (c >= 9) chunk.appendChild(el('span', { class: b ? 'pos-ans' : null, text: w }));
      else {
        var sub = D.S[s];
        var lit = !on || on.indexOf(c) >= 0;
        chunk.appendChild(el('span', { class: 'pos-w c' + c + (lit ? ' lit' : ' dim') + (b ? ' pos-ans' : ''), tabindex: '0', 'data-ab': abbr(c, sub), 'data-c': String(c), 'data-t': String(ti), text: w,
          onclick: function (e) {
            if (opts.onWord && opts.onWord(e.currentTarget, c)) return;
            Array.prototype.forEach.call(txt.querySelectorAll('.sel'), function (x) { x.classList.remove('sel'); }); e.currentTarget.classList.add('sel');
            insp.textContent = '';
            insp.appendChild(el('b', { text: '“' + w + '”' })); insp.appendChild(document.createTextNode(' · '));
            insp.appendChild(el('span', { style: 'font-weight:600;color:' + COLORS[c][0], text: CAT[c].k }));
            var st = SUBTXT[sub] != null ? SUBTXT[sub] : sub; if (st) insp.appendChild(document.createTextNode(' · ' + st));
            if (b) insp.appendChild(document.createTextNode(' · part of the answer'));
          },
          onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } }));
      }
      if (sp) { flush(); txt.appendChild(document.createTextNode(' ')); }
    });
    flush();
    return el('div', { class: 'pos-pass' + (opts.labels === false ? ' pos-nolab' : '') }, [txt, insp]);
  }
  function key() {
    return el('div', { class: 'pos-key', 'aria-hidden': 'true' }, CAT.slice(0, 8).map(function (c, i) {
      return el('span', {}, [el('i', { class: 'pos-sw', style: 'background:' + COLORS[i][0] }), c.k + ' (' + c.ab + ')']);
    }));
  }
  /* the switch shown above a tagged question's passage */
  function toggle(redraw) {
    css();
    return el('div', { class: 'pos-bar' }, [
      el('button', { type: 'button', class: 'btn ghost small', 'aria-pressed': String(ON), onclick: function () { ON = !ON; store('on', ON); redraw(); }, text: ON ? 'Parts of speech: on' : 'Parts of speech' }),
      ON ? key() : null]);
  }

  /* ---------- Reference → Parts of speech (the Lab) ---------- */
  var L = { mode: 'study', labels: store('labels') !== false, on: store('onset') || [0, 1, 2, 3, 4, 5, 6, 7, 8], target: 2, skill: 'all', diff: 'all', q: '', shown: 20 };
  function renderLab(main, opts) {
    css(); opts = opts || {};
    var hide = opts.hide || {};
    var wrap = el('div', { class: 'stack' });
    main.appendChild(wrap);
    if (!D) {
      wrap.appendChild(el('p', { class: 'muted', text: failed ? 'The parts-of-speech data did not load. Reload the page, or ask your instructor to bring in the latest content.' : 'Loading…' }));
      if (!failed) load(function () { if (wrap.isConnected) { main.removeChild(wrap); renderLab(main, opts); } });
      return;
    }
    function redraw() { main.removeChild(wrap); renderLab(main, opts); }
    var pr = L.mode === 'practice';
    function seg(items, key, cb) {
      return el('div', { class: 'sec-tabs', role: 'group' }, items.map(function (o) {
        return el('button', { type: 'button', 'aria-pressed': String(String(L[key]) === String(o[0])), onclick: function () { L[key] = o[0]; L.shown = 20; if (cb) cb(); redraw(); }, text: o[1] });
      }));
    }
    var chips = el('div', { class: 'row', style: 'gap:6px' }, [el('span', { class: 'note', text: pr ? 'Find every' : 'Color' })].concat(CAT.slice(0, 8).map(function (c, i) {
      var p = pr ? L.target === i : L.on.indexOf(i) >= 0;
      return el('button', { type: 'button', class: 'pos-chip' + (pr ? ' target' : ''), 'aria-pressed': String(p), onclick: function () {
        if (pr) L.target = i; else { var k = L.on.indexOf(i); if (k >= 0) L.on.splice(k, 1); else L.on.push(i); store('onset', L.on); }
        redraw(); } }, [el('i', { class: 'pos-sw', style: 'background:' + COLORS[i][0] }), c.k]);
    })).concat(pr ? [] : [el('button', { type: 'button', class: 'pos-chip', onclick: function () { L.on = [0, 1, 2, 3, 4, 5, 6, 7, 8]; store('onset', L.on); redraw(); }, text: 'All' }),
      el('button', { type: 'button', class: 'pos-chip', onclick: function () { L.on = []; store('onset', L.on); redraw(); }, text: 'None' })]));
    var search = el('input', { type: 'search', placeholder: 'A word or question ID', value: L.q, id: 'pos-search', oninput: function (e) { L.q = e.target.value.trim().toLowerCase(); L.shown = 20; clearTimeout(search._t); search._t = setTimeout(function () { redraw(); var s = document.getElementById('pos-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); } });
    wrap.appendChild(el('div', {}, [el('h2', { style: 'margin:0', text: 'Parts of Speech Lab' }),
      el('p', { class: 'muted', style: 'margin:4px 0 0;max-width:70ch', text: 'Every word in ' + D.Q.length + ' SAT Boundaries and Form, Structure, and Sense passages, tagged by part of speech. The correct answer is filled into each blank and shaded so you can see what the question was testing. Study with the colors on, then switch to Practice and find the words yourself.' })]));
    var guide = el('details', { class: 'card', style: 'padding:10px 14px' }, [el('summary', { style: 'cursor:pointer;font-weight:600', text: 'Field guide: the parts of speech and why they matter on the SAT' }),
      el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px 20px;margin-top:10px' }, CAT.map(function (c, i) {
        return el('div', {}, [el('div', { style: 'font-weight:600;display:flex;gap:6px;align-items:center' }, [el('i', { class: 'pos-sw', style: 'background:' + COLORS[i][0] }), c.k + ' · ' + c.ab]),
          el('div', { class: 'note', text: c.d }), el('div', { class: 'note', style: 'color:var(--ink)', text: 'On the SAT and ACT: ' + c.sat })]);
      }))]);
    wrap.appendChild(guide);
    wrap.appendChild(el('div', { class: 'stack', style: 'gap:8px' }, [
      el('div', { class: 'row' }, [seg([['study', 'Study'], ['practice', 'Practice']], 'mode'),
        pr ? null : el('label', { class: 'row', style: 'gap:6px' }, [el('input', { type: 'checkbox', checked: L.labels, onchange: function (e) { L.labels = e.target.checked; store('labels', L.labels); redraw(); } }), 'Tag labels'])]),
      chips,
      el('div', { class: 'row' }, [seg([['all', 'All skills'], ['0', 'Boundaries'], ['1', 'Form, Structure & Sense']], 'skill'), seg([['all', 'All'], ['M', 'Medium'], ['H', 'Hard']], 'diff'), search])]));
    var list = D.Q.filter(function (q) {
      if (hide[q.id]) return false;
      if (L.skill !== 'all' && String(q.k) !== L.skill) return false;
      if (L.diff !== 'all' && q.d !== L.diff) return false;
      if (L.q && q.id.indexOf(L.q) < 0 && (q.cv || '').toLowerCase().indexOf(L.q) < 0 && !q.t.some(function (t) { return t[0].toLowerCase() === L.q; })) return false;
      return true;
    });
    wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: list.length + (list.length === 1 ? ' passage' : ' passages') + (Object.keys(hide).length ? ' (passages from drills you haven’t finished yet appear once you finish them)' : '') }));
    list.slice(0, L.shown).forEach(function (q) {
      var slip = el('article', { class: 'pos-slip' });
      slip.appendChild(el('div', { class: 'row note', style: 'gap:10px;margin-bottom:8px' }, [el('span', { style: 'font-family:var(--font-mono);color:var(--ink)', text: q.id }),
        el('span', { text: q.k ? 'Form, Structure & Sense' : 'Boundaries' }), el('span', { text: q.d === 'H' ? 'Hard' : 'Medium' }), q.cv ? el('span', { text: 'Tests ' + q.cv }) : null]));
      var picks = {};
      var p = passage(q.id, true, { on: pr ? [] : L.on, labels: pr ? false : L.labels, onWord: pr ? function (n) { n.classList.remove('right', 'wrong', 'missed'); n.classList.toggle('pick'); return true; } : null });
      slip.appendChild(p);
      if (pr) p.querySelector('.pos-insp').textContent = 'Tap every ' + CAT[L.target].k.toLowerCase() + ' you see, then check.';
      var score = el('span', { class: 'note' });
      var qbox = null;
      slip.appendChild(el('div', { class: 'row', style: 'margin-top:8px' }, [
        pr ? el('button', { type: 'button', class: 'btn small', onclick: function () {
          var g = 0, r = 0, m = 0;
          Array.prototype.forEach.call(slip.querySelectorAll('.pos-w'), function (w) { var c = +w.getAttribute('data-c'), pk = w.classList.contains('pick'); w.classList.remove('right', 'wrong', 'missed');
            if (c === L.target && pk) { w.classList.add('right'); g++; } else if (c === L.target) { w.classList.add('missed'); m++; } else if (pk) { w.classList.add('wrong'); r++; } });
          score.textContent = g + ' found · ' + m + ' missed · ' + r + ' not ' + CAT[L.target].k.toLowerCase() + 's'; }, text: 'Check' }) : null,
        pr ? el('button', { type: 'button', class: 'btn ghost small', onclick: function () { Array.prototype.forEach.call(slip.querySelectorAll('.pos-w'), function (w) { w.classList.remove('pick', 'right', 'wrong', 'missed'); }); score.textContent = ''; }, text: 'Reset' }) : null,
        el('button', { type: 'button', class: 'btn ghost small', onclick: function (e) {
          if (qbox) { qbox.remove(); qbox = null; e.currentTarget.textContent = 'Show question'; return; }
          qbox = el('div', { class: 'note', style: 'border-top:1px dashed var(--line);padding-top:8px;margin-top:8px' }, [el('div', { text: q.pr })].concat(q.ch.map(function (c, i) {
            return el('div', { style: 'font-size:15px;color:var(--ink);' + (i === q.a ? 'font-weight:700' : '') , text: 'ABCD'[i] + '. ' + c + (i === q.a ? '  (correct)' : '') }); })));
          slip.appendChild(qbox); e.currentTarget.textContent = 'Hide question'; }, text: 'Show question' }),
        score]));
      wrap.appendChild(slip);
    });
    if (list.length > L.shown) wrap.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn ghost', onclick: function () { L.shown += 20; redraw(); }, text: 'Show more passages (' + (list.length - L.shown) + ' left)' })]));
    wrap.appendChild(el('p', { class: 'note', style: 'max-width:70ch', text: 'Tags were produced with a grammar parser and reviewed against traditional school-grammar categories. Where grammarians split (nouns that act as modifiers like “bee species,” or “-ing” words), the full tag tells you which reading was chosen. Possessive words such as “its” and “their,” which College Board calls possessive determiners, are filed under pronouns because pronoun agreement is how the SAT tests them.' }));
  }

  root.POS = { load: load, ready: function () { return !!D; }, has: function (id) { return !!byId[id]; }, on: function () { return ON; },
    toggle: toggle, passage: passage, renderLab: renderLab };
})(this);
