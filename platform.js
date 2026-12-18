/* AH&A Test Prep — website platform layer (Dec 2026).
   Runs the same app code as the Claude artifact, on Firebase:
   - Sign-in: Google account or an emailed sign-in link. Only invited people get in.
   - Roles: users/{uid} = { role: 'instructor' | 'student', studentId, email, name }. A user doc is created on first sign-in from
     invites/{email} (rules check the invite); owners listed in AHA_CONFIG.owners become instructors without one.
   - window.claude.use('db' | 'user') gives the app the database it expects. Students get a view scoped to their own student record:
     their student doc, assignments, attempts and official scores, and the published lessons. Firestore rules enforce the same limits.
   - Test content (SAT bank, ACT forms, figures, lesson seeds) lives in Firestore behind sign-in, not as public files. fetch() of those
     paths is served from there, cached in the browser (IndexedDB) by content version.
   Needs: firebase-*-compat scripts and config.js (window.AHA_CONFIG) loaded first. */
(function () {
  'use strict';
  var CFG = window.AHA_CONFIG || {};
  var app = firebase.initializeApp(CFG.firebase);
  var auth = firebase.auth();
  var fs = firebase.firestore();
  try { fs.settings({ ignoreUndefinedProperties: true, merge: true }); } catch (e) {}

  var AHA = window.AHA = { role: null, studentId: null, email: null, uid: null, isStudent: function () { return AHA.role === 'student'; },
    isInstructor: function () { return AHA.role === 'instructor'; }, fs: fs, auth: auth, signOut: function () { return auth.signOut().then(function () { location.reload(); }); } };
  var resolveReady, ready = new Promise(function (r) { resolveReady = r; });
  AHA.ready = ready;

  /* ---------- sign-in screen ---------- */
  var CSS = '#aha-gate{position:fixed;inset:0;background:#fff;z-index:1000;display:flex;align-items:center;justify-content:center;font-family:Jost,system-ui,sans-serif}' +
    '#aha-gate .box{width:min(420px,92vw);display:flex;flex-direction:column;gap:14px}#aha-gate h1{font-family:"EB Garamond",Georgia,serif;font-weight:500;font-size:30px;margin:0}' +
    '#aha-gate input{font:inherit;padding:10px 12px;border:1px solid #bbb;border-radius:6px}#aha-gate button{font:inherit;padding:10px 14px;border-radius:6px;border:1px solid #111;background:#111;color:#fff;cursor:pointer}' +
    '#aha-gate button.ghost{background:#fff;color:#111}#aha-gate .note{color:#555;font-size:14px;margin:0}#aha-gate .or{color:#777;font-size:13px;text-align:center}' +
    'body.student-mode .instr-only{display:none!important}';
  function addStyle() { if (document.getElementById('aha-gate-css')) return; var s = document.createElement('style'); s.id = 'aha-gate-css'; s.textContent = CSS; document.head.appendChild(s); }
  function gate(build) {
    if (!document.body) { document.addEventListener('DOMContentLoaded', function () { gate(build); }); return; }
    addStyle();
    var g = document.getElementById('aha-gate'); if (!g) { g = document.createElement('div'); g.id = 'aha-gate'; document.body.appendChild(g); }
    g.textContent = ''; var box = document.createElement('div'); box.className = 'box'; g.appendChild(box);
    var logo = document.createElement('img'); logo.src = 'logo.svg'; logo.alt = 'Abigail Hillman & Associates'; logo.style.cssText = 'height:56px;align-self:flex-start'; box.appendChild(logo);
    build(box); return g;
  }
  function h(tag, props, kids) { var e = document.createElement(tag); Object.keys(props || {}).forEach(function (k) { if (k === 'text') e.textContent = props[k]; else if (k === 'onclick') e.onclick = props[k]; else e.setAttribute(k, props[k]); }); (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return e; }
  function domReady(f) { if (document.body) f(); else document.addEventListener('DOMContentLoaded', f); }
  function ungate() { var g = document.getElementById('aha-gate'); if (g) g.remove(); }

  function signInScreen(msg) {
    gate(function (box) {
      box.appendChild(h('h1', { text: 'AH&A Test Prep' }));
      box.appendChild(h('p', { class: 'note', text: msg || 'Sign in with the email address your instructor invited.' }));
      var status = h('p', { class: 'note', role: 'status' });
      box.appendChild(h('button', { type: 'button', onclick: function () {
        var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
        auth.signInWithPopup(p).catch(function (e) { status.textContent = friendly(e); });
      }, text: 'Sign in with Google' }));
      box.appendChild(h('div', { class: 'or', text: 'or get a sign-in link by email' }));
      var email = h('input', { type: 'email', placeholder: 'you@example.com', autocomplete: 'email', 'aria-label': 'Email address' });
      box.appendChild(email);
      box.appendChild(h('button', { type: 'button', class: 'ghost', onclick: function () {
        var em = (email.value || '').trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) { status.textContent = 'Type your email address first.'; return; }
        auth.sendSignInLinkToEmail(em, { url: location.origin + location.pathname, handleCodeInApp: true }).then(function () {
          try { localStorage.setItem('ahaEmailForSignIn', em); } catch (e) {}
          status.textContent = 'Check your email for a sign-in link from AH&A Test Prep. Open it on this device.';
        }).catch(function (e) { status.textContent = friendly(e); });
      }, text: 'Email me a sign-in link' }));
      box.appendChild(status);
    });
  }
  function friendly(e) {
    var c = (e && e.code) || '';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'Sign-in was closed before it finished.';
    if (c === 'auth/invalid-email') return 'That email address doesn’t look right.';
    if (c === 'auth/invalid-action-code' || c === 'auth/expired-action-code') return 'That sign-in link has expired or was already used. Ask for a new one.';
    return 'Sign-in didn’t work (' + (c || (e && e.message) || 'unknown error') + '). Try again.';
  }
  function message(title, text, withSignOut) {
    gate(function (box) {
      box.appendChild(h('h1', { text: title })); box.appendChild(h('p', { class: 'note', text: text }));
      if (withSignOut) box.appendChild(h('button', { type: 'button', class: 'ghost', onclick: AHA.signOut, text: 'Sign out' }));
    });
  }

  /* finish an emailed sign-in link */
  if (auth.isSignInWithEmailLink(location.href)) {
    var em = null; try { em = localStorage.getItem('ahaEmailForSignIn'); } catch (e) {}
    if (!em) em = (window.prompt('To finish signing in, type the email address the link was sent to.') || '').trim().toLowerCase();
    auth.signInWithEmailLink(em, location.href).then(function () {
      try { localStorage.removeItem('ahaEmailForSignIn'); } catch (e) {}
      history.replaceState(null, '', location.pathname);
    }).catch(function (e) { signInScreen(friendly(e)); });
  }

  /* ---------- role ---------- */
  function lc(s) { return String(s || '').trim().toLowerCase(); }
  function loadRole(user) {
    var email = lc(user.email), uref = fs.collection('users').doc(user.uid);
    return uref.get().then(function (d) {
      if (d.exists) return d.data();
      var owners = (CFG.owners || []).map(lc);
      if (owners.indexOf(email) >= 0) {
        var rec = { role: 'instructor', email: email, name: user.displayName || null, studentId: null, createdAt: new Date().toISOString(), via: 'owner' };
        return uref.set(rec).then(function () { return rec; });
      }
      return fs.collection('invites').doc(email).get().then(function (inv) {
        if (!inv.exists) return null;
        var i = inv.data();
        var rec = { role: i.role, email: email, name: user.displayName || i.name || null, studentId: i.role === 'student' ? i.studentId : null, createdAt: new Date().toISOString(), via: 'invite' };
        return uref.set(rec).then(function () { return fs.collection('invites').doc(email).set({ usedAt: rec.createdAt, uid: user.uid }, { merge: true }).catch(function () {}); }).then(function () { return rec; });
      });
    });
  }

  var started = false;
  auth.onAuthStateChanged(function (user) {
    if (!user) { if (!auth.isSignInWithEmailLink(location.href)) signInScreen(); return; }
    if (started) return;
    if (!user.emailVerified && user.providerData.every(function (p) { return p.providerId === 'password'; })) { message('Email not verified', 'Sign in with Google or an emailed link.', true); return; }
    loadRole(user).then(function (r) {
      if (!r) { message('Not invited yet', 'There’s no invitation for ' + user.email + '. Ask your AH&A instructor to invite this address, then sign in again.', true); return; }
      started = true;
      AHA.role = r.role; AHA.studentId = r.studentId || null; AHA.email = lc(user.email); AHA.uid = user.uid; AHA.name = r.name || user.displayName || null;
      domReady(function () { document.body.classList.add(r.role === 'student' ? 'student-mode' : 'instructor-mode'); ungate(); resolveReady(AHA); });
    }).catch(function (e) { message('Couldn’t open your account', 'The database answered: ' + ((e && e.code) || e) + '. Reload the page to try again.', true); });
  });

  /* ---------- the database the app expects ---------- */
  function emptySnap() { return { docs: [], empty: true, size: 0, metadata: { fromCache: false }, forEach: function () {} }; }
  function oneDocSnap(d) { var docs = d.exists ? [d] : []; return { docs: docs, empty: !docs.length, size: docs.length, metadata: d.metadata, forEach: function (f) { docs.forEach(f); } }; }
  function colRef(name) { var c = fs.collection(name); return { doc: function (id) { return id === undefined ? c.doc() : c.doc(id); }, add: function (v) { return c.add(v); } }; }
  function studentDb() {
    var sid = AHA.studentId;
    var OWN = { assignments: 1, attempts: 1, official: 1, practiceRounds: 1, grammarRatings: 1 }, NONE = { drillSets: 1, lessonVersions: 1, users: 1, invites: 1, content: 1 };
    return {
      doc: function (p) { return fs.doc(p); },
      collection: function (name) {
        var base = colRef(name);
        if (name === 'students') return Object.assign(base, { onSnapshot: function (cb, err) { return fs.collection('students').doc(sid).onSnapshot(function (d) { cb(oneDocSnap(d)); }, err); } });
        if (OWN[name]) { var q = fs.collection(name).where('studentId', '==', sid); return Object.assign(base, { onSnapshot: function (cb, err) { return q.onSnapshot(cb, err); }, get: function () { return q.get(); }, where: function (a, b, c) { return q.where(a, b, c); } }); }
        if (name === 'lessons') { var l = fs.collection('lessons'); return Object.assign(base, { onSnapshot: function (cb, err) { return l.onSnapshot(cb, err); }, get: function () { return l.get(); } }); }
        if (NONE[name]) return Object.assign(base, { onSnapshot: function (cb) { setTimeout(function () { cb(emptySnap()); }, 0); return function () {}; }, get: function () { return Promise.resolve(emptySnap()); } });
        var c = fs.collection(name); return Object.assign(base, { onSnapshot: function (cb, err) { return c.onSnapshot(cb, err); } });
      }
    };
  }
  var userApi = { id: function () { return Promise.resolve(AHA.uid); }, can: function () { return true; }, name: function () { return Promise.resolve(AHA.name); } };
  window.claude = { use: function (name) {
    return ready.then(function () {
      if (name === 'db') return AHA.role === 'student' ? studentDb() : fs;
      if (name === 'user') return userApi;
      return null;
    });
  } };

  /* ---------- test content behind sign-in ---------- */
  var CONTENT_RE = /^(testdata\.json|satbank\.json|lessons_seed\.json|lessons_drafts\.json|lessons_updates\.json|posdata\.json|formulas_(sat|act)\.json|grammar_(sat|act)\.json|vocab\.json|clauses\.json|patterns\.json|tricks\.json|actforms\/[\w-]+\.json|figpacks\/[\w-]+\.json)$/;
  var manifest = null;
  function getManifest() { if (!manifest) manifest = fs.collection('content').doc('_manifest').get().then(function (d) { return d.exists ? d.data() : { files: {} }; }); return manifest; }
  var idb = null;
  function openIdb() {
    if (idb) return idb;
    idb = new Promise(function (res) { try { var r = indexedDB.open('aha-content', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); }; } catch (e) { res(null); } });
    return idb;
  }
  function idbGet(k) { return openIdb().then(function (db) { if (!db) return null; return new Promise(function (res) { try { var q = db.transaction('f').objectStore('f').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }); }
  function idbPut(k, v) { return openIdb().then(function (db) { if (!db) return; try { db.transaction('f', 'readwrite').objectStore('f').put(v, k); } catch (e) {} }); }
  function chunkId(path, i) { return path.replace(/\//g, '~') + '#' + i; }
  function loadContent(path) {
    return getManifest().then(function (m) {
      var f = m.files && m.files[path.replace(/\//g, '~')];
      if (!f) { var e = new Error('missing'); e.status = 404; throw e; }
      var key = path + '@' + f.sha;
      return idbGet(key).then(function (hit) {
        if (hit) return hit;
        var ids = []; for (var i = 0; i < f.n; i++) ids.push(chunkId(path, i));
        return Promise.all(ids.map(function (id) { return fs.collection('content').doc(id).get(); })).then(function (ds) {
          var txt = ds.map(function (d) { if (!d.exists) throw new Error('chunk missing ' + d.id); return d.data().data; }).join('');
          idbPut(key, txt); return txt;
        });
      });
    });
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (u, o) {
    var p = String(u && u.url ? u.url : u).replace(/^\.\//, '').replace(location.origin + location.pathname.replace(/[^/]*$/, ''), '');
    if (CONTENT_RE.test(p)) return ready.then(function () { return loadContent(p); }).then(
      function (t) { return new Response(t, { status: 200, headers: { 'Content-Type': 'application/json' } }); },
      function (e) { return new Response('', { status: (e && e.status) || 500 }); });
    return realFetch(u, o);
  };
  AHA.loadContent = loadContent; AHA.chunkId = chunkId; AHA.resetContentCache = function () { manifest = null; };
})();
