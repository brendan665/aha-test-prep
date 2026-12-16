/* Formula bank (Dec 16, 2026): AH&A's SAT and ACT Math formula checklists (Google Docs "SAT/ACT Math Formulas checklist [TEMPLATE]",
   parsed by /home/claude/formulas/parse.py into formulas_sat.json and formulas_act.json, which go up in the content zip because they
   are AH&A's own materials and the GitHub repo is public).
   Two places:
   1. Reference → Formula bank: SAT / ACT, Full (formula, what it means, example, tip, picture) or Quick review (names and formulas),
      search, jump to a domain. "Given on test" marks what the SAT reference sheet gives; "ACT only" marks formulas the SAT doesn't need.
   2. A "Formulas" button on Math questions in drills and the question banks opens the same bank in a panel on the right,
      for that question's test, without leaving the question. (Not in on-screen ACT practice tests: ACT gives no formulas.)
   Dec 16 (Brendan): the Formulas button appears only in drill sets that turn it on ("AH&A formula bank available"); every other SAT
   Math question gets a Reference button with the SAT reference sheet (as in Bluebook; image in formulas_sat.json → refSheet).
   ACT questions get no reference sheet, as on the ACT.
   window.FormulaBank = { load(test), renderPage(main), button(test, cls), open(test, query), refButton(cls), openRef() } */
(function (root) {
  'use strict';
  var D = {}, P = {}, ui = { test: 'SAT', view: 'full', q: '' }, panel = null;
  function file(t) { return t === 'ACT' ? 'formulas_act.json' : 'formulas_sat.json'; }
  function load(t) {
    t = t === 'ACT' ? 'ACT' : 'SAT';
    if (D[t]) return Promise.resolve(D[t]);
    if (!P[t]) P[t] = fetch(file(t)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { D[t] = j; return j; }, function (e) { P[t] = null; throw e; });
    return P[t];
  }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v === true ? '' : v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function css() {
    if (document.getElementById('fbStyle')) return;
    var s = document.createElement('style'); s.id = 'fbStyle';
    s.textContent =
      '.fb-group{border:1px solid var(--line);border-radius:6px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 18px;align-items:start}' +
      '.fb-group h3{margin:0 0 6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase}' +
      '.fb-imgs{display:flex;flex-direction:column;gap:8px;align-items:center}.fb-imgs img{max-width:220px;height:auto;border:1px solid var(--line);border-radius:4px;background:#fff}' +
      '.fb-item{padding:6px 0;border-top:1px dotted var(--line)}.fb-item:first-of-type{border-top:0}' +
      '.fb-name{font-weight:700}.fb-f{font-family:var(--font-serif,Georgia,serif);font-size:17px;margin:2px 0}' +
      '.fb-tag{display:inline-block;font-size:11px;border:1px solid var(--ink);border-radius:3px;padding:0 5px;margin-left:6px;vertical-align:2px;font-weight:600}' +
      '.fb-quick .fb-item{display:flex;gap:12px;flex-wrap:wrap;align-items:baseline;padding:3px 0}.fb-quick .fb-name{min-width:14em}' +
      '.fb-panel{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:var(--bg,#fff);border-left:1px solid var(--line);box-shadow:-6px 0 18px rgba(0,0,0,.12);z-index:60;display:flex;flex-direction:column}' +
      '.fb-panel header{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line)}' +
      '.fb-panel .fb-body{overflow:auto;padding:10px 14px 30px;display:flex;flex-direction:column;gap:10px}' +
      '.fb-panel .fb-group{grid-template-columns:1fr}.fb-panel .fb-imgs{flex-direction:row;flex-wrap:wrap;justify-content:flex-start}.fb-panel .fb-imgs img{max-width:180px}' +
      '.fb-imgs img.fb-big,.fb-panel .fb-imgs img.fb-big{max-width:100%}' +
      '@media (max-width:700px){.fb-group{grid-template-columns:1fr}.fb-imgs{flex-direction:row;flex-wrap:wrap}}';
    document.head.appendChild(s);
  }
  function match(it, g, q) {
    if (!q) return true;
    return (g.name + ' ' + it.name + ' ' + it.formula + ' ' + it.note + ' ' + it.example + ' ' + it.tip).toLowerCase().indexOf(q) >= 0;
  }
  function itemEl(it, quick) {
    var tags = [it.given ? el('span', { class: 'fb-tag', title: 'Given on the SAT reference sheet', text: 'Given on test' }) : null,
      it.actOnly ? el('span', { class: 'fb-tag', title: 'Needed for the ACT, not the SAT', text: 'ACT only' }) : null];
    if (quick) return el('div', { class: 'fb-item' }, [el('span', { class: 'fb-name' }, [it.name].concat(tags)), el('span', { class: 'fb-f', text: it.formula })]);
    return el('div', { class: 'fb-item' }, [
      el('div', { class: 'fb-name' }, [it.name].concat(tags)),
      el('div', { class: 'fb-f', text: it.formula }),
      it.note ? el('div', { class: 'note', style: 'font-style:italic', text: it.note }) : null,
      it.example ? el('div', {}, [el('b', { text: 'Example: ' }), it.example]) : null,
      it.tip ? el('div', { class: 'note' }, [el('b', { text: 'Tip: ' }), it.tip]) : null]);
  }
  /* the groups of one test, filtered by search; returns [nodes, count] */
  function groups(t, q, quick, withDomainHeads) {
    var out = [], n = 0;
    D[t].domains.forEach(function (dm, di) {
      var gs = dm.groups.map(function (g) {
        var its = g.items.filter(function (it) { return match(it, g, q); });
        if (!its.length) return null;
        n += its.length;
        var body = el('div', { class: quick ? 'fb-quick' : '' }, [el('h3', { text: g.name })].concat(its.map(function (it) { return itemEl(it, quick); })));
        return el('section', { class: 'fb-group' }, [body, !quick && g.images.length ? el('div', { class: 'fb-imgs' }, g.images.map(function (im) {
          return el('img', { src: im.src, width: String(im.w), height: String(im.h), alt: g.name + ' diagram', loading: 'lazy', title: 'Click to enlarge', style: 'cursor:zoom-in', onclick: function (e) { var b = e.currentTarget.classList.toggle('fb-big'); e.currentTarget.style.cursor = b ? 'zoom-out' : 'zoom-in'; } }); })) : null]);
      }).filter(Boolean);
      if (!gs.length) return;
      if (withDomainHeads) out.push(el('h2', { id: 'fb-d' + di, style: 'margin:14px 0 0', text: dm.name }));
      out = out.concat(gs);
    });
    return [out, n];
  }
  function seg(items, key, cb) {
    return el('div', { class: 'sec-tabs', role: 'group' }, items.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(ui[key] === o[0]), onclick: function () { ui[key] = o[0]; cb(); }, text: o[1] });
    }));
  }

  /* ---------- Reference → Formula bank ---------- */
  function renderPage(main) {
    css();
    var wrap = el('div', { class: 'stack', 'data-fb': '1' });
    main.appendChild(wrap);
    function redraw() { var p = wrap.parentNode; if (!p) return; var foc = document.activeElement && document.activeElement.id; p.removeChild(wrap); renderPage(p); if (foc === 'fb-search') { var s = document.getElementById('fb-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } } }
    var t = ui.test;
    if (!D[t]) {
      wrap.appendChild(el('p', { class: 'muted', text: 'Loading formulas…' }));
      load(t).then(redraw, function () { wrap.textContent = ''; wrap.appendChild(el('p', { class: 'muted', text: 'The formula bank did not load. Reload the page, or ask your instructor to bring in the latest content.' })); });
      return;
    }
    var search = el('input', { type: 'search', id: 'fb-search', placeholder: 'Search formulas (e.g. slope, circle, log)', value: ui.q, style: 'min-width:240px', oninput: function (e) { ui.q = e.target.value; clearTimeout(search._t); search._t = setTimeout(redraw, 200); } });
    wrap.appendChild(el('div', { class: 'row', style: 'gap:10px;flex-wrap:wrap' }, [seg([['SAT', 'SAT'], ['ACT', 'ACT']], 'test', redraw), seg([['full', 'Full'], ['quick', 'Quick review']], 'view', redraw), search]));
    wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: t === 'SAT' ? 'AH&A’s SAT Math formulas. “Given on test” means the SAT reference sheet shows it during the test.' : 'AH&A’s ACT Math formulas. The ACT gives no reference sheet, so all of these are worth knowing. “ACT only” marks formulas the SAT doesn’t need.' }));
    var r = groups(t, ui.q.trim().toLowerCase(), ui.view === 'quick', true);
    if (!ui.q.trim()) wrap.appendChild(el('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, [el('span', { class: 'note', text: 'Jump to' })].concat(D[t].domains.map(function (dm, di) {
      return el('button', { type: 'button', class: 'btn ghost small', onclick: function () { var h = document.getElementById('fb-d' + di); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, text: dm.name }); }))));
    else wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: r[1] + (r[1] === 1 ? ' formula matches.' : ' formulas match.') }));
    r[0].forEach(function (n) { wrap.appendChild(n); });
  }

  /* ---------- the panel opened from a question ---------- */
  function open(test, query) {
    css();
    var t = test === 'ACT' ? 'ACT' : 'SAT', st = { q: query || '', quick: false };
    close();
    panel = el('aside', { class: 'fb-panel', role: 'dialog', 'aria-label': t + ' formulas', 'data-fbpanel': t });
    var body = el('div', { class: 'fb-body' });
    var search = el('input', { type: 'search', placeholder: 'Search', value: st.q, 'aria-label': 'Search formulas', style: 'flex:1;min-width:0', oninput: function (e) { st.q = e.target.value; fill(); } });
    var quickBtn = el('button', { type: 'button', class: 'btn ghost small', 'aria-pressed': 'false', onclick: function () { st.quick = !st.quick; quickBtn.setAttribute('aria-pressed', String(st.quick)); fill(); }, text: 'Quick review' });
    panel.appendChild(el('header', {}, [el('b', { text: t + ' formulas' }), search, quickBtn,
      el('button', { type: 'button', class: 'btn ghost small', onclick: close, 'aria-label': 'Close formulas', text: 'Close' })]));
    panel.appendChild(body);
    function fill() {
      body.textContent = '';
      if (!D[t]) { body.appendChild(el('p', { class: 'muted', text: 'Loading…' })); return; }
      var r = groups(t, st.q.trim().toLowerCase(), st.quick, false);
      if (!r[1]) body.appendChild(el('p', { class: 'muted', text: 'No formula matches that search.' }));
      r[0].forEach(function (n) { body.appendChild(n); });
    }
    fill();
    load(t).then(fill, function () { body.textContent = ''; body.appendChild(el('p', { class: 'muted', text: 'The formula bank did not load.' })); });
    document.body.appendChild(panel);
    search.focus();
  }
  /* the SAT reference sheet, in the same right-side panel */
  function openRef() {
    css(); close();
    panel = el('aside', { class: 'fb-panel', role: 'dialog', 'aria-label': 'SAT reference sheet', 'data-fbpanel': 'REF' });
    var body = el('div', { class: 'fb-body' });
    panel.appendChild(el('header', {}, [el('b', { style: 'flex:1', text: 'Reference' }), el('button', { type: 'button', class: 'btn ghost small', onclick: close, 'aria-label': 'Close the reference sheet', text: 'Close' })]));
    panel.appendChild(body);
    function fill() {
      body.textContent = '';
      var r = D.SAT && D.SAT.refSheet;
      if (!r) { body.appendChild(el('p', { class: 'muted', text: D.SAT ? 'The reference sheet isn’t in the content yet.' : 'Loading…' })); return; }
      if (r.tiles) {   /* the sheet cut into its figures, two to a row, so it reads at full size in the panel */
        body.appendChild(el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:14px 10px;align-items:end;justify-items:center' }, r.tiles.map(function (t) {
          return el('img', { src: t.src, width: String(t.w), height: String(t.h), alt: t.name, title: t.name, style: 'max-width:100%;height:auto' + (t.wide ? ';grid-column:1 / -1' : '') }); })));
        body.appendChild(el('div', { style: 'font-family:var(--font-serif,Georgia,serif);font-size:16px;line-height:1.6;margin-top:10px' }, (r.facts || []).map(function (f) { return el('p', { style: 'margin:4px 0', text: f }); })));
        return;
      }
      body.appendChild(el('img', { src: r.src, width: String(r.w), height: String(r.h), style: 'width:100%;height:auto', alt: 'SAT Math reference sheet: area and circumference of a circle; areas of a rectangle and triangle; Pythagorean theorem; special right triangles 30-60-90 (x, x√3, 2x) and 45-45-90 (s, s, s√2); volumes of a rectangular prism, cylinder, sphere, cone and pyramid. A circle has 360 degrees and 2π radians of arc; a triangle’s angles add to 180 degrees.' }));
    }
    fill(); load('SAT').then(fill, function () { body.textContent = ''; body.appendChild(el('p', { class: 'muted', text: 'The reference sheet did not load.' })); });
    document.body.appendChild(panel);
  }
  /* Bluebook's student-produced response directions (formulas_sat.json → sprDirections), on SAT typed-answer questions (Dec 16) */
  function bolded(t) { return t.split(/\*\*/).map(function (p, i) { return i % 2 ? el('b', { text: p }) : document.createTextNode(p); }); }
  function openSpr() {
    css(); close();
    panel = el('aside', { class: 'fb-panel', role: 'dialog', 'aria-label': 'Student-produced response directions', 'data-fbpanel': 'SPR' });
    var body = el('div', { class: 'fb-body', style: 'font-family:var(--font-serif,Georgia,serif);font-size:16px;line-height:1.55' });
    panel.appendChild(el('header', {}, [el('b', { style: 'flex:1', text: 'Directions' }), el('button', { type: 'button', class: 'btn ghost small', onclick: close, 'aria-label': 'Close the directions', text: 'Close' })]));
    panel.appendChild(body);
    function chips(list) { return el('td', { style: 'text-align:center;padding:8px;border:1px solid var(--ink);vertical-align:middle' }, list.map(function (x) {
      return el('div', {}, [el('code', { style: 'display:inline-block;margin:3px 0;padding:1px 6px;background:var(--fill,#eee);border:1px solid var(--line);border-radius:3px;font-size:14px', text: x })]); })); }
    function fill() {
      body.textContent = '';
      var r = D.SAT && D.SAT.sprDirections;
      if (!r) { body.appendChild(el('p', { class: 'muted', text: D.SAT ? 'The directions aren’t in the content yet.' : 'Loading…' })); return; }
      body.appendChild(el('h2', { style: 'margin:0;font-size:20px', text: r.title }));
      body.appendChild(el('ul', { style: 'margin:0;padding-left:20px' }, r.rules.map(function (t) { return el('li', { style: 'margin:4px 0' }, bolded(t)); })));
      body.appendChild(el('div', { style: 'text-align:center;margin-top:6px', text: 'Examples' }));
      body.appendChild(el('table', { style: 'border-collapse:collapse;width:100%' }, [
        el('thead', {}, [el('tr', {}, ['Answer', 'Acceptable ways to enter answer', 'Unacceptable: will NOT receive credit'].map(function (h) { return el('th', { style: 'border:1px solid var(--ink);padding:8px;font-weight:400;text-transform:none;letter-spacing:0;font-size:15px;color:var(--ink);text-align:center;vertical-align:middle;font-family:inherit', text: h }); }))]),
        el('tbody', {}, r.examples.map(function (x) { return el('tr', {}, [el('td', { style: 'border:1px solid var(--ink);padding:8px;text-align:center;vertical-align:middle', text: x.answer }), chips(x.ok), chips(x.no)]); }))]));
    }
    fill(); load('SAT').then(fill, function () { body.textContent = ''; body.appendChild(el('p', { class: 'muted', text: 'The directions did not load.' })); });
    document.body.appendChild(panel);
  }
  function sprButton(cls) {
    return el('button', { type: 'button', class: cls || 'btn ghost small', 'data-sprdirections': 'SAT', title: 'How to enter a typed answer, as Bluebook shows it',
      onclick: function () { if (panel && panel.getAttribute('data-fbpanel') === 'SPR') close(); else openSpr(); }, text: 'Directions' });
  }
  function refButton(cls) {
    return el('button', { type: 'button', class: cls || 'btn ghost small', 'data-refsheet': 'SAT', title: 'Open the SAT Math reference sheet beside this question',
      onclick: function () { if (panel && panel.getAttribute('data-fbpanel') === 'REF') close(); else openRef(); }, text: 'Reference' });
  }
  function close() { if (panel && panel.parentNode) panel.parentNode.removeChild(panel); panel = null; }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel) close(); });
  function button(test, cls) {
    return el('button', { type: 'button', class: cls || 'btn ghost small', 'data-formulas': test === 'ACT' ? 'ACT' : 'SAT', title: 'Open the ' + (test === 'ACT' ? 'ACT' : 'SAT') + ' formula bank beside this question',
      onclick: function () { if (panel && panel.getAttribute('data-fbpanel') === (test === 'ACT' ? 'ACT' : 'SAT')) close(); else open(test); }, text: 'Formulas' });
  }
  root.FormulaBank = { load: load, renderPage: renderPage, open: open, close: close, button: button, refButton: refButton, openRef: openRef, sprButton: sprButton, openSpr: openSpr };
})(this);
