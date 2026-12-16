/* AH&A app — ACT practice tests on screen (instructor preview).
   A test screen modeled on the ACT's online test: passage on the left, question on the right, timer, mark for review,
   answer eliminator, answer masking, highlighter, line reader, magnifier, question navigator, Back/Next.
   Form content is in actforms/<FORM>.json (built by build_actform.py); scoring uses the app's own score.js.
   Forms marked preview are listed for instructors only and are not assigned to students.
   window.ACTPlay = { init(ctx), isView(v), render(view, target), leaving() } */
(function (root) {
  'use strict';
  var C = null;                       // context from index.html
  var FORMS = [{ code: 'J04', title: 'ACT Form J04', file: 'actforms/J04.json' },
               { code: 'J08', title: 'ACT Form J08', file: 'actforms/J08.json' },
               { code: 'K09', title: 'ACT Form K09', file: 'actforms/K09.json' },
               { code: 'J01', title: 'ACT Form J01', file: 'actforms/J01.json' },
               { code: '26MC2', title: 'ACT Form 26MC2', file: 'actforms/26MC2.json' },
               { code: '26MC3', title: 'ACT Form 26MC3', file: 'actforms/26MC3.json' },
               { code: 'Z14', title: 'ACT Form Z14 (legacy)', file: 'actforms/Z14.json', preview: true },
               { code: 'B04', title: 'ACT Form B04 (legacy)', file: 'actforms/B04.json', preview: true },
               { code: 'F11', title: 'ACT Form F11 (legacy)', file: 'actforms/F11.json', preview: true },
               { code: 'Z04', title: 'ACT Form Z04 (legacy)', file: 'actforms/Z04.json', preview: true }];
  var cache = {};                     // code -> loaded form JSON
  var run = null;                     // the test in progress
  var VIEWS = { actTests: 1, actPlay: 1, actDone: 1 };
  var SEC = { E: 'English', M: 'Math', R: 'Reading', S: 'Science' };
  function el(tag, attrs, kids) { return C.el(tag, attrs, kids); }

  /* ---------- text ---------- */
  var MATH = /(\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
  var TOK = /(\*|<\/?(?:u|b|sup|sub)>|<br>|⟦u\d+⟧|⟦\/u⟧|⟦a\d+⟧)/;
  function mathNode(p) {
    var disp = p.charAt(1) === '[', tex = p.slice(2, -2);
    var n = el('span', { class: disp ? 'ap-dmath' : 'ap-math' });
    if (root.katex) { try { root.katex.render(tex, n, { displayMode: disp, throwOnError: false }); return n; } catch (e) {} }
    n.textContent = tex; return n;
  }
  /* Builds DOM from the marked-up text (no HTML is injected). onNum(n, node) is called for each question marker. */
  function rich(s, parent, onNum) {
    var stack = [parent];
    String(s || '').split(MATH).forEach(function (seg, si) {
      if (si % 2) { stack[stack.length - 1].appendChild(mathNode(seg)); return; }
      seg.split(TOK).forEach(tok);
    });
    function tok(p) {
      if (!p) return;
      var top = stack[stack.length - 1], m;
      if (p === '*') { if (top.tagName === 'EM') stack.pop(); else { var em = el('em'); top.appendChild(em); stack.push(em); } return; }
      if (p === '<br>') { top.appendChild(el('br')); return; }
      if ((m = p.match(/^<(\/?)(u|b|sup|sub)>$/))) {
        if (m[1]) { if (stack.length > 1 && top.tagName.toLowerCase() === m[2]) stack.pop(); }
        else { var t = el(m[2]); top.appendChild(t); stack.push(t); }
        return;
      }
      if ((m = p.match(/^⟦u(\d+)⟧$/))) {
        var n = +m[1], span = el('span', { class: 'ap-u', 'data-q': n, title: 'Item ' + n });
        top.appendChild(span); stack.push(span); if (onNum) onNum(n, span); return;
      }
      if (p === '⟦/u⟧') { if (top.className === 'ap-u') stack.pop(); return; }
      if ((m = p.match(/^⟦a(\d+)⟧$/))) {
        var b = el('span', { class: 'ap-qn', 'data-q': m[1], text: m[1], title: 'Item ' + m[1] });
        top.appendChild(b); if (onNum) onNum(+m[1], b, b); return;
      }
      top.appendChild(document.createTextNode(p));
    }
    return parent;
  }
  /* figures are cropped at 200 dpi; shown at about 1.4 times their printed size, never wider than the pane */
  function img(name, alt) {
    var f = run && run.data.figs[name], i = el('img', { src: f || '', alt: alt || 'Figure', class: 'ap-img' });
    var f = run && sec() === 'M' ? 2.2 : 1.6;     // Math figures are printed small
    i.addEventListener('load', function () { if (i.naturalWidth) i.style.width = Math.round(i.naturalWidth * 72 / 200 * f) + 'px'; });
    return i;
  }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  /* ---------- loading ---------- */
  function load(code) {
    if (cache[code]) return Promise.resolve(cache[code]);
    var f = FORMS.filter(function (x) { return x.code === code; })[0];
    return fetch(f.file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { cache[code] = d; return d; });
  }
  function ensureKatex() {
    if (root.katex || document.getElementById('ap-katex')) return;
    document.head.appendChild(el('link', { rel: 'stylesheet', href: 'katex/katex.min.css' }));
    var sc = el('script', { src: 'katex/katex.min.js', id: 'ap-katex' });
    sc.addEventListener('load', function () { if (run && C.state.view === 'actPlay') draw(); });
    document.head.appendChild(sc);
  }

  /* ---------- tests page ---------- */
  function renderTests(main) {
    var wrap = el('div', { class: 'stack' });
    var stu = !!(window.AHA && window.AHA.isStudent());
    wrap.appendChild(el('h1', { text: 'ACT practice tests' }));
    wrap.appendChild(el('p', { class: 'muted', text: stu ? 'Full practice tests in the same layout as the ACT online test. Your scores save to your page when you finish.' : 'Website (Dec 8): the enhanced forms are open to students. Legacy forms are marked Instructors only: their questions are used in topic drills.' }));
    if (run && !run.finished) {
      wrap.appendChild(el('div', { class: 'card spread' }, [
        el('div', {}, [el('b', { text: run.data.title + ' in progress' }), el('div', { class: 'muted', text: SEC[run.order[run.si]] + (run.page === 'item' ? ', item ' + (run.qi + 1) : '') + (run.timed ? ' · ' + mmss(run.left) + ' left' : '') })]),
        el('div', { class: 'row' }, [el('button', { class: 'btn', type: 'button', text: 'Resume', onclick: function () { C.go('actPlay'); } }),
          el('button', { class: 'btn ghost', type: 'button', text: 'Discard', onclick: function () { C.confirmBox('Discard this test?', 'The answers chosen so far will be lost.').then(function (y) { if (y) { stopTimer(); run = null; C.render(); } }); } })])
      ]));
    }
    FORMS.filter(function (f) { return !(stu && f.preview); }).forEach(function (f) {
      var secs = { E: true, M: true, R: true, S: true }, timed = { v: true };
      var card = el('div', { class: 'card stack', style: 'gap:12px' }, [
        el('div', { class: 'spread' }, [el('h2', { text: f.title }), f.preview ? el('span', { class: 'ap-tag', text: 'Instructors only · used in drills' }) : null]),
        el('p', { class: 'muted', style: 'margin:0', text: 'English 50 questions, 35 min · Math 45, 50 min · Reading 36, 40 min · Science 40, 40 min.' }),
        el('fieldset', {}, [el('legend', { text: 'Sections' }), el('div', { class: 'row' }, ['E', 'M', 'R', 'S'].map(function (s) {
          return el('label', { class: 'ap-check' }, [el('input', { type: 'checkbox', checked: true, onchange: function (e) { secs[s] = e.target.checked; } }), SEC[s] + (s === 'S' ? ' (optional on the ACT)' : '')]);
        }))]),
        el('label', { class: 'ap-check' }, [el('input', { type: 'checkbox', checked: true, onchange: function (e) { timed.v = e.target.checked; } }), 'Timed (standard time)']),
        el('div', { class: 'row' }, [el('button', { class: 'btn', type: 'button', text: run && !run.finished ? 'Start over' : 'Start', onclick: function (e) {
          var order = ['E', 'M', 'R', 'S'].filter(function (s) { return secs[s]; });
          if (!order.length) return;
          var b = e.target; b.disabled = true; b.textContent = 'Loading…';
          load(f.code).then(function (d) { start(d, order, timed.v); }).catch(function () { b.disabled = false; b.textContent = 'Start'; C.flash('The test file did not load. Try again.'); });
        } })])
      ]);
      wrap.appendChild(card);
    });
    main.appendChild(wrap);
  }

  /* ---------- run ---------- */
  function start(d, order, timed) {
    stopTimer();
    run = { data: d, form: d.form, order: order, si: 0, qi: 0, page: 'info', timed: timed, answers: {}, marked: {}, elim: {}, revealed: {},
      tools: { elim: false, mask: false, hl: false, reader: false, zoom: 0, hideTime: false, reverse: false }, finished: false,
      passCache: {}, startedAt: new Date().toISOString() };
    order.forEach(function (s) { run.answers[s] = {}; run.marked[s] = {}; run.elim[s] = {}; run.revealed[s] = {}; });
    beginSection();
    C.go('actPlay');
  }
  function sec() { return run.order[run.si]; }
  function secData() { return run.data.sections[sec()]; }
  /* each section opens on its Information page; the clock starts when the student leaves it */
  function beginSection() { run.qi = 0; run.page = 'info'; run.passCache = {}; run.left = secData().minutes * 60; run.clockOn = false; run.warned = false; stopTimer(); }
  function clockStart() { if (!run.clockOn) { run.clockOn = true; if (run.timed) startTimer(); } }
  var tick = null;
  function startTimer() {
    stopTimer(); var last = Date.now();
    tick = setInterval(function () {
      var now = Date.now(); if (!run) return stopTimer(); run.left -= (now - last) / 1000; last = now;
      var t = document.getElementById('ap-time'); if (t) t.textContent = hms(run.left);
      if (run.left <= 300 && !run.warned) { run.warned = true; notice('5 minutes left in this section.'); }
      if (run.left <= 0) { stopTimer(); notice('Time is up for this section.'); endSection(true); }
    }, 500);
  }
  function stopTimer() { if (tick) clearInterval(tick); tick = null; }
  function hms(s) { s = Math.max(0, Math.round(s)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(function (x) { return String(x).padStart(2, '0'); }).join(':'); }
  function notice(msg) { var n = document.getElementById('ap-notice'); if (!n) return; n.textContent = msg; n.hidden = false; clearTimeout(notice.t); notice.t = setTimeout(function () { n.hidden = true; }, 6000); }

  function endSection(force) {
    function go() {
      if (run.si < run.order.length - 1) { run.si++; beginSection(); draw(); }
      else { stopTimer(); run.finished = true; C.go('actDone'); }
    }
    if (force) return go();
    var qs = secData().questions, left = qs.filter(function (q) { return !run.answers[sec()][q.n]; }).length;
    var last = run.si === run.order.length - 1;
    C.confirmBox(last ? 'End the test?' : 'End the ' + SEC[sec()] + ' section?',
      (left ? left + ' question' + (left === 1 ? ' is' : 's are') + ' unanswered. ' : '') + 'You cannot return to this section after it ends.').then(function (y) { if (y) go(); });
  }

  /* ---------- the test screen ---------- */
  var screen = null;
  function renderPlay() {
    if (!run) { C.go('actTests'); return; }
    ensureKatex(); css();
    if (!screen || !document.body.contains(screen)) { screen = el('div', { class: 'ap-screen', role: 'application', 'aria-label': 'ACT practice test' }); document.body.appendChild(screen); }
    draw();
  }
  function close() { if (screen) { screen.remove(); screen = null; } document.removeEventListener('keydown', keys); document.removeEventListener('mousedown', outside); }
  function svg(path, size) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 18); s.setAttribute('height', size || 18); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', path); p.setAttribute('fill', 'currentColor'); s.appendChild(p); return s;
  }
  var ICON = {
    tools: 'M22.7 19 13.6 9.9c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z',
    screen: 'M21 3H3a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7v2H8v2h8v-2h-2v-2h7a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 13H3V5h18v11z',
    eye: 'M12 5C7 5 2.7 8.1 1 12.5 2.7 16.9 7 20 12 20s9.3-3.1 11-7.5C21.3 8.1 17 5 12 5zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyeoff: 'M12 7a5 5 0 0 1 5 5c0 .6-.1 1.3-.4 1.8l2.9 2.9c1.5-1.3 2.7-2.9 3.5-4.7C21.3 7.6 17 4.5 12 4.5c-1.4 0-2.7.2-4 .7l2.2 2.2c.5-.3 1.1-.4 1.8-.4zM2 3.3l2.3 2.3.5.5C3.1 7.4 1.8 9.1 1 11c1.7 4.4 6 7.5 11 7.5 1.5 0 3-.3 4.4-.8l.4.4 2.9 2.9 1.3-1.3L3.3 2 2 3.3zm5.5 5.5 1.6 1.6c0 .2-.1.4-.1.6a3 3 0 0 0 3 3c.2 0 .4 0 .6-.1l1.6 1.6c-.7.3-1.4.5-2.2.5a5 5 0 0 1-5-5c0-.8.2-1.5.5-2.2z',
    flag: 'M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z',
    menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
    zoom: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14zm2.5-4h-2v2H9v-2H7V9h2V7h1v2h2v1z',
    left: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z', right: 'M8.6 7.4 10 6l6 6-6 6-1.4-1.4 4.6-4.6z', x: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    caret: 'M7 10l5 5 5-5z'
  };

  function draw() {
    if (!screen) return;
    document.removeEventListener('keydown', keys); document.addEventListener('keydown', keys);
    var s = sec(), sd = secData(), N = sd.questions.length;
    var oldPass = screen.querySelector('.ap-pass'), keep = oldPass ? oldPass.scrollTop : 0;
    var indexOpen = !!run.indexOpen;
    screen.className = 'ap-screen zoom' + run.tools.zoom + (run.tools.reverse ? ' reverse' : '');
    screen.textContent = '';
    var answered = sd.questions.filter(function (x) { return run.answers[s][x.n]; }).length;
    // top bar
    screen.appendChild(el('header', { class: 'ap-top' }, [
      el('div', { class: 'ap-brand' }, [el('b', { text: 'AH&A' }), el('span', { text: 'Practice ' + SEC[s] })]),
      el('div', { class: 'ap-menus' }, [
        menuBtn('tools', ICON.tools, 'Tools', [
          ['Answer Eliminator', 'elim'], ['Answer Masking', 'mask'], s !== 'M' ? ['Highlighter', 'hl'] : null, s !== 'M' ? ['Line Reader', 'reader'] : null, ['Magnifier', 'zoom']
        ].filter(Boolean)),
        menuBtn('contrast', ICON.screen, 'Contrast', [['Black on white', 'normal'], ['White on black', 'reverse']]),
        /* Dec 15: Desmos (ACT test-day version) opens in its own window (desmos.js) */
        s === 'M' && root.AHADesmos ? el('div', { class: 'ap-menuwrap' }, [el('button', { type: 'button', class: 'ap-menubtn', 'data-desmos': 'ACT', title: 'Open the ACT test-day Desmos graphing calculator in its own window', onclick: function () { root.AHADesmos.open('ACT'); } },
          [el('span', { class: 'ap-menulabel', text: 'DESMOS' })])]) : null
      ]),
      el('div', { class: 'ap-status' }, [
        el('span', { class: 'ap-lbl', text: 'ANSWERED' }), el('span', { class: 'ap-val', text: answered + ' of ' + N }),
        el('span', { class: 'ap-lbl', text: run.timed ? 'TOTAL TIME LEFT' : 'UNTIMED' }),
        run.timed ? (run.tools.hideTime ? el('span', { class: 'ap-val', text: '––:––:––' }) : el('span', { class: 'ap-val', id: 'ap-time', text: hms(run.left) })) : null,
        run.timed ? el('button', { type: 'button', class: 'ap-iconbtn', title: run.tools.hideTime ? 'Show time' : 'Hide time', 'aria-label': run.tools.hideTime ? 'Show time' : 'Hide time',
          onclick: function () { run.tools.hideTime = !run.tools.hideTime; draw(); } }, [svg(run.tools.hideTime ? ICON.eye : ICON.eyeoff, 22)]) : null,
        el('button', { type: 'button', class: 'ap-end', onclick: function () { endSection(false); } }, [el('span', { class: 'ap-endbox' }), run.si === run.order.length - 1 ? 'END TEST' : 'END SECTION'])
      ])
    ]));
    screen.appendChild(el('div', { class: 'ap-notice', id: 'ap-notice', role: 'status', hidden: true }));
    // card
    var title, content, flagN = null;
    if (run.page === 'info') { title = 'Information'; content = infoPage(); }
    else if (run.page === 'instr') { title = 'Instructions'; content = instrPage(); }
    else if (run.page === 'end') { title = 'End of section'; content = endPage(); }
    else {
      var q = sd.questions[run.qi]; title = 'Item ' + q.n; flagN = q.n;
      content = s === 'M' ? el('div', { class: 'ap-content single' }, [questionPane(q)])
        : el('div', { class: 'ap-content split' }, [passageFor(q), questionPane(q)]);
    }
    var flagged = flagN != null && run.marked[s][flagN];
    screen.appendChild(el('div', { class: 'ap-main' }, [
      el('section', { class: 'ap-card' }, [
        el('div', { class: 'ap-cardhead' }, [el('span', { class: 'ap-item', text: title }),
          flagN != null ? el('button', { type: 'button', class: 'ap-flag' + (flagged ? ' on' : ''), 'aria-pressed': String(!!flagged),
            onclick: function () { run.marked[s][flagN] = !run.marked[s][flagN]; draw(); } }, [svg(ICON.flag, 20), flagged ? 'FLAGGED' : 'FLAG']) : null]),
        content,
        el('div', { class: 'ap-cardfoot' }, [
          el('button', { type: 'button', class: 'ap-pn', disabled: run.page === 'info', onclick: back }, [svg(ICON.left, 22), 'PREV']),
          run.page === 'end' ? el('button', { type: 'button', class: 'ap-pn strong', onclick: function () { endSection(false); } }, [run.si === run.order.length - 1 ? 'END TEST' : 'END SECTION', svg(ICON.right, 22)])
            : el('button', { type: 'button', class: 'ap-pn', onclick: next }, ['NEXT', svg(ICON.right, 22)])
        ])
      ]),
      el('aside', { class: 'ap-rail' }, [
        el('button', { type: 'button', class: 'ap-indexbtn' + (indexOpen ? ' on' : ''), 'aria-expanded': String(indexOpen), onclick: function () { run.indexOpen = !run.indexOpen; draw(); } }, [svg(ICON.menu, 30), 'INDEX']),
        el('div', { class: 'ap-railfoot' }, [el('button', { type: 'button', class: 'ap-indexbtn', title: 'Leave the test and resume later', onclick: exitTest }, [svg(ICON.left, 26), 'LEAVE']),
          el('div', { class: 'ap-who', text: (window.AHA && window.AHA.isStudent()) ? (window.AHA.name || window.AHA.email || '') : 'Instructor preview' })])
      ]),
      indexOpen ? indexPanel() : null
    ]));
    var openMenu = run.menu; if (openMenu) { var m = screen.querySelector('[data-menu="' + openMenu + '"]'); if (m) m.hidden = false; }
    // keep the passage where it was; when the item changes, bring its spot near the top
    var pass = screen.querySelector('.ap-pass'), here = s + '|' + run.qi + '|' + run.page;
    if (pass && pass === oldPass) pass.scrollTop = keep;
    if (pass && run.lastQ !== here) {
      var on = pass.querySelector('.on');
      if (on) { var r = on.getBoundingClientRect(), pr = pass.getBoundingClientRect(); if (r.top < pr.top + 20 || r.bottom > pr.bottom - 40) pass.scrollTop += r.top - pr.top - 12; }
      else if (pass !== oldPass) pass.scrollTop = 0;
    }
    run.lastQ = here;
  }

  /* Tools and Contrast menus */
  function menuBtn(id, icon, label, items) {
    var open = run.menu === id;
    var list = el('div', { class: 'ap-menu', role: 'menu', 'data-menu': id, hidden: true }, items.map(function (it) {
      var on = id === 'tools' ? (it[1] === 'zoom' ? run.tools.zoom > 0 : run.tools[it[1]]) : (it[1] === 'reverse') === !!run.tools.reverse;
      var text = it[1] === 'zoom' ? 'Magnifier: ' + ['100%', '125%', '150%'][run.tools.zoom] : it[0];
      return el('button', { type: 'button', role: id === 'tools' ? 'menuitemcheckbox' : 'menuitemradio', 'aria-checked': String(!!on), class: on ? 'on' : null, onclick: function () {
        if (id === 'contrast') run.tools.reverse = it[1] === 'reverse';
        else if (it[1] === 'zoom') run.tools.zoom = (run.tools.zoom + 1) % 3;
        else run.tools[it[1]] = !run.tools[it[1]];
        if (it[1] !== 'zoom') run.menu = null;
        draw();
      } }, [el('span', { class: 'ap-tick', text: on ? '✓' : '' }), text]);
    }));
    return el('div', { class: 'ap-menuwrap' }, [
      el('button', { type: 'button', class: 'ap-menubtn' + (open ? ' on' : ''), 'aria-haspopup': 'menu', 'aria-expanded': String(open), onclick: function () {
        run.menu = open ? null : id; draw();
        document.removeEventListener('mousedown', outside); if (run.menu) setTimeout(function () { document.addEventListener('mousedown', outside); }, 0);
      } }, [svg(icon, 22), el('span', { class: 'ap-menulabel', text: label.toUpperCase() }), svg(ICON.caret, 18)]),
      list
    ]);
  }
  function outside(e) { if (run && run.menu && !(e.target.closest && e.target.closest('.ap-menuwrap'))) { run.menu = null; document.removeEventListener('mousedown', outside); draw(); } }

  function next() {
    var n = secData().questions.length;
    if (run.page === 'info') { run.page = 'instr'; clockStart(); }
    else if (run.page === 'instr') { run.page = 'item'; run.qi = 0; }
    else if (run.page === 'item') { if (run.qi < n - 1) run.qi++; else run.page = 'end'; }
    draw();
  }
  function back() {
    if (run.page === 'end') { run.page = 'item'; run.qi = secData().questions.length - 1; }
    else if (run.page === 'item') { if (run.qi > 0) run.qi--; else run.page = 'instr'; }
    else if (run.page === 'instr') run.page = 'info';
    draw();
  }
  function goQ(i) { clockStart(); run.page = 'item'; run.qi = i; draw(); }
  function exitTest() {
    C.confirmBox('Leave the test?', 'Answers and time left are kept. Resume from ACT tests on screen.').then(function (y) { if (y) { stopTimer(); run.paused = true; close(); C.go('actTests'); } });
  }
  function keys(e) {
    if (!run || C.state.view !== 'actPlay') return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]') || document.querySelector('.ap-zoombox')) { if (e.key === 'Escape') closeZoom(); return; }
    if (e.key === 'ArrowRight' && !e.altKey) { next(); e.preventDefault(); return; }
    if (e.key === 'ArrowLeft' && !e.altKey) { back(); e.preventDefault(); return; }
    if (run.page !== 'item') return;
    var q = secData().questions[run.qi], L = Object.keys(q.choices), k = e.key.toUpperCase();
    if (L.indexOf(k) >= 0 && !e.metaKey && !e.ctrlKey) choose(q, k);
  }

  /* section pages (our own wording) */
  function infoPage() {
    var s = sec();
    var calc = { E: 'You may use scratch paper.', M: 'You may use an approved calculator and scratch paper.', R: 'You may use scratch paper.', S: 'You may use scratch paper. Calculators are not allowed on this section.' }[s];
    return el('div', { class: 'ap-content page' }, [el('h2', { text: SEC[s] + ' Test Directions' }),
      el('p', { text: 'The next screen has the instructions for the ' + SEC[s] + ' test. You can come back to them at any time: select Index, then Instructions.' }),
      el('p', { text: calc }),
      el('p', {}, [run.timed ? 'The timer starts when you select ' : 'This test is untimed. Select ', el('b', { text: 'Next' }), run.timed ? ' to begin the ' + SEC[s] + ' test.' : ' to begin.'])]);
  }
  function instrPage() {
    var s = sec(), n = secData().questions.length;
    var body = {
      E: ['In the passages that follow, some words and phrases are underlined. The underlined part for the current item is shaded. The choices on the right are alternatives to it; choose the one that best fits the question. If you think the original is best, choose “No Change.”',
        'Some items ask about a section of the passage or the passage as a whole. These refer to a letter or number in square brackets [ ] rather than an underlined part.',
        'Read each passage through once before you begin its items. For many items you will need to read several sentences beyond the underlined part.'],
      M: ['Solve each problem, choose the correct answer, and select it.', 'Do not spend too long on any one problem. Answer as many as you can; you may return to problems in the time left.',
        'You may use an approved calculator on this test. Some problems may be best done without one.',
        'Unless a problem says otherwise: figures are not necessarily drawn to scale; geometric figures lie in a plane; “line” means a straight line; “average” means the arithmetic mean.'],
      R: ['There are several passages in this test, each followed by several items. After reading a passage, choose the best answer to each item. You may refer to the passage as often as you need to.',
        'These passages come from a printed form, so the original line numbers are shown every five lines for items that refer to lines.'],
      S: ['There are several passages in this test, each followed by several items. After reading a passage, choose the best answer to each item. You may refer to the passage as often as you need to.',
        'You may not use a calculator on this test. Select Zoom on a figure to see it larger.']
    }[s];
    return el('div', { class: 'ap-content page' }, [el('p', { text: n + ' questions' })].concat(body.map(function (t) { return el('p', { text: t }); }))
      .concat([el('p', {}, ['Select the ', el('b', { text: 'Next' }), ' button to proceed.'])]));
  }
  function endPage() {
    var s = sec(), qs = secData().questions;
    var un = qs.filter(function (q) { return !run.answers[s][q.n]; }), fl = qs.filter(function (q) { return run.marked[s][q.n]; });
    function list(arr) { return el('div', { class: 'ap-chips' }, arr.map(function (q) { return el('button', { type: 'button', class: 'ap-chip', text: 'Item ' + q.n, onclick: function () { goQ(qs.indexOf(q)); } }); })); }
    return el('div', { class: 'ap-content page' }, [el('h2', { text: 'You have reached the end of the ' + SEC[s] + ' section.' }),
      el('p', { text: un.length ? un.length + ' unanswered:' : 'Every item is answered.' }), un.length ? list(un) : null,
      fl.length ? el('p', { text: fl.length + ' flagged:' }) : null, fl.length ? list(fl) : null,
      el('p', {}, ['Use ', el('b', { text: 'Index' }), ' or the items above to go back. When you are done, select ', el('b', { text: run.si === run.order.length - 1 ? 'End Test' : 'End Section' }), '.']),
      el('p', { class: 'ap-small' }, [el('button', { type: 'button', class: 'ap-textbtn', text: 'Leave and resume later', onclick: exitTest })])]);
  }

  /* Index: item list with a filter */
  function preview(q) {
    var t = (q.stem || '').replace(/\\\(|\\\)/g, '').replace(/<[^>]+>|\*/g, '').replace(/\s+/g, ' ').trim();
    if (!t && q.choices) t = 'Choices: ' + Object.keys(q.choices).map(function (k) { return q.choices[k]; }).filter(Boolean).slice(0, 2).join(' / ');
    return t.length > 90 ? t.slice(0, 88) + '…' : t;
  }
  function indexPanel() {
    var s = sec(), qs = secData().questions, f = run.filter || 'all';
    var show = qs.filter(function (q) { return f === 'all' || (f === 'flag' && run.marked[s][q.n]) || (f === 'un' && !run.answers[s][q.n]) || (f === 'ans' && run.answers[s][q.n]); });
    var sel = el('select', { class: 'ap-filter', 'aria-label': 'Filter items', onchange: function (e) { run.filter = e.target.value; draw(); } },
      [['all', 'ALL QUESTIONS'], ['un', 'UNANSWERED'], ['ans', 'ANSWERED'], ['flag', 'FLAGGED']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: f === o[0] }); }));
    var cards = [];
    if (f === 'all') ['info', 'instr'].forEach(function (pg) {
      cards.push(el('button', { type: 'button', class: 'ap-icard' + (run.page === pg ? ' cur' : ''), onclick: function () { run.page = pg; run.indexOpen = false; draw(); } },
        [el('span', { class: 'ap-ihead', text: pg === 'info' ? 'Information' : 'Instructions' })]));
    });
    show.forEach(function (q) {
      var i = qs.indexOf(q), cur = run.page === 'item' && i === run.qi;
      cards.push(el('button', { type: 'button', class: 'ap-icard' + (cur ? ' cur' : ''), onclick: function () { run.indexOpen = false; goQ(i); } }, [
        el('span', { class: 'ap-ihead' }, ['Item ' + q.n, el('span', { class: 'ap-istate' }, [run.marked[s][q.n] ? svg(ICON.flag, 15) : null, run.answers[s][q.n] ? 'Answered' : 'Unanswered'])]),
        el('span', { class: 'ap-ibody', text: preview(q) })]));
    });
    if (!show.length) cards.push(el('p', { class: 'ap-small', text: 'No items match.' }));
    var panel = el('div', { class: 'ap-index', role: 'dialog', 'aria-label': 'Index of items' }, [
      el('div', { class: 'ap-ifilter' }, [el('span', { text: 'Filter by' }), sel]), el('div', { class: 'ap-ilist' }, cards)]);
    setTimeout(function () { var c = panel.querySelector('.ap-icard.cur'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); }, 0);
    return panel;
  }

  /* figure zoom */
  function zoomable(name, alt) {
    var i = img(name, alt);
    return el('div', { class: 'ap-zoomwrap' }, [el('button', { type: 'button', class: 'ap-zoombtn', onclick: function () { openZoom(name, alt); } }, [svg(ICON.zoom, 20), 'ZOOM']), i]);
  }
  function openZoom(name, alt) {
    closeZoom();
    var big = el('img', { src: run.data.figs[name], alt: alt || 'Figure', class: 'ap-zoomimg' });
    var box = el('div', { class: 'ap-zoombox', role: 'dialog', 'aria-label': 'Zoomed figure', onclick: function (e) { if (e.target === box) closeZoom(); } }, [
      el('div', { class: 'ap-zoominner' }, [el('button', { type: 'button', class: 'ap-zoomclose', 'aria-label': 'Close', onclick: closeZoom }, [svg(ICON.x, 22)]), big])]);
    screen.appendChild(box);
  }
  function closeZoom() { var b = screen && screen.querySelector('.ap-zoombox'); if (b) b.remove(); }

  /* ---------- question pane ---------- */
  function questionPane(q) {
    var s = sec(), A = run.answers[s], El = (run.elim[s][q.n] = run.elim[s][q.n] || {}), R = (run.revealed[s][q.n] = run.revealed[s][q.n] || {});
    var pane = el('div', { class: 'ap-q', 'aria-label': 'Item ' + q.n });
    if (q.note) pane.appendChild(el('p', { class: 'ap-note', text: q.note }));
    if (q.stem) pane.appendChild(rich(q.stem, el('div', { class: 'ap-stem' })));
    (q.figs || []).forEach(function (f) { pane.appendChild(zoomable(f, 'Figure for item ' + q.n)); });
    var list = el('div', { class: 'ap-choices', role: 'radiogroup', 'aria-label': 'Answer choices' });
    Object.keys(q.choices).forEach(function (L) {
      var sel = A[q.n] === L, out = !!El[L], masked = run.tools.mask && !R[L];
      var content = el('span', { class: 'ap-ctext' });
      if (masked) content.appendChild(el('span', { class: 'ap-masked', text: 'Select to reveal' }));
      else {
        if (q.choiceFigs && q.choiceFigs[L]) content.appendChild(zoomable(q.choiceFigs[L], 'Choice ' + L));
        if (q.choices[L]) rich(q.choices[L].replace(/^No Change$/, '<b>No Change</b>').replace(/^Delete\b/, '<b>Delete</b>'), content);
      }
      var row = el('div', { class: 'ap-crow' + (out ? ' out' : '') + (sel ? ' sel' : '') }, [
        el('button', { type: 'button', class: 'ap-choice', role: 'radio', 'aria-checked': String(sel), 'aria-label': masked ? 'Choice ' + L + ', covered' : null,
          onclick: function (e) { if (e.target.closest && e.target.closest('.ap-zoombtn')) return; if (masked) { R[L] = true; draw(); return; } choose(q, L); } },
          [el('span', { class: 'ap-radio', 'aria-hidden': 'true' }), el('span', { class: 'ap-letter', text: L + '.' }), content]),
        run.tools.elim ? el('button', { type: 'button', class: 'ap-x' + (out ? ' on' : ''), 'aria-pressed': String(out), 'aria-label': (out ? 'Restore ' : 'Eliminate ') + L,
          title: out ? 'Restore this choice' : 'Eliminate this choice', onclick: function () { El[L] = !El[L]; if (El[L] && A[q.n] === L) delete A[q.n]; draw(); } }, [svg(ICON.x, 20)]) : null
      ]);
      list.appendChild(row);
    });
    pane.appendChild(list);
    return pane;
  }
  function choose(q, L) {
    var s = sec(); if (run.elim[s][q.n] && run.elim[s][q.n][L]) run.elim[s][q.n][L] = false;
    run.answers[s][q.n] = L;
    draw();
  }

  /* ---------- passages ---------- */
  function passageFor(q) {
    var s = sec(), sd = secData(), label = q.passage;
    var key = s + '|' + label;
    var wrap = run.passCache[key];
    if (!wrap) {
      wrap = el('div', { class: 'ap-pass', tabindex: '0', 'aria-label': 'Passage ' + label });
      var p = (sd.passages || []).filter(function (x) { return x.label === label; })[0];
      var inner = el('div', { class: 'ap-ptext' });
      if (s === 'E') englishPassage(p, inner);
      else if (s === 'R') readingPassage(p, inner);
      else sciencePassage(p, inner);
      wrap.appendChild(inner);
      wrap.addEventListener('mouseup', function () { if (run.tools.hl) highlight(inner); });
      wrap.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-q]'); if (!b || run.tools.hl) return;
        var n = +b.getAttribute('data-q'), i = sd.questions.findIndex(function (x) { return x.n === n; }); if (i >= 0) goQ(i);
      });
      run.passCache[key] = wrap;
    }
    Array.prototype.forEach.call(wrap.querySelectorAll('.on'), function (n) { n.classList.remove('on'); });
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-q="' + q.n + '"]'), function (n) { n.classList.add('on'); });
    wrap.classList.toggle('hl', run.tools.hl);
    readerSetup(wrap);
    return wrap;
  }
  function englishPassage(p, box) {
    box.appendChild(el('h3', { class: 'ap-ptitle' }, [el('span', { class: 'ap-plabel', text: 'Passage ' + p.label }), el('span', { text: p.title })]));
    p.paras.forEach(function (t) {
      var m = t.match(/^¶(\d+)$/);
      if (m) { box.appendChild(el('div', { class: 'ap-paranum', text: '[' + m[1] + ']' })); return; }
      box.appendChild(rich(t, el('p')));
    });
  }
  function readingPassage(p, box) {
    box.appendChild(el('h3', { class: 'ap-ptitle' }, [el('span', { class: 'ap-plabel', text: 'Passage ' + p.label })]));
    if (p.intro) box.appendChild(rich(p.intro.replace(/^([A-Z][A-Z ]+:)/, '<b>$1</b>'), el('p', { class: 'ap-intro' })));
    var lines = el('div', { class: 'ap-lines' });
    var n = 0;
    p.lines.forEach(function (l) {
      // paired passages: "Passage B by …" headings and a note before Passage B are not numbered lines
      if (l.head) { lines.appendChild(el('div', { class: 'ap-line' }, [el('span', { class: 'ap-ln' }), rich(l.head, el('b', { class: 'ap-lt ap-subhead' }))])); return; }
      if (l.note) { lines.appendChild(el('div', { class: 'ap-line' }, [el('span', { class: 'ap-ln' }), rich(l.note, el('span', { class: 'ap-lt ap-subnote' }))])); return; }
      n++;
      lines.appendChild(el('div', { class: 'ap-line' + (l.para ? ' para' : '') }, [el('span', { class: 'ap-ln', 'aria-hidden': n % 5 ? 'true' : null, text: n % 5 ? '' : n }), rich(l.t, el('span', { class: 'ap-lt' }))]));
    });
    box.appendChild(lines);
    if (p.credit) box.appendChild(rich(p.credit, el('p', { class: 'ap-credit' })));
    (p.figures || []).forEach(function (f) { box.appendChild(zoomable(f.file, 'Figure for passage ' + p.label)); });
  }
  function sciencePassage(p, box) {
    box.appendChild(el('h3', { class: 'ap-ptitle' }, [el('span', { class: 'ap-plabel', text: 'Passage ' + p.label })]));
    p.blocks.forEach(function (b) {
      if (b.type === 'fig') box.appendChild(zoomable(b.file, 'Figure'));
      else if (b.type === 'h') box.appendChild(rich(b.text, el('h4', { class: 'ap-sub' })));
      else box.appendChild(rich(b.text, el('p', { class: /^\d+\.\s/.test(b.text) ? 'ap-step' : null })));
    });
  }

  /* highlighter: wraps the selected text in <mark>; selecting inside a highlight removes it */
  function highlight(inner) {
    var sel = root.getSelection && root.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var r = sel.getRangeAt(0); if (!inner.contains(r.commonAncestorContainer)) return;
    var anc = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
    var hit = anc.closest && anc.closest('mark.ap-hl');
    if (hit) { var par = hit.parentNode; while (hit.firstChild) par.insertBefore(hit.firstChild, hit); par.removeChild(hit); sel.removeAllRanges(); return; }
    var walker = document.createTreeWalker(anc, NodeFilter.SHOW_TEXT);
    var nodes = [], n;
    while ((n = walker.nextNode())) if (r.intersectsNode(n) && n.nodeValue.trim()) nodes.push(n);
    nodes.forEach(function (t) {
      var s0 = t === r.startContainer ? r.startOffset : 0, e0 = t === r.endContainer ? r.endOffset : t.nodeValue.length;
      if (e0 <= s0 || (t.parentNode.closest && t.parentNode.closest('.ap-qn,.ap-ln'))) return;
      var mid = t.splitText(s0); mid.splitText(e0 - s0);
      var mk = el('mark', { class: 'ap-hl' }); mid.parentNode.insertBefore(mk, mid); mk.appendChild(mid);
    });
    sel.removeAllRanges();
  }
  /* line reader: a clear band that follows the pointer, the rest of the passage shaded */
  function readerSetup(wrap) {
    var old = wrap.querySelector('.ap-reader'); if (old) old.remove();
    if (!run.tools.reader) { wrap.onmousemove = null; return; }
    var band = el('div', { class: 'ap-reader', 'aria-hidden': 'true' }, [el('div', { class: 'ap-rtop' }), el('div', { class: 'ap-rbot' })]);
    wrap.appendChild(band);
    function place(y) { var h = 3 * 1.7 * parseFloat(getComputedStyle(wrap).fontSize || 16); band.firstChild.style.height = Math.max(0, y - h / 2) + 'px'; band.lastChild.style.top = (y + h / 2) + 'px'; }
    place(120); setTimeout(function () { band.style.height = wrap.scrollHeight + 'px'; }, 0);
    wrap.onmousemove = function (e) { var r = wrap.getBoundingClientRect(); place(e.clientY - r.top + wrap.scrollTop); band.style.height = wrap.scrollHeight + 'px'; };
  }

  /* ---------- results ---------- */
  function record() {
    var responses = {};
    run.order.forEach(function (s) { responses[s] = {}; run.data.sections[s].questions.forEach(function (q) { var a = run.answers[s][q.n]; responses[s][String(q.n)] = a ? { a: a } : {}; }); });
    return { form: run.form, sections: run.order.slice(), responses: responses };
  }
  function renderDone(main) {
    close();
    if (!run || !run.finished) { C.go('actTests'); return; }
    var idx = C.idx(), S = C.scoring(), rec = record(), r = null;
    try { r = S.scoreAttempt(idx, rec); } catch (e) {}
    var wrap = el('div', { class: 'stack' });
    wrap.appendChild(el('div', { class: 'spread' }, [el('div', {}, [el('h1', { text: run.data.title + ' · preview results' }), el('p', { class: 'muted', style: 'margin:4px 0 0', text: 'Scored with the form’s answer key and scale table. Nothing has been saved.' })]),
      el('button', { class: 'btn ghost', type: 'button', text: 'Back to ACT tests', onclick: function () { C.go('actTests'); } })]));
    if (r) {
      var tiles = run.order.map(function (s) { var x = r.sections[s]; return C.tile(x ? x.scale : null, SEC[s] + (x ? ' · ' + x.raw + ' right' : '')); });
      if (r.composite != null) tiles.unshift(C.tile(r.composite, 'Composite', true));
      wrap.appendChild(el('div', { class: 'tiles' }, tiles));
    }
    // answers by section
    run.order.forEach(function (s) {
      var its = (r ? r.items : []).filter(function (i) { return i.sec === s; });
      var t = el('table', { class: 'ap-ans' }, [el('thead', {}, [el('tr', {}, ['Q', 'Yours', 'Key', ''].map(function (h) { return el('th', { text: h }); }))])]);
      var tb = el('tbody');
      its.forEach(function (i) { tb.appendChild(el('tr', { class: (i.right ? '' : 'miss') + (i.scored ? '' : ' prac') }, [el('td', { text: i.q }), el('td', { text: i.given || '–' }), el('td', { text: i.ans }), el('td', { text: (i.right ? '✓' : '✗') + (i.scored ? '' : ' (not scored)') })])); });
      t.appendChild(tb);
      wrap.appendChild(el('details', { class: 'card' }, [el('summary', { text: SEC[s] + ': ' + its.filter(function (i) { return i.right; }).length + ' of ' + its.length + ' right (all questions)' }), t]));
    });
    // save to a student (optional)
    var students = C.students();
    var sel = el('select', { id: 'ap_student' }, [el('option', { value: '', text: 'Choose a student' })].concat(students.map(function (s) { return el('option', { value: s.id, text: s.name || 'Unnamed' }); })));
    var stu = !!(window.AHA && window.AHA.isStudent());   /* website: a student's test saves to their own page */
    if (stu) { sel.value = window.AHA.studentId; sel.style.display = 'none'; }
    var note = el('span', { class: 'note' });
    var btn = el('button', { class: 'btn', type: 'button', text: stu ? 'Save to my scores' : 'Save as a practice test', disabled: C.canWrite() === false || !C.db(), onclick: function () {
      var sid = sel.value; if (!sid) { note.textContent = 'Choose a student first.'; return; }
      var rr = S.scoreAttempt(idx, rec);
      var full = Object.assign({ studentId: sid, date: C.today(), timing: run.timed ? 'timed' : 'untimed', setting: 'In office', notes: 'Taken on screen (' + run.data.title + ' preview).', dataVersion: (C.data() || {}).version, source: 'onscreen' }, rec);
      full.results = { composite: rr.composite == null ? null : rr.composite, stem: rr.stem == null ? null : rr.stem };
      S.SECS.forEach(function (s) { if (rr.sections[s]) full.results[s] = { raw: rr.sections[s].raw, scale: rr.sections[s].scale }; });
      full.enteredAt = new Date().toISOString();
      btn.disabled = true; btn.textContent = 'Saving…';
      var ref = C.db().collection('attempts').doc();
      ref.set(full).then(function () { run = null; C.go('attempt', sid, ref.id); }).catch(function (e) { btn.disabled = false; btn.textContent = 'Save as a practice test'; note.textContent = C.writeErr(e); });
    } });
    wrap.appendChild(el('div', { class: 'card stack', style: 'gap:10px' }, [el('h2', { text: 'Keep these results' }),
      el('p', { class: 'muted', style: 'margin:0', text: stu ? 'Saves your answers and scores to your page, with a score report.' : 'Optional. Saves the answers as a practice test on a student’s page, with the usual score report.' }),
      el('div', { class: 'row' }, [sel, btn, note])]));
    main.appendChild(wrap);
  }

  /* ---------- styles ---------- */
  function css() {
    if (document.getElementById('ap-style')) return;
    var k = [
      '.ap-screen{position:fixed;inset:0;z-index:50;background:#e8e9eb;color:#1a1a1a;display:flex;flex-direction:column;font-family:var(--font-body);font-size:16px;color-scheme:light}',
      '.ap-screen.zoom1{font-size:19px}.ap-screen.zoom2{font-size:22px}',
      '.ap-screen button{font-family:inherit}',
      /* top bar */
      '.ap-top{display:flex;align-items:center;gap:24px;background:#1c1c1c;color:#fff;padding:0 18px;min-height:64px;flex:none;font-size:16px}',
      '.ap-brand{display:flex;flex-direction:column;line-height:1.1;min-width:150px}.ap-brand b{font-family:"EB Garamond",Georgia,serif;font-size:26px;letter-spacing:.02em}.ap-brand span{font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.8}',
      '.ap-menus{display:flex;gap:18px;flex:1;justify-content:center}',
      '.ap-menuwrap{position:relative}',
      '.ap-menubtn{display:flex;align-items:center;gap:6px;background:none;border:0;color:#fff;padding:8px 10px;border-radius:4px;cursor:pointer;font-weight:700;letter-spacing:.04em;font-size:15px}',
      '.ap-menubtn:hover,.ap-menubtn.on{background:#3a3a3a}',
      '.ap-menu{position:absolute;top:calc(100% + 6px);left:0;min-width:220px;background:#fff;color:#1a1a1a;border:1px solid #bbb;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.25);padding:6px 0;z-index:8}',
      '.ap-menu button{display:flex;gap:8px;align-items:center;width:100%;text-align:left;background:none;border:0;padding:9px 16px;font-size:15px;cursor:pointer;color:#1a1a1a}',
      '.ap-menu button:hover{background:#eee}.ap-menu button.on{font-weight:700}.ap-tick{width:1em;display:inline-block}',
      '.ap-status{display:flex;align-items:center;gap:8px;white-space:nowrap}.ap-lbl{opacity:.85;margin-left:10px}.ap-val{font-weight:600;font-variant-numeric:tabular-nums}',
      '.ap-iconbtn{background:none;border:0;color:#fff;cursor:pointer;padding:6px;margin-left:6px;display:flex;border-radius:4px}.ap-iconbtn:hover{background:#3a3a3a}',
      '.ap-end{display:flex;align-items:center;gap:8px;background:none;border:0;color:#fff;font-weight:700;letter-spacing:.03em;cursor:pointer;padding:8px 6px;margin-left:14px;font-size:15px}',
      '.ap-endbox{width:15px;height:15px;background:#fff;border-radius:3px;display:inline-block}',
      '.ap-notice{position:absolute;top:74px;left:50%;transform:translateX(-50%);background:#1c1c1c;color:#fff;padding:8px 16px;border-radius:6px;z-index:9}',
      /* main area */
      '.ap-main{flex:1;min-height:0;display:flex;gap:0;padding:12px 0 10px 10px;position:relative}',
      '.ap-screen.reverse .ap-main{filter:invert(1)}',
      '.ap-card{flex:1;min-width:0;background:#fff;border-radius:2px;box-shadow:0 1px 4px rgba(0,0,0,.18);display:flex;flex-direction:column;padding:0 14px}',
      '.ap-cardhead{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #d5d5d5;padding:12px 4px 10px;flex:none}',
      '.ap-item{font-size:1.1em;color:#333}',
      '.ap-flag{display:flex;align-items:center;gap:8px;background:none;border:0;font-weight:700;letter-spacing:.04em;color:#333;cursor:pointer;padding:4px 8px;border-radius:4px;font-size:.95em}',
      '.ap-flag:hover{background:#eee}.ap-flag.on{color:#000;background:#e4e4e4}',
      '.ap-cardfoot{display:flex;justify-content:flex-end;gap:26px;border-top:1px solid #d5d5d5;padding:10px 4px;flex:none}',
      '.ap-pn{display:flex;align-items:center;gap:4px;background:none;border:0;font-weight:700;font-size:1.05em;letter-spacing:.05em;color:#333;cursor:pointer;padding:6px 8px;border-radius:4px}',
      '.ap-pn:hover:not(:disabled){background:#eee}.ap-pn:disabled{color:#aaa;cursor:default}.ap-pn.strong{background:#1c1c1c;color:#fff;padding:6px 14px}',
      '.ap-rail{width:92px;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:8px 0}',
      '.ap-indexbtn{display:flex;flex-direction:column;align-items:center;gap:2px;background:none;border:0;color:#333;font-size:11px;font-weight:700;letter-spacing:.06em;cursor:pointer;padding:6px 10px;border-radius:4px}',
      '.ap-indexbtn:hover{background:#d9dadd}.ap-indexbtn.on{background:#1c1c1c;color:#fff}',
      '.ap-railfoot{display:flex;flex-direction:column;align-items:center;gap:10px}.ap-who{font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#555;text-align:center}',
      /* index panel */
      '.ap-index{position:absolute;top:12px;bottom:10px;right:92px;width:min(440px,60vw);background:#f2f3f5;border-left:1px solid #ccc;box-shadow:-4px 0 14px rgba(0,0,0,.15);display:flex;flex-direction:column;z-index:7}',
      '.ap-ifilter{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #ccc;font-size:.95em}',
      '.ap-filter{background:#4a4a4a;color:#fff;border:0;border-radius:4px;padding:8px 10px;font-weight:700;letter-spacing:.04em;font-family:inherit}',
      '.ap-ilist{overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:12px}',
      '.ap-icard{display:flex;flex-direction:column;text-align:left;background:#fff;border:1px solid #d0d0d0;border-radius:3px;padding:0;cursor:pointer;color:#1a1a1a;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
      '.ap-icard:hover{border-color:#777}.ap-ihead{display:flex;justify-content:space-between;gap:8px;background:#e8e9ec;padding:10px 14px;font-weight:700}',
      '.ap-icard.cur .ap-ihead{background:#cfcfcf}.ap-istate{display:flex;gap:6px;align-items:center;font-weight:500;font-size:.8em;color:#444}',
      '.ap-ibody{padding:10px 14px;font-size:.92em;line-height:1.45;color:#333}',
      /* content */
      '.ap-content{flex:1;min-height:0;display:flex}',
      '.ap-content.page{display:block;overflow:auto;padding:16px 8px;line-height:1.65;max-width:900px}.ap-content.page h2{font-size:1.05em;margin:0 0 14px}.ap-content.page p{margin:0 0 14px}',
      '.ap-content.split .ap-pass{flex:1 1 50%;overflow:auto;position:relative;padding:12px 18px 40px 10px;border-right:1px solid #d5d5d5}',
      '.ap-content.split .ap-q{flex:1 1 50%;overflow:auto;padding:16px 10px 40px 22px}',
      '.ap-content.single{overflow:auto}.ap-content.single .ap-q{max-width:900px;padding:16px 8px 40px}',
      '.ap-ptext{line-height:1.85;max-width:720px}',
      '.ap-ptitle{font-size:1em;text-transform:none;letter-spacing:0;color:#1a1a1a;margin:0 0 10px;display:flex;flex-direction:column;gap:4px;font-weight:700}.ap-plabel{font-size:.82em;letter-spacing:.06em;text-transform:uppercase;color:#555}',
      '.ap-ptext p{margin:0 0 1em}.ap-paranum{text-align:center;font-weight:700;margin:.2em 0 .4em}',
      '.ap-u{text-decoration:underline;text-underline-offset:3px;cursor:pointer}.ap-u.on{background:#d9d9d9;box-shadow:0 0 0 2px #d9d9d9}',
      '.ap-qn{display:inline-block;font-size:.72em;font-weight:700;border:1.5px solid #1a1a1a;min-width:1.7em;text-align:center;padding:0 3px;margin:0 3px;border-radius:2px;cursor:pointer;vertical-align:.12em;line-height:1.4}',
      '.ap-qn.on{background:#1a1a1a;color:#fff}',
      '.ap-intro{font-size:.95em}.ap-credit{font-size:.8em;color:#555}',
      '.ap-lines{display:grid;grid-template-columns:2.2em 1fr;column-gap:.6em;line-height:1.75}.ap-line{display:contents}',
      '.ap-subhead{display:block;margin:1em 0 .2em}.ap-subnote{display:block;font-size:.9em;font-style:italic;margin-bottom:.5em}.ap-ln{font-size:.72em;color:#666;text-align:right;padding-top:.4em}.ap-line.para .ap-lt{padding-left:1.4em}',
      '.ap-sub{text-transform:none;letter-spacing:0;color:#1a1a1a;font-size:1em;font-style:italic;font-weight:400;margin:1em 0 .4em}',
      '.ap-step{text-indent:-1.3em;padding-left:1.3em}',
      '.ap-zoomwrap{margin:12px 0}.ap-zoombtn{display:flex;align-items:center;gap:6px;background:none;border:0;font-weight:700;letter-spacing:.05em;font-size:.85em;color:#333;cursor:pointer;padding:4px 6px;margin-bottom:6px;border-radius:4px}.ap-zoombtn:hover{background:#eee}',
      '.ap-img{max-width:100%;height:auto;display:block}',
      '.ap-zoombox{position:absolute;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:20}',
      '.ap-zoominner{background:#fff;padding:36px 20px 20px;border-radius:4px;position:relative;max-width:94vw;max-height:90vh;overflow:auto}.ap-zoomimg{max-width:none;width:auto;height:auto;min-width:min(900px,85vw)}',
      '.ap-zoomclose{position:absolute;top:6px;right:6px;background:none;border:0;cursor:pointer;padding:4px}',
      /* question */
      '.ap-note{font-style:italic;margin:0 0 12px}.ap-stem{line-height:1.75;margin-bottom:28px}.ap-stem .katex{font-size:1.06em}',
      '.ap-choices{display:flex;flex-direction:column;gap:14px}',
      '.ap-crow{display:flex;align-items:center;gap:12px}',
      '.ap-choice{flex:1;display:flex;align-items:center;gap:12px;text-align:left;background:none;border:1px solid transparent;border-radius:4px;padding:10px 8px;cursor:pointer;color:#1a1a1a;font-size:1em;line-height:1.6;min-height:44px}',
      '.ap-choice:hover{background:#f2f2f2}.ap-crow.sel .ap-choice{background:#ececec;border-color:#bdbdbd}',
      '.ap-radio{flex:none;width:16px;height:16px;border:1.5px solid #555;border-radius:50%;background:#fff;position:relative}',
      '.ap-crow.sel .ap-radio{border-color:#000}.ap-crow.sel .ap-radio::after{content:"";position:absolute;inset:3px;border-radius:50%;background:#000}',
      '.ap-letter{flex:none;min-width:1.3em}.ap-ctext{flex:1;min-width:0}.ap-ctext .ap-zoomwrap{margin:0}.ap-ctext .ap-img{max-height:260px}',
      '.ap-crow.out .ap-ctext,.ap-crow.out .ap-letter{text-decoration:line-through;color:#888}.ap-crow.out .ap-img{opacity:.35}',
      '.ap-x{flex:none;width:32px;height:32px;display:flex;align-items:center;justify-content:center;background:#4a4a4a;color:#fff;border:0;border-radius:3px;cursor:pointer}',
      '.ap-x.on{background:#fff;color:#4a4a4a;border:2px solid #4a4a4a}',
      '.ap-masked{display:inline-block;background:#e3e3e3;border:1px dashed #999;border-radius:3px;padding:2px 12px;color:#555;font-size:.9em}',
      '.ap-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.ap-chip{background:#fff;border:1px solid #888;border-radius:3px;padding:5px 10px;cursor:pointer}.ap-chip:hover{background:#eee}',
      '.ap-small{font-size:.85em;color:#555}.ap-textbtn{background:none;border:0;padding:0;text-decoration:underline;cursor:pointer;color:inherit;font-size:inherit}',
      'mark.ap-hl{background:#cfcfcf;color:inherit;border-bottom:2px solid #1a1a1a}.ap-pass.hl{cursor:text}',
      '.ap-reader{position:absolute;left:0;right:0;top:0;pointer-events:none}.ap-rtop{position:absolute;left:0;right:0;top:0;background:rgba(0,0,0,.55)}.ap-rbot{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.55)}',
      /* tests and results pages in the app */
      '.ap-tag{font-size:12px;border:1px solid var(--ink);border-radius:999px;padding:2px 10px}',
      '.ap-check{flex-direction:row;align-items:center;gap:6px;color:var(--ink);font-size:14px}',
      '.ap-ans{border-collapse:collapse;margin-top:10px;font-size:13px}.ap-ans th,.ap-ans td{border-bottom:1px solid var(--line);padding:3px 10px;text-align:left}.ap-ans tr.miss td{font-weight:600}.ap-ans tr.prac td{color:var(--muted)}',
      '@media (max-width:1000px){.ap-top{flex-wrap:wrap;gap:8px;padding:8px 12px}.ap-menus{justify-content:flex-start}.ap-status{width:100%;justify-content:flex-end}.ap-content.split{flex-direction:column;overflow:auto}.ap-content.split .ap-pass,.ap-content.split .ap-q{flex:none;overflow:visible;border-right:0}.ap-rail{width:64px}}'
    ].join('\n');
    document.head.appendChild(el('style', { id: 'ap-style', text: k }));
  }

  /* ---------- api ---------- */
  root.ACTPlay = {
    init: function (ctx) { C = ctx; },
    isView: function (v) { return !!VIEWS[v]; },
    render: function (view, main) {
      css();
      if (view === 'actPlay') {
        if (run && run.paused) { run.paused = false; if (run.timed && run.clockOn && !run.finished) startTimer(); }
        renderPlay(); return;
      }
      close();
      if (view === 'actDone') return renderDone(main);
      renderTests(main);
    },
    leaving: function () { if (run && !run.finished) { stopTimer(); run.paused = true; run.menu = null; run.indexOpen = false; } close(); },
    _test: { run: function () { return run; }, load: load, start: start, next: next, back: back, choose: choose, submit: endSection, goQ: goQ }
  };
})(window);
