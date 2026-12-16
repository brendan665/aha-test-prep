/* ACT question bank (Dec 15, 2026): the legacy ACT questions that feed the drills (actdrill.js: English from B04, Z04, F11, Z14, H31, Z18,
   F07, E25; Math from B04, Z04, F11, Z14), browsable and practicable like the SAT question bank. The six enhanced forms stay out:
   they are kept whole as full practice tests (Brendan, Dec 15).
   Instructors see AH&A's tags (group, sub-skill, secondary) next to the ACT topic; students see only ACT's own topic names and form,
   and questions in their unfinished assigned drills stay out until the drill is done (opts.hide, from index.html bankOpts()).
   Practice: pick an answer, check it, see right or wrong. ACT publishes no explanations, so there are none.
   window.ACTBank = { render(target, opts) } */
(function (root) {
  'use strict';
  var st = { sec: 'E', form: '', topic: '', group: '', sub: '', withSecondary: true, q: '', mode: 'practice', pos: 0, picked: {}, checked: {}, full: {} };
  var O = { student: false, hide: {} }, container = null, current = null, err = false;
  function P() { return root.SATBank.parts; }
  function el(t, a, k) { return P().el(t, a, k); }
  function redraw() { if (container && current && current.isConnected) render(container); }
  function letter(it, k) { return it.letters['ABCDE'.indexOf(k)] || k; }

  function all() { return root.ACTItems.all().filter(function (it) { return it.sec === st.sec && !(O.student && O.hide[it.id]); }); }
  function uniq(list, f) { var out = []; list.forEach(function (it) { var v = f(it); if (v && out.indexOf(v) < 0) out.push(v); }); return out; }
  function filtered() {
    var q = st.q.trim().toLowerCase();
    var list = all().filter(function (it) {
      if (st.form && it.form !== st.form) return false;
      if (st.topic && it.actTopic !== st.topic) return false;
      if (!O.student) {
        if (st.group && it.group !== st.group) return false;
        if (st.sub && it.primary !== st.sub && !(st.withSecondary && it.secondary === st.sub)) return false;
      }
      if (q) {
        var hay = (it.id + ' ' + P().plain(it.full || '') + ' ' + P().plain(it.stem) + ' ' + Object.keys(it.choices).map(function (k) { return P().plain(it.choices[k]); }).join(' ')).toLowerCase().replace(/\s+/g, ' ');
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var forms = uniq(root.ACTItems.all(), function (it) { return it.form; });
    return list.sort(function (a, b) { return (forms.indexOf(a.form) - forms.indexOf(b.form)) || (a.q - b.q); });
  }

  function filterBar() {
    var base = all();
    var forms = uniq(base, function (it) { return it.form; }), topics = uniq(base, function (it) { return it.actTopic; }).sort();
    var groups = uniq(base, function (it) { return it.group; }).sort();
    var subs = uniq(base.filter(function (it) { return !st.group || it.group === st.group; }), function (it) { return it.primary; }).sort();
    if (st.sub && subs.indexOf(st.sub) < 0) st.sub = '';
    function sel(label, key, opts) {
      return el('label', {}, [label, el('select', { onchange: function (e) { st[key] = e.target.value; st.pos = 0; redraw(); } },
        [el('option', { value: '', text: 'All', selected: !st[key] })].concat(opts.map(function (o) { return el('option', { value: o, text: o, selected: o === st[key] }); })))]);
    }
    var search = el('input', { type: 'search', placeholder: 'Words or a question ID', value: st.q,
      oninput: function (e) { st.q = e.target.value; st.pos = 0; clearTimeout(search._t); search._t = setTimeout(redraw, 250); } });
    search.id = 'ab-search';
    return el('div', { class: 'qb-filters' }, [
      sel('Form', 'form', forms),
      sel('ACT topic', 'topic', topics),
      O.student ? null : sel('AH&A group', 'group', groups),
      O.student ? null : sel('Sub-skill', 'sub', subs),
      el('label', {}, ['Search', search]),
      O.student ? null : el('label', { class: 'qb-check' }, [el('input', { type: 'checkbox', checked: st.withSecondary, onchange: function (e) { st.withSecondary = e.target.checked; st.pos = 0; redraw(); } }), 'Include secondary tags'])
    ]);
  }

  function listView(list) {
    var cols = O.student ? ['Question', 'ACT topic', 'Form'] : ['Question', 'ACT topic', 'AH&A group · sub-skill', 'Secondary', 'Shown as'];
    var tb = el('tbody');
    list.forEach(function (it, i) {
      function open() { st.mode = 'practice'; st.pos = i; redraw(); }
      tb.appendChild(el('tr', { class: 'click', tabindex: '0', onclick: open, onkeydown: function (e) { if (e.key === 'Enter') open(); } }, O.student ? [
        el('td', { style: 'font-family:var(--font-mono)', text: it.id }), el('td', { text: it.actTopic || '–' }), el('td', { text: it.form })
      ] : [
        el('td', { style: 'font-family:var(--font-mono)', text: it.id }), el('td', { text: it.actTopic || '–' }),
        el('td', {}, [el('div', { class: 'note', text: it.group === 'ACT' ? 'ACT only' : it.group }), el('div', { text: it.primary })]),
        el('td', { text: it.secondary && it.secondary !== 'None' ? it.secondary + (it.equal ? ' (equal)' : '') : '–' }),
        el('td', { text: it.sec === 'M' ? (it.figures.length ? 'With figure' : 'Question only') : it.excerpt ? 'Excerpt' : 'Full passage' })
      ]));
    });
    return el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, cols.map(function (t) { return el('th', { text: t }); }))]), tb])]);
  }

  /* Dec 15: timed practice rounds (practicetimer.js) */
  function tstats() {
    var m = {}; root.ACTItems.all().forEach(function (x) { m[x.id] = x; });
    var c = 0, r = 0, ids = {}; Object.keys(st.checked).forEach(function (k) { if (!st.checked[k]) return; c++; var ok = !!(m[k] && st.picked[k] === m[k].answer); if (ok) r++; ids[k] = { ok: ok, t: +st.checked[k] || 0, sec: m[k] ? m[k].sec : null }; });
    return { checked: c, right: r, ids: ids };
  }
  function timerBar() { return root.PracticeTimer ? root.PracticeTimer.bar('act', tstats) : null; }
  function practiceView(list) {
    if (st.pos >= list.length) st.pos = Math.max(0, list.length - 1);
    var it = list[st.pos], picked = st.picked[it.id], checked = st.checked[it.id];
    var done = list.filter(function (x) { return st.checked[x.id]; }), right = done.filter(function (x) { return st.picked[x.id] === x.answer; }).length;
    var nav = el('div', { class: 'qb-nav' }, [
      el('button', { class: 'btn ghost small', type: 'button', disabled: st.pos === 0, onclick: function () { st.pos--; redraw(); }, text: '← Previous' }),
      el('span', { class: 'note', text: 'Question ' + (st.pos + 1) + ' of ' + list.length + (done.length ? ' · ' + right + ' of ' + done.length + ' checked are right' : '') }),
      el('button', { class: 'btn ghost small', type: 'button', disabled: st.pos >= list.length - 1, onclick: function () { st.pos++; redraw(); }, text: 'Next →' }),
      el('button', { class: 'btn ghost small', type: 'button', disabled: !done.length, onclick: function () { list.forEach(function (x) { delete st.picked[x.id]; delete st.checked[x.id]; }); redraw(); }, text: 'Clear answers in this set' })
    ]);
    var choices = el('div', { class: 'qb-choices' + (it.choiceFigs ? ' pics' : ''), role: 'group', 'aria-label': 'Answer choices' });
    Object.keys(it.choices).sort().forEach(function (k) {
      var cls = 'qb-choice', mark = null;
      if (checked) { if (k === it.answer) { cls += ' right'; mark = 'Correct answer'; } else if (k === picked) { cls += ' wrong'; mark = 'Your answer'; } }
      var body = it.choiceFigs && it.choiceFigs[k] ? el('span', {}, [el('img', { src: it.choiceFigs[k], alt: 'Choice ' + letter(it, k), style: 'max-width:230px' })]) : P().richInline(it.choices[k], el('span'));
      choices.appendChild(el('button', { type: 'button', class: cls, 'aria-pressed': String(picked === k), disabled: !!checked,
        onclick: function () { st.picked[it.id] = k; redraw(); } }, [el('span', { class: 'qb-letter', text: letter(it, k) + '.' }), body, mark ? el('span', { class: 'qb-mark', text: mark }) : el('span')]));
    });
    var q = el('div', { class: 'qb-pane' }, [P().rich(it.stem),
      it.stemAdded ? el('p', { class: 'note', style: 'margin:-6px 0 0', text: 'Question wording added by AH&A (older ACT forms print no question here).' }) : null,
      choices,
      el('div', { class: 'row', style: 'margin-top:12px' }, checked ? [
        el('span', { style: 'font-weight:700', text: picked === it.answer ? 'Correct.' : 'Not quite. The answer is ' + letter(it, it.answer) + '.' }),
        el('button', { class: 'btn ghost small', type: 'button', onclick: function () { delete st.checked[it.id]; delete st.picked[it.id]; redraw(); }, text: 'Try again' })
      ] : [el('button', { class: 'btn', type: 'button', disabled: !picked, onclick: function () { st.checked[it.id] = Date.now(); redraw(); }, text: 'Check answer' })]),
      checked ? el('p', { class: 'note', style: 'margin:8px 0 0', text: 'ACT does not publish explanations.' + (O.student ? '' : ' Sub-skill: ' + it.primary + (it.secondary && it.secondary !== 'None' ? (it.equal ? ' and ' : ' (also ') + it.secondary + (it.equal ? '' : ')') : '') + '.') }) : null
    ]);
    var meta = el('div', { class: 'qb-meta' }, [it.sec === 'M' && root.FormulaBank ? root.FormulaBank.button('ACT') : null, it.sec === 'M' && root.AHADesmos ? root.AHADesmos.button('ACT', 'btn ghost small') : null,
      el('span', { class: 'pill solid', text: O.student ? (it.actTopic || 'ACT') : it.primary }),
      !O.student && it.actTopic && it.actTopic !== it.primary ? el('span', { class: 'pill', text: 'ACT topic: ' + it.actTopic }) : null,
      !O.student && it.secondary && it.secondary !== 'None' ? el('span', { class: 'pill', text: 'Also: ' + it.secondary }) : null,
      !O.student && it.qtype ? el('span', { class: 'pill', text: 'Type: ' + it.qtype }) : null,
      el('span', { class: 'pill', text: 'ACT Form ' + it.form }),
      el('span', { class: 'pill', text: 'ID ' + it.id })
    ]);
    if (it.sec === 'M') {
      P().figures(it).slice().reverse().forEach(function (n) { q.insertBefore(n, q.firstChild); });
      q.insertBefore(el('div', { class: 'note', text: it.sourceLabel }), q.firstChild);
      q.style.maxWidth = '760px';
      return el('div', { class: 'stack' }, [timerBar(), nav, meta, q]);
    }
    var showFull = !it.excerpt || st.full[it.id];
    var pass = el('div', { class: 'qb-pane' }, [el('div', { class: 'note', style: 'margin-bottom:8px', text: it.sourceLabel }),
      it.title ? el('h2', { style: 'margin:0 0 6px;font-size:16px', text: it.title }) : null,
      it.excerpt ? el('p', { class: 'note', style: 'margin:0 0 12px' }, [showFull ? 'Full passage. ' : 'The sentence with the underline, with one sentence before and after. ',
        el('button', { type: 'button', class: 'btn ghost small', onclick: function () { st.full[it.id] = !st.full[it.id]; redraw(); }, text: showFull ? 'Show the excerpt' : 'Show full passage' })]) : null,
      P().rich(showFull ? it.full : it.stimulus, 'qb-text dr-act')]);
    return el('div', { class: 'stack' }, [timerBar(), nav, meta, el('div', { class: 'qb-split' }, [pass, q])]);
  }

  function render(target, opts) {
    container = target;
    if (opts) O = { student: !!opts.student, hide: opts.hide || {} };
    P().ensureStyle();
    var wrap = el('div', { class: 'stack', 'data-ab': '1' });
    wrap.appendChild(el('h1', { text: 'ACT question bank' }));
    if (!root.ACTItems.ready()) {
      wrap.appendChild(el('p', { class: 'muted', text: err ? 'The ACT questions did not load. Reload the page to try again.' : 'Loading questions…' }));
      if (!err) root.ACTItems.load().then(redraw, function () { err = true; redraw(); });
      place(target, wrap); return;
    }
    var A = root.ACTItems.all(), forms = uniq(A, function (it) { return it.form; });
    var mforms = uniq(A.filter(function (it) { return it.sec === 'M'; }), function (it) { return it.form; });
    wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: O.student
      ? 'Practice questions from older ACT tests. Pick an answer and check it. ACT doesn’t publish explanations; ask your instructor about any you miss.' + (Object.keys(O.hide).length ? ' Questions in drills you haven’t finished yet show up here once you finish them.' : '')
      : A.length + ' questions from the legacy ACT forms (English: ' + forms.join(', ') + '; Math: ' + mforms.join(', ') + '), the same questions the drills draw on. The enhanced forms stay whole as full practice tests.' }));
    wrap.appendChild(el('div', { class: 'sec-tabs', role: 'group', 'aria-label': 'Section' }, [['E', 'English'], ['M', 'Math']].map(function (s) {
      return el('button', { type: 'button', 'aria-pressed': String(st.sec === s[0]), onclick: function () {
        if (st.sec === s[0]) return; st.sec = s[0]; st.form = st.topic = st.group = st.sub = ''; st.pos = 0; redraw(); }, text: s[1] });
    })));
    wrap.appendChild(filterBar());
    var list = filtered();
    wrap.appendChild(el('div', { class: 'spread' }, [
      el('div', { class: 'sec-tabs', role: 'group', 'aria-label': 'View' }, [
        el('button', { type: 'button', 'aria-pressed': String(st.mode === 'practice'), disabled: !list.length, onclick: function () { st.mode = 'practice'; redraw(); }, text: 'Practice' }),
        el('button', { type: 'button', 'aria-pressed': String(st.mode === 'list'), onclick: function () { st.mode = 'list'; redraw(); }, text: 'List' })
      ]),
      el('span', { class: 'note', text: list.length + (list.length === 1 ? ' question matches' : ' questions match') })
    ]));
    if (!list.length) wrap.appendChild(el('p', { class: 'muted', text: 'No questions match these filters.' }));
    else wrap.appendChild(st.mode === 'practice' ? practiceView(list) : listView(list));
    place(target, wrap);
  }
  function place(target, wrap) {
    var focusId = document.activeElement && document.activeElement.id;
    if (current && current.parentNode === target) target.replaceChild(wrap, current); else target.appendChild(wrap);
    current = wrap;
    if (focusId === 'ab-search') { var s = wrap.querySelector('#ab-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
  }
  root.ACTBank = { render: render };
})(this);
