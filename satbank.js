/* SAT question bank view for the AH&A app.
   Loads satbank.json (questions as text) and renders a filterable list and a practice mode.
   State lives here, not in the DOM, so the app's re-renders (on database updates) don't lose it. */
(function (root) {
  'use strict';
  var BANK = null, loadErr = null, loading = false;
  var st = { section: 'RW', mode: 'practice', fmt: '', qtype: '', strat: '', domain: '', group: '', sub: '', withSecondary: true, diff: '', newOnly: false, q: '',
             ptype: '', study: false, cvc: false, mid: false, aud: false, quo: false, tpl: '', stance: '', weaken: false,
             sortKey: 'group', sortDir: 1, pos: 0, picked: {}, checked: {} };
  var container = null;
  /* Dec 15: students browse the bank too, with College Board's own headings (domain, skill, difficulty) and none of AH&A's tags;
     O.hide holds the questions in their unfinished assigned drills, which stay out of the bank until the drill is done. */
  var O = { student: false, hide: {} };
  var so = { domain: '', skill: '', diff: '' };

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null) return; n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return n;
  }

  /* Text keeps *italics*, <u>underline</u>, <sup> and <sub>. Built as DOM nodes: no HTML is injected. */
  var TOK = /(\*|<\/?u>|<\/?sup>|<\/?sub>)/;
  /* Math is LaTeX between \( \) (inline) or \[ \] (display), drawn with KaTeX (shipped with the app in katex/). */
  var MATH = /(\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
  function mathNode(p) {
    var disp = p.charAt(1) === '[', tex = p.slice(2, -2);
    var n = el('span', { class: disp ? 'qb-dmath' : 'qb-math' });
    if (root.katex) { try { root.katex.render(tex, n, { displayMode: disp, throwOnError: false }); return n; } catch (e) {} }
    n.textContent = tex; n.className += ' qb-raw';
    return n;
  }
  function richInline(s, parent) {
    var stack = [parent];
    String(s || '').split(MATH).forEach(function (seg, si) {
      if (si % 2) { stack[stack.length - 1].appendChild(mathNode(seg)); return; }
      seg.split(TOK).forEach(function (p) { inl(p); });
    });
    function inl(p) {
      if (!p) return;
      var top = stack[stack.length - 1];
      if (p === '*') {
        if (top.tagName === 'EM') stack.pop(); else { var em = el('em'); top.appendChild(em); stack.push(em); }
        return;
      }
      var m = p.match(/^<(\/?)(u|sup|sub)>$/);
      if (m) {
        if (m[1]) { if (stack.length > 1 && stack[stack.length - 1].tagName.toLowerCase() === m[2]) stack.pop(); }
        else { var t = el(m[2]); top.appendChild(t); stack.push(t); }
        return;
      }
      top.appendChild(document.createTextNode(p));
    }
    return parent;
  }
  function rich(s, cls) {
    var box = el('div', { class: cls || 'qb-text' });
    String(s || '').split(/\n\n+/).forEach(function (para) { box.appendChild(richInline(para, el('p'))); });
    return box;
  }
  function plain(s) { return String(s || '').replace(/\{,\}/g, ',').replace(/\*|<\/?(u|sup|sub)>|\\[()\[\]]|\\(left|right)/g, ''); }
  function TAX() { return BANK.taxonomy[st.section] || []; }
  function isMath(it) { return it.section === 'Math'; }

  /* Figures: tables are rebuilt as text tables (first row = column headers, first column = row headers);
     graphs are images from figs/, with the printed title as alt text. */
  function figText(it) {
    return (it.figures || []).map(function (f) {
      return [f.title || ''].concat((f.rows || []).map(function (r) { return plain(r.join(' ')); })).join(' ');
    }).join(' ');
  }
  function figures(it) {
    return (it.figures || []).map(function (f) {
      if (f.kind === 'graph') {
        return el('figure', { class: 'qb-fig' + (isMath(it) ? ' math' : '') }, [el('img', { src: figSrc(f.src), alt: f.title ? 'Graph: ' + f.title : 'Graph', loading: 'lazy' })]);
      }
      var head = f.rows[0], body = f.rows.slice(1);
      var t = el('table', { class: 'qb-ftable' }, [
        f.title ? el('caption', { text: f.title }) : null,
        el('thead', {}, [el('tr', {}, head.map(function (c) { return richInline(c, el('th', { scope: 'col' })); }))]),
        el('tbody', {}, body.map(function (r) {
          /* Math tables are x/y value tables: no row headers. */
          return el('tr', {}, r.map(function (c, i) { return richInline(c, i === 0 && !isMath(it) ? el('th', { scope: 'row' }) : el('td')); }));
        }))
      ]);
      return el('figure', { class: 'qb-fig' }, [el('div', { class: 'qb-fwrap' }, [t]), f.note ? el('p', { class: 'qb-fnote', text: f.note }) : null]);
    });
  }

  function ensureStyle() {
    if (document.getElementById('qb-style')) return;
    var css = [
      '.qb-filters{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;align-items:end}',
      '.qb-check{flex-direction:row!important;align-items:center;gap:6px;color:var(--ink)!important}',
      '.qb-split{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start}',
      '.qb-pane{border:1px solid var(--line);border-radius:6px;padding:16px 18px}',
      '.qb-text p{margin:0 0 10px;line-height:1.6;font-size:15.5px}',
      '.qb-verse p{margin:0;padding-left:1.5em;text-indent:-1.5em}', '.qb-verse p:first-child{margin-bottom:10px;padding-left:0;text-indent:0}',
      '.qb-text p:last-child{margin-bottom:0}',
      '.qb-fig{margin:0 0 14px}', '.qb-fig img{display:block;max-width:100%;height:auto;margin:0 auto}', '.qb-fig.math img{max-width:min(100%,440px)}',
      '.qb-fwrap{overflow-x:auto}',
      '.qb-ftable{border-collapse:collapse;margin:0 auto;font-size:14px;line-height:1.35}',
      '.qb-ftable caption{caption-side:top;font-weight:400;padding:0 0 6px;text-align:center}',
      '.qb-ftable th,.qb-ftable td{border:1px solid var(--strong);padding:5px 9px;text-align:center;vertical-align:middle;text-transform:none;letter-spacing:normal;font-size:14px;color:var(--ink);background:none}',
      '.qb-ftable th{font-weight:700}', '.qb-ftable tbody th{text-align:left}',
      '.qb-fnote{font-size:13px;margin:6px 0 0;text-align:center}',
      '.qb-text u{text-decoration-thickness:1px;text-underline-offset:2px}',
      '.qb-choices{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
      '.qb-choice{display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:start;text-align:left;font:inherit;font-size:15px;line-height:1.45;padding:9px 12px;border:1px solid var(--line);border-radius:6px;background:var(--paper);color:var(--ink);cursor:pointer}',
      '.qb-choice:hover{border-color:var(--ink)}',
      '.qb-choice[aria-pressed="true"]{border:2px solid var(--strong);padding:8px 11px}',
      '.qb-choice .qb-letter{font-weight:700}',
      '.qb-choice.right{border:2px solid var(--strong);padding:8px 11px;background:var(--fill)}',
      '.qb-choice.wrong{border:2px dashed var(--strong);padding:8px 11px}',
      '.qb-choice:disabled{cursor:default}',
      '.qb-mark{font-size:12px;font-weight:700;white-space:nowrap}',
      '.qb-rat{border-top:2px solid var(--strong);margin-top:16px;padding-top:12px}',
      '.qb-rat .qb-text p{font-size:14px}',
      '.qb-meta{display:flex;flex-wrap:wrap;gap:6px}',
      '.qb-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.qb-math .katex{font-size:1.08em}', '.qb-dmath{display:block;overflow-x:auto;overflow-y:hidden;margin:6px 0}', '.qb-raw{font-family:var(--font-mono);font-size:13px}',
      '.qb-ftable{width:auto!important;min-width:0!important}', '.qb-ftable td .katex,.qb-ftable th .katex{font-size:1.05em}',
      '.qb-choice img{display:block;max-width:230px;width:auto;height:auto}',
      '.qb-choices.pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}',
      '.qb-spr{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px}',
      '.qb-spr input{font:inherit;font-size:16px;width:9em;padding:7px 10px;border:1px solid var(--strong);border-radius:4px;background:var(--paper);color:var(--ink)}',
      '@media (max-width:900px){.qb-split{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(el('style', { id: 'qb-style', text: css }));
    if (!root.katex) {
      document.head.appendChild(el('link', { rel: 'stylesheet', href: 'katex/katex.min.css' }));
      var sc = el('script', { src: 'katex/katex.min.js' });
      sc.addEventListener('load', redraw);
      document.head.appendChild(sc);
    }
  }

  var FIGS = {};
  function figSrc(p) { return FIGS[p] || p; }

  function load() {
    if (BANK || loading) return;
    loading = true;
    /* Figures ship as a few JSON packs (figpacks/*.json, path -> data URL) to keep the artifact's file count low. */
    function getJSON(u) { return fetch(u).then(function (r) { return r.json(); }); }
    getJSON('satbank.json').then(function (d) {
      return Promise.all((d.figPacks || []).map(getJSON)).then(function (ps) {
        ps.forEach(function (p) { for (var k in p) FIGS[k] = p[k]; });
        BANK = d; loading = false; redraw();
        var w = waiting; waiting = []; w.forEach(function (f) { try { f(BANK); } catch (e) {} });
      });
    })
      .catch(function () { loadErr = true; loading = false; redraw(); var w = waiting; waiting = []; w.forEach(function (f) { try { f(null); } catch (e) {} }); });
  }
  var waiting = [];
  /* For other modules (drills.js): run f(bank) once the bank and its figures are loaded (f(null) if loading failed). */
  function whenLoaded(f) { if (BANK) return f(BANK); if (loadErr) return f(null); waiting.push(f); ensureStyle(); load(); }
  var current = null; // the bank's own root node inside the app's main area
  function redraw() { if (container && current && current.isConnected) render(container); }

  function subskills() {
    var out = [];
    var dg = domainGroups();
    TAX().forEach(function (g) { if ((!st.domain || g.cbDomain === st.domain || dg.indexOf(g.group) >= 0) && (!st.group || st.group === g.group)) g.subskills.forEach(function (s) { if (out.indexOf(s) < 0) out.push(s); }); });
    return out;
  }
  function cbOrder() {   /* College Board domains and skills in bank order (the AH&A taxonomy follows College Board's domains) */
    var d = [], k = {};
    BANK.items.forEach(function (it) { if ((it.section || 'RW') !== st.section) return; if (d.indexOf(it.cbDomain) < 0) d.push(it.cbDomain); k[it.cbDomain] = k[it.cbDomain] || []; if (k[it.cbDomain].indexOf(it.cbSkill) < 0) k[it.cbDomain].push(it.cbSkill); });
    return { domains: d, skills: k };
  }
  /* Dec 18: the six tricks. "Draw it out" has no tag: it is every Geometry and Trigonometry question that describes a figure without showing one. */
  function hasStrat(it, s) {
    if (s === 'Draw it out') return it.cbDomain === 'Geometry and Trigonometry' && !((it.figures || []).length) && !((it.choiceFigs || []).length);
    return (it.strategies || []).indexOf(s) >= 0;
  }
  function filteredStudent() {
    var q = st.q.trim().toLowerCase(), cb = cbOrder(), D = { Easy: 1, Medium: 2, Hard: 3 };
    return BANK.items.filter(function (it) {
      if ((it.section || 'RW') !== st.section || O.hide[it.id]) return false;
      if (so.domain && it.cbDomain !== so.domain) return false;
      if (so.skill && it.cbSkill !== so.skill) return false;
      if (so.diff && it.cbDifficulty !== so.diff) return false;
      if (so.strat && !hasStrat(it, so.strat)) return false;
      if (q) {
        var hay = (it.id + ' ' + figText(it) + ' ' + plain(it.stimulus) + ' ' + plain(it.stem) + ' ' + Object.keys(it.choices).map(function (k) { return plain(it.choices[k]); }).join(' ')).toLowerCase().replace(/\s+/g, ' ');
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) {
      var x = cb.domains.indexOf(a.cbDomain) * 1000 + cb.skills[a.cbDomain].indexOf(a.cbSkill) * 10 + (D[a.cbDifficulty] || 0),
          y = cb.domains.indexOf(b.cbDomain) * 1000 + cb.skills[b.cbDomain].indexOf(b.cbSkill) * 10 + (D[b.cbDifficulty] || 0);
      return x - y || a.exportPosition - b.exportPosition;
    });
  }
  function filterBarStudent() {
    var cb = cbOrder();
    if (so.domain && cb.domains.indexOf(so.domain) < 0) so.domain = '';
    var skills = so.domain ? cb.skills[so.domain] : [].concat.apply([], cb.domains.map(function (d) { return cb.skills[d]; }));
    if (so.skill && skills.indexOf(so.skill) < 0) so.skill = '';
    function sel(label, key, opts) {
      return el('label', {}, [label, el('select', { onchange: function (e) { so[key] = e.target.value; st.pos = 0; redraw(); } },
        [el('option', { value: '', text: 'All', selected: !so[key] })].concat(opts.map(function (o) { return el('option', { value: o, text: o, selected: o === so[key] }); })))]);
    }
    var search = el('input', { type: 'search', placeholder: 'Words or a question ID', value: st.q,
      oninput: function (e) { st.q = e.target.value; st.pos = 0; clearTimeout(search._t); search._t = setTimeout(redraw, 250); } });
    search.id = 'qb-search';
    return el('div', { class: 'qb-filters' }, [sel('Domain', 'domain', cb.domains), sel('Skill', 'skill', skills), sel('Difficulty', 'diff', ['Easy', 'Medium', 'Hard']), el('label', {}, ['Search', search]),
      /* a trick chosen from Reference → Six Tricks shows as a removable filter; students have no other strategy filter */
      so.strat ? el('div', { class: 'qb-check', 'data-qb-trick': so.strat }, ['Trick: ' + so.strat + ' ', el('button', { type: 'button', class: 'btn ghost small', onclick: function () { so.strat = ''; st.pos = 0; redraw(); }, text: 'Clear' })]) : null]);
  }
  function filtered() {
    if (O.student) return filteredStudent();
    var q = st.q.trim().toLowerCase();
    var list = BANK.items.filter(function (it) {
      if ((it.section || 'RW') !== st.section) return false;
      if (st.domain && it.cbDomain !== st.domain) return false;
      if (st.fmt && it.format !== st.fmt) return false;
      if (st.qtype && it.qtype !== st.qtype) return false;
      if (st.strat && !hasStrat(it, st.strat)) return false;
      if (st.ptype && it.passageType !== st.ptype) return false;
      if (st.study && !it.study) return false;
      if (st.cvc && it.specialTag !== 'Contrast v. Concession') return false;
      if (st.mid && !it.midSentence) return false;
      if (st.aud && !it.audience) return false;
      if (st.quo && !it.quotation) return false;
      if (st.tpl && it.template !== st.tpl) return false;
      if (st.stance && it.stance !== st.stance) return false;
      if (st.weaken && !it.weaken) return false;
      if (st.group && it.group !== st.group && !(st.withSecondary && groupOf(it.secondary, it.group) === st.group)) return false;
      if (st.sub && it.primary !== st.sub && !(st.withSecondary && it.secondary === st.sub)) return false;
      if (st.diff && it.ahaDifficulty !== st.diff) return false;
      if (st.newOnly && !it.newSinceJul2025) return false;
      if (q) {
        var hay = (it.id + ' ' + figText(it) + ' ' + plain(it.stimulus) + ' ' + plain(it.stem) + ' ' + Object.keys(it.choices).map(function (k) { return plain(it.choices[k]); }).join(' ')).toLowerCase().replace(/\s+/g, ' ');
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var order = {};
    TAX().forEach(function (g, gi) { g.subskills.forEach(function (s, si) { order[s] = gi * 100 + si; }); });
    var key = st.sortKey, dir = st.sortDir;
    list.sort(function (a, b) {
      var x, y;
      if (key === 'group') { x = order[a.primary]; y = order[b.primary]; }
      else if (key === 'diff') { var d = { Easy: 1, Medium: 2, Hard: 3 }; x = d[a.ahaDifficulty]; y = d[b.ahaDifficulty]; }
      else if (key === 'added') { x = a.added || ''; y = b.added || ''; }
      else if (key === 'qtype') { x = a.qtype || '~'; y = b.qtype || '~'; }
      else { x = String(a[key] || ''); y = String(b[key] || ''); }
      if (x < y) return -dir; if (x > y) return dir; return a.exportPosition - b.exportPosition;
    });
    return list;
  }
  /* A sub-skill name can belong to two groups ("Contrast": Transitions and Words in Context); prefer the item's own group. */
  function groupOf(sub, own) {
    if (!sub) return null;
    if (own && TAX().some(function (x) { return x.group === own && x.subskills.indexOf(sub) >= 0; })) return own;
    var g = TAX().filter(function (x) { return x.subskills.indexOf(sub) >= 0; })[0];
    return g ? g.group : null;
  }
  /* Math groups can hold questions from another College Board domain (function notation filed under Algebra), so a domain's
     group list also takes the groups its questions are tagged with. */
  function domainGroups() {
    if (!st.domain) return [];
    var out = [];
    BANK.items.forEach(function (it) { if ((it.section || 'RW') === st.section && it.cbDomain === st.domain && out.indexOf(it.group) < 0) out.push(it.group); });
    return out;
  }
  function diffLabel(it) { return it.cbDifficulty && it.cbDifficulty !== it.ahaDifficulty ? it.ahaDifficulty + ' (College Board: ' + it.cbDifficulty + ')' : it.ahaDifficulty; }

  function filterBar() {
    var domains = [], math = st.section === 'Math', dg = domainGroups();
    TAX().forEach(function (g) { if (domains.indexOf(g.cbDomain) < 0) domains.push(g.cbDomain); });
    var groups = TAX().filter(function (g) { return !st.domain || g.cbDomain === st.domain || dg.indexOf(g.group) >= 0; }).map(function (g) { return g.group; });
    if (st.group && groups.indexOf(st.group) < 0) st.group = '';
    var ptypes = ['Literature', 'History and social studies', 'Humanities', 'Science'].filter(function (t) { return BANK.items.some(function (it) { return it.passageType === t; }); });
    var trans = st.group === 'Transitions' || (st.domain === 'Expression of Ideas' && !st.group);
    var rs = st.group === 'Rhetorical Synthesis' || (st.domain === 'Expression of Ideas' && !st.group);
    if (!trans) { st.cvc = false; st.mid = false; }
    if (!rs) { st.aud = false; st.quo = false; }
    var tsp = st.group === 'Text Structure and Purpose', ctc = st.group === 'Cross-Text Connections';
    if (!tsp) st.tpl = '';
    if (!ctc) st.stance = '';
    var coe = st.group === 'Command of Evidence' || (st.domain === 'Information and Ideas' && !st.group);
    if (!coe) st.weaken = false;
    function valuesOf(key) { var seen = {}; BANK.items.forEach(function (it) { if ((it.section || 'RW') !== st.section) return; [].concat(it[key] || []).forEach(function (v) { seen[v] = 1; }); }); return Object.keys(seen).sort(); }
    function box(label, key) {
      return el('label', { class: 'qb-check' }, [el('input', { type: 'checkbox', checked: st[key], onchange: function (e) { st[key] = e.target.checked; st.pos = 0; redraw(); } }), label]);
    }
    var subs = subskills();
    if (st.sub && subs.indexOf(st.sub) < 0) st.sub = '';
    function sel(label, val, opts, onch) {
      return el('label', {}, [label, el('select', { onchange: function (e) { onch(e.target.value); st.pos = 0; redraw(); } },
        [el('option', { value: '', text: 'All', selected: !val })].concat(opts.map(function (o) { return el('option', { value: o, text: o, selected: o === val }); })))]);
    }
    var search = el('input', { type: 'search', placeholder: 'Words or a question ID', value: st.q,
      oninput: function (e) { st.q = e.target.value; st.pos = 0; clearTimeout(search._t); search._t = setTimeout(redraw, 250); } });
    search.id = 'qb-search';
    return el('div', { class: 'qb-filters' }, [
      sel('College Board domain', st.domain, domains, function (v) { st.domain = v; }),
      sel('AH&A group', st.group, groups, function (v) { st.group = v; }),
      sel('Sub-skill', st.sub, subs, function (v) { st.sub = v; }),
      sel('Difficulty', st.diff, ['Easy', 'Medium', 'Hard'], function (v) { st.diff = v; }),
      math ? null : sel('Passage type', st.ptype, ptypes, function (v) { st.ptype = v; }),
      math ? el('label', {}, ['Answer format', el('select', { onchange: function (e) { st.fmt = e.target.value; st.pos = 0; redraw(); } },
        [['', 'All'], ['MC', 'Multiple choice'], ['SPR', 'Typed answer (student-produced)']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === st.fmt }); }))]) : null,
      math ? sel('Question type', st.qtype, valuesOf('qtype'), function (v) { st.qtype = v; }) : null,
      math ? sel('Strategy', st.strat, valuesOf('strategies').concat(['Draw it out']), function (v) { st.strat = v; }) : null,
      tsp ? sel('Passage template', st.tpl, valuesOf('template'), function (v) { st.tpl = v; }) : null,
      ctc ? sel('Stance', st.stance, ['Supports', 'Challenges', 'Qualifies', 'Explains or extends'], function (v) { st.stance = v; }) : null,
      el('label', {}, ['Search', search]),
      el('label', { class: 'qb-check' }, [el('input', { type: 'checkbox', checked: st.withSecondary, onchange: function (e) { st.withSecondary = e.target.checked; st.pos = 0; redraw(); } }), 'Include secondary tags']),
      math ? null : el('label', { class: 'qb-check' }, [el('input', { type: 'checkbox', checked: st.newOnly, onchange: function (e) { st.newOnly = e.target.checked; st.pos = 0; redraw(); } }), 'New since July 2025 only']),
      math ? null : box('Passages describing a study', 'study'),
      trans ? box('Contrast v. Concession only', 'cvc') : null,
      trans ? box('Mid-sentence transitions only', 'mid') : null,
      rs ? box('Goal names an audience', 'aud') : null,
      rs ? box('Goal asks for a quotation', 'quo') : null,
      coe ? box('Asks what would weaken a claim', 'weaken') : null
    ]);
  }

  function listViewStudent(list) {
    var tb = el('tbody');
    list.forEach(function (it, i) {
      function open() { st.mode = 'practice'; st.pos = i; redraw(); }
      tb.appendChild(el('tr', { class: 'click', tabindex: '0', onclick: open, onkeydown: function (e) { if (e.key === 'Enter') open(); } }, [
        el('td', { style: 'font-family:var(--font-mono)', text: it.id }),
        el('td', {}, [el('div', { class: 'note', text: it.cbDomain }), el('div', { text: it.cbSkill })]),
        el('td', { text: it.cbDifficulty || '–' })]));
    });
    return el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Question ID', 'Domain · skill', 'Difficulty'].map(function (t) { return el('th', { text: t }); }))]), tb])]);
  }
  function listView(list) {
    if (O.student) return listViewStudent(list);
    var math = st.section === 'Math';
    var cols = math ? [['id', 'Question ID'], ['group', 'Group · primary sub-skill'], ['secondary', 'Secondary'], ['qtype', 'Question type'], ['diff', 'Difficulty'], ['format', 'Format']]
                    : [['id', 'Question ID'], ['group', 'Group · primary sub-skill'], ['secondary', 'Secondary'], ['diff', 'Difficulty'], ['passageType', 'Passage'], ['added', 'Added']];
    var head = el('tr', {}, cols.map(function (c) {
      var on = st.sortKey === c[0];
      return el('th', { 'aria-sort': on ? (st.sortDir > 0 ? 'ascending' : 'descending') : null }, [
        el('button', { type: 'button', class: 'btn ghost small', style: 'border:0;padding:0;font:inherit;text-transform:inherit;letter-spacing:inherit;color:inherit',
          onclick: function () { if (on) st.sortDir = -st.sortDir; else { st.sortKey = c[0]; st.sortDir = 1; } redraw(); }, text: c[1] + (on ? (st.sortDir > 0 ? ' ▲' : ' ▼') : '') })]);
    }));
    var tb = el('tbody');
    list.forEach(function (it, i) {
      function open() { st.mode = 'practice'; st.pos = i; redraw(); }
      tb.appendChild(el('tr', { class: 'click', tabindex: '0', onclick: open, onkeydown: function (e) { if (e.key === 'Enter') open(); } }, [
        el('td', { style: 'font-family:var(--font-mono)', text: it.id }),
        el('td', {}, [el('div', { class: 'note', text: it.group }), el('div', { text: it.primary })]),
        el('td', { text: it.secondary || '–' }),
        math ? el('td', { text: it.qtype || '–' }) : null,
        el('td', { text: diffLabel(it) }),
        math ? el('td', { text: it.format === 'SPR' ? 'Typed answer' : 'Multiple choice' }) : el('td', { text: (it.passageType || '–') + (it.study ? ' · Study' : '') }),
        math ? null : el('td', { text: it.newSinceJul2025 ? 'New · ' + (it.added || '') : (it.added || 'Before Jul 2025') })
      ]));
    });
    var t = el('table', {}, [el('thead', {}, [head]), tb]);
    return el('div', { class: 'table-wrap' }, [t]);
  }

  /* Typed answers: right if the entry matches one of College Board's accepted forms, or has the same value
     (0.5, .5 and 1/2). Accepted forms come from the answer key and the rationale. */
  function numOf(s) {
    s = String(s || '').replace(/\s+/g, '').replace(/[−–]/g, '-');
    var m = s.match(/^(-?)(\d*\.?\d+)\/(\d*\.?\d+)$/);
    if (m) { var d = parseFloat(m[3]); return d ? (m[1] ? -1 : 1) * parseFloat(m[2]) / d : null; }
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : null;
  }
  function isRight(it, a) {
    if (!it || a == null) return false;
    if (it.format !== 'SPR') return a === it.answer;
    var t = String(a).replace(/\s+/g, '').replace(/[−–]/g, '-');
    var acc = (it.spr && it.spr.accepted) || [];
    if (acc.some(function (x) { return x.replace(/\s+/g, '') === t; })) return true;
    var v = numOf(t);
    if (v == null) return false;
    return acc.some(function (x) { var w = numOf(x); return w != null && Math.abs(w - v) < 1e-9 * Math.max(1, Math.abs(w)); });
  }
  function sprAnswer(it) { return ((it.spr && it.spr.accepted) || []).join(' or ') || 'in the explanation'; }
  /* Dec 15: timed practice rounds (practicetimer.js) count everything checked in this bank */
  var byIdSAT = null;
  function tstats() {
    if (!byIdSAT) { byIdSAT = {}; BANK.items.forEach(function (x) { byIdSAT[x.id] = x; }); }
    var c = 0, r = 0, ids = {}; Object.keys(st.checked).forEach(function (k) { if (!st.checked[k]) return; c++; var ok = !!(byIdSAT[k] && isRight(byIdSAT[k], st.picked[k])); if (ok) r++; ids[k] = { ok: ok, t: +st.checked[k] || 0, sec: byIdSAT[k] ? byIdSAT[k].section || 'RW' : null }; });
    return { checked: c, right: r, ids: ids };
  }
  function timerBar() { return root.PracticeTimer ? root.PracticeTimer.bar('sat', tstats) : null; }
  function practiceView(list) {
    if (st.pos >= list.length) st.pos = Math.max(0, list.length - 1);
    var it = list[st.pos];
    var picked = st.picked[it.id], checked = st.checked[it.id];
    var done = Object.keys(st.checked).filter(function (k) { return list.some(function (x) { return x.id === k; }); });
    var right = done.filter(function (k) { return isRight(BANK.items.filter(function (x) { return x.id === k; })[0], st.picked[k]); }).length;
    var nav = el('div', { class: 'qb-nav' }, [
      el('button', { class: 'btn ghost small', type: 'button', disabled: st.pos === 0, onclick: function () { st.pos--; redraw(); }, text: '← Previous' }),
      el('span', { class: 'note', text: 'Question ' + (st.pos + 1) + ' of ' + list.length + (done.length ? ' · ' + right + ' of ' + done.length + ' checked are right' : '') }),
      el('button', { class: 'btn ghost small', type: 'button', disabled: st.pos >= list.length - 1, onclick: function () { st.pos++; redraw(); }, text: 'Next →' }),
      el('button', { class: 'btn ghost small', type: 'button', disabled: !done.length, onclick: function () { list.forEach(function (x) { delete st.picked[x.id]; delete st.checked[x.id]; }); redraw(); }, text: 'Clear answers in this set' })
    ]);
    function choiceImg(src, k) {
      var im = el('img', { src: figSrc(src), alt: 'Choice ' + k + ' (picture from the question)', loading: 'lazy' });
      im.addEventListener('load', function () { im.style.width = Math.min(230, Math.round(im.naturalWidth * 0.55)) + 'px'; });
      return im;
    }
    var choices = el('div', { class: 'qb-choices' + (it.choiceFigs ? ' pics' : ''), role: 'group', 'aria-label': 'Answer choices' });
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      if (it.choices[k] == null) return;
      var cls = 'qb-choice';
      var mark = null;
      if (checked) { if (k === it.answer) { cls += ' right'; mark = 'Correct answer'; } else if (k === picked) { cls += ' wrong'; mark = 'Your answer'; } }
      var body = it.choiceFigs && it.choiceFigs[k] ? el('span', {}, [choiceImg(it.choiceFigs[k], k)]) : richInline(it.choices[k], el('span'));
      choices.appendChild(el('button', { type: 'button', class: cls, 'aria-pressed': String(picked === k), disabled: !!checked,
        onclick: function () { st.picked[it.id] = k; redraw(); } }, [el('span', { class: 'qb-letter', text: k + '.' }), body, mark ? el('span', { class: 'qb-mark', text: mark }) : el('span')]));
    });
    var spr = it.format === 'SPR', checkBtn = null;
    if (spr) {
      var inp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', value: picked || '', disabled: !!checked, maxlength: '6',
        oninput: function (e) { st.picked[it.id] = e.target.value; if (checkBtn) checkBtn.disabled = !e.target.value.trim(); },
        onkeydown: function (e) { if (e.key === 'Enter' && e.target.value.trim()) { st.checked[it.id] = Date.now(); redraw(); } } });
      inp.id = 'qb-spr';
      choices = el('div', { class: 'qb-spr' }, [el('label', { for: 'qb-spr', text: 'Your answer' }), inp,
        el('span', { class: 'note', text: 'A number, decimal or fraction, like 3.5 or 7/2.' })]);
    }
    var answerText = spr ? sprAnswer(it) : it.answer;
    var right_ = el('div', { class: 'qb-pane' }, [
      rich(it.stem),
      choices,
      el('div', { class: 'row', style: 'margin-top:12px' }, checked ? [
        el('span', { style: 'font-weight:700', text: isRight(it, picked) ? 'Correct.' + (spr && it.spr.accepted.length > 1 ? ' Accepted answers: ' + it.spr.accepted.join(', ') + '.' : '') : 'Not quite. The answer is ' + answerText + '.' }),
        el('button', { class: 'btn ghost small', type: 'button', onclick: function () { delete st.checked[it.id]; delete st.picked[it.id]; redraw(); }, text: 'Try again' })
      ] : [checkBtn = el('button', { class: 'btn', type: 'button', disabled: !(picked && String(picked).trim()), onclick: function () { st.checked[it.id] = Date.now(); redraw(); }, text: 'Check answer' })]),
      checked ? el('div', { class: 'qb-rat' }, [el('h3', { text: 'Explanation' }), rich(it.rationale)]) : null
    ]);
    var dz = isMath(it) ? el('span', { class: 'row', style: 'gap:6px' }, [root.FormulaBank && it.format === 'SPR' ? root.FormulaBank.sprButton() : null, root.FormulaBank ? root.FormulaBank.refButton() : null, root.AHADesmos ? root.AHADesmos.button('SAT', 'btn ghost small') : null]) : null;
    var meta = O.student ? el('div', { class: 'qb-meta' }, [dz, el('span', { class: 'pill solid', text: it.cbSkill }), el('span', { class: 'pill', text: it.cbDomain }),
      el('span', { class: 'pill', text: it.cbDifficulty }), el('span', { class: 'pill', text: 'ID ' + it.id })]) : el('div', { class: 'qb-meta' }, [dz, 
      el('span', { class: 'pill solid', text: it.primary }),
      it.secondary ? el('span', { class: 'pill', text: 'Also: ' + it.secondary }) : null,
      it.specialTag ? el('span', { class: 'pill', text: it.specialTag }) : null,
      it.midSentence ? el('span', { class: 'pill', text: 'Mid-sentence' }) : null,
      it.audience ? el('span', { class: 'pill', text: 'Audience' }) : null,
      it.template ? el('span', { class: 'pill', text: 'Template: ' + it.template }) : null,
      it.stance ? el('span', { class: 'pill', text: 'Stance: ' + it.stance }) : null,
      it.quotation ? el('span', { class: 'pill', text: 'Quotation' }) : null,
      it.weaken ? el('span', { class: 'pill', text: 'Weaken' }) : null,
      it.qtype ? el('span', { class: 'pill', text: 'Type: ' + it.qtype }) : null,
      (it.strategies || []).length ? el('span', { class: 'pill', text: 'Strategy: ' + it.strategies.join(', ') }) : null,
      isMath(it) ? el('span', { class: 'pill', text: it.format === 'SPR' ? 'Typed answer' : 'Multiple choice' }) : null,
      el('span', { class: 'pill', text: diffLabel(it) }),
      it.passageType ? el('span', { class: 'pill', text: it.passageType + (it.study ? ' · Study' : '') }) : null,
      el('span', { class: 'pill', text: 'ID ' + it.id }),
      it.newSinceJul2025 ? el('span', { class: 'pill', text: 'New · ' + (it.added || '') }) : null
    ]);
    /* Dec 15: Parts of speech switch on the tagged Boundaries / Form, Structure, and Sense questions (pos.js) */
    var P_ = root.POS, posOk = P_ && !isMath(it) && (P_.ready() ? P_.has(it.id) : (P_.load(redraw), false));
    var left = figures(it).concat(posOk ? [P_.toggle(redraw)] : []).concat(posOk && P_.on() ? [P_.passage(it.id, !!checked)] : it.stimulus || !isMath(it) ? [rich(it.stimulus, it.verse ? 'qb-text qb-verse' : 'qb-text')] : []);
    /* Math questions with no separate passage: one column, figure above the question. */
    if (isMath(it) && !it.stimulus) {
      left.slice().reverse().forEach(function (n) { right_.insertBefore(n, right_.firstChild); });
      right_.style.maxWidth = '760px';
      return el('div', { class: 'stack' }, [timerBar(), nav, meta, right_]);
    }
    return el('div', { class: 'stack' }, [timerBar(), nav, meta, el('div', { class: 'qb-split' }, [el('div', { class: 'qb-pane' }, left), right_])]);
  }

  function render(target, opts) {
    container = target;
    if (opts) O = { student: !!opts.student, hide: opts.hide || {} };
    ensureStyle();
    var wrap = el('div', { class: 'stack', 'data-qb': '1' });
    wrap.appendChild(el('h1', { text: 'SAT question bank' }));
    if (loadErr) { wrap.appendChild(el('p', { class: 'muted', text: 'The question bank file did not load. Reload the page to try again.' })); place(target, wrap); return; }
    if (!BANK) { load(); wrap.appendChild(el('p', { class: 'muted', text: 'Loading questions…' })); place(target, wrap); return; }
    var doms = {};
    BANK.items.forEach(function (it) { var k = (isMath(it) ? 'Math: ' : '') + it.cbDomain + (it.cbDomain === 'Expression of Ideas' ? ' (' + it.cbSkill + ')' : ''); doms[k] = (doms[k] || 0) + 1; });
    var dl = Object.keys(doms).map(function (d) { return d + ' ' + doms[d]; }).join(', ');
    if (O.student) wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: 'Practice questions from the College Board question bank. Pick an answer, check it, then read the explanation.' + (Object.keys(O.hide).length ? ' Questions in drills you haven’t finished yet show up here once you finish them.' : '') }));
    else wrap.appendChild(el('p', { class: 'note', style: 'margin:0', text: BANK.items.length + ' questions so far (' + dl + '), from the College Board Educator Question Bank, Oct 30, 2026 export.' }));
    var secs = [['RW', 'Reading and Writing'], ['Math', 'Math']].filter(function (s) { return BANK.items.some(function (it) { return (it.section || 'RW') === s[0]; }); });
    wrap.appendChild(el('div', { class: 'sec-tabs', role: 'group', 'aria-label': 'Section' }, secs.map(function (s) {
      return el('button', { type: 'button', 'aria-pressed': String(st.section === s[0]), onclick: function () {
        if (st.section === s[0]) return;
        st.section = s[0]; so.domain = so.skill = so.strat = ''; st.domain = st.group = st.sub = st.qtype = st.strat = st.fmt = st.ptype = st.tpl = st.stance = ''; st.newOnly = st.study = false; st.pos = 0; redraw(); }, text: s[1] });
    })));
    wrap.appendChild(O.student ? filterBarStudent() : filterBar());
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
    if (focusId === 'qb-search') { var s = wrap.querySelector('#qb-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
  }

  /* Shared with drills.js so drill questions look and check exactly like bank practice. */
  function preset(p) {
    p = p || {}; st.section = p.section || st.section; so.domain = so.skill = so.diff = ''; st.domain = st.group = st.sub = st.qtype = st.fmt = ''; st.q = '';
    so.strat = p.strat || ''; st.strat = p.strat || ''; st.mode = 'practice'; st.pos = 0;
  }
  root.SATBank = { render: render, whenLoaded: whenLoaded, bank: function () { return BANK; }, preset: preset, hasStrat: hasStrat,
    parts: { el: el, rich: rich, richInline: richInline, figures: figures, figSrc: figSrc, isRight: isRight, sprAnswer: sprAnswer,
             plain: plain, ensureStyle: ensureStyle, diffLabel: diffLabel, isMath: isMath } };
})(this);
