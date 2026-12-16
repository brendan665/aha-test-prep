/* Desmos button (Dec 15, 2026). Desmos's terms don't allow framing their calculator without an agreement (desmos.com/terms §5),
   so until AH&A has an API plan this opens Desmos's own test-day calculator in a separate window beside ours:
   SAT: desmos.com/testing/collegeboard/graphing · ACT: desmos.com/testing/digital-act/graphing (links from Brendan, Dec 15).
   The window is named per test, so pressing the button again brings the same window back instead of opening another.
   window.AHADesmos = { open(test), button(test, cls) }   test: 'SAT' | 'ACT' */
(function (root) {
  'use strict';
  var URL = { SAT: 'https://www.desmos.com/testing/collegeboard/graphing', ACT: 'https://www.desmos.com/testing/digital-act/graphing' };
  function open(test) {
    var t = test === 'ACT' ? 'ACT' : 'SAT';
    var w = Math.min(560, Math.round((screen.availWidth || 1200) * 0.4)), h = Math.round((screen.availHeight || 800) * 0.85);
    var left = Math.max(0, (screen.availLeft || 0) + (screen.availWidth || 1200) - w), top = (screen.availTop || 0) + 40;
    var win = null;
    try { win = window.open(URL[t], 'aha-desmos-' + t, 'popup=yes,width=' + w + ',height=' + h + ',left=' + left + ',top=' + top); } catch (e) { win = null; }
    if (win) { try { win.focus(); } catch (e) {} }
    else window.open(URL[t], '_blank', 'noopener');
    return win;
  }
  function button(test, cls) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls || 'btn ghost small';
    b.textContent = 'Desmos';
    b.title = 'Open the ' + (test === 'ACT' ? 'ACT' : 'SAT') + ' test-day Desmos graphing calculator in its own window';
    b.setAttribute('data-desmos', test === 'ACT' ? 'ACT' : 'SAT');
    b.addEventListener('click', function () { open(test); });
    return b;
  }
  root.AHADesmos = { open: open, button: button, url: URL };
})(this);
