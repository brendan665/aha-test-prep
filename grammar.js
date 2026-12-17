/* Grammar reference (Dec 16, 2026): AH&A's SAT and ACT English checklists and cheat sheets (Google Docs "SAT Standard English
   checklist [TEMPLATE]", "SAT SEC Cheat Sheet [DRAFT]", "ACT English checklist [TEMPLATE]", "ACT English Cheat Sheet [DRAFT]"),
   parsed by /home/claude/grammar/parse.py into grammar_sat.json and grammar_act.json. They go up in the content zip because they
   are AH&A's own materials and the GitHub repo is public.
   Reference → Grammar: SAT / ACT, Cheat sheet (rules with ✓/✗ examples and auto-eliminate lines) or Checklist (every topic code
   with its memory prompt), search, jump to a section.
   Checklist ratings: a student rates each topic ★ Know it / ⚠ Shaky / ✕ Unfamiliar, as on the paper checklist. Ratings are saved
   to grammarRatings/{studentId}_{SAT|ACT} = { studentId, test, ratings: {code: 'know'|'shaky'|'new'}, first: {code: first rating},
   updatedAt }. "Done" (✓) is automatic: a topic first rated Shaky or Unfamiliar that is now Know it. Instructors see each
   student's ratings on the student page (studentSection) and read the checklist without rating buttons.
   The app (index.html) supplies the saved records and the save call: window.GrammarRef.setStore({ list(), save(rec) }).
   window.GrammarRef = { load(test), renderPage(main, opts), studentSection(sid), setStore(s) } */
(function (root) {
  'use strict';
  var D = {}, P = {}, ui = { test: 'SAT', view: 'cheat', q: '' }, store = { list: function () { return []; }, save: null, err: null };
  var R = { know: ['★', 'Know it'], shaky: ['⚠', 'Shaky'], 'new': ['✕', 'Unfamiliar'] };
  function file(t) { return t === 'ACT' ? 'grammar_act.json' : 'grammar_sat.json'; }
  function load(t) {
    t = t === 'ACT' ? 'ACT' : 'SAT';
    if (D[t]) return Promise.resolve(D[t]);
    if (!P[t]) P[t] = fetch(file(t)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D[t] = j; return j; }, function (e) { P[t] = null; throw e; });
    return P[t];
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x === 'html') n.innerHTML = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function plain(h) { var d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent; }
  function css() {
    if (document.getElementById('grStyle')) return;
    var s = document.createElement('style'); s.id = 'grStyle';
    s.textContent =
      '.gr-sec{display:flex;flex-direction:column;gap:10px;scroll-margin-top:12px}.gr-sec>h2{margin:14px 0 0}' +
      '.gr-rule{border:1px solid var(--line);border-radius:6px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:8px 20px;align-items:start}' +
      '.gr-rule h3{margin:0 0 6px;font-size:15px;text-transform:none;letter-spacing:0;color:var(--ink)}.gr-body{line-height:1.5}' +
      '.gr-ex{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;line-height:1.45}' +
      '.gr-ex li{display:grid;grid-template-columns:1.3em 1fr;gap:4px}.gr-ex li.gr-ctx{grid-template-columns:1fr;font-style:normal;color:var(--muted)}' +
      '.gr-m{font-weight:700}.gr-auto{border-left:3px solid var(--ink);padding:6px 12px;line-height:1.5}' +
      '.gr-group h3{margin:10px 0 4px;font-size:13px;letter-spacing:.06em;text-transform:uppercase}' +
      '.gr-item{display:grid;grid-template-columns:3.2em minmax(0,1fr) auto;gap:4px 12px;padding:8px 0;border-top:1px dotted var(--line);align-items:start}' +
      '.gr-code{font-weight:700;font-variant-numeric:tabular-nums}.gr-title{font-weight:700}.gr-prompt{font-style:italic;line-height:1.45}' +
      '.gr-rate{display:flex;gap:4px;align-items:center}.gr-rate button{font:inherit;font-size:13px;border:1px solid var(--line);background:none;color:var(--ink);border-radius:4px;padding:2px 8px;cursor:pointer;min-width:2.2em}' +
      '.gr-rate button[aria-pressed="true"]{background:var(--strong);color:var(--paper);border-color:var(--strong)}' +
      '.gr-done{font-weight:700;margin-left:4px}' +
      '@media (max-width:760px){.gr-rule{grid-template-columns:1fr}.gr-item{grid-template-columns:3em minmax(0,1fr)}.gr-rate{grid-column:2}}';
    document.head.appendChild(s);
  }
  function isStudent() { return !!(root.AHA && root.AHA.isStudent && root.AHA.isStudent() && root.AHA.studentId); }
  function recFor(sid, t) { return store.list().filter(function (r) { return r.studentId === sid && r.test === t; })[0] || null; }
  function seg(items, key, cb) {
    return el('div', { class: 'sec-tabs', role: 'group' }, items.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui[key] === o[0]), onclick: function () { ui[key] = o[0]; cb(); }, text: o[1] });
    }));
  }
  function hit(q, parts) { return !q || parts.join(' ').toLowerCase().indexOf(q) >= 0; }

  /* ---------- cheat sheet ---------- */
  function cheat(wrap, d, q) {
    var n = 0, secs = [];
    d.cheat.sections.forEach(function (s, si) {
      var rules = s.rules.filter(function (r) { return hit(q, [s.title, r.title, plain(r.body)].concat(r.ex.map(function (e) { return plain(e.h); }))); });
      if (!rules.length) return;
      n += rules.length;
      secs.push(el('section', { class: 'gr-sec', id: 'gr-s' + si }, [el('h2', { text: s.title }), s.sub ? el('p', { class: 'note', style: 'margin:0', html: s.sub }) : null]
        .concat(rules.map(function (r) {
          return el('div', { class: 'gr-rule' }, [
            el('div', {}, [el('h3', { text: r.n + '. ' + r.title }), el('div', { class: 'gr-body', html: r.body })]),
            r.ex.length ? el('ul', { class: 'gr-ex', 'aria-label': 'Examples' }, r.ex.map(function (e) {
              if (!e.m) return el('li', { class: 'gr-ctx', html: e.h });
              return el('li', {}, [el('span', { class: 'gr-m', 'aria-label': e.m === '✓' ? 'correct' : 'wrong', text: e.m }), el('span', { html: e.h })]);
            })) : el('div')]);
        }))
        .concat(s.auto && !q ? [el('div', { class: 'gr-auto' }, [el('b', { text: 'Auto-eliminate: ' }), el('span', { html: s.auto })])] : [])));
    });
    if (!q) {
      d.cheat.intro.filter(function (h) { return !/^<b>[^<]*Cheat Sheet<\/b>$/i.test(h); }).forEach(function (h) { wrap.appendChild(el('p', { style: 'margin:0;line-height:1.5', html: h })); });
      wrap.appendChild(el('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, [el('span', { class: 'note', text: 'Jump to' })].concat(d.cheat.sections.map(function (s, si) {
        return el('button', { type: 'button', class: 'btn ghost small', onclick: function () { var h = document.getElementById('gr-s' + si); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, text: s.title });
      }))));
    } else wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: n + (n === 1 ? ' rule matches.' : ' rules match.') }));
    secs.forEach(function (x) { wrap.appendChild(x); });
  }

  /* ---------- checklist ---------- */
  function counts(d, rec) {
    var c = { total: 0, know: 0, shaky: 0, 'new': 0, done: 0 }, rt = (rec && rec.ratings) || {}, first = (rec && rec.first) || {};
    d.checklist.parts.forEach(function (p) { p.groups.forEach(function (g) { g.items.forEach(function (it) {
      c.total++; var r = rt[it.code]; if (r && c[r] != null) c[r]++;
      if (r === 'know' && first[it.code] && first[it.code] !== 'know') c.done++;
    }); }); });
    return c;
  }
  function summary(c) {
    var rated = c.know + c.shaky + c['new'];
    return rated + ' of ' + c.total + ' topics rated · ★ ' + c.know + ' · ⚠ ' + c.shaky + ' · ✕ ' + c['new'] + ' · ✓ ' + c.done + ' moved to Know it';
  }
  function rate(t, code, val, redraw) {
    var sid = root.AHA.studentId, old = recFor(sid, t) || { studentId: sid, test: t, ratings: {}, first: {} };
    var rec = { studentId: sid, test: t, ratings: Object.assign({}, old.ratings || {}), first: Object.assign({}, old.first || {}), updatedAt: new Date().toISOString() };
    if (rec.ratings[code] === val) delete rec.ratings[code]; else rec.ratings[code] = val;
    if (rec.ratings[code] && !rec.first[code]) rec.first[code] = val;
    if (store.save) store.save(sid + '_' + t, rec, redraw);
  }
  function checklist(wrap, d, q, t, redraw) {
    var stu = isStudent(), rec = stu ? recFor(root.AHA.studentId, t) : null, rt = (rec && rec.ratings) || {}, first = (rec && rec.first) || {};
    if (!q) {
      wrap.appendChild(el('p', { class: 'note', style: 'margin:0;line-height:1.5', text: stu
        ? 'Rate each topic: ★ Know it (you can state the rule and spot errors) · ⚠ Shaky (you roughly know it) · ✕ Unfamiliar (top priority). Re-rate after you study; a ✓ appears when a Shaky or Unfamiliar topic reaches Know it. Your ratings are saved, and your instructor can see them.'
        : 'Students rate each topic ★ Know it / ⚠ Shaky / ✕ Unfamiliar here; their ratings show on each student’s page. ✓ marks a topic that moved from Shaky or Unfamiliar to Know it.' }));
      if (stu) wrap.appendChild(el('p', { style: 'margin:0;font-weight:600', text: store.err ? 'Ratings can’t be saved yet. Ask your instructor.' : summary(counts(d, rec)) }));
    }
    var n = 0;
    d.checklist.parts.forEach(function (p, pi) {
      var gs = p.groups.map(function (g) {
        var its = g.items.filter(function (it) { return hit(q, [p.title, g.name, it.code, it.title, plain(it.prompt)]); });
        if (!its.length) return null;
        n += its.length;
        return el('div', { class: 'gr-group' }, [g.name ? el('h3', { text: g.name }) : null].concat(its.map(function (it) {
          var r = rt[it.code], done = r === 'know' && first[it.code] && first[it.code] !== 'know';
          return el('div', { class: 'gr-item', 'data-code': it.code }, [
            el('span', { class: 'gr-code', text: it.code }),
            el('div', {}, [el('div', { class: 'gr-title', text: it.title }), el('div', { class: 'gr-prompt', html: it.prompt })]),
            stu ? el('div', { class: 'gr-rate', role: 'group', 'aria-label': 'Rate ' + it.code }, ['know', 'shaky', 'new'].map(function (k) {
              return el('button', { type: 'button', 'aria-pressed': String(r === k), title: R[k][1], 'aria-label': R[k][1], disabled: !!store.err || !store.save, onclick: function () { rate(t, it.code, k, redraw); }, text: R[k][0] });
            }).concat([done ? el('span', { class: 'gr-done', title: 'Moved to Know it', text: '✓' }) : null])) : null]);
        })));
      }).filter(Boolean);
      if (!gs.length) return;
      wrap.appendChild(el('section', { class: 'gr-sec', id: 'gr-p' + pi }, [el('h2', { text: p.title }), p.sub ? el('p', { class: 'note', style: 'margin:0', text: p.sub }) : null,
        p.note && !q ? el('p', { class: 'note', style: 'margin:0', text: p.note }) : null].concat(gs)));
    });
    if (q) wrap.insertBefore(el('p', { class: 'note', style: 'margin:0', text: n + (n === 1 ? ' topic matches.' : ' topics match.') }), wrap.querySelector('.gr-sec'));
    var qr = d.checklist.quickref;
    if (qr && !q) {
      wrap.appendChild(el('h2', { style: 'margin:14px 0 0', text: 'Identifying the question type' }));
      wrap.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, qr.head.map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, qr.rows.map(function (r) { return el('tr', {}, r.map(function (c) { return el('td', { html: c }); })); }))])]));
      if (d.checklist.note) wrap.appendChild(el('p', { class: 'note', html: d.checklist.note }));
    }
  }

  /* ---------- Reference → Grammar ---------- */
  function renderPage(main) {
    css();
    var wrap = el('div', { class: 'stack', 'data-gr': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var foc = document.activeElement && document.activeElement.id, y = root.scrollY; p.removeChild(wrap); renderPage(p); if (foc === 'gr-search') { var s = document.getElementById('gr-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } } root.scrollTo(0, y); }
    var t = ui.test;
    if (!D[t]) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading…' }));
      load(t).then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The grammar reference did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    var search = el('input', { type: 'search', id: 'gr-search', placeholder: ui.view === 'cheat' ? 'Search rules (e.g. colon, who, tense)' : 'Search topics (e.g. B21, comma)', value: ui.q, style: 'min-width:240px',
      oninput: function (e) { ui.q = e.target.value; clearTimeout(search._t); search._t = setTimeout(redraw, 200); } });
    wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;flex-wrap:wrap' }, [seg([['SAT', 'SAT'], ['ACT', 'ACT']], 'test', redraw), seg([['cheat', 'Cheat sheet'], ['check', 'Checklist']], 'view', redraw), search]));
    var q = ui.q.trim().toLowerCase();
    if (ui.view === 'cheat') cheat(wrap, D[t], q); else checklist(wrap, D[t], q, t, redraw);
  }

  /* ---------- the student page ---------- */
  function studentSection(sid) {
    css();
    var box = el('div', { class: 'stack', style: 'gap:8px' }, [el('h2', { text: 'Grammar checklist' })]);
    if (store.err) { box.appendChild(el('p', { class: 'note', text: 'Ratings can’t be shown until the updated database rules are published in Firebase.' })); return box; }
    var recs = store.list().filter(function (r) { return r.studentId === sid && (r.test === 'SAT' || r.test === 'ACT'); });
    if (!recs.length) { box.appendChild(el('p', { class: 'muted', text: isStudent() ? 'Not rated yet. Open Reference → Grammar → Checklist to rate each topic.' : 'Not rated yet. Students rate topics in Reference → Grammar → Checklist.' })); return box; }
    ['SAT', 'ACT'].forEach(function (t) {
      var rec = recs.filter(function (r) { return r.test === t; })[0]; if (!rec) return;
      var line = el('div', { class: 'stack', style: 'gap:4px' }, [el('p', { class: 'muted', style: 'margin:0', text: t + ': loading…' })]);
      box.appendChild(line);
      load(t).then(function (d) {
        line.textContent = '';
        line.appendChild(el('p', { style: 'margin:0', text: t + ': ' + summary(counts(d, rec)) + (rec.updatedAt ? ' · last rated ' + new Date(rec.updatedAt).toLocaleDateString() : '') }));
        var by = { shaky: [], 'new': [] };
        d.checklist.parts.forEach(function (p) { p.groups.forEach(function (g) { g.items.forEach(function (it) { var r = (rec.ratings || {})[it.code]; if (by[r]) by[r].push(it.code + ' ' + it.title); }); }); });
        if (by['new'].length) line.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: '✕ Unfamiliar: ' }), by['new'].join(' · ')]));
        if (by.shaky.length) line.appendChild(el('p', { class: 'note', style: 'margin:0' }, [el('b', { text: '⚠ Shaky: ' }), by.shaky.join(' · ')]));
      }, function () { line.textContent = ''; line.appendChild(el('p', { class: 'muted', style: 'margin:0', text: t + ': the checklist did not load.' })); });
    });
    return box;
  }

  root.GrammarRef = { load: load, renderPage: renderPage, studentSection: studentSection, setStore: function (s) { Object.assign(store, s); } };
})(window);
