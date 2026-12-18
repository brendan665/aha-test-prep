/* Topics and lesson pages for the AH&A app (Dec 2026).
   Topics list: AH&A sub-skills (the SAT question bank's taxonomy) as the top level, with each sub-skill's lesson page, SAT question
   count and the ACT topics crosswalked to it (Review Sheet, "ACT topics" tab), plus ACT-only topics. Lesson pages are edited here.

   Saved data (the app's database):
     lessons/{id}        { title, section 'RW'|'Math'|'ACT', group, subs ["Group › Sub-skill" | "ACT › Topic"], intro, quick, reading,
                           version (published number, 0 = never published), publishedAt, publishedBy,
                           draft { title, intro, quick, reading, savedAt, savedBy } | null, updatedAt }
     lessonVersions/{id} { lessonId, version, title, intro, quick, reading, savedAt, savedBy, note }
   Every publish writes a lessonVersions copy; Restore publishes an old copy as a new version, so nothing is lost.
   Lesson text is a small HTML subset (p, h4, ul, ol, li, b, i, u, sup, sub, s, br, table, tr, td), cleaned on every save and show.
   The 21 pages of the Doc "AH&A topic lessons — samples" (Dec 2) come in as version 1 from lessons_seed.json. */
(function (root) {
  'use strict';
  var C = null, lessons = null, versions = [], subscribed = false, seedBusy = false;
  var V = { tab: 'RW', kind: 'all', q: '', lessonId: null, editing: null, showVersion: null, open: {} };

  /* ACT topic → AH&A sub-skills (Review Sheet, ACT topics tab, Dec 4). Topics not listed here are ACT-only.
     Dec 7 (Brendan): SAT Reading and Writing stays separate from ACT except the grammar (SEC) topics, so the
     reading crosswalks (Writer's goal → Rhetorical Synthesis, ACT Reading → SAT reading sub-skills) were removed. */
  var XWALK = {"Transitions": ["Transitions \u203a Contrast", "Transitions \u203a Concession", "Transitions \u203a Cause, effect and conclusion", "Transitions \u203a Sequence", "Transitions \u203a Addition and continuation", "Transitions \u203a Emphasis", "Transitions \u203a Example and clarification"], "Sentence boundaries": ["Clause boundaries \u203a Separating sentences", "Clause boundaries \u203a Joining clauses", "Clause boundaries \u203a End of sentence punctuation"], "Modifiers": ["Modifiers \u203a Modifier placement (implied subject)"], "Commas and nonessential elements": ["Clause boundaries \u203a Attaching phrases", "Clause boundaries \u203a No punctuation needed", "Nonessential vs. essential elements \u203a Interruptions", "Nonessential vs. essential elements \u203a Essential elements (titles, names and restrictive phrases)"], "Colons, semicolons and dashes": ["Clause boundaries \u203a Punctuating transitions", "Colons, dashes and series \u203a Colons and single dashes", "Colons, dashes and series \u203a Series and lists"], "Apostrophes and possession": ["Apostrophes \u203a Apostrophes: plurals and possessives"], "Verbs: agreement and tense": ["Verbs \u203a Subject-verb agreement", "Verbs \u203a Verb tense", "Verbs \u203a Finite vs. nonfinite verbs"], "Pronouns": ["Pronouns \u203a Pronoun agreement and reference"], "Exponents and roots": ["Expressions and equations \u203a Exponents and radicals", "Expressions and equations \u203a Radical and rational equations"], "Percents, fractions and decimals": ["Percents \u203a Percent change", "Percents \u203a Percent solutions (mixtures)", "Percents \u203a Percent of a quantity"], "Ratios, rates and unit conversion": ["Ratios, rates and units \u203a Ratios, rates and proportions", "Ratios, rates and units \u203a Unit conversion", "Ratios, rates and units \u203a Units with dimensions", "Ratios, rates and units \u203a Density"], "Linear equations and inequalities": ["Linear equations and inequalities \u203a Solving linear equations", "Linear equations and inequalities \u203a Zero or infinite solutions", "Linear equations and inequalities \u203a Absolute value", "Linear equations and inequalities \u203a Linear inequalities", "Expressions and equations \u203a Rearranging formulas (literal equations)"], "Systems of equations": ["Systems \u203a Solving linear systems", "Systems \u203a Number of solutions (systems)", "Quadratics \u203a Linear-quadratic systems", "Systems \u203a Other nonlinear systems"], "Quadratics and polynomials": ["Quadratics \u203a Solving quadratics", "Quadratics \u203a Discriminant (number of solutions)", "Quadratics \u203a Sum and product of roots", "Quadratics \u203a Vertex and graph features", "Expressions and equations \u203a Polynomial operations", "Expressions and equations \u203a Polynomial zeros and factors"], "Function notation and composition": ["Functions and graphs \u203a Function notation and composition"], "Linear functions and slope": ["Linear functions \u203a Slope and intercepts", "Linear functions \u203a Equations, tables and graphs", "Linear functions \u203a Parallel and perpendicular lines", "Linear functions \u203a Linear equations in two variables (ax + by = c)"], "Graphs and transformations": ["Functions and graphs \u203a Function translations", "Functions and graphs \u203a Reading function graphs"], "Exponential and logarithmic functions": ["Functions and graphs \u203a Exponential growth and decay", "Statistics \u203a Linear vs. exponential relationships"], "Rational functions": ["Expressions and equations \u203a Radical and rational equations"], "Lines and angles": ["Lines, angles and triangles \u203a Angle relationships"], "Triangles": ["Lines, angles and triangles \u203a Similar and congruent figures", "Lines, angles and triangles \u203a Special right triangles", "Lines, angles and triangles \u203a Pythagorean theorem"], "Trigonometry": ["Lines, angles and triangles \u203a Right-triangle trigonometry", "Lines, angles and triangles \u203a Complementary angles (sin/cos)"], "Circles": ["Circles \u203a Circle equations", "Circles \u203a Arcs, sectors and radians", "Circles \u203a Circles with lines and triangles", "Circles \u203a Circle measurements (radius, diameter, circumference, area)"], "Polygons and area": ["Area and volume \u203a Area and perimeter of polygons"], "Solid geometry": ["Area and volume \u203a Surface area", "Area and volume \u203a Volume"], "Averages and descriptive statistics": ["Statistics \u203a Mean, median and mode", "Statistics \u203a Standard deviation and spread"], "Sampling and estimation": ["Statistics \u203a Margin of error", "Statistics \u203a Generalizing and causation"], "Probability": ["Probability \u203a Two-way tables and probability", "Probability \u203a Conditional probability", "Probability \u203a Simple probability"], "Data displays and correlation": ["Statistics \u203a Data displays", "Statistics \u203a Scatterplots and lines of fit"]};
  var ACT_TABS = { E: 'RW', R: 'ACTR', M: 'Math', S: 'ACTS' };
  var LEGACY = ['B04', 'Z04', 'F11', 'Z14', 'H31', 'Z18', 'F07', 'E25'];
  /* AH&A sub-skills added for ACT (Review Sheet, AH&A skills tab, Dec 4); not in the SAT bank's taxonomy. */
  var EXTRA = { Modifiers: ['Modifier placement'], Transitions: ['No transition needed'],
    /* Dec 15: Math sub-skills for ACT Math (AH&A skills rows 113–115) */
    'Linear equations and inequalities': ['Algebraic word problems'], 'Expressions and equations': ['Scientific notation'], 'Lines, angles and triangles': ['Polygons'] };
  /* ACT English topic scan (Dec 2026): Relative pronouns (ACT only, with labels) and two sub-topics shown under their parent topic */
  var NEWT = ['Relative pronouns', 'Paired constructions', 'Commonly confused words'];
  var LABELS = { 'Relative pronouns': ['Who vs. whom', 'Person vs. thing', 'That vs. which and commas', 'Subordinating words', 'Whose vs. who\'s'] };

  function el(t, a, k) { return C.el(t, a, k); }
  function writable() { return C.canWrite() !== false && !!C.db(); }
  function bank() { return root.SATBank && root.SATBank.bank && root.SATBank.bank(); }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function now() { return new Date().toISOString(); }
  function uid() { return (C.user() && C.user().id ? C.user().id() : Promise.resolve(null)).catch(function () { return null; }); }
  function fmt(iso) { if (!iso) return ''; var d = new Date(iso); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }

  function subscribe() {
    if (subscribed || !C.db()) return; subscribed = true;
    C.db().collection('lessons').onSnapshot(function (s) {
      lessons = s.docs.map(function (d) { var o = Object.assign({}, d.data()); o.id = d.id; return o; });
      if (/^topic|^drill|^student/.test(C.state.view)) C.render();
    }, function () { lessons = lessons || []; });
    C.db().collection('lessonVersions').onSnapshot(function (s) {
      versions = s.docs.map(function (d) { var o = Object.assign({}, d.data()); o.id = d.id; return o; });
      if (C.state.view === 'topicLesson') C.render();
    }, function () {});
  }

  /* ---------- clean lesson HTML ---------- */
  var KEEP = { P: 'p', H4: 'h4', H3: 'h4', H2: 'h4', UL: 'ul', OL: 'ol', LI: 'li', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', SUP: 'sup', SUB: 'sub', S: 's', BR: 'br', TABLE: 'table', TBODY: 'tbody', TR: 'tr', TD: 'td', TH: 'td', DIV: 'p' };
  function clean(html) {
    var t = document.createElement('template'); t.innerHTML = String(html || '');
    function walk(n) {
      var out = '';
      n.childNodes.forEach(function (c) {
        if (c.nodeType === 3) { out += c.textContent.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return; }
        if (c.nodeType !== 1) return;
        var tag = KEEP[c.tagName], inner = walk(c);
        if (!tag) { out += inner; return; }
        if (tag === 'br') { out += '<br>'; return; }
        if (tag === 'p' && c.tagName === 'DIV' && /<(p|ul|ol|table|h4)>/.test(inner)) { out += inner; return; }
        out += '<' + tag + '>' + inner + '</' + tag + '>';
      });
      return out;
    }
    return walk(t.content).replace(/<(b|i|u)><\/\1>/g, '').replace(/<\/(b|i|u)><\1>/g, '');
  }
  function richDiv(html, cls) { var d = el('div', { class: 'tp-rich' + (cls ? ' ' + cls : '') }); d.innerHTML = clean(html); return d; }

  /* ---------- counts ---------- */
  /* Dec 18: SAT count for a lesson; a lesson with drillQtypes counts only SAT questions of those types (e.g. Algebra word problems) */
  function satCountFor(l, sat) {
    var ks = drillKeys(l);
    var qt = l.drillQtypes || [], sg = l.drillStrategies || [];
    if (qt.length || sg.length) { var b = bank(); return b ? b.items.filter(function (it) { return ks.indexOf(it.group + ' › ' + it.primary) >= 0 && (!qt.length || qt.indexOf(it.qtype) >= 0) && (!sg.length || sg.some(function (s) { return root.SATBank && root.SATBank.hasStrat(it, s); })); }).length : 0; }
    return ks.reduce(function (n, k) { return n + (sat[k] || 0); }, 0);
  }
  function satCounts() {
    var b = bank(), c = {};
    if (b) b.items.forEach(function (it) { var k = it.group + ' › ' + it.primary; c[k] = (c[k] || 0) + 1; });
    return c;
  }
  function actCounts() {
    var d = C.data(), c = {};
    if (d) d.items.forEach(function (i) { if (LEGACY.indexOf(i.form) >= 0 && i.main) { var k = i.sec + '|' + i.main; c[k] = (c[k] || 0) + 1; }
      if (LEGACY.indexOf(i.form) >= 0 && i.aha) { var a = 'aha|' + i.aha.group + ' › ' + i.aha.sub; c[a] = (c[a] || 0) + 1; }
      /* Dec 11: topic-scan tags (etags) count for the three new ACT-only topics, and their labels for the label note */
      if (LEGACY.indexOf(i.form) >= 0 && i.etags) { var seen = {}; i.etags.forEach(function (t) { if (NEWT.indexOf(t.topic) < 0) return;
        if (!seen[t.topic]) { seen[t.topic] = 1; c['E|' + t.topic] = (c['E|' + t.topic] || 0) + 1; }
        if (t.label) { var lk = 'lab|' + t.topic + '|' + t.label; c[lk] = (c[lk] || 0) + 1; } }); } });
    return c;
  }
  function actTopicsFor(key) { return Object.keys(XWALK).filter(function (t) { return XWALK[t].indexOf(key) >= 0; }); }
  /* Dec 15 (Brendan): topics are SAT only, ACT only, or SAT and ACT, by where their drill questions come from: the SAT bank
     (primary sub-skill) and the legacy ACT questions (actdrill.js, primary tag). Topic drills draw only from the matching test. */
  var KIND_LABEL = { sat: 'SAT only', both: 'SAT and ACT', act: 'ACT only' }, KIND_PILL = { sat: 'SAT', both: 'SAT + ACT', act: 'ACT' };
  function actPool(key) {
    if (!root.ACTItems) return 0;
    if (!root.ACTItems.ready()) { if (!V.actLoading) { V.actLoading = true; root.ACTItems.load().then(function () { if (/^topic/.test(C.state.view)) C.render(); }, function () {}); } return null; }
    var n = 0; root.ACTItems.all().forEach(function (it) { if (it.group + ' › ' + it.primary === key) n++; }); return n;
  }
  function kindOf(key, sat) {
    if (key.indexOf('ACT › ') === 0) return 'act';
    var s = (sat || satCounts())[key] || 0, a = actPool(key); if (a == null) a = actCounts()['aha|' + key] || 0;
    return s && a ? 'both' : a ? 'act' : 'sat';
  }
  function lessonKind(l) {
    if (actOnlyLesson(l)) return 'act';
    if ((l.drillQtypes && l.drillQtypes.length) || (l.drillStrategies && l.drillStrategies.length)) return 'sat';  /* Dec 18: question-type drills use SAT tags only */
    var sat = satCounts(), ks = drillKeys(l).map(function (k) { return kindOf(k, sat); });
    if (ks.indexOf('both') >= 0 || (ks.indexOf('sat') >= 0 && ks.indexOf('act') >= 0)) return 'both';
    return ks.length && ks.every(function (k) { return k === 'act'; }) ? 'act' : 'sat';
  }
  function kindPill(k) { return el('span', { class: 'tp-kind tp-kind-' + k, text: KIND_PILL[k] }); }
  /* Dec 16: foundation lessons (foundation: true) are readings that sit under many topics, e.g. full stops, partial stops, pauses and
     interrupting pairs for all punctuation questions. They have no subs of their own (so lessonFor never returns them for a topic);
     drillSubs lists the topics their drill draws from. They show in a Foundations group at the top of the list, and each topic page
     they cover links to them. */
  /* a lesson with lab: 'pos' gets a button to the Parts of Speech Lab (Reference) */
  var LABS = { pos: 'Open the Parts of Speech Lab', clauses: 'Open the Clause Lab', patterns: 'Open the Passage Patterns Lab', tricks: 'Open the Six Tricks' };
  function labButton(l) { return l.lab && LABS[l.lab] && root.AHAOpenRef ? el('button', { type: 'button', class: 'btn ghost', 'data-lab': l.lab, onclick: function () { root.AHAOpenRef(l.lab); }, text: LABS[l.lab] }) : null; }
  function drillKeys(l) { return l.foundation ? (l.drillSubs || []) : (l.subs || []); }
  function foundations(section) { return (lessons || []).filter(function (l) { return l.foundation && (!section || l.section === section); }).sort(function (a, b) { return a.title.localeCompare(b.title); }); }
  function foundationsFor(l) { var ks = l.subs || []; return l.foundation ? [] : foundations().filter(function (f) { return (f.drillSubs || []).some(function (k) { return ks.indexOf(k) >= 0; }); }); }
  function lessonFor(key) { return (lessons || []).filter(function (l) { return (l.subs || []).indexOf(key) >= 0; })[0] || null; }

  /* ---------- Topics list ---------- */
  function renderList(main) {
    var tabs = [['RW', 'Reading and Writing · ACT English'], ['Math', 'Math'], ['ACTR', 'ACT Reading'], ['ACTS', 'ACT Science']];
    main.appendChild(el('div', { class: 'row', style: 'justify-content:space-between;align-items:flex-end' }, [
      el('div', {}, [el('h1', { text: 'Lessons' }), el('p', { class: 'muted', style: 'margin:4px 0 0', text: 'AH&A sub-skills, each with a lesson page and SAT and ACT practice questions.' })]),
      el('label', { class: 'note', style: 'display:flex;flex-direction:column;gap:2px' }, ['Search', el('input', { type: 'search', value: V.q, placeholder: 'Topic or sub-skill', style: 'font:inherit;font-size:14px;padding:6px 8px;border:1px solid var(--line);border-radius:4px;width:220px',
        oninput: function (e) { V.q = e.target.value; C.render(); var s = document.querySelector('.tp-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, class: 'tp-search' })])
    ]));
    if (lessons && lessons.length && writable()) { draftsBanner(main); updatesBanner(main); }
    if (lessons && !lessons.length && writable()) {
      main.appendChild(el('div', { class: 'banner row', style: 'justify-content:space-between' }, [
        el('span', { text: 'No lesson pages yet. Bring in the 21 sample pages from the Doc "AH&A topic lessons — samples" as version 1?' }),
        el('button', { class: 'btn small', type: 'button', disabled: seedBusy, onclick: seed, text: seedBusy ? 'Bringing them in…' : 'Bring them in' })]));
    }
    main.appendChild(el('div', { role: 'tablist', 'aria-label': 'Section', class: 'tp-tabs' }, tabs.map(function (t) {
      return el('button', { role: 'tab', type: 'button', 'aria-selected': String(V.tab === t[0]), onclick: function () { V.tab = t[0]; C.render(); }, text: t[1] });
    })));
    main.appendChild(el('div', { class: 'sec-tabs tp-kinds', role: 'group', 'aria-label': 'Test', style: 'margin:10px 0 4px' }, [['all', 'All'], ['sat', 'SAT only'], ['both', 'SAT and ACT'], ['act', 'ACT only']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(V.kind === o[0]), onclick: function () { V.kind = o[0]; C.render(); }, text: o[1] });
    })));
    var sat = satCounts(), act = actCounts(), q = V.q.trim().toLowerCase();
    function kindOk(key) { return V.kind === 'all' || kindOf(key, sat) === V.kind; }
    var tbl = el('table', { class: 'tp-table' }, [el('thead', {}, [el('tr', {}, [el('th', { text: 'Topic / sub-skill' }), el('th', { text: 'Lesson' }), el('th', { class: 'num', text: 'SAT Qs' }), el('th', { text: 'ACT topics (legacy questions)' }), el('th', {})])])]);
    var body = el('tbody'); tbl.appendChild(body);
    function lessonCell(key) {
      var l = lessonFor(key);
      if (!l) return el('td', { class: 'muted', text: 'No lesson yet' });
      var s = l.version ? 'Published · v' + l.version : 'Draft';
      if (l.version && l.draft) s += ' · draft open';
      return el('td', { text: s });
    }
    function actCell(key, sec) {
      var ts = actTopicsFor(key), tagged = act['aha|' + key];
      return el('td', { class: 'muted' }, [tagged ? el('b', { style: 'color:var(--ink);font-weight:600', text: tagged + ' tagged · ' }) : null,
        ts.length ? ts.map(function (t) { var n = act[(sec || topicSec(t)) + '|' + t]; return t + (n ? ' (' + n + ')' : ''); }).join('; ') : (tagged ? 'ACT only' : '—')]);
    }
    function openBtn(key, title, group, section) {
      var l = lessonFor(key);
      return el('td', { style: 'white-space:nowrap' }, [l && l.version && writable() && (key.indexOf('ACT › ') !== 0 || actDrillable(key)) ? el('button', { class: 'btn small ghost', type: 'button', text: 'Assign', style: 'margin-right:4px', onclick: function () { assignDialog(l, []); } }) : null,
        l ? el('button', { class: 'btn small ghost', type: 'button', text: 'Open', onclick: function () { openLesson(l.id); } })
        : writable() ? el('button', { class: 'btn small ghost', type: 'button', text: 'Write lesson', onclick: function () { newLesson(key, title, group, section); } }) : null]);
    }
    function groupRow(name, n, extra) {
      var open = V.open[V.tab + name] !== false || !!q;
      body.appendChild(el('tr', { class: 'tp-group' }, [el('td', { colspan: '5' }, [
        el('button', { type: 'button', class: 'tp-toggle', 'aria-expanded': String(open), onclick: function () { V.open[V.tab + name] = !open; C.render(); } },
          [el('span', { 'aria-hidden': 'true', text: open ? '▾ ' : '▸ ' }), name]),
        el('span', { class: 'muted', style: 'font-weight:400', text: ' · ' + n + (n === 1 ? ' topic' : ' topics') + (extra ? ' · ' + extra : '') })])]));
      return open;
    }
    var shown = 0;
    var fds = foundations(V.tab).filter(function (l) { return (!q || ('foundations ' + l.title).toLowerCase().indexOf(q) >= 0) && (V.kind === 'all' || lessonKind(l) === V.kind); });
    if (fds.length && groupRow('Foundations', fds.length, 'readings that apply across many topics')) {
      fds.forEach(function (l) {
        shown++;
        var ks = l.drillSubs || [], ns = satCountFor(l, sat), na = (l.drillQtypes || l.drillStrategies) ? 0 : ks.reduce(function (n, k) { return n + (act['aha|' + k] || 0); }, 0);
        body.appendChild(el('tr', { 'data-foundation': l.id }, [el('td', { style: 'padding-left:28px' }, [el('b', { text: l.title }), ' ', kindPill(lessonKind(l)), el('div', { class: 'note', text: 'Covers ' + ks.length + ' topics: ' + ks.map(function (k) { return k.split(' › ')[1]; }).join('; ') })]),
          el('td', { text: l.version ? 'Published · v' + l.version + (l.draft ? ' · draft open' : '') : 'Draft' }), el('td', { class: 'num', text: String(ns) }),
          el('td', { class: 'muted', text: na ? na + ' tagged across these topics' : '—' }),
          el('td', { style: 'white-space:nowrap' }, [l.version && writable() ? el('button', { class: 'btn small ghost', type: 'button', text: 'Assign', style: 'margin-right:4px', onclick: function () { assignDialog(l, []); } }) : null,
            el('button', { class: 'btn small ghost', type: 'button', text: 'Open', onclick: function () { openLesson(l.id); } })])]));
      });
    }
    if (V.tab === 'RW' || V.tab === 'Math') {
      var b = bank(), tax = b && b.taxonomy ? b.taxonomy[V.tab === 'RW' ? 'RW' : 'Math'] : null;
      if (!tax) { main.appendChild(el('p', { class: 'muted', text: 'The question bank is still loading…' })); if (root.SATBank && !V.waiting) { V.waiting = true; root.SATBank.whenLoaded(function () { V.waiting = false; if (/^topic/.test(C.state.view)) C.render(); }); } return; }
      tax.forEach(function (g) {
        var subs = g.subskills.concat(EXTRA[g.group] || []).filter(function (s) { return (!q || (g.group + ' ' + s).toLowerCase().indexOf(q) >= 0) && kindOk(g.group + ' › ' + s); });
        if (!subs.length) return;
        if (!groupRow(g.group, subs.length)) return;
        subs.forEach(function (s) {
          var key = g.group + ' › ' + s; shown++;
          body.appendChild(el('tr', {}, [el('td', { style: 'padding-left:28px' }, [s, ' ', kindPill(kindOf(key, sat))]), lessonCell(key), el('td', { class: 'num', text: String(sat[key] || 0) }),
            actCell(key, V.tab === 'RW' ? null : 'M'), openBtn(key, s, g.group, V.tab)]));
        });
      });
    }
    var only = actOnly(V.tab).filter(function (t) { return (!q || t.toLowerCase().indexOf(q) >= 0) && (V.kind === 'all' || V.kind === 'act'); });
    if (only.length && groupRow(V.tab === 'RW' ? 'ACT only (English)' : V.tab === 'Math' ? 'ACT only (Math)' : V.tab === 'ACTR' ? 'ACT Reading topics' : 'ACT Science topics', only.length,
        '')) {
      only.forEach(function (t) {
        var key = 'ACT › ' + t, sec = topicSec(t); shown++;
        var shared = XWALK[t] ? XWALK[t].map(function (k) { return k.split(' › ')[1]; }).join('; ') : '';
        var par = topicParent(t), labs = (LABELS[t] || []).map(function (x) { return x + ' (' + (act['lab|' + t + '|' + x] || 0) + ')'; }).join(' · ');
        body.appendChild(el('tr', {}, [el('td', { style: 'padding-left:' + (par ? 48 : 28) + 'px' }, [par ? el('span', { class: 'muted', 'aria-hidden': 'true', text: '↳ ' }) : null, t, ' ', kindPill('act'),
          par ? el('div', { class: 'note', text: 'Part of ' + par }) : null, labs ? el('div', { class: 'note', text: 'Labels: ' + labs }) : null,
          shared ? el('div', { class: 'note', text: 'SAT match: ' + shared }) : null]), lessonCell(key), el('td', { class: 'num muted', text: '—' }),
          el('td', { class: 'muted', text: (act[sec + '|' + t] || 0) + ' legacy questions' }), openBtn(key, t, 'ACT only', 'ACT')]));
      });
    }
    main.appendChild(el('div', { style: 'overflow-x:auto' }, [tbl]));
    if (!shown) main.appendChild(el('p', { class: 'muted', text: V.kind !== 'all' && !q ? 'No ' + KIND_LABEL[V.kind] + ' topics on this tab.' : 'No topic matches that search.' }));
    main.appendChild(el('p', { class: 'note', text: 'ACT questions come from the legacy forms (B04, Z04, F11, Z14, and the English sections of H31 and Z18, added Dec 14, and F07 and E25, added Dec 15); the enhanced forms are kept for full practice tests. “Tagged” counts ACT English questions tagged to that AH&A sub-skill (Review Sheet, confirmed Dec 4); the ACT topic counts in brackets are by ACT topic. ACT Math (B04, Z04, F11, Z14) is tagged from the Review Sheet “ACT-M legacy tags” (Dec 15); ACT Reading and Science are not tagged yet. Relative pronouns, Paired constructions and Commonly confused words come from the Dec 2026 English topic scan (Review Sheet, “ACT-E topic tags”).' }));
  }
  function topicParent(t) { var d = C.data(); var s = d && d.skills.filter(function (k) { return k.skill === t; })[0]; return s && s.parent ? s.parent : ''; }
  function topicSec(t) { var d = C.data(); var s = d && d.skills.filter(function (k) { return k.skill === t; })[0]; return s ? s.sec : 'E'; }
  function actOnly(tab) {
    var d = C.data(); if (!d) return [];
    return d.skills.filter(function (k) {
      if (tab === 'RW') return k.sec === 'E' && !XWALK[k.skill];
      if (tab === 'Math') return k.sec === 'M' && !XWALK[k.skill] && k.skill !== 'Translating and solving word problems';
      if (tab === 'ACTR') return k.sec === 'R';
      return k.sec === 'S';
    }).map(function (k) { return k.skill; });
  }

  /* ---------- seed, new, open ---------- */
  function seed() {
    if (seedBusy) return; seedBusy = true; C.render();
    fetch('lessons_seed.json').then(function (r) { return r.json(); }).then(function (L) {
      return uid().then(function (u) {
        return L.reduce(function (p, l) {
          return p.then(function () {
            var t = now(), rec = { title: l.title, section: l.section, group: l.group, subs: l.subs, intro: l.intro, quick: l.quick, reading: l.reading,
              version: 1, publishedAt: t, publishedBy: u, draft: null, updatedAt: t, source: 'Doc: AH&A topic lessons — samples (Dec 2)' };
            return C.db().doc('lessons/' + l.id).set(rec).then(function () {
              return C.db().collection('lessonVersions').doc().set({ lessonId: l.id, version: 1, title: l.title, intro: l.intro, quick: l.quick, reading: l.reading, savedAt: t, savedBy: u, note: 'Imported from the samples Doc' });
            });
          });
        }, Promise.resolve());
      });
    }).then(function () { C.flash('Brought in 21 lesson pages as version 1.'); }).catch(function (e) { C.flash(C.writeErr(e)); })
      .then(function () { seedBusy = false; C.render(); });
  }
  /* New pages written outside the app (lessons_drafts.json, in batches) come in as unpublished drafts for review; pages already
     in the app are never touched. */
  var drafts = null, draftsBusy = false;
  function draftsBanner(main) {
    if (drafts === null) { drafts = []; fetch('lessons_drafts.json').then(function (r) { return r.ok === false ? [] : r.json(); }).then(function (d) { drafts = d || []; if (/^topic/.test(C.state.view)) C.render(); }).catch(function () {}); return; }
    var have = {}; (lessons || []).forEach(function (l) { have[l.id] = 1; });
    var fresh = drafts.filter(function (p) { return !have[p.id]; });
    if (!fresh.length) return;
    var batches = fresh.map(function (p) { return p.batch; }).filter(function (b, i, a) { return b && a.indexOf(b) === i; });
    main.appendChild(el('div', { class: 'banner row', style: 'justify-content:space-between' }, [
      el('span', { text: fresh.length + ' new lesson page' + (fresh.length === 1 ? ' is' : 's are') + ' ready to review' + (fresh.length > 8 ? ': ' + batches.map(function (b) { return b + ' (' + fresh.filter(function (p) { return p.batch === b; }).length + ')'; }).join(', ') : (batches.length ? ' (' + batches.join(', ') + ')' : '') + ': ' + fresh.map(function (p) { return p.title; }).join(', ')) + '. They come in as drafts; students see nothing until you publish each one.' }),
      el('button', { class: 'btn small', type: 'button', disabled: draftsBusy, onclick: function () { bringDrafts(fresh); }, text: draftsBusy ? 'Bringing them in…' : 'Bring in as drafts' })]));
  }
  function bringDrafts(list) {
    draftsBusy = true; C.render();
    uid().then(function (u) {
      return list.reduce(function (p, d) {
        return p.then(function () {
          var t = now();
          var rec = { title: d.title, section: d.section, group: d.group, subs: d.subs || [], intro: '', quick: '', reading: '', version: 0,
            draft: { title: d.title, intro: d.intro, quick: d.quick, reading: d.reading, savedAt: t, savedBy: u }, updatedAt: t, source: d.source || 'Claude draft' };
          if (d.foundation) { rec.foundation = true; rec.drillSubs = d.drillSubs || []; }
          if (d.lab) rec.lab = d.lab;
          if (d.drillQtypes) rec.drillQtypes = d.drillQtypes;
          if (d.drillStrategies) rec.drillStrategies = d.drillStrategies;
          return C.db().doc('lessons/' + d.id).set(rec);
        });
      }, Promise.resolve());
    }).then(function () { C.flash('Brought in ' + list.length + ' draft pages. Open each, review, and publish when ready.'); }).catch(function (e) { C.flash(C.writeErr(e)); })
      .then(function () { draftsBusy = false; C.render(); });
  }
  /* Suggested changes to pages already in the app (lessons_updates.json, Dec 16): each comes in as a draft on that page, for review
     and publishing as usual. A page that already has an unpublished draft is left alone, and each update is brought in only once
     (the page keeps its key in appliedUpdates). */
  var updates = null, updatesBusy = false;
  function updatesBanner(main) {
    if (updates === null) { updates = []; fetch('lessons_updates.json').then(function (r) { return r.ok === false ? [] : r.json(); }).then(function (d) { updates = d || []; if (/^topic/.test(C.state.view)) C.render(); }).catch(function () {}); return; }
    var byId = {}; (lessons || []).forEach(function (l) { byId[l.id] = l; });
    var pending = updates.filter(function (u) { var l = byId[u.id]; return l && (l.appliedUpdates || []).indexOf(u.key) < 0; });
    if (!pending.length) return;
    /* Dec 17: a page with an unpublished draft open (e.g. a Claude draft brought in but not yet published) used to be skipped
       silently, so the button seemed to do nothing. Now the banner names those pages and offers to replace their open draft. */
    var open = pending.filter(function (u) { return byId[u.id].draft; });
    var label = function (u) { return byId[u.id].title || u.title; };
    main.appendChild(el('div', { class: 'banner stack', 'data-updates': '1', style: 'gap:8px' }, [
      el('div', { class: 'row', style: 'justify-content:space-between;gap:10px;flex-wrap:wrap' }, [
        el('span', { text: pending.length + ' suggested update' + (pending.length === 1 ? '' : 's') + ' to existing lesson pages: ' + pending.map(label).join(', ') + '.' }),
        el('button', { class: 'btn small', type: 'button', disabled: updatesBusy, 'data-updates-go': '1', onclick: function () { if (open.length && !updatesReplace) { updatesAsk = true; C.render(); return; } bringUpdates(pending, byId, updatesReplace); },
          text: updatesBusy ? 'Bringing them in…' : 'Bring in as drafts' })]),
      open.length ? el('div', { class: 'note', style: 'margin:0' }, [(open.length === 1 ? label(open[0]) + ' already has' : open.map(label).join(', ') + ' already have') +
        ' an unpublished draft open. Bringing in the update replaces that draft with the new version (the published page stays as it is). ',
        updatesAsk ? el('span', {}, [el('button', { class: 'btn small', type: 'button', 'data-updates-replace': '1', style: 'margin-left:6px', onclick: function () { updatesReplace = true; updatesAsk = false; bringUpdates(pending, byId, true); }, text: 'Replace the open draft' + (open.length === 1 ? '' : 's') }),
          el('button', { class: 'btn small ghost', type: 'button', style: 'margin-left:6px', onclick: function () { updatesAsk = false; C.render(); }, text: 'Cancel' })]) : null]) : null]));
  }
  var updatesAsk = false, updatesReplace = false;
  function bringUpdates(list, byId, replace) {
    updatesBusy = true; C.render();
    var guard = setTimeout(function () { if (updatesBusy) { updatesBusy = false; C.flash('Bringing in the update is taking too long. Check your connection and try again.'); C.render(); } }, 20000);
    var skipped = [];
    uid().then(function (u) {
      return list.reduce(function (p, d) {
        return p.then(function () {
          var l = byId[d.id], t = now();
          if (l.draft && !replace) { skipped.push(l.title); return; }
          return C.db().doc('lessons/' + l.id).set(Object.assign({}, strip(l), { draft: { title: d.title, intro: d.intro, quick: d.quick, reading: d.reading, savedAt: t, savedBy: u, note: d.note || '' },
            appliedUpdates: (l.appliedUpdates || []).concat([d.key]), updatedAt: t }));
        });
      }, Promise.resolve());
    }).then(function () { C.flash('Brought in ' + (list.length - skipped.length) + ' update' + (list.length - skipped.length === 1 ? '' : 's') + ' as drafts. Open each page, review, and publish when ready.' + (skipped.length ? ' Skipped (already has a draft): ' + skipped.join(', ') + '.' : '')); }, function (e) { C.flash(C.writeErr(e)); })
      .then(function () { clearTimeout(guard); updatesBusy = false; updatesReplace = false; C.render(); });
  }
  function newLesson(key, title, group, section) {
    var id = slug(title), t = now();
    if ((lessons || []).some(function (l) { return l.id === id; })) id += '-' + Date.now().toString(36);
    uid().then(function (u) {
      return C.db().doc('lessons/' + id).set({ title: title, section: section, group: group, subs: [key], intro: '', quick: '', reading: '', version: 0, draft: { title: title, intro: '', quick: '<p><b>Rule.</b> </p>', reading: '<p><b>What it tests.</b> </p>', savedAt: t, savedBy: u }, updatedAt: t });
    }).then(function () { V.lessonId = id; V.editing = null; V.showVersion = null; V.editAfterLoad = id; C.go('topicLesson'); }).catch(function (e) { C.flash(C.writeErr(e)); });
  }
  function openLesson(id) { V.lessonId = id; V.editing = null; V.showVersion = null; C.go('topicLesson'); }

  /* ---------- lesson page ---------- */
  function startEdit() {
    var l = cur(); if (!l) return;
    var src = l.draft || l;
    V.editing = { title: src.title || l.title, intro: src.intro || '', quick: src.quick || '', reading: src.reading || '', dirty: false };
    C.render();
  }
  function cur() { return (lessons || []).filter(function (l) { return l.id === V.lessonId; })[0] || null; }
  function readEditors() {
    var e = V.editing; if (!e) return;
    var t = document.querySelector('#tpTitle'); if (t) e.title = t.value.trim() || e.title;
    ['intro', 'quick', 'reading'].forEach(function (k) { var d = document.querySelector('#tpEd-' + k); if (d) e[k] = clean(d.innerHTML); });
  }
  function saveDraft(quiet) {
    readEditors(); var e = V.editing, l = cur(); if (!e || !l) return Promise.resolve();
    return uid().then(function (u) {
      return C.db().doc('lessons/' + l.id).set(Object.assign({}, strip(l), { draft: { title: e.title, intro: e.intro, quick: e.quick, reading: e.reading, savedAt: now(), savedBy: u }, updatedAt: now() }));
    }).then(function () { e.dirty = false; if (!quiet) C.flash('Draft saved. Students still see the published version.'); }).catch(function (x) { C.flash(C.writeErr(x)); throw x; });
  }
  function publish(rec, note) {
    var l = cur(); if (!l) return;
    var v = (l.version || 0) + 1, t = now();
    uid().then(function (u) {
      var pub = { title: rec.title, intro: clean(rec.intro), quick: clean(rec.quick), reading: clean(rec.reading) };
      return C.db().doc('lessons/' + l.id).set(Object.assign({}, strip(l), pub, { version: v, publishedAt: t, publishedBy: u, draft: null, updatedAt: t }))
        .then(function () { return C.db().collection('lessonVersions').doc().set(Object.assign({ lessonId: l.id, version: v, savedAt: t, savedBy: u, note: note || '' }, pub)); });
    }).then(function () { V.editing = null; V.showVersion = null; C.flash('Published version ' + v + '.'); C.render(); }).catch(function (x) { C.flash(C.writeErr(x)); });
  }
  function strip(o) { var r = Object.assign({}, o); delete r.id; return r; }

  function toolbar() {
    function cmd(c, v) { return function (ev) { ev.preventDefault(); document.execCommand(c, false, v || null); if (V.editing) V.editing.dirty = true; }; }
    function b(label, c, v, style, aria) { return el('button', { type: 'button', class: 'btn small ghost', style: style || '', 'aria-label': aria || label, onmousedown: cmd(c, v), text: label }); }
    return el('div', { role: 'toolbar', 'aria-label': 'Formatting', class: 'tp-toolbar' }, [
      b('B', 'bold', null, 'font-weight:700', 'Bold'), b('I', 'italic', null, 'font-style:italic', 'Italic'), b('U', 'underline', null, 'text-decoration:underline', 'Underline'),
      b('x²', 'superscript', null, '', 'Superscript'), b('x₂', 'subscript', null, '', 'Subscript'), b('Heading', 'formatBlock', 'h4'), b('Paragraph', 'formatBlock', 'p'),
      b('• List', 'insertUnorderedList'), b('1. List', 'insertOrderedList'), b('Clear format', 'removeFormat')]);
  }
  function editor(key, label, help) {
    var d = el('div', { id: 'tpEd-' + key, class: 'tp-rich tp-edit', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label,
      oninput: function () { V.editing.dirty = true; } });
    d.innerHTML = clean(V.editing[key]);
    return el('section', { class: 'stack', style: 'gap:6px' }, [el('h2', { text: label }), help ? el('p', { class: 'note', style: 'margin:0', text: help }) : null, d]);
  }

  function renderLesson(main) {
    var l = cur();
    if (!l) { main.appendChild(el('p', { class: 'muted', text: lessons ? 'That lesson page was not found.' : 'Loading…' })); main.appendChild(el('button', { class: 'btn ghost', type: 'button', text: 'Back to Topics', onclick: function () { C.go('topics'); } })); return; }
    if (V.editAfterLoad === l.id) { V.editAfterLoad = null; var s0 = l.draft || l; V.editing = { title: s0.title || l.title, intro: s0.intro || '', quick: s0.quick || '', reading: s0.reading || '', dirty: false }; }
    var vs = versions.filter(function (v) { return v.lessonId === l.id; }).sort(function (a, b) { return b.version - a.version || (b.savedAt > a.savedAt ? 1 : -1); });
    var e = V.editing, shownV = V.showVersion ? vs.filter(function (v) { return v.id === V.showVersion; })[0] : null;
    var stu = !!(root.AHA && root.AHA.isStudent());   /* website: students see the published page only, no editing */
    if (stu) { e = null; shownV = null; }
    var src = e ? null : shownV || (l.version || stu ? l : Object.assign({}, l, l.draft || {}));
    main.appendChild(el('div', { class: 'note' }, [el('button', { type: 'button', class: 'tp-link', text: 'Lessons', onclick: function () { var go2 = function () { V.editing = null; C.go('topics'); }; if (e && e.dirty) C.confirmBox('Leave this page?', 'Your changes since the last save will be saved as a draft.', 'Leave', 'Stay').then(function (y) { if (y) { readEditors(); saveDraft(true).then(go2, function () {}); } }); else go2(); } }), ' › ' + (l.group || '') ]));
    var actions = [];
    if (e) {
      actions.push(el('button', { class: 'btn ghost', type: 'button', text: 'Save draft', onclick: function () { saveDraft(); } }));
      actions.push(el('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: function () { var stop = function () { V.editing = null; C.render(); }; if (e.dirty) C.confirmBox('Discard changes?', 'Changes since your last save will be lost.', 'Discard', 'Keep editing').then(function (y) { if (y) stop(); }); else stop(); } }));
      actions.push(el('button', { class: 'btn', type: 'button', text: 'Publish v' + ((l.version || 0) + 1), onclick: function () { readEditors(); publish(V.editing); } }));
    } else if (shownV) {
      actions.push(el('button', { class: 'btn ghost', type: 'button', text: 'Back to current version', onclick: function () { V.showVersion = null; C.render(); } }));
      if (writable() && shownV.version !== l.version) actions.push(el('button', { class: 'btn', type: 'button', text: 'Restore v' + shownV.version, onclick: function () { publish(shownV, 'Restored from v' + shownV.version); } }));
    } else if (writable() && !stu) {
      if (l.version) actions.push(el('button', { class: 'btn ghost', type: 'button', text: 'Assign…', onclick: function () { assignDialog(l, []); } }));
      actions.push(el('button', { class: 'btn', type: 'button', text: l.draft ? 'Continue editing draft' : 'Edit', onclick: startEdit }));
    }
    var status = e ? 'Editing · draft of v' + ((l.version || 0) + 1) + (l.draft && l.draft.savedAt ? ' · last saved ' + new Date(l.draft.savedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '')
      : shownV ? 'Viewing v' + shownV.version + ' from ' + fmt(shownV.savedAt) + (shownV.version === l.version ? ' (current)' : '')
      : l.version ? 'Published v' + l.version + ' · ' + fmt(l.publishedAt) + (l.draft ? ' · a draft is open' : '') : 'Not published yet';
    main.appendChild(el('div', { class: 'row', style: 'justify-content:space-between' }, [
      e ? el('label', { class: 'tp-titlefield' }, [el('span', { class: 'note', text: 'Title' }), el('input', { id: 'tpTitle', value: e.title, oninput: function () { e.dirty = true; } })]) : el('h1', { text: (src && src.title) || l.title }),
      el('div', { class: 'row' }, [el('span', { class: 'note', text: status })].concat(actions))]));
    var lb = labButton(l); if (lb) main.appendChild(el('div', {}, [lb]));
    var fl = foundationsFor(l);
    if (fl.length) main.appendChild(el('p', { class: 'note', style: 'margin:0' }, ['Start with the foundation reading: '].concat(fl.map(function (f, i) {
      return el('span', {}, [i ? ' · ' : '', el('button', { type: 'button', class: 'tp-link', 'data-foundation-link': f.id, text: f.title, onclick: function () { openLesson(f.id); } })]); }))));
    var subsNote = drillKeys(l).map(function (k) { return k.split(' › ')[1]; }).join('; ');

    var left = el('div', { class: 'stack tp-main' });
    if (e) {
      left.appendChild(toolbar());
      left.appendChild(editor('intro', 'Note at the top', 'Optional. Which sub-skills and test topics this page covers.'));
      left.appendChild(editor('quick', 'Quick reference', 'Shown when a student taps Rule in a drill and in the pop-up after a miss. Under a minute to read: rule, ✓/✗ examples, what to auto-eliminate.'));
      left.appendChild(editor('reading', 'Homework reading', 'About five minutes: what it tests, the rule, how we do it, worked examples, traps, practice.'));
    } else {
      if (src.intro) left.appendChild(richDiv(src.intro, 'tp-intro'));
      left.appendChild(el('section', { class: 'card stack', style: 'gap:8px' }, [el('h2', { text: 'Quick reference' }), src.quick ? richDiv(src.quick) : el('p', { class: 'muted', text: 'Not written yet.' })]));
      left.appendChild(el('section', { class: 'stack', style: 'gap:8px' }, [el('h2', { text: 'Homework reading' }), src.reading ? richDiv(src.reading) : el('p', { class: 'muted', text: 'Not written yet.' })]));
    }
    if (!bank() && root.SATBank && !V.waiting) { V.waiting = true; root.SATBank.whenLoaded(function () { V.waiting = false; if (/^topic/.test(C.state.view)) C.render(); }); }
    var sat = satCounts(), act = actCounts();
    var side = el('aside', { class: 'stack tp-side' }, [
      el('div', { class: 'card stack instr-only', style: 'gap:8px' }, [el('h2', { text: 'Versions' }),
        vs.length ? el('ul', { class: 'tp-vlist' }, vs.map(function (v) {
          return el('li', {}, [el('span', {}, ['v' + v.version + ' · ' + fmt(v.savedAt) + (v.note ? ' · ' + v.note : '')]),
            el('button', { type: 'button', class: 'tp-link', text: V.showVersion === v.id ? 'Showing' : 'View', disabled: !!e, onclick: function () { V.showVersion = v.id; C.render(); } })]);
        })) : el('p', { class: 'muted', style: 'margin:0', text: 'No published versions yet.' }),
        el('p', { class: 'note', style: 'margin:0', text: 'Students see the published version. Restoring an old version publishes it as a new one; nothing is deleted.' })]),
      el('div', { class: 'card stack', style: 'gap:6px' }, [el('h2', { text: 'Covers' }), el('div', { text: subsNote || '—' }),
        el('div', { class: 'note', text: 'SAT question bank: ' + satCountFor(l, sat) + (l.drillQtypes ? ' (' + l.drillQtypes.join(', ') + ')' : '') + (l.drillStrategies ? ' (tricks: ' + l.drillStrategies.join(', ') + ')' : '') }),
        el('div', { class: 'note', text: 'ACT legacy English tagged here: ' + drillKeys(l).reduce(function (n, k) { return n + (act['aha|' + k] || 0); }, 0) }),
        el('div', { class: 'note', text: 'ACT topics: ' + (drillKeys(l).reduce(function (a, k) { return a.concat(k.indexOf('ACT › ') === 0 ? [k.slice(6)] : actTopicsFor(k)); }, []).filter(function (t, i, a) { return a.indexOf(t) === i; }).map(function (t) { return t + ' (' + (act[topicSec(t) + '|' + t] || 0) + ')'; }).join('; ') || '—') })])
    ]);
    main.appendChild(el('div', { class: 'tp-cols' }, [left, side]));
  }


  /* ---------- topic assignments (Dec 5): a lesson reading + a drill under one due date ----------
     assignments/{id} gains kind 'topic', lessonId, lessonTitle, lessonVersion (published when assigned), subs, readAt, readVersion;
     the drill fields (items, timing, feedback, responses, status …) are the ordinary drill-assignment fields, so drills.js plays,
     scores and reviews it. The reading is listed first; the drill is not locked behind it. */
  function topicAsgs(sid) { return (C.assignments() || []).filter(function (a) { return a.kind === 'topic' && (!sid || a.studentId === sid); })
    .sort(function (a, b) { return (a.due || '9').localeCompare(b.due || '9') || (b.createdAt || '').localeCompare(a.createdAt || ''); }); }
  function lessonById(id) { return (lessons || []).filter(function (l) { return l.id === id; })[0] || null; }
  /* Dec 15: an ACT-only lesson about an ACT Math topic drills on the Math side */
  function secFor(l) { if (l.section === 'Math') return 'Math'; if (l.section === 'ACT' && (l.subs || []).some(function (k) { return /^ACT › /.test(k) && topicSec(k.slice(6)) === 'M'; })) return 'Math'; return 'RW'; }
  /* Dec 7: ACT-only English topics drill from the ACT questions labeled with that topic (actdrill.js, group 'ACT') */
  function actOnlyLesson(l) { return (l.subs || []).length > 0 && l.subs.every(function (k) { return k.indexOf('ACT › ') === 0; }); }
  function actDrillable(key) { var t = key.slice(6); return !!(root.ACTItems && root.ACTItems.all().some(function (it) { return it.group === 'ACT' && (it.primary === t || topicParent(it.primary) === t); })); }
  function subNames(l) { return drillKeys(l).map(function (k) { return k.split(' › ')[1]; }); }

  function assignDialog(l, preStudents) {
    var D = root.Drills;
    if (D && !D.ready()) { C.flash('Loading questions…'); D.load(function () { assignDialog(l, preStudents); }); return; }
    var old = document.getElementById('tpAssign'); if (old) old.remove();
    var actOnly = actOnlyLesson(l), kind = lessonKind(l);
    /* Dec 15: SAT-only topics draw from the SAT bank, ACT-only from ACT; for SAT and ACT topics you pick the test each time (no default) */
    var st = { students: (preStudents || []).slice(), due: '', count: 10, src: kind === 'both' ? '' : kind, useSAT: kind === 'sat', useACT: kind === 'act', timing: 'untimed', minutes: 15, feedback: 'each', skipSeen: true,
      qtypes: (l.drillQtypes || []).slice(), strats: (l.drillStrategies || []).slice() };
    var QT = l.drillQtypes || [], SG = l.drillStrategies || [];
    var dlg = el('dialog', { id: 'tpAssign', class: 'tp-dialog', 'aria-labelledby': 'tpAssignT' });
    function avail() { return D && st.src && (!QT.length || st.qtypes.length) && (!SG.length || st.strats.length) ? D.availableFor({ section: secFor(l), subs: subNames(l), useSAT: st.useSAT, useACT: st.useACT, qtypes: st.qtypes, strats: st.strats }) : 0; }
    function draw() {
      dlg.textContent = '';
      var studs = C.students() || [];
      var n = avail();
      dlg.appendChild(el('div', { class: 'stack', style: 'gap:14px' }, [
        el('div', {}, [el('h2', { id: 'tpAssignT', text: 'Assign: ' + l.title }), el('p', { class: 'note', style: 'margin:2px 0 0', text: (l.group || '') + ' · ' + KIND_LABEL[kind] + ' · one due date for the reading and the drill' })]),
        el('fieldset', { class: 'tp-fs' }, [el('legend', { text: 'Students' })].concat(studs.length ? studs.map(function (s) {
          return el('label', { class: 'tp-chk' }, [el('input', { type: 'checkbox', checked: st.students.indexOf(s.id) >= 0, onchange: function (e) { var i = st.students.indexOf(s.id); if (e.target.checked && i < 0) st.students.push(s.id); if (!e.target.checked && i >= 0) st.students.splice(i, 1); draw(); } }), s.name || 'Unnamed']);
        }) : [el('p', { class: 'muted', text: 'No students yet.' })])),
        el('label', { class: 'tp-lab' }, ['Due', el('input', { type: 'date', value: st.due, onchange: function (e) { st.due = e.target.value; } })]),
        el('div', { class: 'card stack', style: 'gap:8px;padding:12px 14px' }, [
          el('div', {}, [el('b', { text: '1 · Reading' }), el('span', { class: 'note', text: l.version ? ' · lesson page, published v' + l.version : ' · this page is not published yet; publish it first' })]),
        ]),
        el('div', { class: 'card stack', style: 'gap:10px;padding:12px 14px' }, [
          el('div', {}, [el('b', { text: '2 · Drill' }), el('span', { class: 'note', text: ' · listed second; students can open it before the reading' })]),
          el('div', { class: 'row', style: 'align-items:flex-end' }, [
            el('label', { class: 'tp-lab' }, ['Questions', el('input', { type: 'number', min: '1', max: '50', value: st.count, style: 'width:80px', onchange: function (e) { st.count = parseInt(e.target.value, 10) || 1; } })]),
            kind === 'act' ? el('p', { class: 'note', style: 'flex:1;margin:0', text: 'ACT only topic: draws from ACT ' + (secFor(l) === 'Math' ? 'Math' : 'English') + ' (legacy forms) only.' }) :
            kind === 'sat' ? el('p', { class: 'note', style: 'flex:1;margin:0', text: 'SAT only topic: draws from the SAT question bank only.' }) :
            el('fieldset', { class: 'tp-fs', style: 'flex:1' }, [el('legend', { text: 'SAT and ACT topic: draw from' }), el('div', { class: 'row' }, [['sat', 'SAT'], ['act', 'ACT'], ['both', 'Both']].map(function (o) {
              return el('label', { class: 'tp-chk' }, [el('input', { type: 'radio', name: 'tp-src', value: o[0], checked: st.src === o[0], onchange: function () { st.src = o[0]; st.useSAT = o[0] !== 'act'; st.useACT = o[0] !== 'sat'; draw(); } }), o[1]]);
            }))])]),
          QT.length ? el('fieldset', { class: 'tp-fs' }, [el('legend', { text: 'Question types (from the SAT bank’s tags)' }), el('div', { class: 'row' }, QT.map(function (q) {
            return el('label', { class: 'tp-chk' }, [el('input', { type: 'checkbox', 'data-qtype': q, checked: st.qtypes.indexOf(q) >= 0, onchange: function (e) { var i = st.qtypes.indexOf(q); if (e.target.checked && i < 0) st.qtypes.push(q); if (!e.target.checked && i >= 0) st.qtypes.splice(i, 1); draw(); } }), q.replace(/^Word problem: /, '')]);
          }))]) : null,
          SG.length ? el('fieldset', { class: 'tp-fs' }, [el('legend', { text: 'Tricks (from the SAT bank’s strategy tags)' }), el('div', { class: 'row' }, SG.map(function (q) {
            return el('label', { class: 'tp-chk' }, [el('input', { type: 'checkbox', 'data-strat': q, checked: st.strats.indexOf(q) >= 0, onchange: function (e) { var i = st.strats.indexOf(q); if (e.target.checked && i < 0) st.strats.push(q); if (!e.target.checked && i >= 0) st.strats.splice(i, 1); draw(); } }), q]);
          }))]) : null,
          el('p', { class: 'note', style: 'margin:0', text: SG.length && !st.strats.length ? 'Choose at least one trick.' : QT.length && !st.qtypes.length ? 'Choose at least one question type.' : st.src ? n + ' questions match ' + (SG.length ? st.strats.join(', ') + ' in ' : '') + (QT.length ? st.qtypes.join(', ') + ' in ' : '') + subNames(l).join(' and ') + '.' : 'Choose SAT, ACT or Both for this drill.' }),
          el('div', { class: 'row' }, [
            el('label', { class: 'tp-lab' }, ['Timing', el('select', { onchange: function (e) { st.timing = e.target.value; draw(); } }, [['untimed', 'Untimed (time is still recorded)'], ['custom', 'Custom total time']].map(function (o) { return el('option', { value: o[0], selected: st.timing === o[0], text: o[1] }); }))]),
            st.timing === 'custom' ? el('label', { class: 'tp-lab' }, ['Minutes', el('input', { type: 'number', min: '1', max: '120', value: st.minutes, style: 'width:80px', onchange: function (e) { st.minutes = parseInt(e.target.value, 10) || 1; } })]) : null,
            el('label', { class: 'tp-lab' }, ['Feedback', el('select', { onchange: function (e) { st.feedback = e.target.value; } }, [['each', 'After each question'], ['end', 'At the end'], ['review', 'Only after I review']].map(function (o) { return el('option', { value: o[0], selected: st.feedback === o[0], text: o[1] }); }))])]),
          el('label', { class: 'tp-chk' }, [el('input', { type: 'checkbox', checked: st.skipSeen, onchange: function (e) { st.skipSeen = e.target.checked; } }), 'Skip questions each student has already answered'])]),
        el('p', { class: 'note', style: 'margin:0', text: 'ACT English questions show the underlined sentence with one sentence before and after; Transitions and whole-passage questions show the full passage. In untimed drills with feedback after each question, the miss pop-up opens once by itself.' }),
        el('div', { class: 'row', style: 'justify-content:flex-end' }, [
          el('button', { type: 'button', class: 'btn ghost', onclick: function () { dlg.close(); dlg.remove(); }, text: 'Cancel' }),
          el('button', { type: 'button', class: 'btn', disabled: !st.students.length || !l.version || !n || !writable(), onclick: go,
            text: st.students.length > 1 ? 'Assign to ' + st.students.length + ' students' : 'Assign' })])
      ]));
    }
    function go() {
      var now = now_(), made = 0, short = [];
      Promise.all(st.students.map(function (sid) {
        var items = D.pickFor({ section: secFor(l), subs: subNames(l), count: st.count, useSAT: st.useSAT, useACT: st.useACT, forStudent: st.skipSeen ? sid : '', qtypes: st.qtypes, strats: st.strats });
        if (items.length < st.count) short.push(items.length);
        var rec = { kind: 'topic', lessonId: l.id, lessonTitle: l.title, lessonVersion: l.version || 0, subs: drillKeys(l).slice(), readAt: null, readVersion: null,
          setId: null, setName: l.title, section: secFor(l), items: items, timing: st.timing, customMinutes: st.timing === 'custom' ? st.minutes : null, feedback: st.feedback,
          studentId: sid, assignedOn: C.today(), due: st.due || null, status: 'assigned', responses: {}, pos: 0, startedAt: null, finishedAt: null, right: null, elapsed: 0,
          released: false, createdAt: now, updatedAt: now };
        return C.db().collection('assignments').doc().set(rec).then(function () { made++; });
      })).then(function () { dlg.close(); dlg.remove(); C.flash('Assigned “' + l.title + '” to ' + made + (made === 1 ? ' student' : ' students') + (short.length ? '. Fewer questions matched for some (' + short.join(', ') + ').' : '.')); C.render(); })
        .catch(function (e) { C.flash(C.writeErr(e)); });
    }
    draw(); document.body.appendChild(dlg); dlg.showModal();
  }
  function now_() { return new Date().toISOString(); }

  /* student page: topic assignments, reading first, then the drill */
  function studentSection(sid) {
    css(); subscribe();
    var wrap = el('div', { class: 'stack', style: 'gap:10px' });
    var list = topicAsgs(sid);
    wrap.appendChild(el('div', { class: 'spread', style: 'align-items:baseline' }, [el('h2', { text: 'Lessons' }),
      el('button', { class: 'btn ghost instr-only', type: 'button', disabled: !writable() || !(lessons || []).some(function (l) { return l.version; }), onclick: function () { pickTopic(sid); }, text: 'Assign a lesson…' })]));
    if (!list.length) { wrap.appendChild(el('p', { class: 'muted', text: 'No lessons assigned yet.' })); return wrap; }
    list.forEach(function (a) { wrap.appendChild(topicCard(a)); });
    return wrap;
  }
  function topicCard(a) {
    var D = root.Drills, n = a.items.length, done = a.status === 'done', answered = D ? D.answeredCount(a) : 0;
    var late = a.due && !done && a.due < C.today();
    return el('div', { class: 'card tp-asg' }, [
      el('div', { style: 'flex:1 1 220px' }, [el('b', { text: a.lessonTitle }), el('div', { class: 'note', text: (a.due ? 'Due ' + C.fmtDate(a.due) + (late ? ' · past due' : '') : 'No due date') + ' · assigned ' + C.fmtDate(a.assignedOn) })]),
      el('div', { style: 'flex:1 1 180px' }, [el('div', { class: 'note', text: '1 · Reading' }), el('div', {}, [a.readAt ? el('b', { text: 'Done · ' + fmt(a.readAt) }) : el('span', { class: 'muted', text: 'Not started' })]),
        el('button', { type: 'button', class: 'btn small' + (a.readAt ? ' ghost' : ''), style: 'margin-top:4px', onclick: function () { openReading(a.id); }, text: a.readAt ? 'Read again' : 'Start reading' })]),
      el('div', { style: 'flex:1 1 180px' }, [el('div', { class: 'note', text: '2 · Drill' }),
        el('div', {}, [done ? el('b', { text: (D ? D.scoreOf(a) : '?') + ' of ' + n + ' right' }) : a.status === 'in_progress' ? el('span', { text: answered + ' of ' + n + ' answered' }) : el('span', { class: 'muted', text: 'Not started · ' + n + ' questions' })]),
        el('button', { type: 'button', class: 'btn small' + (done ? ' ghost' : a.readAt ? '' : ' ghost'), style: 'margin-top:4px', disabled: !writable() && !done ? true : null,
          onclick: function () { if (!D) return; if (done) D.results(a.id); else D.play(a.id); }, text: done ? 'Results' : a.status === 'in_progress' ? 'Resume drill' : 'Start drill' })])
    ]);
  }
  function pickTopic(sid) {
    var pub = (lessons || []).filter(function (l) { return l.version; }).sort(function (a, b) { return (a.group + a.title).localeCompare(b.group + b.title); });
    var old = document.getElementById('tpPick'); if (old) old.remove();
    var sel = el('select', { 'aria-label': 'Topic' }, pub.map(function (l) { return el('option', { value: l.id, text: (l.group ? l.group + ' › ' : '') + l.title }); }));
    var dlg = el('dialog', { id: 'tpPick', class: 'tp-dialog' }, [el('div', { class: 'stack', style: 'gap:12px' }, [el('h2', { text: 'Assign a topic' }), el('label', { class: 'tp-lab' }, ['Lesson page', sel]),
      el('div', { class: 'row', style: 'justify-content:flex-end' }, [el('button', { type: 'button', class: 'btn ghost', onclick: function () { dlg.close(); dlg.remove(); }, text: 'Cancel' }),
        el('button', { type: 'button', class: 'btn', onclick: function () { var l = lessonById(sel.value); dlg.close(); dlg.remove(); if (l) assignDialog(l, [sid]); }, text: 'Next' })])])]);
    document.body.appendChild(dlg); dlg.showModal();
  }

  /* the student's reading: the lesson page as it was published, with no editing controls */
  function openReading(aid) { V.readAsg = aid; C.go('topicRead'); }
  function renderReading(main) {
    var a = (C.assignments() || []).filter(function (x) { return x.id === V.readAsg; })[0];
    if (!a) { main.appendChild(el('p', { class: 'muted', text: 'That assignment was not found.' })); return; }
    var l = lessonById(a.lessonId);
    if (!l) { main.appendChild(el('p', { class: 'muted', text: lessons ? 'This lesson page is no longer available.' : 'Loading…' })); return; }
    var stu = (C.students() || []).filter(function (s) { return s.id === a.studentId; })[0];
    var back = function () { C.go('student', a.studentId); };
    main.appendChild(el('div', { class: 'note' }, [el('button', { type: 'button', class: 'tp-link', onclick: back, text: (stu && stu.name) || 'Student' }), ' › Topics › ' + a.lessonTitle]));
    main.appendChild(el('div', { class: 'tp-reader stack' }, [
      el('div', {}, [el('div', { class: 'note', text: 'Reading · ' + (a.due ? 'due ' + C.fmtDate(a.due) : 'no due date') + ' · then the drill (' + a.items.length + ' questions)' }), el('h1', { style: 'margin-top:4px', text: l.title })]),
      l.intro ? richDiv(l.intro, 'tp-intro') : null,
      labButton(l) ? el('div', {}, [labButton(l)]) : null,
      el('section', { class: 'card stack', style: 'gap:8px' }, [el('h2', { text: 'Quick reference' }), l.quick ? richDiv(l.quick) : el('p', { class: 'muted', text: 'Not written yet.' })]),
      el('section', { class: 'stack', style: 'gap:8px' }, [el('h2', { text: 'Homework reading' }), l.reading ? richDiv(l.reading) : el('p', { class: 'muted', text: 'Not written yet.' })]),
      el('div', { class: 'card row', style: 'justify-content:space-between' }, [
        el('span', {}, a.readAt ? ['Marked as read ' + fmt(a.readAt) + '.'] : ['When you’ve finished the reading, mark it done and start the drill.']),
        el('div', { class: 'row' }, [
          a.readAt ? null : el('button', { type: 'button', class: 'btn ghost', disabled: !writable() ? true : null, onclick: function () { markRead(a, l).then(back); }, text: 'Done reading' }),
          el('button', { type: 'button', class: 'btn', disabled: (!writable() || a.status === 'done') ? true : null, onclick: function () { (a.readAt ? Promise.resolve() : markRead(a, l)).then(function () { if (root.Drills) root.Drills.play(a.id); }); },
            text: a.status === 'in_progress' ? (a.readAt ? 'Resume the drill' : 'Done reading · resume the drill') : a.status === 'done' ? 'Drill finished' : (a.readAt ? 'Start the drill' : 'Done reading · start the drill') })])])
    ]));
  }
  function markRead(a, l) {
    a.readAt = now_(); a.readVersion = l.version || 0;   // also on the shared object, so a drill started right away keeps it
    var rec = Object.assign({}, a); delete rec.id; rec.updatedAt = now_();
    return C.db().doc('assignments/' + a.id).set(rec).catch(function (e) { C.flash(C.writeErr(e)); throw e; });
  }

  function css() {
    if (document.getElementById('tpStyle')) return;
    var s = document.createElement('style'); s.id = 'tpStyle';
    s.textContent = '.tp-tabs{display:flex;flex-wrap:wrap;border-bottom:1px solid var(--line)}.tp-tabs button{font:inherit;background:none;border:0;border-bottom:2px solid transparent;padding:9px 14px;color:var(--muted);cursor:pointer}' +
      '.tp-kind{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.03em;padding:1px 6px;border:1px solid var(--line);border-radius:10px;color:var(--muted);vertical-align:1px;white-space:nowrap}.tp-kind-both{border-color:var(--ink);color:var(--ink)}' +
      '.tp-tabs button[aria-selected="true"]{border-bottom-color:var(--strong);color:var(--ink);font-weight:600}.tp-group td{background:var(--fill);font-weight:600}' +
      '.tp-toggle,.tp-link{font:inherit;background:none;border:0;padding:0;cursor:pointer;color:inherit}.tp-link{text-decoration:underline}.tp-toggle{font-weight:600}' +
      '.tp-cols{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start}.tp-main{flex:999 1 520px;min-width:0}.tp-side{flex:1 1 260px;max-width:340px}' +
      '.tp-rich{line-height:1.55}.tp-rich p{margin:0 0 10px}.tp-rich h4{margin:14px 0 6px;font-size:15px}.tp-rich ul,.tp-rich ol{margin:0 0 10px;padding-left:22px}.tp-rich li p{margin:0 0 4px}' +
      '.tp-rich table{margin:6px 0 12px}.tp-intro{color:var(--muted);font-style:italic}.tp-edit{border:1px solid var(--line);border-radius:6px;padding:12px 14px;min-height:80px}' +
      '.tp-edit:focus{outline:2px solid var(--strong);outline-offset:1px}.tp-toolbar{display:flex;flex-wrap:wrap;gap:4px;position:sticky;top:0;background:var(--paper);padding:6px 0;z-index:2}' +
      '.tp-vlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:14px}.tp-vlist li{display:flex;justify-content:space-between;gap:8px}' +
      '.tp-dialog{border:1px solid var(--line);border-radius:8px;padding:20px 22px;max-width:620px;width:calc(100% - 32px);background:var(--paper);color:var(--ink)}.tp-dialog::backdrop{background:rgba(0,0,0,.45)}' +
      '.tp-fs{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px 16px}.tp-fs legend{font-size:13px;color:var(--muted);margin-bottom:4px}.tp-chk{display:flex;gap:8px;align-items:center;font-size:14px}' +
      '.tp-lab{display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--muted)}.tp-lab input,.tp-lab select{font:inherit;font-size:14px;color:var(--ink);padding:6px 8px;border:1px solid var(--line);border-radius:4px}' +
      '.tp-asg{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}.tp-reader{max-width:760px}' +
      '.tp-titlefield{display:flex;flex-direction:column;gap:2px;flex:1 1 300px}.tp-titlefield input{font:inherit;font-size:20px;font-weight:700;padding:4px 8px;border:1px solid var(--line);border-radius:4px}';
    document.head.appendChild(s);
  }

  function render(view, main) {
    css(); subscribe();
    var wrap = el('div', { class: 'stack' }); main.appendChild(wrap);
    if (!C.db()) { wrap.appendChild(el('p', { class: 'muted', text: 'Saving is not available here, so lesson pages cannot load.' })); }
    if (view === 'topicLesson') renderLesson(wrap); else if (view === 'topicRead') renderReading(wrap); else renderList(wrap);
  }

  root.Topics = { init: function (ctx) { C = ctx; }, render: render, isView: function (v) { return /^topic/.test(v); },
    leaving: function () { if (V.editing && V.editing.dirty) { readEditors(); saveDraft(true).catch(function () {}); } V.editing = null; },
    studentSection: studentSection, assign: function (id, sids) { var l = lessonById(id); if (l) assignDialog(l, sids || []); },
    lessonFor: lessonFor, clean: clean, ensure: function () { subscribe(); return lessons; }, open: openLesson, _test: { V: V, lessons: function () { return lessons; }, versions: function () { return versions; }, seed: seed, XWALK: XWALK } };
})(this);
