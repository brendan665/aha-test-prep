/* AH&A Test Prep (website) — instructor admin: People and access, and Site content.
   People and access: invite a student (linked to a student record) or an instructor by email; see who has signed in; remove access.
     invites/{email} { role, studentId, name, invitedBy, invitedAt, usedAt?, uid? }   users/{uid} { role, studentId, email, name, createdAt, via }
   Site content: loads the test content (SAT bank, ACT forms, figures, lesson seeds) into Firestore from a content zip, in chunks
     under 1 MB: content/{path with / as ~}#{i} { path, i, data }, and content/_manifest { version, files: { key: { n, sha, size } } }.
   window.Admin = { init(ctx), isView(v), render(view, main) } */
(function (root) {
  'use strict';
  var C = null, VIEWS = { access: 1 };
  var users = [], invites = [], subscribed = false, busy = '';
  function el() { return C.el.apply(null, arguments); }
  function fs() { return root.AHA.fs; }
  function lc(s) { return String(s || '').trim().toLowerCase(); }
  function subscribe() {
    if (subscribed || !root.AHA || !root.AHA.isInstructor()) return; subscribed = true;
    fs().collection('users').onSnapshot(function (s) { users = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); C.render(); });
    fs().collection('invites').onSnapshot(function (s) { invites = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); C.render(); });
  }
  function studentName(id) { var s = C.students().filter(function (x) { return x.id === id; })[0]; return s ? s.name : (id ? '(removed student)' : ''); }

  /* "Send invite": opens a ready-made email in the instructor's Gmail (the site can't send email itself on the free Firebase plan) */
  function inviteMailUrl(em, role, name) {
    var site = location.origin + location.pathname, first = String(name || '').split(' ')[0];
    var body = (first ? 'Hi ' + first + ',' : 'Hi,') + '\n\n' +
      (role === 'student' ? 'You’re set up on AH&A Test Prep, where you’ll find your assigned drills, ACT practice tests and scores.'
                          : 'You’re set up as an instructor on AH&A Test Prep.') + '\n\n' +
      'To sign in:\n' +
      '1. Go to ' + site + '\n' +
      '2. Sign in with this email address: ' + em + '\n' +
      '   - If it’s a Google or Gmail address, choose “Sign in with Google.”\n' +
      '   - Otherwise, type the address and choose “Email me a sign-in link,” then click the link in that email (check your spam folder if it doesn’t arrive within a minute). Open the link on the same device.\n\n' +
      'There’s no password to set up, and you’ll stay signed in on that browser.\n\n' +
      'Let me know if you run into any trouble.\n';
    return 'https://mail.google.com/mail/?view=cm&fs=1&authuser=' + encodeURIComponent(root.AHA.email || '') + '&to=' + encodeURIComponent(em) +
      '&su=' + encodeURIComponent('Your AH&A Test Prep login') + '&body=' + encodeURIComponent(body);
  }
  function sendInviteBtn(em, role, name) {
    return el('a', { class: 'btn ghost small', href: inviteMailUrl(em, role, name), target: '_blank', rel: 'noopener', text: 'Send invite', title: 'Opens a ready-made invitation email in Gmail', style: 'text-decoration:none' });
  }

  function render(view, main) {
    subscribe();
    var wrap = el('div', { class: 'stack' });
    wrap.appendChild(el('h1', { text: 'People and access' }));
    if (!root.DATA_LOADED_CHECK && document.getElementById('dataNote') && /not loaded/.test(document.getElementById('dataNote').textContent)) wrap.appendChild(el('div', { class: 'banner', text: 'The test content isn’t loaded yet. Load the content zip under Site content below, then reload the page.' }));
    wrap.appendChild(el('p', { class: 'muted', text: 'Only invited email addresses can sign in. A student sees only their own page: their topics, drills, ACT practice tests and scores.' }));
    // invite form
    var email = el('input', { type: 'email', placeholder: 'name@example.com', 'aria-label': 'Email address', style: 'min-width:240px' });
    var role = el('select', { 'aria-label': 'Role' }, [el('option', { value: 'student', text: 'Student' }), el('option', { value: 'instructor', text: 'Instructor' })]);
    var stu = el('select', { 'aria-label': 'Student record' }, [el('option', { value: '', text: 'Choose the student…' })].concat(C.students().map(function (s) { return el('option', { value: s.id, text: s.name || 'Unnamed' }); })));
    role.onchange = function () { stu.style.display = role.value === 'student' ? '' : 'none'; };
    var note = el('span', { class: 'note', role: 'status' });
    var btn = el('button', { class: 'btn', type: 'button', text: 'Invite', onclick: function () {
      var em = lc(email.value);
      if (!/^\S+@\S+\.\S+$/.test(em)) { note.textContent = 'Type an email address.'; return; }
      if (role.value === 'student' && !stu.value) { note.textContent = 'Choose which student this is.'; return; }
      var rec = { role: role.value, studentId: role.value === 'student' ? stu.value : null, name: role.value === 'student' ? studentName(stu.value) : null, invitedBy: root.AHA.email, invitedAt: new Date().toISOString() };
      btn.disabled = true;
      fs().collection('invites').doc(em).set(rec).then(function () {
        btn.disabled = false; email.value = '';
        C.flash('Invited ' + em + '. Click Send invite next to their address to email them the site address and how to sign in.');
      }, function (e) { btn.disabled = false; note.textContent = 'Couldn’t save the invite (' + (e.code || e) + ').'; });
    } });
    wrap.appendChild(el('div', { class: 'card stack', style: 'gap:10px' }, [el('h2', { text: 'Invite someone' }),
      el('div', { class: 'row' }, [email, role, stu, btn]), note,
      el('p', { class: 'note', style: 'margin:0', text: 'Add the student on the Students list first (Add student), then invite their email here. Parents can share a student’s login, or you can invite a parent’s address to the same student record.' })]));
    // people table
    var byEmail = {};
    invites.forEach(function (i) { byEmail[i.id] = { email: i.id, invite: i }; });
    users.forEach(function (u) { var k = lc(u.email) || u.id; byEmail[k] = Object.assign(byEmail[k] || { email: k }, { user: u }); });
    var rows = Object.keys(byEmail).sort().map(function (k) { return byEmail[k]; });
    var tb = el('tbody');
    rows.forEach(function (r) {
      var u = r.user, i = r.invite, rl = (u || i).role, sid = (u || i).studentId;
      tb.appendChild(el('tr', {}, [
        el('td', { text: r.email }),
        el('td', { text: rl === 'student' ? 'Student' : 'Instructor' }),
        el('td', { text: rl === 'student' ? studentName(sid) : '' }),
        el('td', { class: 'note', text: u ? 'Signed in ' + String(u.createdAt || '').slice(0, 10) : 'Invited ' + String(i.invitedAt || '').slice(0, 10) + ', not signed in yet' }),
        el('td', { style: 'white-space:nowrap' }, [!u && i ? sendInviteBtn(r.email, rl, i.name) : null, ' ', r.email === root.AHA.email ? el('span', { class: 'note', text: 'You' }) : el('button', { class: 'btn ghost small', type: 'button', text: 'Remove access', onclick: function () {
          C.confirmBox('Remove access for ' + r.email + '?', 'They’re signed out of the site the next time it checks. Their student record, drills and scores stay.', 'Remove access', 'Keep').then(function (y) {
            if (!y) return;
            var ps = [];
            if (i) ps.push(fs().collection('invites').doc(r.email).delete());
            if (u) ps.push(fs().collection('users').doc(u.id).delete());
            Promise.all(ps).then(function () { C.flash('Removed access for ' + r.email + '.'); }, function (e) { C.flash('Couldn’t remove access (' + (e.code || e) + ').'); });
          });
        } })])
      ]));
    });
    wrap.appendChild(el('h2', { text: 'People' }));
    wrap.appendChild(rows.length ? el('div', { class: 'table-wrap' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Email', 'Role', 'Student', 'Status', ''].map(function (t) { return el('th', { text: t }); }))]), tb])])
      : el('p', { class: 'muted', text: 'No one invited yet.' }));
    wrap.appendChild(contentCard());
    main.appendChild(wrap);
  }

  /* ---------- site content ---------- */
  var CHUNK = 300000;   // characters; at most 3 bytes each in UTF-8, so every chunk stays under Firestore's 1 MiB document limit
  function sha(text) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return Array.from(new Uint8Array(b)).slice(0, 8).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  function chunks(t) { var out = [], i = 0; while (i < t.length) { var j = Math.min(t.length, i + CHUNK); if (j < t.length && /[\ud800-\udbff]/.test(t[j - 1])) j--; out.push(t.slice(i, j)); i = j; } return out.length ? out : ['']; }
  function contentCard() {
    var note = el('p', { class: 'note', role: 'status', style: 'margin:0', text: busy });
    var input = el('input', { type: 'file', accept: '.zip', 'aria-label': 'Content zip' });
    var btn = el('button', { class: 'btn ghost', type: 'button', text: 'Load content', onclick: function () {
      var f = input.files && input.files[0]; if (!f) { note.textContent = 'Choose the content zip first.'; return; }
      if (!root.JSZip) { note.textContent = 'The zip reader didn’t load. Reload the page and try again.'; return; }
      btn.disabled = true; load(f, function (t) { busy = t; note.textContent = t; }).then(function (n) { busy = ''; btn.disabled = false; note.textContent = 'Loaded ' + n + ' files. Everyone gets the new content the next time they open the site.'; },
        function (e) { btn.disabled = false; note.textContent = 'Stopped: ' + (e.code || e.message || e); });
    } });
    var man = el('span', { class: 'note' });
    fs().collection('content').doc('_manifest').get().then(function (d) { man.textContent = d.exists ? 'Loaded now: content version ' + d.data().version + ', ' + Object.keys(d.data().files || {}).length + ' files.' : 'No content loaded yet.'; }, function () {});
    return el('div', { class: 'card stack', style: 'gap:10px' }, [el('h2', { text: 'Site content' }),
      el('p', { class: 'muted', style: 'margin:0', text: 'The SAT question bank, ACT forms, figures and lesson seeds. They’re stored behind sign-in, not as public files. Load a new content zip when Claude sends one.' }),
      man, el('div', { class: 'row' }, [input, btn]), note, importBox()]);
  }
  /* one-time move from the Claude app: a JSON file { collection: { id: doc } } written with the same IDs */
  var MOVABLE = ['students', 'attempts', 'official', 'drillSets', 'assignments', 'lessons', 'lessonVersions'];
  function importBox() {
    var note = el('span', { class: 'note', role: 'status' });
    var input = el('input', { type: 'file', accept: '.json', 'aria-label': 'Data export from the Claude app' });
    var btn = el('button', { class: 'btn ghost', type: 'button', text: 'Bring in data', onclick: function () {
      var f = input.files && input.files[0]; if (!f) { note.textContent = 'Choose the export file first.'; return; }
      f.text().then(function (t) {
        var d = JSON.parse(t), jobs = [];
        MOVABLE.forEach(function (c) { Object.keys(d[c] || {}).forEach(function (id) { jobs.push([c, id, d[c][id]]); }); });
        return C.confirmBox('Bring in ' + jobs.length + ' records?', MOVABLE.filter(function (c) { return d[c]; }).map(function (c) { return c + ' ' + Object.keys(d[c]).length; }).join(', ') + '. Records with the same ID are replaced.', 'Bring in', 'Cancel').then(function (y) {
          if (!y) return; btn.disabled = true; var k = 0;
          return jobs.reduce(function (p, j) { return p.then(function () { k++; if (k % 20 === 0) note.textContent = 'Writing ' + k + ' of ' + jobs.length + '…'; return fs().collection(j[0]).doc(j[1]).set(j[2]); }); }, Promise.resolve())
            .then(function () { btn.disabled = false; note.textContent = 'Brought in ' + jobs.length + ' records.'; });
        });
      }).catch(function (e) { btn.disabled = false; note.textContent = 'Stopped: ' + (e.code || e.message || e); });
    } });
    return el('div', { class: 'stack', style: 'gap:6px;border-top:1px solid var(--line);padding-top:10px' }, [el('b', { text: 'Move data from the Claude app (one time)' }),
      el('p', { class: 'note', style: 'margin:0', text: 'Students, practice tests, official scores, drill sets, assignments and lesson pages, from the export file Claude prepares.' }), el('div', { class: 'row' }, [input, btn]), note]);
  }
  function load(file, progress) {
    return root.JSZip.loadAsync(file).then(function (zip) {
      var names = Object.keys(zip.files).filter(function (n) { return !zip.files[n].dir && /\.json$/.test(n); }).map(function (n) { return n.replace(/^content\//, ''); });
      var files = {}, done = 0;
      return names.reduce(function (p, n) {
        return p.then(function () {
          return (zip.file(n) || zip.file('content/' + n)).async('string').then(function (t) {
            return sha(t).then(function (h) {
              var parts = chunks(t);
              return parts.reduce(function (q, part, i) {
                return q.then(function () { progress('Loading ' + n + ' (' + (i + 1) + ' of ' + parts.length + ') · file ' + (done + 1) + ' of ' + names.length); return fs().collection('content').doc(root.AHA.chunkId(n, i)).set({ path: n, i: i, data: part }); });
              }, Promise.resolve()).then(function () { files[n.replace(/\//g, '~')] = { n: parts.length, sha: h, size: t.length }; done++; });
            });
          });
        });
      }, Promise.resolve()).then(function () {
        return fs().collection('content').doc('_manifest').set({ version: new Date().toISOString().slice(0, 16).replace('T', ' '), files: files, loadedBy: root.AHA.email });
      }).then(function () { root.AHA.resetContentCache(); return names.length; });
    });
  }

  root.Admin = { init: function (ctx) { C = ctx; }, isView: function (v) { return !!VIEWS[v] && !!(root.AHA && root.AHA.isInstructor()); }, render: render };
})(window);
