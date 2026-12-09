/* AH&A practice-test report (Forum Lens-style layout, AH&A branding).
   Report.build(ctx) returns a DOM element. ctx = { S, IDX, DATA, attempt, student, rows, missedBefore } */
(function (root) {
  'use strict';
  var SECS = ['E', 'M', 'R', 'S'];
  var NAME = { E: 'English', M: 'Math', R: 'Reading', S: 'Science' };
  var CAT = {
    POW: 'Production of Writing', KLA: 'Knowledge of Language', CSE: 'Conventions of Standard English',
    'PHM-N': 'Number & Quantity', 'PHM-A': 'Algebra', 'PHM-F': 'Functions', 'PHM-G': 'Geometry', 'PHM-S': 'Statistics & Probability',
    IES: 'Integrating Essential Skills', KID: 'Key Ideas & Details', CS: 'Craft & Structure', IKI: 'Integration of Knowledge & Ideas',
    IOD: 'Interpretation of Data', SIN: 'Scientific Investigation', EMI: 'Evaluation of Models, Inferences & Experimental Results'
  };
  var MCAT_ORDER = ['PHM-N', 'PHM-A', 'PHM-F', 'PHM-G', 'PHM-S', 'IES'];

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null) return; n.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return n;
  }
  function svgEl(tag, attrs, kids) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return n;
  }
  function fmtDate(d) { if (!d) return ''; var p = String(d).split('-'); if (p.length !== 3) return d; return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; }
  function ord(n) { var s = ['th','st','nd','rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function dash(v) { return v == null ? '–' : String(v); }
  function scaleFor(form, s, raw) { var t = form.scale[s]; var v = t[raw]; if (v == null) v = t[String(raw)]; return v; }
  function bar(p) { return el('span', { class: 'r-bar', 'aria-hidden': 'true' }, [el('i', { style: 'width:' + Math.max(0, Math.min(100, p)) + '%' })]); }

  /* Ranked skills across a section (main skill only), scored items. */
  function rankedSkills(res, s) {
    var out = [];
    var G = res.skills[s] || {};
    Object.keys(G).forEach(function (g) { Object.keys(G[g].skills).forEach(function (k) { var K = G[g].skills[k]; if (K.lost) out.push({ group: g, skill: k, lost: K.lost, total: K.total }); }); });
    return out.sort(function (a, b) { return b.lost - a.lost || b.total - a.total || a.skill.localeCompare(b.skill); });
  }

  function upside(ctx, res) {
    var form = ctx.DATA.forms.filter(function (f) { return f.code === ctx.attempt.form; })[0];
    var rows = [], gains = {};
    SECS.forEach(function (s) {
      var sec = res.sections[s]; if (!sec) return;
      var top = rankedSkills(res, s).slice(0, 2);
      if (!top.length) { rows.push({ s: s, now: sec.scale, text: 'No scored questions missed.', one: null, two: null }); gains[s] = sec.scale; return; }
      var one = scaleFor(form, s, Math.min(sec.of, sec.raw + top[0].lost));
      var two = top[1] ? scaleFor(form, s, Math.min(sec.of, sec.raw + top[0].lost + top[1].lost)) : null;
      gains[s] = two != null ? two : one;
      rows.push({ s: s, now: sec.scale, top: top, one: one, two: two });
    });
    var comp = null;
    if (res.composite != null && gains.E != null && gains.M != null && gains.R != null) comp = ctx.S.roundHalfUp((gains.E + gains.M + gains.R) / 3);
    return { rows: rows, comp: comp };
  }

  function selfRead(b) {
    var flagged = b.goodGuess + b.contentGap;
    var lines = [];
    if (!flagged && !b.trapSlip) lines.push('No misses and no guesses marked.');
    else if (!flagged) lines.push('No questions were marked uncertain, so every miss was a surprise: look for traps and careless errors, and practice marking guesses.');
    else if (b.contentGap >= 2 && b.goodGuess > b.contentGap * 0.6) lines.push('More lucky guesses than expected (about one for every three content gaps): the student may be marking questions uncertain that they actually know.');
    else if (b.trapSlip > b.contentGap) lines.push('Most misses were not marked uncertain: these point to traps or careless errors, which call for strategy work more than new content.');
    else lines.push('Most misses were marked uncertain: the student recognizes these gaps, so targeted content review should pay off.');
    if (b.rushed >= 3 || b.omitted >= 3) lines.push('Pacing: ' + b.rushed + ' rushed and ' + b.omitted + ' omitted.');
    return lines.join(' ');
  }

  function sparkline(points, sec) {
    // points: [{date, v, official}] ordered by date; single series, indigo; hollow markers = official
    var W = 200, H = 84, padL = 22, padR = 8, padT = 10, padB = 16;
    var vals = points.map(function (p) { return p.v; });
    var lo = Math.max(1, Math.min.apply(null, vals) - 2), hi = Math.min(36, Math.max.apply(null, vals) + 2);
    if (hi - lo < 6) { lo = Math.max(1, hi - 6); hi = Math.min(36, lo + 6); }
    function x(i) { return points.length === 1 ? (padL + (W - padL - padR) / 2) : padL + i * (W - padL - padR) / (points.length - 1); }
    function y(v) { return padT + (hi - v) * (H - padT - padB) / (hi - lo); }
    var kids = [];
    [lo, hi].forEach(function (t) {
      kids.push(svgEl('line', { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: 'r-grid' }));
      kids.push(svgEl('text', { x: padL - 4, y: y(t) + 3, 'text-anchor': 'end', class: 'r-axis' }, [t]));
    });
    if (points.length > 1) kids.push(svgEl('polyline', { points: points.map(function (p, i) { return x(i) + ',' + y(p.v); }).join(' '), class: 'r-line' }));
    var best = Math.max.apply(null, vals);
    points.forEach(function (p, i) {
      var c = svgEl('circle', { cx: x(i), cy: y(p.v), r: 4, class: p.official ? 'r-dot off' : 'r-dot' }, [svgEl('title', {}, [fmtDate(p.date) + ' · ' + (p.official ? 'Official ACT' : p.form) + ': ' + p.v])]);
      kids.push(c);
    });
    // direct labels: last point and best (if different)
    var li = points.length - 1;
    kids.push(svgEl('text', { x: x(li), y: y(points[li].v) - 7, 'text-anchor': li === 0 ? 'middle' : 'end', class: 'r-lab' }, [points[li].v]));
    var bi = vals.indexOf(best);
    if (bi !== li && points.length > 1) kids.push(svgEl('text', { x: x(bi), y: y(best) - 7, 'text-anchor': bi === 0 ? 'start' : 'middle', class: 'r-lab' }, [best]));
    kids.push(svgEl('text', { x: padL, y: H - 3, class: 'r-axis' }, [fmtDate(points[0].date).replace(/, \d{4}$/, '')]));
    if (points.length > 1) kids.push(svgEl('text', { x: W - padR, y: H - 3, 'text-anchor': 'end', class: 'r-axis' }, [fmtDate(points[li].date).replace(/, \d{4}$/, '')]));
    return svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'r-spark', role: 'img', 'aria-label': NAME[sec] + ' scale scores over time: ' + points.map(function (p) { return p.v; }).join(', ') }, kids);
  }

  function header(ctx, subtitle) {
    var a = ctx.attempt, st = ctx.student;
    var form = ctx.DATA.forms.filter(function (f) { return f.code === a.form; })[0];
    return el('header', { class: 'r-head' }, [
      el('img', { src: 'logo.svg', alt: 'Abigail Hillman & Associates', class: 'r-logo' }),
      el('div', { class: 'r-head-t' }, [
        el('div', { class: 'r-kicker', text: subtitle }),
        el('div', { class: 'r-name', text: st ? st.name : '' }),
        el('div', { class: 'r-meta', text: [a.form + (form ? ' · ' + form.title : ''), fmtDate(a.date), a.timing === 'extended' ? 'Extended time' : (a.timing === 'untimed' ? 'Untimed' : 'Timed'), st && st.instructors ? 'Instructor: ' + st.instructors : null].filter(Boolean).join('  ·  ') })
      ])
    ]);
  }

  function pageScores(ctx, res) {
    var p = el('section', { class: 'r-page' }, [header(ctx, 'ACT Practice Test Report')]);
    // score panel
    var tiles = [el('div', { class: 'r-score main' }, [el('span', { class: 'r-lbl', text: 'Composite' }), el('span', { class: 'r-num', text: dash(res.composite) }), el('span', { class: 'r-sub', text: res.compositePct ? ord(res.compositePct) + ' percentile' : (res.composite == null ? 'Needs E, M and R' : '') })])];
    SECS.forEach(function (s) {
      var x = res.sections[s];
      tiles.push(el('div', { class: 'r-score' + (x ? '' : ' none') }, [el('span', { class: 'r-lbl', text: NAME[s] }), el('span', { class: 'r-num', text: x ? x.scale : '–' }), el('span', { class: 'r-sub', text: x ? (x.raw + '/' + x.of + ' raw' + (x.pct ? ' · ' + ord(x.pct) + ' pct' : '')) : 'Not taken' })]));
    });
    tiles.push(el('div', { class: 'r-score' + (res.stem == null ? ' none' : '') }, [el('span', { class: 'r-lbl', text: 'STEM' }), el('span', { class: 'r-num', text: dash(res.stem) }), el('span', { class: 'r-sub', text: res.stem == null ? 'Needs M and S' : (res.stemPct ? ord(res.stemPct) + ' pct' : 'Math + Science') })]));
    p.appendChild(el('div', { class: 'r-scores' }, tiles));
    if (!ctx.S.counts(ctx.attempt)) p.appendChild(el('p', { class: 'r-note', text: 'This attempt was partial or untimed, so it is not counted in the practice superscore.' }));

    // score upside
    var up = upside(ctx, res);
    var ut = el('table', { class: 'r-table' }, [el('thead', {}, [el('tr', {}, ['Section', 'Now', 'Top skill to fix', 'Score', 'Next skill', 'Score'].map(function (h, i) { return el('th', { class: i === 1 || i === 3 || i === 5 ? 'n' : null, text: h }); }))])]);
    var ub = el('tbody');
    up.rows.forEach(function (r) {
      if (!r.top) { ub.appendChild(el('tr', {}, [el('td', { text: NAME[r.s] }), el('td', { class: 'n', text: r.now }), el('td', { colspan: '4', class: 'r-muted', text: r.text })])); return; }
      ub.appendChild(el('tr', {}, [
        el('td', { text: NAME[r.s] }), el('td', { class: 'n', text: r.now }),
        el('td', {}, [r.top[0].skill, el('span', { class: 'r-muted', text: ' (' + r.top[0].lost + ' pt' + (r.top[0].lost === 1 ? '' : 's') + ')' })]), el('td', { class: 'n r-up', text: '→ ' + r.one }),
        el('td', {}, r.top[1] ? [r.top[1].skill, el('span', { class: 'r-muted', text: ' (' + r.top[1].lost + ' pt' + (r.top[1].lost === 1 ? '' : 's') + ')' })] : ['–']), el('td', { class: 'n r-up', text: r.two != null ? '→ ' + r.two : '' })
      ]));
    });
    ut.appendChild(ub);
    p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'Score upside' }), el('p', { class: 'r-note', text: 'What each section would score if the student won back every point lost in its top skills (the second score includes both fixes).' + (up.comp != null ? ' Composite with all of these fixes: ' + res.composite + ' → ' + up.comp + '.' : '') }), ut]));

    // history
    var rows = ctx.rows.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    var counted = rows.filter(function (r) { return r.counts; });
    var best = {};
    ['E', 'M', 'R', 'S', 'C', 'STEM'].forEach(function (k) { counted.forEach(function (r) { if (r[k] != null && (best[k] == null || r[k] > best[k])) best[k] = r[k]; }); });
    var ht = el('table', { class: 'r-table' }, [el('thead', {}, [el('tr', {}, ['Date', 'Test', 'E', 'M', 'R', 'S', 'Composite', 'STEM'].map(function (h, i) { return el('th', { class: i >= 2 ? 'n' : null, text: h }); }))])]);
    var hb = el('tbody');
    rows.slice(0, 10).forEach(function (r) {
      var isThis = r.kind === 'practice' && r.id === ctx.attempt.id;
      function cell(k) { var v = r[k]; return el('td', { class: 'n' + (r.counts && v != null && v === best[k] ? ' r-best' : '') + (k === 'C' ? ' r-strong' : ''), text: dash(v) }); }
      hb.appendChild(el('tr', { class: isThis ? 'r-this' : null }, [
        el('td', { text: fmtDate(r.date) }),
        el('td', {}, [r.kind === 'official' ? 'Official ACT' : r.form, r.counts ? null : el('span', { class: 'r-muted', text: ' (not counted)' }), isThis ? el('span', { class: 'r-muted', text: ' · this test' }) : null]),
        cell('E'), cell('M'), cell('R'), cell('S'), cell('C'), cell('STEM')
      ]));
    });
    ht.appendChild(hb);
    var prac = rows.filter(function (r) { return r.kind === 'practice' && r.counts; }), off = rows.filter(function (r) { return r.kind === 'official'; });
    var sp = ctx.S.superscore(prac), so = ctx.S.superscore(off);
    function supLine(label, sup, n) {
      if (!n) return el('div', { class: 'r-sup' }, [el('span', { class: 'r-lbl', text: label }), el('span', { class: 'r-muted', text: 'None yet' })]);
      return el('div', { class: 'r-sup' }, [el('span', { class: 'r-lbl', text: label }), el('span', { class: 'r-supn', text: dash(sup.composite) }),
        el('span', { class: 'r-muted', text: 'E ' + dash(sup.best.E) + ' · M ' + dash(sup.best.M) + ' · R ' + dash(sup.best.R) + '   |   best S ' + dash(sup.best.S) + ' · best STEM ' + dash(sup.bestStem) })]);
    }
    p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'Score history' }),
      el('div', { class: 'r-sups' }, [supLine('Practice superscore', sp, prac.length), supLine('Official superscore', so, off.length)]),
      ht, el('p', { class: 'r-note', text: 'Shaded: best score in each column among full, timed practice tests and official scores. The superscore uses English, Math and Reading.' })]));

    // charts
    var charts = [];
    SECS.forEach(function (s) {
      var pts = counted.filter(function (r) { return r[s] != null; }).slice().reverse().map(function (r) { return { date: r.date, v: r[s], official: r.kind === 'official', form: r.form }; });
      if (pts.length) charts.push(el('figure', { class: 'r-fig' }, [el('figcaption', { text: NAME[s] }), sparkline(pts, s)]));
    });
    if (charts.length && counted.length > 1) {
      p.appendChild(el('div', { class: 'r-block keep' }, [el('div', { class: 'r-figs' }, charts),
        el('p', { class: 'r-note r-legend' }, [el('span', { class: 'r-key' }), ' Practice test   ', el('span', { class: 'r-key off' }), ' Official ACT'])]));
    }
    // proctor notes
    p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'Proctor notes' }), el('div', { class: 'r-notes', text: ctx.attempt.notes || 'No notes recorded.' })]));
    return p;
  }

  function sectionPage(ctx, res, s) {
    var sec = res.sections[s];
    var p = el('section', { class: 'r-page' });
    p.appendChild(el('div', { class: 'r-sechead' }, [el('h1', { text: NAME[s] }), el('div', { class: 'r-secscore' }, [el('span', { class: 'r-num', text: sec.scale }), el('span', { class: 'r-muted', text: sec.raw + ' of ' + sec.of + ' scored questions' + (sec.pct ? ' · ' + ord(sec.pct) + ' percentile' : '') })])]));

    // categories
    var cats = res.categories[s].cats;
    var keys = Object.keys(cats);
    if (s === 'M') keys.sort(function (a, b) { return MCAT_ORDER.indexOf(a) - MCAT_ORDER.indexOf(b); });
    var ct = el('table', { class: 'r-table' }, [el('thead', {}, [el('tr', {}, ['ACT reporting category', 'Correct', '', ''].map(function (h, i) { return el('th', { class: i === 1 ? 'n' : null, text: h }); }))])]);
    var cb = el('tbody');
    function catRow(name, c, indent) { var pc = c.total ? Math.round(100 * c.right / c.total) : 0; cb.appendChild(el('tr', {}, [el('td', { class: indent ? 'r-ind' : null, text: name }), el('td', { class: 'n', text: c.right + '/' + c.total }), el('td', { class: 'n', text: pc + '%' }), el('td', { class: 'r-barcell' }, [bar(pc)])])); }
    keys.forEach(function (k) { catRow(CAT[k] || k, cats[k], s === 'M' && k !== 'IES'); });
    var mdl = res.categories[s].mdl; if (mdl && mdl.total) catRow('Modeling (MDL)', mdl);
    ct.appendChild(cb);
    p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'Reporting categories' }), ct]));

    // section analysis
    var items = res.items.filter(function (i) { return i.sec === s; });
    var G = res.skills[s];
    var groups = Object.keys(G).sort(function (a, b) { return G[b].lost - G[a].lost || G[b].total - G[a].total; });
    var an = el('div', { class: 'r-groups' });
    groups.forEach(function (g) {
      var GG = G[g];
      var gl = el('div', { class: 'r-group' + (GG.lost ? '' : ' clean') });
      var pc = GG.total ? Math.round(100 * (GG.total - GG.lost) / GG.total) : 0;
      gl.appendChild(el('div', { class: 'r-ghead' }, [el('span', { class: 'r-gname', text: g }), el('span', { class: 'r-gstat', text: GG.lost ? (GG.lost + ' lost of ' + GG.total) : ('All ' + GG.total + ' right') }), bar(pc)]));
      var sk = Object.keys(GG.skills).sort(function (a, b) { return GG.skills[b].lost - GG.skills[a].lost || GG.skills[b].total - GG.skills[a].total; });
      sk.forEach(function (k) {
        var K = GG.skills[k]; if (!K.lost) return;
        var qs = K.missed.map(function (m) { return 'Q' + m.q + (m.given ? '' : ' (blank)') + (m.mark ? ' ' + m.mark : '') + (m.sub ? ' – ' + m.sub : '') + (ctx.missedBefore[m.shared] ? ' · also missed on ' + ctx.missedBefore[m.shared] : ''); });
        gl.appendChild(el('div', { class: 'r-skill' }, [el('span', { class: 'r-sname', text: k }), el('span', { class: 'r-sstat', text: K.lost + ' of ' + K.total }), el('span', { class: 'r-qs', text: qs.join('  ·  ') })]));
      });
      var unsure = items.filter(function (i) { return i.scored && i.mark === '?' && i.right && (ctx.IDX.skillGroup[s + '|' + i.main] || 'Other') === g; });
      if (unsure.length) gl.appendChild(el('div', { class: 'r-unsure', text: 'Marked uncertain but right: ' + unsure.map(function (i) { return 'Q' + i.q + ' (' + i.main + ')'; }).join(', ') }));
      an.appendChild(gl);
    });
    p.appendChild(el('div', { class: 'r-block' }, [el('h2', { text: 'What to work on' }), el('p', { class: 'r-note', text: 'Skill groups and skills ranked by points lost on scored questions. Each miss counts toward its main skill; the sub skill follows the dash. ? = guessed, # = rushed.' }), an]));
    var pr = res.practice.filter(function (i) { return i.sec === s; });
    if (pr.length) p.appendChild(el('p', { class: 'r-note' }, [el('span', { class: 'r-tag', text: 'Practice' }), ' Missed on unscored questions (not in any score or percentage): ' + pr.map(function (i) { return 'Q' + i.q + ' ' + i.main; }).join('; ')]));

    // passages
    if (s !== 'M') {
      var pas = {};
      items.forEach(function (i) { if (!i.pas) return; var k = i.pas; pas[k] = pas[k] || { n: k, title: i.pasTitle || '', lost: 0, total: 0, practice: 0 }; if (i.scored) { pas[k].total++; if (!i.right) pas[k].lost++; } else pas[k].practice++; });
      var pk = Object.keys(pas).sort(function (a, b) { return (+a) - (+b); });
      if (pk.length) {
        var pt = el('table', { class: 'r-table' }, [el('thead', {}, [el('tr', {}, ['Passage', 'Topic', 'Lost', 'Correct', ''].map(function (h, i) { return el('th', { class: i === 2 || i === 3 ? 'n' : null, text: h }); }))])]);
        var pb = el('tbody');
        var roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
        pk.forEach(function (k) { var P = pas[k]; var pc = P.total ? Math.round(100 * (P.total - P.lost) / P.total) : null;
          pb.appendChild(el('tr', {}, [el('td', { text: roman[+k] || k }), el('td', {}, [P.title, P.total ? null : el('span', { class: 'r-muted', text: ' (practice passage)' })]), el('td', { class: 'n', text: P.total ? P.lost : '–' }), el('td', { class: 'n', text: P.total ? (P.total - P.lost) + '/' + P.total : '–' }), el('td', { class: 'r-barcell' }, [pc == null ? null : bar(pc)])])); });
        pt.appendChild(pb);
        p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'By passage' }), pt]));
      }
    }

    // self-assessment
    var b = sec.buckets;
    p.appendChild(el('div', { class: 'r-block keep' }, [el('h2', { text: 'Self-assessment' }),
      el('div', { class: 'r-buckets' }, [
        bucket(b.goodGuess, 'Good guesses', 'marked ? and right'), bucket(b.contentGap, 'Likely content gaps', 'marked ? and wrong'),
        bucket(b.trapSlip, 'Traps or slips', 'wrong, not marked'), bucket(b.rushed, 'Rushed', 'marked #'), bucket(b.omitted, 'Omitted', 'left blank')
      ]), el('p', { class: 'r-read', text: selfRead(b) })]));
    return p;
  }
  function bucket(n, l, d) { return el('div', { class: 'r-bucket' }, [el('span', { class: 'r-num', text: n }), el('span', { class: 'r-lbl', text: l }), el('span', { class: 'r-muted', text: d })]); }

  function answerPage(ctx, res) {
    var p = el('section', { class: 'r-page ans' }, [el('h1', { class: 'r-anshead', text: 'Answer summary' }),
      el('p', { class: 'r-note', text: 'Misses are in bold with the correct answer. Shaded rows are practice (unscored) questions. Marks: ? guessed, # rushed.' })]);
    var cols = el('div', { class: 'r-anscols' });
    SECS.forEach(function (s) {
      if (!res.sections[s]) return;
      var items = res.items.filter(function (i) { return i.sec === s; });
      var t = el('table', { class: 'r-ans' }, [el('thead', {}, [el('tr', {}, [el('th', { colspan: '4', text: NAME[s] })]), el('tr', {}, ['#', 'Ans', 'Key', s === 'M' ? '' : 'P'].map(function (h) { return el('th', { text: h }); }))])]);
      var tb = el('tbody');
      items.forEach(function (i) {
        tb.appendChild(el('tr', { class: (i.right ? '' : 'miss') + (i.scored ? '' : ' prac') }, [el('td', { text: i.q }), el('td', { text: (i.given || '–') + (i.mark || '') }), el('td', { text: i.right ? '' : i.ans }), el('td', { text: s === 'M' ? '' : (i.pas || '') })]));
      });
      t.appendChild(tb); cols.appendChild(t);
    });
    p.appendChild(cols);
    p.appendChild(el('footer', { class: 'r-foot', text: 'Abigail Hillman & Associates · ACT practice report · Scores use the enhanced ACT scale (composite = English, Math, Reading).' }));
    return p;
  }

  function build(ctx) {
    var res = ctx.S.scoreAttempt(ctx.IDX, ctx.attempt);
    var doc = el('div', { class: 'report' });
    doc.appendChild(pageScores(ctx, res));
    SECS.forEach(function (s) { if (res.sections[s]) doc.appendChild(sectionPage(ctx, res, s)); });
    doc.appendChild(answerPage(ctx, res));
    return doc;
  }

  root.Report = { build: build, upside: upside, selfRead: selfRead };
})(this);
