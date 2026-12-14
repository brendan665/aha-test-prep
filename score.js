/* ACT scoring engine for the AH&A scoring app. Pure functions: no DOM, no database. */
(function (root) {
  'use strict';
  var SECS = ['E', 'M', 'R', 'S'];
  var SEC_NAME = { E: 'English', M: 'Math', R: 'Reading', S: 'Science' };
  var ODD = ['A', 'B', 'C', 'D'];
  var EVEN = ['F', 'G', 'H', 'J'];

  function roundHalfUp(x) { return Math.floor(x + 0.5); }

  /* Normalize a typed letter to the booklet's letters for question q.
     Odd questions use A-D, even questions use F-J. A tutor may type either set. */
  function normalizeLetter(ch, q, five) {
    var c = String(ch || '').toUpperCase();
    var O = five ? ['A','B','C','D','E'] : ODD, V = five ? ['F','G','H','J','K'] : EVEN;
    var i = O.indexOf(c);
    if (i < 0) i = V.indexOf(c);
    if (!five && c === 'K') i = 3; // enhanced forms: some keyboards type K for J
    if (!five && c === 'E') i = -1;
    if (i < 0) return null;
    return (q % 2 === 1 ? O : V)[i];
  }

  /* Parse a typed answer string for one section.
     Each answer is a letter, optionally followed by ? (guessed) or # (rushed).
     A dash, period, underscore or zero marks an omitted question.
     Spaces, commas and digits used as question numbers are ignored. */
  function parseAnswerString(str, count, five) {
    var out = [];
    var s = String(str || '');
    var i = 0;
    var problems = [];
    while (i < s.length && out.length < count + 5) {
      var ch = s[i];
      if (/\s|,|;|\|/.test(ch)) { i++; continue; }
      var q = out.length + 1;
      if (ch === '-' || ch === '.' || ch === '_' || ch === '0') {
        var mark0 = null;
        if (s[i + 1] === '?' || s[i + 1] === '#') { mark0 = s[i + 1]; i++; }
        out.push({ a: null, m: mark0 });
        i++; continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        var letter = normalizeLetter(ch, q, five);
        var mark = null;
        if (s[i + 1] === '?' || s[i + 1] === '#') { mark = s[i + 1]; i++; }
        if (!letter) problems.push('Question ' + q + ': "' + ch + '" is not an answer letter.');
        out.push({ a: letter, m: mark });
        i++; continue;
      }
      if (ch === '?' || ch === '#') { // a mark with no letter before it
        problems.push('A "' + ch + '" mark needs an answer letter or a dash before it.');
        i++; continue;
      }
      i++; // ignore anything else (such as digits)
    }
    if (out.length > count) problems.push('There are ' + out.length + ' answers; this section has ' + count + ' questions.');
    return { answers: out.slice(0, count), typed: out.length, problems: problems };
  }

  /* Turn a stored response map back into a typed string. */
  function answersToString(resp, count) {
    var parts = [];
    for (var q = 1; q <= count; q++) {
      var r = resp && resp[q];
      var t = r && r.a ? r.a : '-';
      if (r && r.m) t += r.m;
      parts.push(t);
    }
    // group in fives for readability
    var g = [];
    for (var k = 0; k < parts.length; k += 5) g.push(parts.slice(k, k + 5).join(''));
    return g.join(' ');
  }

  function indexData(data) {
    var byForm = {};
    data.forms.forEach(function (f) { byForm[f.code] = { form: f, items: { E: [], M: [], R: [], S: [] } }; });
    /* Dec 14: items of a form with no forms entry (H31, Z18: English only, for topic drills) are not part of any full test */
    data.items.forEach(function (it) { if (byForm[it.form]) byForm[it.form].items[it.sec].push(it); });
    Object.keys(byForm).forEach(function (k) {
      SECS.forEach(function (s) { byForm[k].items[s].sort(function (a, b) { return a.q - b.q; }); });
    });
    var skillGroup = {};
    data.skills.forEach(function (sk) { skillGroup[sk.sec + '|' + sk.skill] = sk.group; });
    return { byForm: byForm, skillGroup: skillGroup, norms: data.norms };
  }

  function percentile(norms, col, score) {
    if (score == null) return null;
    var ci = norms.cols.indexOf(col);
    var row = norms.table[score] || norms.table[String(score)];
    if (!row) return score < 8 ? 1 : null;
    return row[ci];
  }

  /* Score one attempt.
     attempt: { form, sections: ['E','M','R','S'], responses: { E: { "1": {a:'B', m:'?'} } } } */
  function scoreAttempt(idx, attempt) {
    var fx = idx.byForm[attempt.form];
    if (!fx) throw new Error('Unknown form ' + attempt.form);
    var res = { form: attempt.form, sections: {}, categories: {}, skills: {}, practice: [], buckets: {}, items: [] };
    var taken = attempt.sections || [];
    taken.forEach(function (s) {
      var items = fx.items[s];
      var resp = (attempt.responses && attempt.responses[s]) || {};
      var raw = 0, scoredN = 0;
      var b = { goodGuess: 0, contentGap: 0, trapSlip: 0, rushed: 0, omitted: 0 };
      var cats = {}, mdl = { right: 0, total: 0 };
      var groups = {};
      items.forEach(function (it) {
        var r = resp[it.q] || resp[String(it.q)] || {};
        var given = r.a || null;
        var mark = r.m || null;
        var right = given === it.ans;
        var rec = { id: it.id, sec: s, q: it.q, key: it.key, ans: it.ans, given: given, mark: mark, right: right, scored: it.scored,
          main: it.main, sub: it.sub, cat: it.cat, shared: it.shared, pas: it.pas, pasTitle: it.pasTitle };
        res.items.push(rec);
        if (!it.scored) {
          if (!right) res.practice.push(rec);
          return;
        }
        scoredN++;
        if (right) raw++;
        // ACT categories
        if (it.cat) {
          cats[it.cat] = cats[it.cat] || { right: 0, total: 0 };
          cats[it.cat].total++; if (right) cats[it.cat].right++;
        }
        if (it.mdl) { mdl.total++; if (right) mdl.right++; }
        // buckets
        if (!given) b.omitted++;
        if (mark === '#') b.rushed++;
        if (mark === '?') { if (right) b.goodGuess++; else b.contentGap++; }
        else if (!right && given && mark !== '#') b.trapSlip++;
        // skills: a missed point goes to the main skill only
        var g = idx.skillGroup[s + '|' + it.main] || 'Other';
        groups[g] = groups[g] || { lost: 0, total: 0, skills: {} };
        var gs = groups[g];
        gs.total++;
        gs.skills[it.main] = gs.skills[it.main] || { lost: 0, total: 0, missed: [] };
        gs.skills[it.main].total++;
        if (!right) { gs.lost++; gs.skills[it.main].lost++; gs.skills[it.main].missed.push(rec); }
      });
      var table = fx.form.scale[s];
      var scale = table[raw] != null ? table[raw] : table[String(raw)];
      res.sections[s] = { raw: raw, of: scoredN, scale: scale, pct: percentile(idx.norms, s, scale), buckets: b };
      res.categories[s] = { cats: cats, mdl: s === 'M' ? mdl : null };
      res.skills[s] = groups;
    });
    var S = res.sections;
    if (S.E && S.M && S.R) {
      res.composite = roundHalfUp((S.E.scale + S.M.scale + S.R.scale) / 3);
      res.compositePct = percentile(idx.norms, 'C', res.composite);
    }
    if (S.M && S.S) {
      res.stem = roundHalfUp((S.M.scale + S.S.scale) / 2);
      res.stemPct = percentile(idx.norms, 'STEM', res.stem);
    }
    return res;
  }

  /* An attempt counts toward the practice superscore when English, Math and Reading
     were all taken and it was timed (standard or extended time). */
  function counts(attempt) {
    var s = attempt.sections || [];
    var full = s.indexOf('E') >= 0 && s.indexOf('M') >= 0 && s.indexOf('R') >= 0;
    var timed = attempt.timing === 'timed' || attempt.timing === 'extended';
    return full && timed;
  }

  /* Superscore over a list of {date, E, M, R, S} score rows. */
  function superscore(rows) {
    var best = {};
    var from = {};
    rows.forEach(function (r) {
      SECS.forEach(function (s) {
        if (r[s] != null && (best[s] == null || r[s] > best[s])) { best[s] = r[s]; from[s] = r.label || r.date; }
      });
    });
    var out = { best: best, from: from };
    if (best.E != null && best.M != null && best.R != null) out.composite = roundHalfUp((best.E + best.M + best.R) / 3);
    var stems = rows.filter(function (r) { return r.M != null && r.S != null; })
      .map(function (r) { return roundHalfUp((r.M + r.S) / 2); });
    if (stems.length) out.bestStem = Math.max.apply(null, stems);
    return out;
  }

  var api = { SECS: SECS, SEC_NAME: SEC_NAME, roundHalfUp: roundHalfUp, normalizeLetter: normalizeLetter,
    parseAnswerString: parseAnswerString, answersToString: answersToString, indexData: indexData,
    percentile: percentile, scoreAttempt: scoreAttempt, counts: counts, superscore: superscore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scoring = api;
})(this);
