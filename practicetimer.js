/* Timed practice rounds for the question banks (Dec 15, 2026, Brendan): start a timer for a round of practice, counting up or
   down from a set number of minutes. While it runs it shows the time, the questions checked and right since the round began and
   the seconds per question. It keeps running while you move between questions or change filters, and pauses only on request.
   Time's up does not lock anything; it just says so. Nothing is saved.
   window.PracticeTimer.bar(key, stats) → element.  key: 'sat' | 'act' (each bank has its own round);
   stats(): { checked, right } counted over everything checked in that bank. */
(function (root) {
  'use strict';
  var R = {};   // key → { mode, minutes, acc, since, base:{checked,right}, done, setup }
  function el(t, a, k) {
    var n = document.createElement(t);
    Object.keys(a || {}).forEach(function (x) { var v = a[x]; if (v == null || v === false) return; if (x === 'text') n.textContent = v; else if (x.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(x.slice(2), v); else n.setAttribute(x, v === true ? '' : v); });
    (k || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function round(key) { return R[key] || (R[key] = { mode: 'up', minutes: 10, acc: 0, since: null, base: null, done: false, setup: false }); }
  function elapsed(r) { return r.acc + (r.since ? Date.now() - r.since : 0); }
  function mmss(ms) { var s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
  function bar(key, stats) {
    var r = round(key), box = el('div', { class: 'pt-bar', role: 'group', 'aria-label': 'Practice timer', style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;border:1px solid var(--line);border-radius:6px;padding:8px 12px' });
    function redraw() { var n = bar(key, stats); if (box.parentNode) box.parentNode.replaceChild(n, box); }
    function counts() { var s = stats(), b = r.base || { checked: 0, right: 0 }; return { checked: s.checked - b.checked, right: s.right - b.right }; }
    function summary() {
      var c = counts(), t = r.mode === 'down' ? Math.min(elapsed(r), r.minutes * 60000) : elapsed(r);
      return c.checked + ' checked · ' + c.right + ' right' + (c.checked ? ' · ' + Math.round(t / 1000 / c.checked) + ' s per question' : '');
    }
    if (!r.base && !r.setup) {
      box.appendChild(el('button', { type: 'button', class: 'btn ghost small', onclick: function () { r.setup = true; redraw(); }, text: 'Start a timed round' }));
      box.appendChild(el('span', { class: 'note', text: 'Time yourself on a set of questions.' }));
      return box;
    }
    if (!r.base) {
      box.appendChild(el('label', { class: 'row', style: 'gap:4px' }, [el('input', { type: 'radio', name: 'pt-mode-' + key, checked: r.mode === 'up', onchange: function () { r.mode = 'up'; redraw(); } }), 'Count up']));
      box.appendChild(el('label', { class: 'row', style: 'gap:4px' }, [el('input', { type: 'radio', name: 'pt-mode-' + key, checked: r.mode === 'down', onchange: function () { r.mode = 'down'; redraw(); } }), 'Count down from']));
      box.appendChild(el('input', { type: 'number', min: '1', max: '180', value: String(r.minutes), 'aria-label': 'Minutes', style: 'width:64px', disabled: r.mode !== 'down', onchange: function (e) { r.minutes = Math.max(1, parseInt(e.target.value, 10) || 1); } }));
      box.appendChild(el('span', { class: 'note', text: 'min' }));
      box.appendChild(el('button', { type: 'button', class: 'btn small', id: 'pt-start-' + key, onclick: function () { r.base = stats(); r.acc = 0; r.since = Date.now(); r.done = false; redraw(); }, text: 'Start' }));
      box.appendChild(el('button', { type: 'button', class: 'btn ghost small', onclick: function () { r.setup = false; redraw(); }, text: 'Cancel' }));
      return box;
    }
    var clock = el('b', { class: 'pt-clock', style: 'font-variant-numeric:tabular-nums;font-size:18px;min-width:4.5ch' });
    var info = el('span', { class: 'note pt-info' });
    var seen = false, made = Date.now();
    function tick() {
      if (box.isConnected) seen = true; else if (seen || Date.now() - made > 5000) { clearInterval(iv); return; }
      var e = elapsed(r);
      if (r.mode === 'down' && r.since && e >= r.minutes * 60000) { r.acc = r.minutes * 60000; r.since = null; r.done = true; redraw(); return; }
      clock.textContent = r.mode === 'down' ? mmss(r.minutes * 60000 - e) : mmss(e);
      info.textContent = (r.done ? (r.mode === 'down' && r.acc >= r.minutes * 60000 ? 'Time’s up · ' : 'Round over · ') : r.since ? '' : 'Paused · ') + summary();
    }
    var iv = setInterval(tick, 500);
    box.appendChild(el('span', { class: 'note', text: r.mode === 'down' ? 'Time left' : 'Time' }));
    box.appendChild(clock);
    box.appendChild(info);
    if (!r.done) box.appendChild(el('button', { type: 'button', class: 'btn ghost small', onclick: function () { if (r.since) { r.acc += Date.now() - r.since; r.since = null; } else r.since = Date.now(); redraw(); }, text: r.since ? 'Pause' : 'Resume' }));
    box.appendChild(el('button', { type: 'button', class: 'btn ghost small', onclick: function () { if (r.since) { r.acc += Date.now() - r.since; r.since = null; } r.done = true; redraw(); }, text: 'End round', hidden: r.done ? true : null }));
    if (r.done) box.appendChild(el('button', { type: 'button', class: 'btn ghost small', onclick: function () { r.base = null; r.setup = true; r.done = false; r.acc = 0; redraw(); }, text: 'New round' }));
    tick();
    return box;
  }
  root.PracticeTimer = { bar: bar, _rounds: R };
})(this);
