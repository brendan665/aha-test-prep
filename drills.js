/* SAT drill sets for the AH&A app (Dec 2026).
   Instructors build reusable sets of Question Bank questions, assign them to students with a due date, and run them
   (in session, on the instructor's screen, for the pilot). Students answer one question at a time, Bluebook-style;
   results are saved per student and summed by AH&A sub-skill (primary tag only; a question left blank counts as missed).

   Saved data (the app's database):
     drillSets/{id}   { name, section 'RW'|'Math', items [question ids, in drill order], rules {subs, withSecondary, diffs, fmt,
                        count, pick, forStudent, excludeOtherSets}, timing 'untimed'|'pace'|'custom', customMinutes,
                        feedback 'each'|'end'|'review', createdAt, createdBy, updatedAt }
     assignments/{id} { setId, setName, section, items (copied from the set when assigned, so later edits to the set never
                        change work in progress), timing, customMinutes, feedback, studentId, assignedOn, due, status
                        'assigned'|'in_progress'|'done', responses {questionId: {a, ok, sec, mk, ck}}, pos, startedAt,
                        finishedAt, right, elapsed, released, createdAt, updatedAt }
   Questions are drawn with the bank's own parts (window.SATBank.parts), so math, figures, tables and typed-answer
   checking match bank practice exactly. All UI state lives here, so the app's re-renders on database updates keep it. */
(function (root) {
  'use strict';
  var C = null;          // context from index.html: el, state, go, render, db(), user(), canWrite(), students(), sets(), assignments(), ...
  var PACE = { RW: 71, Math: 95 };   // SAT pace in seconds a question: 32 min / 27 RW questions, 35 min / 22 Math questions
  var DIFFS = ['Easy', 'Medium', 'Hard'];
  var FEEDBACK = [['each', 'After each question'], ['end', 'At the end'], ['review', 'Only after the instructor reviews']];
  var TIMING = [['untimed', 'Untimed (time is still recorded)'], ['pace', 'SAT pace'], ['custom', 'Custom total time']];
  var PICK = [['balanced', 'Random, balanced across sub-skills'], ['random', 'Random'], ['easyfirst', 'Balanced, easiest first'], ['hand', "I'll pick by hand"]];

  function P() { return root.SATBank && root.SATBank.parts; }
  function BANK() { return root.SATBank && root.SATBank.bank(); }
  function el(t, a, k) { return C.el(t, a, k); }
  var byIdCache = null, byIdFor = null;
  function item(id) {
    var b = BANK(); if (!b) return null;
    if (byIdFor !== b) { byIdCache = {}; b.items.forEach(function (it) { byIdCache[it.id] = it; }); byIdFor = b; }
    return byIdCache[id] || (root.ACTItems && root.ACTItems.get(id)) || null;
  }
  /* ACT legacy English questions (actdrill.js) join Reading and Writing drills when the set includes them. */
  function ACT() { return root.ACTItems && root.ACTItems.ready() ? root.ACTItems.all() : []; }
  function isACT(it) { return it && it.program === 'ACT'; }
  function letterOf(it, k) { return it && it.letters ? it.letters['ABCDE'.indexOf(k)] || k : k; }
  var EXTRA_SUBS = { Modifiers: ['Modifier placement'], Transitions: ['No transition needed'],
    /* Math sub-skills added Dec 15 for ACT Math (AH&A skills rows 113–115; SAT questions only after review) */
    'Linear equations and inequalities': ['Algebraic word problems'], 'Expressions and equations': ['Scientific notation'], 'Lines, angles and triangles': ['Polygons'] };
  /* ACT sub-topics from the Dec 2026 English topic scan → their parent ACT topic */
  var PARENT = { 'Paired constructions': 'Comparisons and parallelism', 'Commonly confused words': 'Precise word choice' };
  /* "Why I missed it" (Dec 4): sub-skill keys are "Group › Sub-skill". */
  var WHY = [['rule', 'I didn’t know this rule'], ['spot', 'I knew the rule but didn’t spot it here'], ['skill', 'It’s a different skill (pick the tab above)'], ['rushed', 'Rushed or misread']];
  function keyOf(it) { return it.group + ' › ' + it.primary; }
  /* topic-scan labels and word pairs for feedback, e.g. " Who vs. whom; word pair: lead/led." */
  function labelText(it) {
    var b = []; (it.labels || []).forEach(function (t) { if (t.label && b.indexOf(t.label) < 0) b.push(t.label); if (t.pair && /\//.test(t.pair) && t.topic === 'Commonly confused words') b.push('Word pair: ' + t.pair); });
    return b.length ? ' ' + b.join('; ') + '.' : '';
  }
  function subOf(key) { return String(key || '').split(' › ')[1] || key; }
  function groupOfKey(key) { return String(key || '').split(' › ')[0]; }
  function findKey(sub, section, prefer) {
    var gs = groupsFor(section), hit = null;
    gs.forEach(function (g) { if (g.subskills.indexOf(sub) >= 0 && (!hit || g.group === prefer)) hit = g.group + ' › ' + sub; });
    return hit;
  }
  /* the sub-skill a question's result counts under: the instructor's confirmed pick, else the question's own (best match) */
  function countKey(it, r) { return r && r.whyConfirmed && r.whyConfirmed.sub ? r.whyConfirmed.sub : keyOf(it); }
  function lessonQuick(key) {
    var T = root.Topics; if (!T) return null;
    T.ensure();
    var l = T.lessonFor(key);
    return l ? { lesson: l, html: l.version ? l.quick : (l.draft && l.draft.quick) || l.quick } : null;
  }
  function quickBox(key) {
    var q = lessonQuick(key), box = el('div', { class: 'dr-quick' });
    if (q && q.html) { var d = el('div', { class: 'tp-rich' }); d.innerHTML = root.Topics.clean(q.html); box.appendChild(d); }
    else box.appendChild(el('p', { class: 'muted', style: 'margin:0', text: 'No quick reference for ' + subOf(key) + ' yet.' }));
    return box;
  }
  function secOf(it) { return it.section === 'Math' ? 'Math' : 'RW'; }
  function secName(s) { return s === 'Math' ? 'Math' : 'Reading and Writing'; }
  function writable() { return C.canWrite() !== false && !!C.db(); }
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor((rnd || Math.random)() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fmtTime(s) { s = Math.max(0, Math.round(s || 0)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + String(r).padStart(2, '0'); }
  function minutes(s) { return s ? Math.max(1, Math.round(s / 60)) + ' min' : '–'; }
  function strip(o) { var r = Object.assign({}, o); delete r.id; return r; }
  function setById(id) { return C.sets().filter(function (s) { return s.id === id; })[0]; }
  function asgById(id) { return C.assignments().filter(function (a) { return a.id === id; })[0]; }
  function asgFor(sid) { return C.assignments().filter(function (a) { return a.studentId === sid; }).sort(function (a, b) { return (b.assignedOn || '').localeCompare(a.assignedOn || '') || (b.createdAt || '').localeCompare(a.createdAt || ''); }); }
  function answeredBy(sid) {
    var seen = {};
    asgFor(sid).forEach(function (a) { Object.keys(a.responses || {}).forEach(function (q) { var r = a.responses[q]; if (r && (r.a != null && String(r.a).trim() !== '' || r.ck)) seen[q] = 1; }); });
    return seen;
  }
  function timingLabel(s) {
    if (s.timing === 'pace') return 'SAT pace';
    if (s.timing === 'custom') return (s.customMinutes || '?') + ' min total';
    return 'untimed';
  }
  function limitSec(a) {
    if (a.timing === 'pace') return (PACE[a.section] || 71) * a.items.length;
    if (a.timing === 'custom' && a.customMinutes) return a.customMinutes * 60;
    return null;
  }
  function scoreOf(a) {
    var r = a.responses || {}, right = 0;
    a.items.forEach(function (q) { if (r[q] && r[q].ok) right++; });
    return right;
  }
  function elapsedOf(a) { var r = a.responses || {}, t = 0; Object.keys(r).forEach(function (q) { t += r[q].sec || 0; }); return t; }
  function answeredCount(a) { var r = a.responses || {}; return a.items.filter(function (q) { return r[q] && r[q].a != null && String(r[q].a).trim() !== ''; }).length; }
  function statusText(a) {
    if (a.status === 'done') return 'Done ' + C.fmtDate(a.finishedAt ? a.finishedAt.slice(0, 10) : '');
    if (a.status === 'in_progress') return 'In progress (' + answeredCount(a) + ' of ' + a.items.length + ')';
    return 'Not started';
  }
  function save(path, rec) { return C.db().doc(path).set(rec).catch(function (e) { C.flash(C.writeErr(e)); throw e; }); }

  /* ---------- styles ---------- */
  function ensureStyle() {
    if (P()) P().ensureStyle();
    if (document.getElementById('dr-style')) return;
    var css = [
      '.dr-tree{display:flex;flex-direction:column;gap:2px}',
      '.dr-tree details{border-bottom:1px solid var(--line);padding:4px 0}',
      '.dr-tree summary{cursor:pointer;display:flex;align-items:center;gap:8px;font-size:14px;padding:3px 0;list-style:none}',
      '.dr-tree summary::-webkit-details-marker{display:none}',
      '.dr-tree summary::before{content:"\\25B8";font-size:11px;color:var(--muted);width:10px}',
      '.dr-tree details[open] summary::before{content:"\\25BE"}',
      '.dr-subs{display:flex;flex-direction:column;gap:4px;padding:4px 0 6px 18px}',
      '.dr-chk{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:14px!important;color:var(--ink)!important}',
      '.dr-cnt{margin-left:auto;color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums}',
      '.dr-cols{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}',
      '.dr-left{flex:1 1 340px;max-width:460px;display:flex;flex-direction:column;gap:14px}',
      '.dr-right{flex:999 1 440px;min-width:0;display:flex;flex-direction:column;gap:12px}',
      '.dr-chips{display:flex;gap:6px;flex-wrap:wrap;font-size:13px}',
      '.dr-chip{border:1px solid var(--line);border-radius:4px;padding:2px 8px}',
      '.dr-start{font-size:13px;color:var(--muted)}',
      '.dr-id{font-family:var(--font-mono);font-size:12px;color:var(--muted)}',
      '.dr-player{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:6px;min-height:560px;margin:-8px -10px 0;position:relative}',
      '.dr-rule{font:inherit;font-size:13px;border:1px solid var(--strong);background:var(--paper);color:var(--ink);border-radius:20px;padding:3px 12px;cursor:pointer}.dr-rule[aria-pressed="true"]{background:var(--strong);color:var(--paper)}',
      '.dr-rulebox{border:1px solid var(--strong);border-radius:6px;padding:10px 14px;background:var(--fill)}.dr-quick .tp-rich p{margin:0 0 8px}.dr-quick .tp-rich ul{margin:0 0 8px;padding-left:20px}',
      '.dr-pop-wrap{position:absolute;inset:0;background:rgba(0,0,0,.45);display:flex;justify-content:center;align-items:flex-start;padding:32px 16px;z-index:5;overflow:auto}',
      '.dr-pop{background:var(--paper);color:var(--ink);border-radius:8px;max-width:720px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.35)}',
      '.dr-pop-h{display:flex;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid var(--line)}.dr-pop-h h2{margin:0;font-size:18px}',
      '.dr-pop-tabs{display:flex;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:0 12px}.dr-pop-tabs button{font:inherit;font-size:14px;background:none;border:0;border-bottom:2px solid transparent;padding:9px 10px;cursor:pointer;color:var(--muted)}',
      '.dr-pop-tabs button[aria-selected="true"]{border-bottom-color:var(--strong);color:var(--ink);font-weight:600}',
      '.dr-pop-b{padding:16px 20px;display:flex;flex-direction:column;gap:12px}.dr-pop-b .dr-quick{border:1px solid var(--strong);border-radius:6px;padding:10px 14px}',
      '.dr-why{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}.dr-why legend{font-weight:600;margin-bottom:4px}',
      '.dr-pop-f{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 20px;border-top:1px solid var(--line)}',
      '.dr-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 18px;border-bottom:2px dashed var(--strong)}',
      '.dr-clock{display:flex;flex-direction:column;align-items:center;gap:2px}',
      '.dr-clock b{font-size:20px;font-variant-numeric:tabular-nums}',
      '.dr-body{flex:1;display:flex;flex-wrap:wrap}',
      '.dr-passage{flex:1 1 400px;min-width:0;padding:26px 30px;border-right:1px solid var(--line)}',
      '.dr-passage .qb-text p{font-family:"Source Serif 4",Georgia,serif;font-size:17px;line-height:1.6}',
      '.dr-q{flex:1 1 400px;min-width:0;padding:22px 30px;display:flex;flex-direction:column;gap:12px}',
      '.dr-q.solo{max-width:820px;margin:0 auto;border:0}',
      '.dr-q .qb-text p{font-family:"Source Serif 4",Georgia,serif;font-size:17px;line-height:1.5}',
      '.dr-qbar{display:flex;justify-content:space-between;align-items:center;background:var(--fill);border-bottom:2px dashed var(--strong)}',
      '.dr-qnum{background:var(--strong);color:var(--paper);padding:5px 12px;font-weight:700}',
      '.dr-mark{font:inherit;font-size:14px;background:none;border:0;padding:6px 12px;color:var(--ink);cursor:pointer;display:flex;align-items:center;gap:6px}',
      '.dr-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 18px;border-top:2px dashed var(--strong)}',
      '.dr-navq{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:720px}',
      '.dr-nb{width:34px;height:34px;border:1px dashed var(--muted);border-radius:4px;background:var(--paper);color:var(--ink);font:inherit;font-size:13px;cursor:pointer;position:relative}',
      '.dr-nb.done{background:var(--strong);color:var(--paper);border:1px solid var(--strong)}',
      '.dr-nb.cur{outline:2px solid var(--strong);outline-offset:2px}',
      '.dr-nb.mk::after{content:"";position:absolute;left:4px;right:4px;bottom:2px;height:3px;background:#888}',
      '.dr-nb.ok::before{content:"\\2713";position:absolute;top:-9px;right:-5px;font-size:11px;background:var(--paper);color:var(--ink);border:1px solid var(--strong);border-radius:50%;width:14px;height:14px;line-height:12px}',
      '.dr-nb.no::before{content:"\\2717";position:absolute;top:-9px;right:-5px;font-size:11px;background:var(--paper);color:var(--ink);border:1px solid var(--strong);border-radius:50%;width:14px;height:14px;line-height:12px}',
      '.dr-result{border:1px solid var(--strong);border-radius:6px;padding:12px 14px}',
      '.dr-done{max-width:780px;display:flex;flex-direction:column;gap:22px}',
      '.dr-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}',
      '.dr-tile{border:1px solid var(--line);border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}',
      '.dr-tile b{font-size:22px;font-variant-numeric:tabular-nums}',
      'dialog.dr-dialog{max-width:620px}',
      '.dr-dlist{display:flex;flex-direction:column;gap:6px;max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:8px 10px}',
      '@media (max-width:760px){.dr-passage{border-right:0;border-bottom:1px solid var(--line)}}'
    ].join('\n');
    document.head.appendChild(el('style', { id: 'dr-style', text: css }));
    if (!document.getElementById('dr-font')) document.head.appendChild(el('link', { id: 'dr-font', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,400;0,600;1,400&display=swap' }));
  }

  /* The bank (and KaTeX) must be loaded before any drill screen can draw questions. */
  var waitingRender = false;
  var actWait = false;
  function needBank(target) {
    if (root.ACTItems && !root.ACTItems.ready() && !actWait) { actWait = true; root.ACTItems.load().then(function () { actWait = false; C.render(); }, function () { actWait = false; }); }
    if (BANK() && root.katex && !actWait) return false;
    if (!waitingRender) {
      waitingRender = true;
      root.SATBank.whenLoaded(function () {
        var t = setInterval(function () { if (root.katex || Date.now() - t0 > 15000) { clearInterval(t); waitingRender = false; C.render(); } }, 100), t0 = Date.now();
      });
    }
    target.appendChild(el('p', { class: 'muted', text: 'Loading questions…' }));
    return true;
  }

  /* ---------- question picking ---------- */
  function actOnlyTopics(section) { var seen = {}, out = []; ACT().forEach(function (it) { if (it.group === 'ACT' && secOf(it) === (section || 'RW') && !seen[it.primary]) { seen[it.primary] = 1; out.push(it.primary); } }); return out; }
  function groupsFor(section) {
    var gs = (BANK().taxonomy[section] || []).map(function (g) { return EXTRA_SUBS[g.group] ? { group: g.group, cbDomain: g.cbDomain, subskills: g.subskills.concat(EXTRA_SUBS[g.group].filter(function (x) { return g.subskills.indexOf(x) < 0; })) } : g; });
    /* Dec 7: ACT-only English topics (ACT questions only); Dec 15: ACT-only Math topics on the Math side */
    var t = actOnlyTopics(section);
    return t.length ? gs.concat([{ group: 'ACT', cbDomain: section === 'Math' ? 'ACT Math only' : 'ACT English only', subskills: t }]) : gs;
  }
  function matches(it, B, sub) {
    if (secOf(it) !== B.section) return false;
    if (isACT(it)) { if (!B.useACT) return false; }
    else if (B.useSAT === false || B.diffs.indexOf(it.ahaDifficulty) < 0) return false;
    if (B.section === 'Math' && B.fmt && it.format !== B.fmt) return false;
    /* Dec 18: question-type filter (SAT tags such as "Word problem: model"); ACT questions have no question-type tags */
    if (B.qtypes && B.qtypes.length) { if (isACT(it) || B.qtypes.indexOf(it.qtype) < 0) return false; }
    /* Dec 18: the six tricks (SAT strategy tags; Draw it out = geometry questions with no figure) */
    if (B.strats && B.strats.length) { if (isACT(it) || !B.strats.some(function (s) { return root.SATBank && root.SATBank.hasStrat(it, s); })) return false; }
    if (it.primary === sub) return true;
    /* Dec 11: an ACT question under a sub-topic (Paired constructions, Commonly confused words) also counts for its parent topic;
       an "equal" question (two tags, half and half) matches its second tag without the secondary box */
    if (isACT(it) && (PARENT[it.primary] === sub || (it.equal && (it.secondary === sub || PARENT[it.secondary] === sub)))) return true;
    return B.withSecondary && it.secondary === sub;
  }
  var TRICKS = ['Algebraic mirroring', 'Backsolve', 'Desmos', 'Find and test coordinate points', 'Plug in concrete values', 'Draw it out'];
  function qtypeValues() { var s = {}; (BANK() ? BANK().items : []).forEach(function (it) { if (it.qtype && secOf(it) === 'Math') s[it.qtype] = 1; }); return Object.keys(s).sort(); }
  function excluded(B) {
    var ex = {};
    if (B.forStudent) { var a = answeredBy(B.forStudent); for (var k in a) ex[k] = 'answered'; }
    if (B.excludeOtherSets) C.sets().forEach(function (s) { if (s.id !== B.editingId) (s.items || []).forEach(function (q) { if (!ex[q]) ex[q] = 'other set'; }); });
    return ex;
  }
  function pool(B, sub, ex) { return BANK().items.concat(B.useACT ? ACT() : []).filter(function (it) { return matches(it, B, sub) && !ex[it.id]; }); }
  function available(B, ex) {
    var seen = {}, out = [];
    B.subs.forEach(function (s) { pool(B, s, ex).forEach(function (it) { if (!seen[it.id]) { seen[it.id] = 1; out.push(it); } }); });
    return out;
  }
  /* A pool shuffled so its difficulties alternate (Easy, Medium, Hard, Easy, …), then round-robin across sub-skills. */
  function mixed(list, rnd) {
    var DD = DIFFS.concat(['ACT']), by = {}; DD.forEach(function (d) { by[d] = shuffle(list.filter(function (it) { return it.ahaDifficulty === d; }), rnd); });
    var out = [], left = true;
    while (left) { left = false; DD.forEach(function (d) { if (by[d].length) { out.push(by[d].shift()); left = true; } }); }
    return out;
  }
  function pickItems(B, rnd) {
    var ex = excluded(B), n = Math.max(1, Math.min(200, parseInt(B.count, 10) || 10));
    if (B.pick === 'random') return shuffle(available(B, ex), rnd).slice(0, n).map(function (it) { return it.id; });
    var pools = B.subs.map(function (s) { return mixed(pool(B, s, ex), rnd); }), used = {}, out = [];
    var order = shuffle(pools.map(function (_, i) { return i; }), rnd), more = true;
    while (out.length < n && more) {
      more = false;
      order.forEach(function (i) {
        if (out.length >= n) return;
        var p = pools[i];
        while (p.length && used[p[0].id]) p.shift();
        if (p.length) { var it = p.shift(); used[it.id] = 1; out.push(it); more = true; }
      });
    }
    if (B.pick === 'easyfirst') { var rank = { Easy: 0, Medium: 1, ACT: 1, Hard: 2 }; out = out.map(function (it, i) { return [it, i]; }).sort(function (a, b) { return rank[a[0].ahaDifficulty] - rank[b[0].ahaDifficulty] || a[1] - b[1]; }).map(function (x) { return x[0]; }); }
    return out.map(function (it) { return it.id; });
  }

  /* ---------- builder ---------- */
  var B = null;   // the set being built or edited
  function freshBuilder(opts) {
    opts = opts || {};
    return { editingId: null, name: '', section: opts.section || 'RW', subs: opts.subs || [], withSecondary: false, diffs: DIFFS.slice(), fmt: '',
      useSAT: true, useACT: true,
      count: opts.count || 20, pick: 'balanced', forStudent: opts.forStudent || '', excludeOtherSets: false, timing: 'untimed', customMinutes: 20,
      feedback: 'each', formulas: false, qtypes: (opts.qtypes || []).slice(), strats: (opts.strats || []).slice(), items: [], browse: false, browseQ: '', addId: '', msg: '', open: {} };
  }
  function builderFromSet(s) {
    var r = s.rules || {};
    var b = freshBuilder({ section: s.section });
    Object.assign(b, { editingId: s.id, name: s.name || '', subs: (r.subs || []).slice(), withSecondary: !!r.withSecondary, diffs: (r.diffs || DIFFS).slice(),
      fmt: r.fmt || '', useSAT: r.useSAT !== false, useACT: !!r.useACT, count: r.count || (s.items || []).length || 20, pick: r.pick || 'balanced', forStudent: r.forStudent || '', excludeOtherSets: !!r.excludeOtherSets,
      timing: s.timing || 'untimed', customMinutes: s.customMinutes || 20, feedback: s.feedback || 'each', formulas: !!s.formulas, qtypes: (r.qtypes || []).slice(), strats: (r.strats || []).slice(), items: (s.items || []).slice() });
    return b;
  }
  function openBuilder(setId, opts) {
    var s = setId && setById(setId);
    B = s ? builderFromSet(s) : freshBuilder(opts);
    if (!s && opts && opts.subs && opts.subs.length && BANK()) B.items = pickItems(B);
    nav('drillEdit');
  }
  function nav(view, extra) { Object.assign(C.state, extra || {}); C.go(view); }

  function renderBuilder(target) {
    if (!B) B = freshBuilder();
    var ex = excluded(B), avail = available(B, ex);
    var wrap = el('div', { class: 'stack' });
    var canSave = writable() && B.name.trim() && B.items.length, saveHint = null;
    /* Dec 15: say why Save is faded (Brendan couldn't tell) */
    function hintText() {
      if (!writable()) return '';
      var need = [];
      if (!B.name.trim()) need.push('name the set');
      if (!B.items.length) need.push(B.pick === 'hand' ? 'add questions' : 'choose sub-skills and press Pick questions');
      return need.length ? 'To save: ' + need.join(', then ') + '.' : '';
    }
    wrap.appendChild(el('div', { class: 'spread' }, [
      el('div', { class: 'stack', style: 'gap:4px' }, [
        el('span', { class: 'note' }, [el('a', { href: '#', onclick: function (e) { e.preventDefault(); nav('drills'); }, text: 'Drill sets' }), ' / ' + (B.editingId ? 'Edit set' : 'New set')]),
        el('h1', { text: B.editingId ? 'Edit drill set' : 'New drill set' })
      ]),
      el('div', { class: 'stack', style: 'gap:4px;align-items:flex-end' }, [el('div', { class: 'row' }, [
        el('button', { class: 'btn ghost', type: 'button', disabled: !B.items.length, onclick: function () { previewSet(); }, text: 'Preview as student' }),
        el('button', { class: 'btn ghost dr-save', type: 'button', disabled: !canSave, onclick: function () { saveSet().then(function (id) { if (id) nav('drills'); }); }, text: 'Save set' }),
        el('button', { class: 'btn dr-save', type: 'button', disabled: !canSave, onclick: function () { saveSet().then(function (id) { if (id) assignDialog(id, B.forStudent ? [B.forStudent] : []); }); }, text: 'Save and assign…' })
      ]), saveHint = el('span', { class: 'note', id: 'dr-savehint', role: 'status', text: hintText() })])
    ]));
    if (B.msg) wrap.appendChild(el('div', { class: 'banner', role: 'status', text: B.msg }));
    if (!writable()) wrap.appendChild(el('div', { class: 'banner', text: 'Sets cannot be saved in this view.' }));
    var left = el('section', { class: 'dr-left' });
    var name = el('input', { type: 'text', value: B.name, placeholder: 'For example: Verbs, mixed difficulty', oninput: function (e) { B.name = e.target.value; refreshButtons(); } });
    name.id = 'dr-name';
    left.appendChild(el('label', {}, ['Set name', name]));
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'Section' }), el('div', { class: 'row' }, [['RW', 'Reading and Writing'], ['Math', 'Math']].map(function (s) {
      return el('label', { class: 'dr-chk' }, [el('input', { type: 'radio', name: 'dr-sec', checked: B.section === s[0], onchange: function () { if (B.section === s[0]) return; B.section = s[0]; B.subs = []; B.items = []; B.fmt = ''; B.useSAT = true; B.useACT = true; C.render(); } }), s[1]]);
    }))]));
    /* Dec 15 (Brendan): one choice, SAT / ACT / Both, default Both */
    var srcNow = B.useSAT !== false && B.useACT ? 'both' : B.useACT ? 'act' : 'sat';
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'Questions from' }), el('div', { class: 'row' }, [['sat', 'SAT'], ['act', 'ACT'], ['both', 'Both']].map(function (o) {
      return el('label', { class: 'dr-chk' }, [el('input', { type: 'radio', name: 'dr-src', value: o[0], checked: srcNow === o[0], onchange: function () { B.useSAT = o[0] !== 'act'; B.useACT = o[0] !== 'sat'; C.render(); } }), o[1]]);
    })),
      B.useACT && B.section === 'Math' ? el('p', { class: 'note', style: 'margin:4px 0 0', text: root.ACTItems && root.ACTItems.ready() ? ACT().filter(function (x) { return x.sec === 'M'; }).length + ' ACT Math questions from Forms B04, Z04, F11 and Z14 (five choices): those that fit an AH&A sub-skill under it, the rest under their ACT topics (group “ACT”). Difficulty filters apply to SAT questions only.' : 'Loading the ACT questions…' }) : B.useACT ? el('p', { class: 'note', style: 'margin:4px 0 0', text: root.ACTItems && root.ACTItems.ready() ? ACT().filter(function (x) { return x.sec === 'E'; }).length + ' ACT English questions from Forms B04, Z04, F11, Z14, H31, Z18, F07 and E25: grammar and Transitions questions under AH&A sub-skills, the rest under their ACT topics (group “ACT”). Difficulty filters apply to SAT questions only.' : 'Loading the ACT questions…' }) : null]));
    /* skills: AH&A groups with their sub-skills; counts are questions available with the other choices here */
    var tree = el('div', { class: 'dr-tree' });
    groupsFor(B.section).forEach(function (g) {
      var subs = g.subskills, on = subs.filter(function (s) { return B.subs.indexOf(s) >= 0; });
      var gseen = {}; subs.forEach(function (s) { pool(B, s, ex).forEach(function (it) { gseen[it.id] = 1; }); });
      var all = el('input', { type: 'checkbox', checked: on.length === subs.length, 'aria-label': 'All of ' + g.group,
        onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { var v = e.target.checked; subs.forEach(function (s) { var i = B.subs.indexOf(s); if (v && i < 0) B.subs.push(s); if (!v && i >= 0) B.subs.splice(i, 1); }); B.open[g.group] = true; C.render(); } });
      all.indeterminate = on.length > 0 && on.length < subs.length;
      var d = el('details', { open: B.open[g.group] || on.length > 0 ? true : null, ontoggle: function (e) { B.open[g.group] = e.target.open; } }, [
        el('summary', {}, [all, el('span', { style: on.length ? 'font-weight:600' : null, text: g.group }), el('span', { class: 'dr-cnt', text: String(Object.keys(gseen).length) })]),
        el('div', { class: 'dr-subs' }, subs.map(function (s) {
          return el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', checked: B.subs.indexOf(s) >= 0, onchange: function (e) { var i = B.subs.indexOf(s); if (e.target.checked && i < 0) B.subs.push(s); if (!e.target.checked && i >= 0) B.subs.splice(i, 1); C.render(); } }),
            s, el('span', { class: 'dr-cnt', text: String(pool(B, s, ex).length) })]);
        }))
      ]);
      tree.appendChild(d);
    });
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'Skills (AH&A groups and sub-skills)' }), tree,
      el('label', { class: 'dr-chk', style: 'margin-top:6px' }, [el('input', { type: 'checkbox', checked: B.withSecondary, onchange: function (e) { B.withSecondary = e.target.checked; C.render(); } }), 'Also match secondary tags'])]));
    var dcount = {}; DIFFS.forEach(function (d) { dcount[d] = 0; });
    var tmp = Object.assign({}, B, { diffs: DIFFS.slice() }), seen2 = {};
    B.subs.forEach(function (s) { pool(tmp, s, ex).forEach(function (it) { if (!seen2[it.id]) { seen2[it.id] = 1; if (dcount[it.ahaDifficulty] != null) dcount[it.ahaDifficulty]++; } }); });
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'Difficulty' }), el('div', { class: 'row' }, DIFFS.map(function (d) {
      return el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', checked: B.diffs.indexOf(d) >= 0, onchange: function (e) { var i = B.diffs.indexOf(d); if (e.target.checked && i < 0) B.diffs.push(d); if (!e.target.checked && i >= 0) B.diffs.splice(i, 1); C.render(); } }), d, el('span', { class: 'dr-cnt', text: B.subs.length ? String(dcount[d]) : '' })]);
    }))].concat(B.section === 'Math' ? [el('label', {}, ['Answer format', el('select', { onchange: function (e) { B.fmt = e.target.value; C.render(); } },
      [['', 'Both'], ['MC', 'Multiple choice'], ['SPR', 'Typed answer (student-produced)']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === B.fmt }); }))]),
      /* Dec 18: SAT question-type tags (word problems: interpret / model / solve, and others) */
      el('fieldset', { 'data-dr-qtypes': '1' }, [el('legend', { text: 'Question type (SAT tags; none checked = any)' }), el('div', { class: 'row' }, qtypeValues().map(function (q) {
        return el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', value: q, checked: (B.qtypes || []).indexOf(q) >= 0, onchange: function (e) { B.qtypes = B.qtypes || []; var i = B.qtypes.indexOf(q); if (e.target.checked && i < 0) B.qtypes.push(q); if (!e.target.checked && i >= 0) B.qtypes.splice(i, 1); C.render(); } }), q]);
      }))]),
      el('fieldset', { 'data-dr-strats': '1' }, [el('legend', { text: 'Six tricks (SAT; none checked = any)' }), el('div', { class: 'row' }, TRICKS.map(function (q) {
        return el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', value: q, checked: (B.strats || []).indexOf(q) >= 0, onchange: function (e) { B.strats = B.strats || []; var i = B.strats.indexOf(q); if (e.target.checked && i < 0) B.strats.push(q); if (!e.target.checked && i >= 0) B.strats.splice(i, 1); C.render(); } }), q]);
      }))]),
      ((B.qtypes || []).length || (B.strats || []).length) && B.useACT ? el('p', { class: 'note', style: 'margin:0', text: 'ACT questions have no question-type or trick tags, so only SAT questions are drawn while one is checked.' }) : null] : [])));
    var students = C.students();
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'Questions' }),
      el('div', { class: 'row', style: 'align-items:flex-end' }, [
        el('label', {}, ['How many', el('input', { type: 'number', min: '1', max: '200', value: B.count, style: 'width:90px', onchange: function (e) { B.count = parseInt(e.target.value, 10) || 1; } })]),
        el('label', { style: 'flex:1' }, ['How to pick', el('select', { onchange: function (e) { B.pick = e.target.value; C.render(); } }, PICK.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === B.pick }); }))])
      ]),
      el('label', {}, ['Leave out questions already answered by', el('select', { onchange: function (e) { B.forStudent = e.target.value; C.render(); } },
        [el('option', { value: '', text: 'No one (any student)' })].concat(students.map(function (s) { return el('option', { value: s.id, text: s.name || 'Unnamed', selected: s.id === B.forStudent }); })))]),
      el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', checked: B.excludeOtherSets, onchange: function (e) { B.excludeOtherSets = e.target.checked; C.render(); } }), 'Leave out questions in other saved sets']),
      el('p', { class: 'note', style: 'margin:0', text: B.subs.length ? avail.length + ' questions match these choices.' : 'Choose at least one sub-skill.' })
    ]));
    var custom = el('input', { type: 'number', min: '1', max: '300', value: B.customMinutes, style: 'width:90px', 'aria-label': 'Total minutes', onchange: function (e) { B.customMinutes = parseInt(e.target.value, 10) || 1; } });
    left.appendChild(el('fieldset', {}, [el('legend', { text: 'How the student takes it' }),
      el('label', {}, ['Timing', el('select', { onchange: function (e) { B.timing = e.target.value; C.render(); } }, TIMING.map(function (o) {
        var t = o[1] + (o[0] === 'pace' ? ': ' + PACE[B.section] + ' seconds a question' : ''); return el('option', { value: o[0], text: t, selected: o[0] === B.timing }); }))]),
      B.timing === 'custom' ? el('div', { class: 'row' }, [custom, el('span', { class: 'note', text: 'minutes in all' })]) : null,
      el('label', {}, ['Answers and explanations', el('select', { onchange: function (e) { B.feedback = e.target.value; } }, FEEDBACK.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === B.feedback }); }))]),
      /* Dec 16 (Brendan): AH&A's formula bank only in drills that turn it on; SAT Math questions always have the reference sheet */
      el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', checked: !!B.formulas, onchange: function (e) { B.formulas = e.target.checked; } }), 'AH&A formula bank available (a Formulas button on Math questions)'])
    ]));
    var right = el('section', { class: 'dr-right' });
    right.appendChild(el('div', { class: 'spread', style: 'align-items:baseline' }, [
      el('h2', { text: B.items.length + (B.items.length === 1 ? ' question picked' : ' questions picked') }),
      el('div', { class: 'row' }, [
        B.pick !== 'hand' ? el('button', { class: 'btn ghost small', type: 'button', disabled: !B.subs.length || !B.diffs.length, onclick: function () { B.items = pickItems(B); B.msg = B.items.length < (parseInt(B.count, 10) || 0) ? 'Only ' + B.items.length + ' questions match, so the set is shorter than ' + B.count + '.' : ''; C.render(); }, text: B.items.length ? 'Pick again' : 'Pick questions' }) : null,
        B.items.length ? el('button', { class: 'btn ghost small', type: 'button', onclick: function () { B.items = shuffle(B.items); C.render(); }, text: 'Shuffle order' }) : null,
        B.items.length ? el('button', { class: 'btn ghost small', type: 'button', onclick: function () { B.items = []; C.render(); }, text: 'Clear' }) : null
      ])
    ]));
    if (B.items.length) {
      var bySub = {}, byD = { Easy: 0, Medium: 0, Hard: 0, ACT: 0 };
      B.items.forEach(function (q) { var it = item(q); if (!it) return; bySub[it.primary] = (bySub[it.primary] || 0) + 1; byD[it.ahaDifficulty]++; });
      right.appendChild(el('div', { class: 'dr-chips' }, Object.keys(bySub).map(function (s) { return el('span', { class: 'dr-chip', text: s + ' ' + bySub[s] }); })
        .concat([el('span', { class: 'dr-chip', text: DIFFS.map(function (d) { return d + ' ' + byD[d]; }).join(' · ') + (byD.ACT ? ' · ACT ' + byD.ACT : '') })])));
      var tb = el('tbody');
      B.items.forEach(function (q, i) {
        var it = item(q);
        tb.appendChild(el('tr', {}, [
          el('td', { class: 'num note', text: String(i + 1) }),
          el('td', {}, [el('span', { class: 'dr-id', text: q }), el('br'), el('span', { class: 'dr-start', text: it ? startOf(it) : 'Not in the bank' })]),
          el('td', { text: it ? it.primary : '–' }), el('td', { text: it ? it.ahaDifficulty : '–' }),
          el('td', { style: 'white-space:nowrap' }, [
            el('button', { class: 'btn ghost small', type: 'button', title: 'Replace with another question of the same sub-skill', onclick: function () { swap(i); }, text: 'Swap' }), ' ',
            el('button', { class: 'btn ghost small', type: 'button', 'aria-label': 'Remove question ' + (i + 1), onclick: function () { B.items.splice(i, 1); C.render(); }, text: '✕' })
          ])
        ]));
      });
      right.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['#', 'Question', 'Sub-skill', 'Difficulty', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    } else {
      right.appendChild(el('p', { class: 'muted', text: B.pick === 'hand' ? 'Add questions from the list below, or by ID.' : 'Choose sub-skills, then press Pick questions.' }));
    }
    var addIn = el('input', { type: 'text', placeholder: 'Question ID, like 4c9a2aee or B04-E11', value: B.addId, style: 'width:16em', oninput: function (e) { B.addId = e.target.value; }, onkeydown: function (e) { if (e.key === 'Enter') addById(); } });
    addIn.id = 'dr-addid';
    right.appendChild(el('div', { class: 'row' }, [addIn, el('button', { class: 'btn ghost small', type: 'button', onclick: addById, text: 'Add by ID' }),
      el('button', { class: 'btn ghost small', type: 'button', 'aria-expanded': String(B.browse), onclick: function () { B.browse = !B.browse; C.render(); }, text: B.browse ? 'Hide matching questions' : 'Add from matching questions' })]));
    if (B.browse) right.appendChild(browsePanel(avail));
    wrap.appendChild(el('div', { class: 'dr-cols' }, [left, right]));
    target.appendChild(wrap);
    function refreshButtons() { var ok = writable() && B.name.trim() && B.items.length; wrap.querySelectorAll('.dr-save').forEach(function (b) { b.disabled = !ok; });   /* only the two save buttons (it used to catch Pick questions too: Dec 15 fix) */ if (saveHint) saveHint.textContent = hintText(); }
  }
  function startOf(it) { var t = P().plain(it.stimulus || it.stem).replace(/\s+/g, ' ').trim(); return t.length > 90 ? t.slice(0, 88) + '…' : t; }
  function swap(i) {
    var cur = item(B.items[i]); if (!cur) return;
    var ex = excluded(B), inSet = {}; B.items.forEach(function (q) { inSet[q] = 1; });
    var subs = B.subs.indexOf(cur.primary) >= 0 ? [cur.primary] : B.subs;
    var cands = [];
    subs.forEach(function (s) { pool(B, s, ex).forEach(function (it) { if (!inSet[it.id]) cands.push(it); }); });
    var same = cands.filter(function (it) { return it.ahaDifficulty === cur.ahaDifficulty; });
    var pickFrom = same.length ? same : cands;
    if (!pickFrom.length) { B.msg = 'No other question matches for ' + cur.primary + '.'; C.render(); return; }
    B.items[i] = pickFrom[Math.floor(Math.random() * pickFrom.length)].id; B.msg = ''; C.render();
  }
  function addById() {
    var raw = String(B.addId || '').trim(), m = /^([a-z]\d\d)-?([em])(\d+)$/i.exec(raw), id = m ? m[1].toUpperCase() + '-' + m[2].toUpperCase() + (m[3].length < 2 ? '0' : '') + m[3] : raw.toLowerCase(), it = item(id);
    if (!it) B.msg = 'No question with ID ' + (id || '(blank)') + ' is in the bank.';
    else if (secOf(it) !== B.section) B.msg = id + ' is a ' + secName(secOf(it)) + ' question; this set is ' + secName(B.section) + '.';
    else if (B.items.indexOf(id) >= 0) B.msg = id + ' is already in the set.';
    else { B.items.push(id); B.addId = ''; B.msg = ''; }
    C.render();
  }
  function browsePanel(avail) {
    var q = B.browseQ.trim().toLowerCase(), inSet = {}; B.items.forEach(function (x) { inSet[x] = 1; });
    var list = avail.filter(function (it) { return !inSet[it.id] && (!q || (it.id + ' ' + P().plain(it.stimulus) + ' ' + P().plain(it.stem)).toLowerCase().indexOf(q) >= 0); });
    var search = el('input', { type: 'search', placeholder: 'Words or an ID', value: B.browseQ, oninput: function (e) { B.browseQ = e.target.value; clearTimeout(search._t); search._t = setTimeout(C.render, 250); } });
    search.id = 'dr-browse';
    var tb = el('tbody');
    list.slice(0, 40).forEach(function (it) {
      tb.appendChild(el('tr', {}, [el('td', {}, [el('span', { class: 'dr-id', text: it.id }), el('br'), el('span', { class: 'dr-start', text: startOf(it) })]),
        el('td', { text: it.primary }), el('td', { text: it.ahaDifficulty }),
        el('td', {}, [el('button', { class: 'btn ghost small', type: 'button', onclick: function () { B.items.push(it.id); C.render(); }, text: 'Add' })])]));
    });
    return el('div', { class: 'card stack', style: 'gap:10px' }, [
      el('div', { class: 'spread' }, [el('label', {}, ['Search the matching questions', search]), el('span', { class: 'note', text: list.length > 40 ? 'Showing 40 of ' + list.length : list.length + ' not yet in the set' })]),
      list.length ? el('div', { class: 'table-wrap' }, [el('table', {}, [tb])]) : el('p', { class: 'muted', text: B.subs.length ? 'Every matching question is already in the set.' : 'Choose sub-skills first.' })
    ]);
  }
  function setRecord() {
    return { name: B.name.trim(), section: B.section, items: B.items.slice(),
      rules: { subs: B.subs.slice(), qtypes: (B.qtypes || []).slice(), strats: (B.strats || []).slice(), withSecondary: B.withSecondary, diffs: B.diffs.slice(), fmt: B.fmt, count: parseInt(B.count, 10) || B.items.length, pick: B.pick, forStudent: B.forStudent || null, excludeOtherSets: B.excludeOtherSets, useSAT: B.useSAT !== false, useACT: !!B.useACT },
      timing: B.timing, customMinutes: B.timing === 'custom' ? (parseInt(B.customMinutes, 10) || 20) : null, feedback: B.feedback, formulas: !!B.formulas };
  }
  function saveSet() {
    var rec = setRecord(), now = new Date().toISOString();
    var old = B.editingId && setById(B.editingId);
    rec.updatedAt = now;
    if (old) { rec.createdAt = old.createdAt || now; rec.createdBy = old.createdBy || null; return save('drillSets/' + old.id, rec).then(function () { return old.id; }, function () { return null; }); }
    var ref = C.db().collection('drillSets').doc(); rec.createdAt = now;
    return (C.user() && C.user().id ? C.user().id() : Promise.resolve(null)).then(function (uid) { rec.createdBy = uid || null; return ref.set(rec); })
      .then(function () { B.editingId = ref.id; return ref.id; }, function (e) { C.flash(C.writeErr(e)); return null; });
  }
  /* Preview: the drill player on a throwaway copy, saved nowhere. */
  function previewSet() {
    var r = setRecord();
    PL = { preview: true, a: { id: '_preview', setName: r.name || 'Untitled set', section: r.section, items: r.items, timing: r.timing, customMinutes: r.customMinutes, feedback: r.feedback, formulas: !!r.formulas, studentId: null, responses: {}, pos: 0, status: 'in_progress' },
      resp: {}, pos: 0, t0: Date.now(), review: false, back: 'drillEdit' };
    nav('drillPlay');
  }

  /* ---------- library ---------- */
  function renderLibrary(target) {
    var wrap = el('div', { class: 'stack' });
    wrap.appendChild(el('div', { class: 'spread' }, [el('h1', { text: 'Drill sets' }),
      el('button', { class: 'btn', type: 'button', disabled: !writable(), onclick: function () { openBuilder(null); }, text: 'New drill set' })]));
    var sets = C.sets().slice().sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); });
    if (!sets.length) {
      wrap.appendChild(el('div', { class: 'empty-state' }, [el('h2', { text: 'No drill sets yet' }),
        el('p', { text: 'A drill set is a list of Question Bank questions you can assign to any number of students. Pick sub-skills and difficulties, and the app picks the questions; swap or add any you like.' }),
        el('div', { class: 'row' }, [el('button', { class: 'btn', type: 'button', disabled: !writable(), onclick: function () { openBuilder(null); }, text: 'New drill set' })])]));
      target.appendChild(wrap); return;
    }
    var tb = el('tbody');
    sets.forEach(function (s) {
      var asg = C.assignments().filter(function (a) { return a.setId === s.id; });
      var who = {}; asg.forEach(function (a) { who[a.studentId] = 1; });
      tb.appendChild(el('tr', {}, [
        el('td', {}, [el('b', { text: s.name || 'Untitled set' }), el('br'), el('span', { class: 'note', text: (s.rules && s.rules.subs || []).slice(0, 4).join(', ') + ((s.rules && s.rules.subs || []).length > 4 ? ', …' : '') })]),
        el('td', { text: secName(s.section) }), el('td', { class: 'num', text: String((s.items || []).length) }),
        el('td', { text: timingLabel(s) }), el('td', { text: (FEEDBACK.filter(function (f) { return f[0] === s.feedback; })[0] || FEEDBACK[0])[1] }),
        el('td', { class: 'num', text: String(Object.keys(who).length) }), el('td', { text: C.fmtDate((s.updatedAt || '').slice(0, 10)) }),
        el('td', { style: 'white-space:nowrap' }, [
          el('button', { class: 'btn ghost small', type: 'button', onclick: function () { openBuilder(s.id); }, text: 'Edit' }), ' ',
          el('button', { class: 'btn ghost small', type: 'button', disabled: !writable(), onclick: function () { assignDialog(s.id, []); }, text: 'Assign…' }), ' ',
          el('button', { class: 'btn ghost small', type: 'button', disabled: !writable(), onclick: function () { duplicate(s); }, text: 'Duplicate' }), ' ',
          el('button', { class: 'btn ghost small', type: 'button', disabled: !writable(), onclick: function () { removeSet(s, asg.length); }, text: 'Delete' })
        ])
      ]));
    });
    wrap.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Set', 'Section', 'Questions', 'Timing', 'Explanations', 'Students', 'Updated', ''].map(function (h, i) { return el('th', { class: i === 2 || i === 5 ? 'num' : null, text: h }); }))]), tb])]));
    target.appendChild(wrap);
  }
  function duplicate(s) {
    var rec = strip(s), now = new Date().toISOString(); rec.name = (s.name || 'Untitled set') + ' (copy)'; rec.createdAt = rec.updatedAt = now;
    C.db().collection('drillSets').doc().set(rec).catch(function (e) { C.flash(C.writeErr(e)); });
  }
  function removeSet(s, n) {
    C.confirmBox('Delete "' + (s.name || 'Untitled set') + '"?', n ? 'It is assigned ' + n + (n === 1 ? ' time' : ' times') + '. Those assignments and their results stay; only the set goes.' : 'This cannot be undone.')
      .then(function (yes) { if (yes) C.db().doc('drillSets/' + s.id).delete().catch(function (e) { C.flash(C.writeErr(e)); }); });
  }

  /* ---------- assigning ---------- */
  function assignDialog(setId, preStudents) {
    var sets = C.sets(), students = C.students();
    var chosenSet = setId || (sets[0] && sets[0].id) || '';
    var picked = {}; (preStudents || []).forEach(function (id) { picked[id] = 1; });
    var d = el('dialog', { class: 'dr-dialog', 'aria-labelledby': 'dr-dlg-t' });
    var due = el('input', { type: 'date' });
    var body = el('div', { class: 'stack', style: 'gap:14px' });
    function draw() {
      body.textContent = '';
      var s = setById(chosenSet);
      body.appendChild(el('h2', { id: 'dr-dlg-t', text: 'Assign a drill set' }));
      if (!sets.length) { body.appendChild(el('p', { text: 'Make a drill set first (Drill sets in the sidebar).' })); body.appendChild(el('div', { class: 'row' }, [el('button', { class: 'btn ghost', type: 'button', onclick: function () { d.close(); }, text: 'Close' })])); return; }
      body.appendChild(el('label', {}, ['Drill set', el('select', { onchange: function (e) { chosenSet = e.target.value; draw(); } }, sets.map(function (x) { return el('option', { value: x.id, text: (x.name || 'Untitled set') + ' · ' + (x.items || []).length + ' questions', selected: x.id === chosenSet }); }))]));
      var list = el('div', { class: 'dr-dlist', role: 'group', 'aria-label': 'Students' });
      students.forEach(function (st) {
        var seen = answeredBy(st.id), overlap = s ? (s.items || []).filter(function (q) { return seen[q]; }).length : 0;
        var has = C.assignments().some(function (a) { return a.studentId === st.id && a.setId === chosenSet && a.status !== 'done'; });
        list.appendChild(el('label', { class: 'dr-chk' }, [el('input', { type: 'checkbox', checked: !!picked[st.id], onchange: function (e) { if (e.target.checked) picked[st.id] = 1; else delete picked[st.id]; } }),
          st.name || 'Unnamed', el('span', { class: 'dr-cnt', text: [has ? 'already assigned' : null, overlap ? overlap + ' already answered' : null].filter(Boolean).join(' · ') })]));
      });
      body.appendChild(el('div', { class: 'stack', style: 'gap:6px' }, [el('span', { class: 'note', text: 'Students' }), students.length ? list : el('p', { class: 'muted', text: 'No students yet.' })]));
      body.appendChild(el('label', {}, ['Due (optional)', due]));
      body.appendChild(el('div', { class: 'row' }, [
        el('button', { class: 'btn', type: 'button', onclick: function () {
          var ids = Object.keys(picked); if (!ids.length || !s) return;
          Promise.all(ids.map(function (sid) { return assign(s, sid, due.value || null); })).then(function () { d.close(); C.flash('Assigned "' + (s.name || 'Untitled set') + '" to ' + ids.length + (ids.length === 1 ? ' student.' : ' students.')); }).catch(function () {});
        }, text: 'Assign' }),
        el('button', { class: 'btn ghost', type: 'button', onclick: function () { d.close(); }, text: 'Cancel' })
      ]));
    }
    draw();
    d.appendChild(body);
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  function assign(s, sid, due) {
    var now = new Date().toISOString();
    var rec = { setId: s.id, setName: s.name || 'Untitled set', section: s.section, items: (s.items || []).slice(), timing: s.timing || 'untimed', customMinutes: s.customMinutes || null,
      feedback: s.feedback || 'each', formulas: !!s.formulas, studentId: sid, assignedOn: C.today(), due: due, status: 'assigned', responses: {}, pos: 0, startedAt: null, finishedAt: null,
      right: null, elapsed: 0, released: false, createdAt: now, updatedAt: now };
    return C.db().collection('assignments').doc().set(rec).catch(function (e) { C.flash(C.writeErr(e)); throw e; });
  }

  /* ---------- student page section ---------- */
  function studentSection(sid) {
    var wrap = el('div', { class: 'stack', style: 'gap:10px' });
    var all = asgFor(sid), nonTopic = all.filter(function (a) { return a.kind !== 'topic'; });
    var asg = nonTopic.filter(function (a) { return !a.selfAssigned; }), selfA = nonTopic.filter(function (a) { return a.selfAssigned; });
    wrap.appendChild(el('div', { class: 'spread', style: 'align-items:baseline' }, [el('h2', { text: 'Drill sets' }),
      el('button', { class: 'btn ghost instr-only', type: 'button', disabled: !writable(), onclick: function () { assignDialog(null, [sid]); }, text: 'Assign a drill set…' })]));
    if (!asg.length) wrap.appendChild(el('p', { class: 'muted', text: 'No drill sets assigned yet.' }));
    if (asg.length) wrap.appendChild(asgTable(asg));
    /* Step 5 (Dec 7): drills the student added from the miss pop-up */
    if (selfA.length) {
      wrap.appendChild(el('div', { class: 'spread', style: 'align-items:baseline;margin-top:8px' }, [el('h3', { text: 'Drills the student added' }), el('span', { class: 'note', text: 'From “Drill this skill” after a miss: 5 questions, untimed, feedback after each.' })]));
      wrap.appendChild(asgTable(selfA));
    }
    wrap.appendChild(pendingPanel(all));
    return skillSection(wrap, all, sid);
  }
  function asgTable(list) {
    var tb = el('tbody');
    list.forEach(function (a) {
      var done = a.status === 'done', lim = limitSec(a);
      tb.appendChild(el('tr', {}, [
        el('td', {}, [el('b', { text: a.setName }), el('br'), el('span', { class: 'note', text: a.items.length + ' questions · ' + secName(a.section) + ' · ' + timingLabel(a) + (a.selfAssigned ? ' · self-assigned' : '') })]),
        el('td', { text: C.fmtDate(a.assignedOn) }), el('td', { text: a.due ? C.fmtDate(a.due) : '–' }), el('td', { text: statusText(a) }),
        el('td', { class: 'num', text: done ? scoreOf(a) + ' / ' + a.items.length : '–' }),
        el('td', { class: 'num', text: done ? minutes(elapsedOf(a)) + (lim && elapsedOf(a) > lim ? ' (over)' : '') : '–' }),
        el('td', { style: 'white-space:nowrap' }, [
          done ? el('button', { class: 'btn ghost small', type: 'button', onclick: function () { nav('drillResults', { assignmentId: a.id }); }, text: 'Results' })
               : el('button', { class: 'btn small', type: 'button', disabled: !writable(), onclick: function () { startPlay(a.id); }, text: a.status === 'in_progress' ? 'Resume' : 'Start' }), ' ',
          a.status !== 'assigned' ? el('button', { class: 'btn ghost small', type: 'button', disabled: !writable(), onclick: function () { resetAsg(a); }, text: 'Reset' }) : null, ' ',
          el('button', { class: 'btn ghost small instr-only', type: 'button', disabled: !writable(), onclick: function () { unassign(a); }, text: 'Unassign' })
        ])
      ]));
    });
    return el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Set', 'Assigned', 'Due', 'Status', 'Score', 'Time', ''].map(function (h, i) { return el('th', { class: i === 4 || i === 5 ? 'num' : null, text: h }); }))]), tb])]);
  }
  /* Step 5 (Dec 7): every miss with a student's "why" pick that the instructor hasn't confirmed, across all of the student's drills */
  function pendingPanel(all) {
    var rows = [];
    all.forEach(function (a) { Object.keys(a.responses || {}).forEach(function (q) { var r = a.responses[q], it = item(q); if (it && r && r.why && !r.ok && !r.whyConfirmed) rows.push({ a: a, q: q, r: r, it: it }); }); });
    var box = el('div', { class: 'stack instr-only', style: 'gap:6px;margin-top:8px' });
    box.appendChild(el('div', { class: 'spread', style: 'align-items:baseline' }, [el('h3', { text: 'Misses awaiting your review' + (rows.length ? ' (' + rows.length + ')' : '') }),
      el('span', { class: 'note', text: 'The student’s “why I missed it” picks. Until you confirm, a miss counts under the question’s own sub-skill.' })]));
    if (!rows.length) { box.appendChild(el('p', { class: 'muted', style: 'margin:0', text: 'Nothing waiting.' })); return box; }
    var reasons = {}; WHY.forEach(function (w) { reasons[w[0]] = w[1]; });
    var tb = el('tbody');
    rows.forEach(function (x) {
      var own = keyOf(x.it), pick = x.r.why.sub || own;
      tb.appendChild(el('tr', {}, [
        el('td', {}, [el('b', { text: x.q }), el('br'), el('span', { class: 'note', text: x.a.setName })]),
        el('td', { text: subOf(own) }),
        el('td', {}, [subOf(pick) + (pick !== own ? ' (different skill)' : ''), el('br'), el('span', { class: 'note', text: reasons[x.r.why.reason] || '' })]),
        el('td', { class: 'note', text: x.r.rt ? x.r.rt + (x.r.rtBefore ? ' (' + x.r.rtBefore + ' before answering)' : '') : '–' }),
        el('td', { style: 'white-space:nowrap' }, [
          el('button', { class: 'btn small', type: 'button', disabled: !writable(), onclick: function () { confirmWhy(x.a, x.q, pick).then(function () { C.flash('Confirmed: ' + x.q + ' counts under ' + subOf(pick) + '.'); }, function () {}); }, text: 'Confirm pick' }), ' ',
          el('button', { class: 'btn ghost small', type: 'button', onclick: function () { nav('drillResults', { assignmentId: x.a.id }); }, text: 'Results' })])
      ]));
    });
    box.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Question', 'Its sub-skill', 'Student’s pick', 'Rule taps', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    return box;
  }
  function skillSection(wrap, all, sid) {
    var sk = skillTotals(all.filter(function (a) { return a.status === 'done'; }));
    wrap.appendChild(el('div', { class: 'spread', style: 'align-items:baseline;margin-top:8px' }, [el('h3', { text: 'Sub-skills across finished drills' }), el('span', { class: 'note', text: 'Includes topic drills. A miss counts under the instructor-confirmed sub-skill, else the question’s own; a blank counts as missed.' })]));
    if (!sk.length) { wrap.appendChild(el('p', { class: 'muted', text: 'Results appear here once a drill is finished.' })); return wrap; }
    var t2 = el('tbody');
    sk.forEach(function (r) {
      var pct = Math.round(100 * r.right / r.n);
      t2.appendChild(el('tr', {}, [el('td', { class: 'note', text: r.group }), el('td', { text: r.sub }), el('td', { class: 'num', text: String(r.n) }), el('td', { class: 'num', text: String(r.right) }),
        el('td', {}, [el('div', { class: 'row', style: 'gap:8px;flex-wrap:nowrap' }, [el('div', { class: 'bar', style: 'flex:1' }, [el('i', { style: 'width:' + pct + '%' })]), el('span', { class: 'note', style: 'width:38px;text-align:right', text: pct + '%' })])]),
        el('td', { class: 'num', text: r.taps ? String(r.taps) : '–' }), el('td', { class: 'num', text: r.pending ? String(r.pending) : '–' }),
        el('td', { class: 'note', text: C.fmtDate(r.last) })]));
    });
    wrap.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['AH&A group', 'Sub-skill', 'Answered', 'Right', 'Share right', 'Rule taps', 'Awaiting review', 'Last drilled'].map(function (h, i) { return el('th', { class: i === 2 || i === 3 || i === 5 || i === 6 ? 'num' : null, text: h }); }))]), t2])]));
    var weak = sk.filter(function (r) { return r.n >= 3; }).sort(function (a, b) { return a.right / a.n - b.right / b.n || b.n - a.n; }).slice(0, 2).filter(function (r) { return r.right / r.n < 0.8; });
    if (weak.length) {
      var sec = weak[0].section;
      weak = weak.filter(function (r) { return r.section === sec; });
      wrap.appendChild(el('div', { class: 'card row', style: 'padding:12px 14px' }, [el('span', { style: 'flex:1 1 320px' }, ['Weakest so far: ', el('b', { text: weak.map(function (r) { return r.sub; }).join(' and ') }), '.']),
        el('button', { class: 'btn ghost', type: 'button', disabled: !writable(), onclick: function () { openBuilder(null, { section: sec, subs: weak.map(function (r) { return r.sub; }), forStudent: sid, count: 10 }); }, text: 'Build a set from these' })]));
    }
    return wrap;
  }
  function skillTotals(asgs) {
    var by = {};
    asgs.forEach(function (a) {
      a.items.forEach(function (q) {
        var it = item(q); if (!it) return;
        var r = (a.responses || {})[q], ck = countKey(it, r), keys = [ck];
        /* Dec 11: an "equal" ACT question (two tags, half and half) counts under both, unless the instructor confirmed one */
        if (it.equal && !(r && r.whyConfirmed) && it.secondary && it.secondary !== 'None') { var k2 = findKey(it.secondary, secOf(it), it.group); if (k2 && k2 !== ck) keys.push(k2); }
        keys.forEach(function (kk) {
          var gname = groupOfKey(kk), sname = subOf(kk), k = sname + '|' + gname;
          if (!by[k]) by[k] = { sub: sname, group: gname, section: secOf(it), n: 0, right: 0, last: '', pending: 0, taps: 0 };
          if (r && !r.ok && r.why && !r.whyConfirmed) by[k].pending++;
          if (r && r.rt) by[k].taps++;
          by[k].n++; if (r && r.ok) by[k].right++;
          var d = (a.finishedAt || '').slice(0, 10); if (d > by[k].last) by[k].last = d;
        });
      });
    });
    var order = {}; ['RW', 'Math'].forEach(function (s, si) { groupsFor(s).forEach(function (g, gi) { g.subskills.forEach(function (x, xi) { order[g.group + '|' + x] = si * 1e4 + gi * 100 + xi; }); }); });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (order[a.group + '|' + a.sub] || 0) - (order[b.group + '|' + b.sub] || 0); });
  }
  function resetAsg(a) {
    C.confirmBox('Reset "' + a.setName + '"?', 'This clears the answers and time so the student can take it again from the start.').then(function (yes) {
      if (!yes) return;
      save('assignments/' + a.id, Object.assign(strip(a), { status: 'assigned', responses: {}, pos: 0, startedAt: null, finishedAt: null, right: null, elapsed: 0, released: false, updatedAt: new Date().toISOString() })).catch(function () {});
    });
  }
  function unassign(a) {
    C.confirmBox('Unassign "' + a.setName + '"?', a.status === 'assigned' ? 'The student has not started it.' : 'Its answers and results are deleted too.').then(function (yes) {
      if (yes) C.db().doc('assignments/' + a.id).delete().catch(function (e) { C.flash(C.writeErr(e)); });
    });
  }

  /* ---------- drill player ---------- */
  var PL = null;   // { a, resp, pos, t0, review, preview, back }
  var tick = null;
  function startPlay(aid, opts) {
    var a = asgById(aid); if (!a) return;
    opts = opts || {};
    PL = { a: a, resp: JSON.parse(JSON.stringify(a.responses || {})), pos: opts.pos != null ? opts.pos : (a.pos || 0), t0: Date.now(), review: !!opts.review, back: opts.back || 'student' };
    if (!PL.review && a.status === 'assigned') { a.status = 'in_progress'; a.startedAt = new Date().toISOString(); persist(); }
    nav('drillPlay', { assignmentId: aid, studentId: a.studentId });
  }
  function R(q) { return PL.resp[q] || (PL.resp[q] = {}); }
  function stopClock() { if (PL && !PL.review && PL.t0) { var q = PL.a.items[PL.pos]; R(q).sec = (R(q).sec || 0) + (Date.now() - PL.t0) / 1000; PL.t0 = Date.now(); } }
  function elapsedNow() { var t = 0; Object.keys(PL.resp).forEach(function (q) { t += PL.resp[q].sec || 0; }); return t + (PL.review ? 0 : (Date.now() - PL.t0) / 1000); }
  function persist(extra) {
    if (!PL || PL.preview || PL.review || (PL.a.status === 'done' && !extra)) return Promise.resolve();
    var a = PL.a, rec = Object.assign(strip(a), { responses: PL.resp, pos: PL.pos, status: a.status, startedAt: a.startedAt || new Date().toISOString(), elapsed: Math.round(elapsedNow()), updatedAt: new Date().toISOString() }, extra || {});
    return save('assignments/' + a.id, rec).catch(function () {});
  }
  function goTo(i) { stopClock(); PL.pos = Math.max(0, Math.min(PL.a.items.length - 1, i)); persist(); C.render(); var m = document.getElementById('main'); if (m) m.scrollTop = 0; }
  function canSeeAnswers() { return PL.review && (PL.a.feedback !== 'review' || PL.a.released || PL.instructor); }
  function finish() {
    stopClock();
    var blank = PL.a.items.filter(function (q) { var r = PL.resp[q]; return !r || r.a == null || String(r.a).trim() === ''; }).length;
    var go = function () {
      PL.a.items.forEach(function (q) { var it = item(q), r = R(q); r.ok = !!(it && r.a != null && P().isRight(it, r.a)); });
      if (PL.preview) { PL.a.responses = PL.resp; PL.a.status = 'done'; nav('drillDone'); return; }
      PL.a.status = 'done';
      var right = PL.a.items.filter(function (q) { return PL.resp[q].ok; }).length, fin = new Date().toISOString();
      PL.a.finishedAt = fin; PL.a.right = right;
      PL.finished = Object.assign({}, PL.a, { responses: JSON.parse(JSON.stringify(PL.resp)), status: 'done', finishedAt: fin, right: right });
      persist({ status: 'done', finishedAt: fin, right: right }).then(function () { nav('drillDone', { assignmentId: PL.a.id }); });
    };
    if (blank) C.confirmBox('Finish the drill?', blank + (blank === 1 ? ' question is' : ' questions are') + ' not answered and will count as missed.').then(function (yes) { if (yes) go(); });
    else go();
  }
  function exitPlay() {
    stopClock();
    var back = PL.back, sid = PL.a.studentId;
    persist().then(function () { PL = null; if (back === 'drillEdit') nav('drillEdit'); else if (back === 'drillResults') nav('drillResults'); else nav('student', { studentId: sid }); });
  }
  function renderPlayer(target) {
    if (!PL) { nav('home'); return; }
    var a = PL.a, n = a.items.length, q = a.items[PL.pos], it = item(q), r = R(q), parts = P();
    var showFeedback = PL.review ? canSeeAnswers() : (a.feedback === 'each' && r.ck);
    var locked = PL.review || (a.feedback === 'each' && r.ck);
    var lim = limitSec(a);
    var box = el('div', { class: 'dr-player' });
    var clockTxt = el('b', { id: 'dr-clock' });
    var hideBtn = el('button', { type: 'button', class: 'btn ghost small', onclick: function () { PL.hideClock = !PL.hideClock; C.render(); }, text: PL.hideClock ? 'Show' : 'Hide' });
    box.appendChild(el('header', { class: 'dr-top' }, [
      el('div', { class: 'stack', style: 'gap:0' }, [el('b', { text: a.setName + (PL.review ? ' · review' : PL.preview ? ' · preview' : '') }),
        el('span', { class: 'note', text: (studentName(a.studentId) || (PL.preview ? 'Preview: nothing is saved' : '')) + (PL.review ? '' : ' · ' + timingLabel(a) + (a.timing === 'untimed' ? ' (time is recorded)' : '')) })]),
      PL.review ? el('span') : el('div', { class: 'dr-clock' }, [clockTxt, hideBtn]),
      el('button', { class: 'btn ghost small', type: 'button', onclick: PL.review ? closeReview : exitPlay, text: PL.review ? 'Close review' : 'Save and exit' })
    ]));
    if (!it) {
      box.appendChild(el('p', { style: 'padding:24px', text: 'Question ' + q + ' is not in the bank any more.' }));
    } else {
      var math = parts.isMath(it), solo = math && !it.stimulus;
      var qcol = el('section', { class: 'dr-q' + (solo ? ' solo' : '') });
      qcol.appendChild(el('div', { class: 'dr-qbar' }, [el('span', { class: 'dr-qnum', text: String(PL.pos + 1) }),
        PL.review ? el('span', { class: 'note', style: 'padding:0 12px', text: it.primary + ' · ' + (isACT(it) ? 'ACT ' + it.form : it.ahaDifficulty) + ' · ' + fmtTime(r.sec) }) :
        el('span', { class: 'row', style: 'gap:6px' }, [math && root.FormulaBank && PL.a.formulas ? root.FormulaBank.button(isACT(it) ? 'ACT' : 'SAT', 'dr-rule') : null, math && root.FormulaBank && !isACT(it) && it.format === 'SPR' ? root.FormulaBank.sprButton('dr-rule') : null, math && root.FormulaBank && !isACT(it) ? root.FormulaBank.refButton('dr-rule') : null, math && root.AHADesmos ? root.AHADesmos.button(isACT(it) ? 'ACT' : 'SAT', 'dr-rule') : null,
          el('button', { type: 'button', class: 'dr-rule', 'aria-pressed': String(!!(PL.rule && PL.rule[q])), 'aria-label': 'Show the rule for this topic', onclick: function () {
            PL.rule = PL.rule || {}; PL.rule[q] = !PL.rule[q];
            if (PL.rule[q]) { r.rt = (r.rt || 0) + 1; if ((r.a == null || r.a === '') && !r.ck) r.rtBefore = (r.rtBefore || 0) + 1; persist(); }
            C.render(); }, text: 'Rule' }),
          el('button', { type: 'button', class: 'dr-mark', 'aria-pressed': String(!!r.mk), onclick: function () { r.mk = !r.mk; persist(); C.render(); } }, [markIcon(!!r.mk), r.mk ? 'Marked for review' : 'Mark for review'])])]));
      if (!PL.review && PL.rule && PL.rule[q]) qcol.appendChild(el('div', { class: 'dr-rulebox' }, [el('div', { class: 'note', style: 'text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px', text: 'Rule · ' + it.primary }), quickBox(keyOf(it))]));
      if (solo) parts.figures(it).forEach(function (f) { qcol.appendChild(f); });
      qcol.appendChild(parts.rich(it.stem));
      if (isACT(it) && it.stemAdded) qcol.appendChild(el('p', { class: 'note', style: 'margin:-6px 0 0', text: 'Question wording added by AH&A (older ACT forms print no question here).' }));
      qcol.appendChild(choicesFor(it, r, locked, showFeedback));
      if (!PL.review && a.feedback === 'each' && !r.ck) {
        qcol.appendChild(el('div', {}, [el('button', { class: 'btn', type: 'button', id: 'dr-check', disabled: !(r.a != null && String(r.a).trim()), onclick: function () { stopClock(); r.ck = true; r.ok = parts.isRight(it, r.a);
          if (!r.ok && a.timing === 'untimed' && !r.popShown) { r.popShown = true; openWhy(q); }
          persist(); C.render(); }, text: 'Check answer' })]));
      }
      if (showFeedback) {
        var ok = parts.isRight(it, r.a), ans = it.format === 'SPR' ? parts.sprAnswer(it) : letterOf(it, it.answer);
        qcol.appendChild(el('div', { class: 'dr-result' }, [
          el('p', { style: 'margin:0 0 8px;font-weight:700', text: r.a == null || String(r.a).trim() === '' ? 'Not answered. The answer is ' + ans + '.' : ok ? 'Right.' : 'Not quite. The answer is ' + ans + '.' }),
          !ok ? el('div', { class: 'row', style: 'margin:0 0 8px' }, [el('button', { type: 'button', class: 'btn ghost small', onclick: function () { openWhy(q); }, text: r.why ? 'Why I missed it · ' + subOf(r.why.sub) : 'Why I missed it' }),
            r.whyConfirmed ? el('span', { class: 'note', text: 'Instructor: counted under ' + subOf(r.whyConfirmed.sub) }) : r.why ? el('span', { class: 'note', text: 'Waiting for your instructor to confirm' }) : null]) : null,
          isACT(it) ? el('p', { class: 'note', style: 'margin:0', text: 'ACT does not publish explanations. Sub-skill: ' + it.primary + (it.secondary && it.secondary !== 'None' ? (it.equal ? ' and ' : ' (also ') + it.secondary + (it.equal ? '' : ')') : '') + '.' + labelText(it) }) : parts.rich(it.rationale)]));
      } else if (PL.review && !canSeeAnswers()) {
        qcol.appendChild(el('p', { class: 'note', text: 'Answers and explanations open after your instructor reviews this drill.' }));
      }
      var body = el('div', { class: 'dr-body' });
      if (!solo) {
        var pass = el('section', { class: 'dr-passage' });
        if (isACT(it)) {
          PL.full = PL.full || {};
          var showFull = !it.excerpt || PL.full[q];
          pass.appendChild(el('div', { class: 'note', style: 'margin-bottom:8px', text: it.sourceLabel }));
          if (it.title) pass.appendChild(el('h2', { style: 'margin:0 0 6px;font-size:16px', text: it.title }));
          if (it.excerpt) pass.appendChild(el('p', { class: 'note', style: 'margin:0 0 12px' }, [showFull ? 'Full passage. ' : 'The sentence with the underline, with one sentence before and after. ',
            el('button', { type: 'button', class: 'btn ghost small', onclick: function () { PL.full[q] = !PL.full[q]; C.render(); }, text: showFull ? 'Show the excerpt' : 'Show full passage' })]));
          pass.appendChild(parts.rich(showFull ? it.full : it.stimulus, 'qb-text dr-act'));
        } else {
          parts.figures(it).forEach(function (f) { pass.appendChild(f); });
          /* Dec 15: Parts of speech switch on tagged SAT grammar questions; the blank stays blank until the answer is shown */
          var P_ = root.POS, posOk = P_ && !math && (P_.ready() ? P_.has(it.id) : (P_.load(function () { if (PL) C.render(); }), false));
          if (posOk) pass.appendChild(P_.toggle(function () { C.render(); }));
          if (posOk && P_.on()) pass.appendChild(P_.passage(it.id, !!showFeedback));
          else if (it.stimulus || !math) pass.appendChild(parts.rich(it.stimulus, it.verse ? 'qb-text qb-verse' : 'qb-text'));
        }
        body.appendChild(pass);
      }
      body.appendChild(qcol);
      box.appendChild(body);
    }
    if (PL.pop && PL.pop.q === q && it) box.appendChild(whyDialog(it, r));
    var navq = el('div', { class: 'dr-navq', role: 'group', 'aria-label': 'Questions' });
    a.items.forEach(function (qq, i) {
      var rr = PL.resp[qq] || {}, ans = rr.a != null && String(rr.a).trim() !== '';
      var cls = 'dr-nb' + (ans ? ' done' : '') + (i === PL.pos ? ' cur' : '') + (rr.mk ? ' mk' : '');
      var shown = PL.review ? canSeeAnswers() : (a.feedback === 'each' && rr.ck);
      if (shown) cls += rr.ok || (PL.review && item(qq) && P().isRight(item(qq), rr.a)) ? ' ok' : ' no';
      navq.appendChild(el('button', { type: 'button', class: cls, 'aria-current': i === PL.pos ? 'true' : null,
        'aria-label': 'Question ' + (i + 1) + (ans ? ', answered' : ', not answered') + (rr.mk ? ', marked for review' : ''), onclick: function () { goTo(i); }, text: String(i + 1) }));
    });
    var last = PL.pos >= n - 1;
    box.appendChild(el('footer', { class: 'dr-bottom' }, [
      el('span', { class: 'note', text: 'Question ' + (PL.pos + 1) + ' of ' + n }),
      navq,
      el('div', { class: 'row' }, [
        el('button', { class: 'btn ghost', type: 'button', disabled: PL.pos === 0, onclick: function () { goTo(PL.pos - 1); }, text: 'Back' }),
        last && !PL.review ? el('button', { class: 'btn', type: 'button', onclick: finish, text: 'Finish' }) : el('button', { class: 'btn', type: 'button', disabled: last, onclick: function () { goTo(PL.pos + 1); }, text: 'Next' })
      ])
    ]));
    var focusSpr = document.activeElement && document.activeElement.id === 'dr-spr';
    target.appendChild(box);
    if (focusSpr) { var s = document.getElementById('dr-spr'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
    function paint() {
      var c = document.getElementById('dr-clock'); if (!c || !PL || PL.review) return;
      if (PL.hideClock) { c.textContent = '––:––'; return; }
      var e = elapsedNow();
      c.textContent = lim ? (e <= lim ? fmtTime(lim - e) : 'Time is up · +' + fmtTime(e - lim)) : fmtTime(e);
    }
    paint();
    clearInterval(tick);
    if (!PL.review) tick = setInterval(function () { if (!document.getElementById('dr-clock')) { clearInterval(tick); return; } paint(); }, 1000);
  }
  function openWhy(q) {
    var it = item(q), r = R(q); if (!it) return;
    PL.pop = { q: q, tab: r.why && r.why.sub ? r.why.sub : keyOf(it), reason: r.why ? r.why.reason : null, other: '' };
    C.render();
  }
  function whyTabs(it) {
    var tabs = [keyOf(it)];
    if (it.secondary && it.secondary !== 'None') { var k2 = findKey(it.secondary, secOf(it), it.group); if (k2 && tabs.indexOf(k2) < 0) tabs.push(k2); }
    groupsFor(secOf(it)).forEach(function (g) { if (g.group !== it.group) return; g.subskills.forEach(function (x) { var k = g.group + ' › ' + x; if (tabs.length < 3 && tabs.indexOf(k) < 0) tabs.push(k); }); });
    return tabs;
  }
  function whyDialog(it, r) {
    var p = PL.pop, tabs = whyTabs(it), other = tabs.indexOf(p.tab) < 0;
    var allKeys = []; groupsFor(secOf(it)).forEach(function (g) { g.subskills.forEach(function (x) { allKeys.push(g.group + ' › ' + x); }); });
    var close = function () { PL.pop = null; C.render(); };
    var dlg = el('div', { class: 'dr-pop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dr-pop-t', onkeydown: function (e) { if (e.key === 'Escape') close(); } });
    var right = letterOf(it, it.answer), mine = r.a != null && r.a !== '' ? letterOf(it, r.a) : null;
    dlg.appendChild(el('div', { class: 'dr-pop-h' }, [
      el('div', {}, [el('h2', { id: 'dr-pop-t', text: 'Not this time: the answer is ' + right }), el('div', { class: 'note', text: (mine ? 'You chose ' + mine + '. ' : 'Not answered. ') + 'Question ' + (PL.a.items.indexOf(PL.pop.q) + 1) + (isACT(it) ? ' · ' + it.form + ' English ' + it.q : '') })]),
      el('button', { type: 'button', class: 'btn ghost small', 'aria-label': 'Close', onclick: close, text: '✕' })]));
    dlg.appendChild(el('div', { role: 'tablist', 'aria-label': 'Sub-skills', class: 'dr-pop-tabs' }, tabs.map(function (k, i) {
      return el('button', { role: 'tab', type: 'button', 'aria-selected': String(p.tab === k), onclick: function () { p.tab = k; C.render(); } }, [subOf(k), i === 0 ? el('span', { class: 'note', text: ' · best match' }) : null]);
    }).concat([el('button', { role: 'tab', type: 'button', 'aria-selected': String(other), onclick: function () { p.tab = p.other || ''; C.render(); }, text: 'Something else' })])));
    var body = el('div', { class: 'dr-pop-b' });
    if (other) {
      body.appendChild(el('label', {}, ['Which sub-skill?', el('select', { onchange: function (e) { p.other = p.tab = e.target.value; C.render(); } },
        [el('option', { value: '', text: 'Choose…' })].concat(allKeys.map(function (k) { return el('option', { value: k, selected: k === p.tab, text: groupOfKey(k) + ' › ' + subOf(k) }); })))]));
    }
    if (p.tab) {
      body.appendChild(quickBox(p.tab));
      var L = lessonQuick(p.tab);
      if (L && root.Topics && !PL.preview) body.appendChild(el('button', { type: 'button', class: 'tp-link', style: 'font-size:14px', onclick: function () { stopClock(); persist(); var id = L.lesson.id; PL.pop = null; root.Topics.open(id); }, text: 'Open the lesson page' }));
    }
    body.appendChild(el('fieldset', { class: 'dr-why' }, [el('legend', { text: 'Why I missed it' })].concat(WHY.map(function (w) {
      return el('label', { class: 'dr-chk' }, [el('input', { type: 'radio', name: 'dr-why', checked: p.reason === w[0], onchange: function () { p.reason = w[0]; } }), w[1]]);
    }))));
    body.appendChild(el('p', { class: 'note', style: 'margin:0', text: 'Your choice is saved with this miss. Your instructor confirms it; until then the miss counts under the best match.' }));
    dlg.appendChild(body);
    var sid = PL.a.studentId;
    dlg.appendChild(el('div', { class: 'dr-pop-f' }, [
      el('button', { type: 'button', class: 'btn ghost', disabled: PL.preview || !sid || !writable() || !p.tab ? true : null, onclick: function () { drillThis(p.tab, sid, p.q); }, text: 'Drill this skill (5 questions)' }),
      el('button', { type: 'button', class: 'btn', disabled: !p.tab ? true : null, onclick: function () {
        r.why = { sub: p.tab, reason: p.reason || null, at: new Date().toISOString() };
        PL.pop = null;
        if (PL.review && !PL.preview && PL.a.id) { var a0 = asgById(PL.a.id); if (a0) { var resp = JSON.parse(JSON.stringify(a0.responses || {})); resp[p.q] = Object.assign({}, resp[p.q] || {}, { why: r.why }); save('assignments/' + a0.id, Object.assign(strip(a0), { responses: resp, updatedAt: new Date().toISOString() })).catch(function () {}); } }
        else persist();
        C.render(); }, text: 'Save and continue' })]));
    var wrap = el('div', { class: 'dr-pop-wrap' }, [dlg]);
    setTimeout(function () { var t = dlg.querySelector('[aria-selected="true"]'); if (t && !dlg.contains(document.activeElement)) t.focus(); }, 0);
    return wrap;
  }
  /* "Drill this skill": a 5-question set the student assigns to themselves. Dec 15 (Brendan): from the same test as the missed
     question (an ACT miss drills ACT questions, an SAT miss SAT questions). */
  function drillThis(key, sid, qid) {
    var sub = subOf(key), sec = PL ? PL.a.section : 'RW', missed = qid ? item(qid) : null, act = !!(missed && isACT(missed));
    var b = freshBuilder({ section: sec, subs: [sub], count: 5, forStudent: sid }); b.useACT = !missed || act; b.useSAT = !missed || !act;
    var items = pickItems(b);
    if (!items.length) { C.flash('No unanswered questions left for ' + sub + '.'); return; }
    var now = new Date().toISOString();
    var rec = { setId: null, setName: 'Drill this skill: ' + sub, section: sec, items: items, timing: 'untimed', customMinutes: null, feedback: 'each', studentId: sid,
      assignedOn: C.today(), due: null, status: 'assigned', responses: {}, pos: 0, startedAt: null, finishedAt: null, right: null, elapsed: 0, released: false,
      selfAssigned: true, fromSub: key, createdAt: now, updatedAt: now };
    C.db().collection('assignments').doc().set(rec).then(function () { C.flash('Added “Drill this skill: ' + sub + '” (' + items.length + ' questions) to the student’s drills.'); }).catch(function (e) { C.flash(C.writeErr(e)); });
  }
  function confirmWhy(a, q, key) {
    var resp = JSON.parse(JSON.stringify(a.responses || {}));
    var u = C.user() && C.user().id ? C.user().id() : Promise.resolve(null);
    return Promise.resolve(u).then(function (uid) {
      resp[q] = Object.assign({}, resp[q] || {}, { whyConfirmed: { sub: key, by: uid || null, at: new Date().toISOString() } });
      return save('assignments/' + a.id, Object.assign(strip(a), { responses: resp, updatedAt: new Date().toISOString() }));
    });
  }
  function markIcon(on) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', '14'); s.setAttribute('height', '16'); s.setAttribute('viewBox', '0 0 14 16'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M2 1h10v14l-5-4-5 4z'); p.setAttribute('fill', on ? 'currentColor' : 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.5');
    s.appendChild(p); return s;
  }
  function studentName(id) { var s = C.students().filter(function (x) { return x.id === id; })[0]; return s && s.name; }
  function choicesFor(it, r, locked, showFeedback) {
    var parts = P();
    if (it.format === 'SPR') {
      var inp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', maxlength: '6', value: r.a || '', disabled: locked ? true : null,
        oninput: function (e) { r.a = e.target.value; var b = document.getElementById('dr-check'); if (b) b.disabled = !e.target.value.trim(); var nb = document.querySelector('.dr-nb.cur'); if (nb) nb.classList.toggle('done', !!e.target.value.trim()); },
        onchange: function () { persist(); } });
      inp.id = 'dr-spr';
      return el('div', { class: 'qb-spr' }, [el('label', { for: 'dr-spr', text: 'Your answer' }), inp, el('span', { class: 'note', text: 'A number, decimal or fraction, like 3.5 or 7/2.' })]);
    }
    var box = el('div', { class: 'qb-choices' + (it.choiceFigs ? ' pics' : ''), role: 'group', 'aria-label': 'Answer choices' });
    ['A', 'B', 'C', 'D', 'E'].forEach(function (k) {
      if (it.choices[k] == null) return;
      var cls = 'qb-choice', mark = null;
      if (showFeedback) { if (k === it.answer) { cls += ' right'; mark = 'Correct answer'; } else if (k === r.a) { cls += ' wrong'; mark = 'Your answer'; } }
      var bodyN;
      if (it.choiceFigs && it.choiceFigs[k]) {
        var im = el('img', { src: parts.figSrc(it.choiceFigs[k]), alt: 'Choice ' + k + ' (picture from the question)' });
        im.addEventListener('load', function () { im.style.width = Math.min(230, Math.round(im.naturalWidth * 0.55)) + 'px'; });
        bodyN = el('span', {}, [im]);
      } else bodyN = parts.richInline(it.choices[k], el('span'));
      box.appendChild(el('button', { type: 'button', class: cls, 'aria-pressed': String(r.a === k), disabled: locked ? true : null,
        onclick: function () { r.a = r.a === k ? null : k; persist(); C.render(); } }, [el('span', { class: 'qb-letter', text: letterOf(it, k) + '.' }), bodyN, mark ? el('span', { class: 'qb-mark', text: mark }) : el('span')]));
    });
    return box;
  }
  function openReview(aid, pos, back, instructor, obj) {
    var a = obj || asgById(aid); if (!a) return;
    PL = { a: a, resp: JSON.parse(JSON.stringify(a.responses || {})), pos: pos || 0, t0: null, review: true, back: back, instructor: !!instructor };
    nav('drillPlay', { assignmentId: aid, studentId: a.studentId });
  }
  function closeReview() { var back = PL.back, aid = PL.a.id, sid = PL.a.studentId, prev = PL.preview; PL = null; if (prev) nav('drillEdit'); else if (back === 'drillResults') nav('drillResults', { assignmentId: aid }); else if (back === 'drillDone') nav('drillDone', { assignmentId: aid }); else nav('student', { studentId: sid }); }

  /* ---------- finished (student) ---------- */
  /* Right after Finish the database may not have echoed the saved answers yet: use the copy kept at Finish until it does. */
  var lastFinished = null;
  function doneAssignment() {
    if (PL && PL.preview && PL.a.status === 'done') return PL.a;
    if (PL && PL.finished) { lastFinished = PL.finished; PL = null; }
    var d = asgById(C.state.assignmentId);
    if (d && d.status === 'done') return d;
    return lastFinished && lastFinished.id === C.state.assignmentId ? lastFinished : d;
  }
  function renderDone(target) {
    var a = doneAssignment(); if (!a) { nav('home'); return; }
    var resp = a.responses || {}, right = a.items.filter(function (q) { return resp[q] && resp[q].ok; }).length;
    var hidden = a.feedback === 'review' && !a.released;
    var wrap = el('div', { class: 'dr-done' });
    var nm = studentName(a.studentId);
    wrap.appendChild(el('div', { class: 'stack', style: 'gap:6px' }, [
      el('span', { class: 'note', text: a.setName + (a.finishedAt ? ' · finished ' + C.fmtDate(a.finishedAt.slice(0, 10)) : '') + (a.id === '_preview' ? ' · preview' : '') }),
      el('h1', { style: 'font-size:28px', text: hidden ? 'Done' + (nm ? ', ' + nm : '') + '. Your instructor will go over it with you.' : 'Nice work' + (nm ? ', ' + nm : '') + '. You got ' + right + ' of ' + a.items.length + '.' }),
      el('span', { class: 'muted', text: minutes(elapsedOf(a)).replace('–', '0 min') + ' in all.' + (a.id === '_preview' ? '' : ' Your instructor will see these results.') })
    ]));
    if (!hidden) {
      var sk = skillTotals([a]);
      wrap.appendChild(el('div', { class: 'dr-tiles' }, sk.map(function (r) {
        var pct = Math.round(100 * r.right / r.n);
        return el('div', { class: 'dr-tile' }, [el('span', { class: 'note', text: r.sub }), el('b', { text: r.right + ' / ' + r.n }), el('div', { class: 'bar' }, [el('i', { style: 'width:' + pct + '%' })])]);
      })));
      var missed = a.items.map(function (q, i) { return [q, i]; }).filter(function (x) { return !(resp[x[0]] && resp[x[0]].ok); });
      if (missed.length) {
        var tb = el('tbody');
        missed.forEach(function (x) {
          var it = item(x[0]), r = resp[x[0]] || {};
          tb.appendChild(el('tr', {}, [el('td', { class: 'num', text: String(x[1] + 1) }), el('td', { text: it ? it.primary : '–' }),
            el('td', { text: r.a == null || String(r.a).trim() === '' ? 'blank' : String(r.a) }), el('td', { text: it ? (it.format === 'SPR' ? P().sprAnswer(it) : it.answer) : '–' }),
            el('td', {}, [el('button', { class: 'btn ghost small', type: 'button', onclick: function () { reviewFromDone(a, x[1]); }, text: 'Look again' })])]));
        });
        wrap.appendChild(el('section', { class: 'stack', style: 'gap:10px' }, [el('h2', { text: 'Questions you missed' }),
          el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['#', 'Sub-skill', 'Yours', 'Answer', ''].map(function (h) { return el('th', { text: h }); }))]), tb])])]));
      } else wrap.appendChild(el('p', { text: 'No misses. Every question right.' }));
    }
    wrap.appendChild(el('div', { class: 'row' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () { if (a.id === '_preview') { PL = null; nav('drillEdit'); } else nav('student', { studentId: a.studentId }); }, text: a.id === '_preview' ? 'Back to the set' : 'Done' }),
      hidden ? null : el('button', { class: 'btn ghost', type: 'button', onclick: function () { reviewFromDone(a, 0); }, text: 'Review all ' + a.items.length + ' questions' })
    ]));
    target.appendChild(wrap);
  }
  function reviewFromDone(a, pos) {
    if (a.id === '_preview') { PL = { preview: true, a: a, resp: a.responses, pos: pos, t0: null, review: true, back: 'drillEdit', instructor: true }; nav('drillPlay'); return; }
    openReview(a.id, pos, 'drillDone', false, a);
  }

  /* ---------- results (instructor) ---------- */
  function renderResults(target) {
    var a = asgById(C.state.assignmentId); if (!a) { nav('home'); return; }
    var resp = a.responses || {}, lim = limitSec(a), el_ = elapsedOf(a);
    var wrap = el('div', { class: 'stack' });
    wrap.appendChild(el('div', { class: 'spread' }, [
      el('div', { class: 'stack', style: 'gap:4px' }, [
        el('span', { class: 'note' }, [el('a', { href: '#', onclick: function (e) { e.preventDefault(); nav('student', { studentId: a.studentId }); }, text: studentName(a.studentId) || 'Student' }), ' / Drill results']),
        el('h1', { text: a.setName }),
        el('span', { class: 'muted', text: secName(a.section) + ' · ' + a.items.length + ' questions · ' + timingLabel(a) + ' · assigned ' + C.fmtDate(a.assignedOn) + (a.finishedAt ? ' · finished ' + C.fmtDate(a.finishedAt.slice(0, 10)) : '') })
      ]),
      el('div', { class: 'row' }, [
        a.feedback === 'review' && !a.released ? el('button', { class: 'btn', type: 'button', disabled: !writable(), onclick: function () { save('assignments/' + a.id, Object.assign(strip(a), { released: true, updatedAt: new Date().toISOString() })).catch(function () {}); }, text: 'Open explanations to the student' }) : null,
        el('button', { class: 'btn ghost', type: 'button', onclick: function () { openReview(a.id, 0, 'drillResults', true); }, text: 'Go through the questions' }),
        el('button', { class: 'btn ghost', type: 'button', disabled: !writable(), onclick: function () { resetAsg(a); }, text: 'Reset' })
      ])
    ]));
    var right = scoreOf(a);
    wrap.appendChild(el('div', { class: 'tiles' }, [C.tile(right, 'right of ' + a.items.length, true), C.tile(Math.round(100 * right / a.items.length) + '%', 'share right'),
      C.tile(minutes(el_), lim ? 'time (limit ' + minutes(lim) + ')' : 'time'), C.tile(a.items.length ? Math.round(el_ / a.items.length) + ' s' : '–', 'a question')]));
    var sk = skillTotals([a]);
    var t1 = el('tbody');
    sk.forEach(function (r) { var pct = Math.round(100 * r.right / r.n); t1.appendChild(el('tr', {}, [el('td', { class: 'note', text: r.group }), el('td', { text: r.sub }), el('td', { class: 'num', text: r.right + ' / ' + r.n }), el('td', {}, [el('div', { class: 'row', style: 'gap:8px;flex-wrap:nowrap' }, [el('div', { class: 'bar', style: 'flex:1' }, [el('i', { style: 'width:' + pct + '%' })]), el('span', { class: 'note', style: 'width:38px;text-align:right', text: pct + '%' })])])])); });
    wrap.appendChild(el('h2', { text: 'By sub-skill' }));
    wrap.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['AH&A group', 'Sub-skill', 'Right', 'Share right'].map(function (h, i) { return el('th', { class: i === 2 ? 'num' : null, text: h }); }))]), t1])]));
    wrap.appendChild(el('h2', { text: 'Question by question' }));
    var t2 = el('tbody');
    a.items.forEach(function (q, i) {
      var it = item(q), r = resp[q] || {}, blank = r.a == null || String(r.a).trim() === '';
      var open = function () { openReview(a.id, i, 'drillResults', true); };
      t2.appendChild(el('tr', { class: 'click', tabindex: '0', onclick: open, onkeydown: function (e) { if (e.key === 'Enter') open(); } }, [
        el('td', { class: 'num', text: String(i + 1) }), el('td', { class: 'dr-id', text: q }), el('td', { text: it ? it.primary : '–' }), el('td', { text: it ? it.ahaDifficulty : '–' }),
        el('td', { text: blank ? 'blank' : String(letterOf(it, r.a)) }), el('td', { text: it ? (it.format === 'SPR' ? P().sprAnswer(it) : letterOf(it, it.answer)) : '–' }),
        el('td', { style: 'font-weight:700', text: r.ok ? '✓' : '✗' }), el('td', { class: 'num', text: fmtTime(r.sec) }),
        el('td', { class: 'note', text: [r.mk ? 'marked' : null, r.ck ? 'checked' : null, r.rtBefore ? 'rule tapped' : null].filter(Boolean).join(', ') }),
        whyCell(a, q, it, r)
      ]));
    });
    wrap.appendChild(el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['#', 'Question', 'Sub-skill', 'Difficulty', 'Answer given', 'Key', 'Result', 'Time', 'Notes', 'Why missed (count under)'].map(function (h, i) { return el('th', { class: i === 0 || i === 7 ? 'num' : null, text: h }); }))]), t2])]));
    wrap.appendChild(el('p', { class: 'note', text: '✓ right · ✗ missed or blank · "checked" means the student checked the answer before moving on · click a row to see the question and explanation.' }));
    target.appendChild(wrap);
  }

  function whyCell(a, q, it, r) {
    var td = el('td', { onclick: function (e) { e.stopPropagation(); }, onkeydown: function (e) { e.stopPropagation(); } });
    if (!it || r.ok) return td;
    var reason = r.why && r.why.reason ? WHY.filter(function (w) { return w[0] === r.why.reason; })[0] : null;
    if (r.why) td.appendChild(el('div', { class: 'note', text: 'Student: ' + subOf(r.why.sub) + (reason ? ' · ' + reason[1] : '') }));
    var cur = r.whyConfirmed ? r.whyConfirmed.sub : (r.why ? r.why.sub : keyOf(it));
    var opts = []; groupsFor(secOf(it)).forEach(function (g) { g.subskills.forEach(function (x) { opts.push(g.group + ' › ' + x); }); });
    var sel = el('select', { 'aria-label': 'Count this miss under', style: 'max-width:220px' }, opts.map(function (k) { return el('option', { value: k, selected: k === cur, text: subOf(k) }); }));
    td.appendChild(el('div', { class: 'row instr-only', style: 'gap:6px;flex-wrap:nowrap' }, [sel,
      el('button', { type: 'button', class: 'btn small' + (r.whyConfirmed && r.whyConfirmed.sub === cur ? ' ghost' : ''), disabled: !writable() ? true : null,
        onclick: function () { confirmWhy(a, q, sel.value); }, text: r.whyConfirmed ? 'Update' : 'Confirm' })]));
    if (r.whyConfirmed) td.appendChild(el('div', { class: 'note', text: 'Confirmed: ' + subOf(r.whyConfirmed.sub) }));
    return td;
  }

  /* ---------- entry points ---------- */
  function render(view, target) {
    ensureStyle();
    if (needBank(target)) return;
    if (view === 'drills') return renderLibrary(target);
    if (view === 'drillEdit') return renderBuilder(target);
    if (view === 'drillPlay') return renderPlayer(target);
    if (view === 'drillDone') return renderDone(target);
    if (view === 'drillResults') return renderResults(target);
  }
  function section(sid) {
    ensureStyle();
    if (!BANK()) { var w = el('div'); needBank(w); return w; }
    return studentSection(sid);
  }
  /* for topics.js: pick questions for a topic drill and play or open results of an assignment */
  function pickFor(o) {
    var b = freshBuilder({ section: o.section, subs: o.subs, count: o.count, forStudent: o.forStudent || '', qtypes: o.qtypes, strats: o.strats });
    b.useSAT = o.useSAT !== false; b.useACT = !!o.useACT; b.excludeOtherSets = false;
    return pickItems(b);
  }
  function available4(o) { var b = freshBuilder({ section: o.section, subs: o.subs, forStudent: o.forStudent || '', qtypes: o.qtypes, strats: o.strats }); b.useSAT = o.useSAT !== false; b.useACT = !!o.useACT; b.withSecondary = !!o.withSecondary; return available(b, excluded(b)).length; }
  root.Drills = { init: function (ctx) { C = ctx; }, answeredBy: answeredBy, render: render, studentSection: section, pickFor: pickFor, availableFor: available4, play: function (id) { startPlay(id); },
    results: function (id) { nav('drillResults', { assignmentId: id }); }, scoreOf: function (a) { return scoreOf(a); }, answeredCount: function (a) { return answeredCount(a); },
    ready: function () { return !!BANK() && (!root.ACTItems || root.ACTItems.ready()); }, load: function (cb) { if (root.SATBank) root.SATBank.whenLoaded(function () { if (root.ACTItems) root.ACTItems.load().then(cb, cb); else cb(); }); }, isView: function (v) { return /^drill/.test(v); },
    leaving: function () { if (PL && !PL.review && !PL.preview && PL.a.status !== 'done') { stopClock(); persist(); } },
    _test: { nav: nav, startPlay: startPlay, pickItems: pickItems, freshBuilder: freshBuilder, B: function () { return B; }, PL: function () { return PL; } } };
})(this);
