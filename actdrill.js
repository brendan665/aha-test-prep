/* ACT questions for drills (Dec 2026): legacy ACT English questions tagged to AH&A sub-skills (testdata.json `aha`, Review Sheet
   "ACT-E legacy tags", confirmed Dec 4) shaped like question-bank items, so drills.js can pick, play and score them with SAT questions.
   ID: <form>-E<nn> (e.g. B04-E11). Legacy forms only (B04, Z04, F11, Z14, and the English sections of H31, Z18, F07 and E25); the enhanced forms stay for full practice tests.
   Context (Brendan, Dec 4): grammar questions show the underlined sentence plus one sentence before and after; Transitions, ACT-only
   (Production of Writing) questions and questions about a whole paragraph or essay show the full passage. Only the question's own
   underline shows; the passage's other underlines and numbers are hidden (approved with the Dec 4 screen drafts).
   Item fields beyond the bank's: program 'ACT', form, sec, q, letters (printed letters, A–D or F–J), stimulus (shown), full (passage),
   excerpt (bool), source (label). choices and answer use A–D internally.
   Dec 7 (Brendan): the 144 untagged legacy English questions (ACT-only topics: Writer's goal, Redundancy, Precise word choice …) come
   in too, as group 'ACT' with their ACT topic as the primary (key "ACT › Writer's goal/Objectives", the same key as their lesson page),
   so ACT-only topics can be assigned and drilled. They always show the full passage.
   Dec 11: topic-scan tags (testdata `drill`, `etags`): Relative pronouns, Paired constructions and Commonly confused words are ACT-only
   topics (group 'ACT') shown with the excerpt; `equal` (Brendan's "half and half") counts a question under both its tags; `labels` keeps
   the scan's rows (label, word pair, weight) for feedback.
   Dec 15: ACT Math (legacy B04, Z04, F11, Z14; Review Sheet "ACT-M legacy tags", tags in testdata `aha` with `qtype`) joins Math drills.
   ID <form>-M<nn>. Five choices, printed A–E or F–K, stored A–E. ACT-only Math topics (aha group 'ACT only') come in as group 'ACT'.
   Figures come from the form's `figs` (data URLs). */
(function (root) {
  'use strict';
  var FORMS = ['B04', 'Z04', 'F11', 'Z14', 'H31', 'Z18', 'F07', 'E25'];   /* H31, Z18 (English only) added Dec 14; F07, E25 Dec 15 */
  var items = null, byId = {}, loading = null;
  var FULL_GROUPS = ['Transitions', 'ACT only', 'ACT'];
  /* Dec 11: the ACT-only grammar topics from the topic scan read like the other grammar topics, so they show the excerpt */
  var EXCERPT_SUBS = ['Relative pronouns', 'Paired constructions', 'Commonly confused words'];

  function sentences(p) {
    /* split a paragraph into sentences; markers ⟦…⟧ stay with their words */
    var out = [];
    var s = p, i = 0, start = 0;
    for (i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '.' || ch === '?' || ch === '!') {
        var j = i + 1;
        while (j < s.length && /[.?!”"’)*]/.test(s[j])) j++;
        if (s.slice(j, j + 4) === '⟦/u⟧') j += 4;
        var rest = s.slice(j);
        var word = s.slice(start, i).split(/\s+/).pop();
        if (/^(Dr|Mr|Mrs|Ms|St|Mt|Jr|Sr|vs|U\.S|e\.g|i\.e|etc|no|No)$/.test(word.replace(/[^A-Za-z.]/g, ''))) continue;
        if (/^\s+(?=[“"(*⟦\[A-Z0-9])/.test(rest) || rest.trim() === '') { out.push(s.slice(start, j).trim()); start = j; i = j - 1; }
      }
    }
    if (s.slice(start).trim()) out.push(s.slice(start).trim());
    return out;
  }
  function shown(t, n, fix) {
    /* keep only question n's underline (as <u>); other underlined parts show their keyed (correct) wording, so the drill passage
       carries no other errors; boxed numbers and [A]-style insertion points are dropped */
    return t.replace(new RegExp('⟦u' + n + '⟧([\\s\\S]*?)⟦/u⟧', 'g'), '<u>$1</u>')
      .replace(/⟦u(\d+)⟧([\s\S]*?)⟦\/u⟧/g, function (m, k, x) { return fix ? fix(+k, x) : x; }).replace(/⟦a\d+⟧/g, '').replace(/\s*\[[A-D]\](?=\s|$)/g, '').replace(/[ \t]*⟦dot⟧/g, '.').replace(/[ \t]{2,}/g, ' ').trim();
  }
  function paragraphs(pas) {
    var out = [], label = null;
    (pas.paras || []).forEach(function (x) { var m = /^¶(\d+)$/.exec(x); if (m) { label = m[1]; return; } out.push({ label: label, text: x }); label = null; });
    return out;
  }
  var fixers = {};
  function fixer(td, F, form) {
    if (fixers[form]) return fixers[form];
    var key = {}; td.items.forEach(function (x) { if (x.form === form && x.sec === 'E') key[x.q] = x.ans; });
    var qs = {}; F.sections.E.questions.forEach(function (x) { qs[x.n] = x; });
    return (fixers[form] = function (k, orig) {
      var q = qs[k], a = key[k]; if (!q || !a) return orig;
      var c = q.choices[a], st = (q.stem || '') + ' ' + (q.note || '');
      /* Dec 15 (Brendan, B04-E13): only a question whose first choice is NO CHANGE offers replacements for its underline. "If the
         writer were to delete the underlined portion, the essay would primarily lose…" keys an evaluation, not new wording. */
      var first = q.choices[k % 2 ? 'A' : 'F'] || '';
      if (!/^NO CHANGE\.?$/i.test(first.trim())) return orig;
      /* Yes/No and Kept/Deleted questions ("The writer is considering…", "Suppose the writer's primary purpose…") keep the original wording (fixed Dec 7) */
      if (/^(Yes|No|Kept|Deleted)\b/i.test(c) || /considering|Suppose the writer|Should the writer/i.test(st)) return orig;
      if (c == null || /NOT|placement|placed|Where it is now/i.test(st) || /^NO CHANGE$/i.test(c) || /^Where it is now/i.test(c) || /^After the word|^Before the word|^At the beginning|^At the end/i.test(c)) return orig;
      if (/^(DELETE|OMIT) the underlined portion/i.test(c)) return /ending the sentence with a period/i.test(c) ? '⟦dot⟧' : '';
      if (c.length > 160 && /[.?!]$/.test(c) === false) return orig;
      return c;
    });
  }
  var MATH_FORMS = ['B04', 'Z04', 'F11', 'Z14'];
  function mathItem(i, F) {
    var M = F.sections.M, q = M && M.questions.filter(function (x) { return x.n === i.q; })[0]; if (!q) return null;
    var tag = i.aha, even = i.q % 2 === 0, L = even ? ['F', 'G', 'H', 'J', 'K'] : ['A', 'B', 'C', 'D', 'E'], choices = {}, cf = null;
    L.forEach(function (x, k) { if (q.choices[x] != null) choices['ABCDE'[k]] = q.choices[x]; });
    if (q.choiceFigs) { cf = {}; L.forEach(function (x, k) { if (q.choiceFigs[x]) cf['ABCDE'[k]] = F.figs[q.choiceFigs[x]] || q.choiceFigs[x]; }); }
    return { id: i.form + '-M' + (i.q < 10 ? '0' : '') + i.q, program: 'ACT', source: 'ACT legacy form', form: i.form, sec: 'M', q: i.q, section: 'Math',
      group: tag.group === 'ACT only' ? 'ACT' : tag.group, primary: tag.sub, secondary: tag.sec2 || 'None', flags: tag.flags || [], qtype: tag.qtype || null,
      tagged: tag.group !== 'ACT only', equal: false, labels: [], ahaDifficulty: 'ACT', format: 'MC', letters: L, choices: choices, choiceFigs: cf,
      answer: 'ABCDE'[L.indexOf(i.ans)], stem: q.stem || '', stimulus: '', full: '', excerpt: false, title: '', actTopic: i.main, rationale: '', stemAdded: false,
      figures: (q.figs || []).map(function (f) { return { kind: 'graph', src: F.figs[f] || f, title: '' }; }),
      sourceLabel: 'ACT Form ' + i.form + ' · Math · question ' + i.q + ' · legacy' };
  }
  function build(td, forms) {
    var list = [];
    td.items.forEach(function (i) {
      if (i.sec === 'M' && MATH_FORMS.indexOf(i.form) >= 0 && i.aha && forms[i.form]) { var m = mathItem(i, forms[i.form]); if (m) list.push(m); return; }
      if (i.sec !== 'E' || FORMS.indexOf(i.form) < 0) return;
      /* Dec 11: `drill` (ACT English topic scan, Review Sheet "ACT-E topic tags") takes the place of `aha` where present */
      var tag0 = i.drill || i.aha || (i.main ? { group: 'ACT', sub: i.main, sec2: null, flags: [] } : null); if (!tag0) return;
      var F = forms[i.form]; if (!F) return;
      var E = F.sections.E, q = E.questions.filter(function (x) { return x.n === i.q; })[0]; if (!q) return;
      var pas = E.passages.filter(function (p) { return p.label === q.passage; })[0]; if (!pas) return;
      var paras = paragraphs(pas), tag = '⟦u' + i.q + '⟧', box = '⟦a' + i.q + '⟧', fix = fixer(td, F, i.form);
      var full = paras.map(function (p) { return (p.label ? '[' + p.label + '] ' : '') + shown(p.text, i.q, fix); }).join('\n\n');
      var where = -1; paras.forEach(function (p, k) { if (where < 0 && (p.text.indexOf(tag) >= 0 || p.text.indexOf(box) >= 0)) where = k; });
      var wantFull = (FULL_GROUPS.indexOf(tag0.group) >= 0 && EXCERPT_SUBS.indexOf(tag0.sub) < 0) || where < 0 || !/⟦u/.test(paras[where].text.slice(paras[where].text.indexOf(tag))) ||
        /paragraph|essay|passage|sentence\s+\d|placed|placement|added|deleted|delete the preceding|following sentence/i.test((q.stem || '') + ' ' + (q.note || ''));
      var excerpt = '';
      if (!wantFull) {
        var ss = sentences(paras[where].text), k2 = -1;
        ss.forEach(function (s, k) { if (k2 < 0 && s.indexOf(tag) >= 0) k2 = k; });
        if (k2 < 0) wantFull = true;
        else {
          var a = Math.max(0, k2 - 1), b = Math.min(ss.length - 1, k2 + 1);
          if (ss[k2].indexOf('⟦/u⟧') < 0 && k2 + 1 < ss.length) b = Math.min(ss.length - 1, k2 + 2);   // underline runs into the next sentence
          excerpt = (a > 0 || where > 0 ? '… ' : '') + shown(ss.slice(a, b + 1).join(' '), i.q, fix) + (b < ss.length - 1 || where < paras.length - 1 ? ' …' : '');
        }
      }
      var even = i.q % 2 === 0, L = even ? ['F', 'G', 'H', 'J'] : ['A', 'B', 'C', 'D'], choices = {};
      L.forEach(function (x, k) { if (q.choices[x] != null) choices['ABCD'[k]] = q.choices[x]; });
      var stem = (q.note ? q.note + '\n\n' : '') + (q.stem || '');
      var id = i.form + '-E' + (i.q < 10 ? '0' : '') + i.q;
      var it = { id: id, program: 'ACT', source: 'ACT legacy form', form: i.form, sec: 'E', q: i.q, section: 'RW', group: tag0.group, primary: tag0.sub,
        secondary: tag0.sec2 || 'None', flags: tag0.flags || [], tagged: !!(i.aha || i.drill), equal: !!tag0.equal, labels: i.etags || [], ahaDifficulty: 'ACT', format: 'MC', letters: L,
        choices: choices, answer: 'ABCD'[L.indexOf(i.ans)], stem: stem, stimulus: wantFull ? full : excerpt, full: full, excerpt: !wantFull,
        title: pas.title || '', actTopic: i.main, rationale: '', stemAdded: !!q.stemAdded,
        sourceLabel: 'ACT Form ' + i.form + ' · English · Passage ' + q.passage + ', question ' + i.q + ' · legacy' };
      list.push(it);
    });
    return list;
  }
  function load() {
    if (items) return Promise.resolve(items);
    if (loading) return loading;
    function j(u) { return fetch(u).then(function (r) { if (r.ok === false) throw new Error(u); return r.json(); }); }
    loading = j('testdata.json').then(function (td) {
      return Promise.all(FORMS.map(function (f) { return j('actforms/' + f + '.json').catch(function () { return null; }); })).then(function (fs) {
        var forms = {}; FORMS.forEach(function (f, k) { forms[f] = fs[k]; });
        items = build(td, forms); byId = {}; items.forEach(function (it) { byId[it.id] = it; });
        return items;
      });
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  root.ACTItems = { load: load, all: function () { return items || []; }, get: function (id) { return byId[id] || null; }, ready: function () { return !!items; },
    _test: { sentences: sentences, shown: shown } };
})(this);
