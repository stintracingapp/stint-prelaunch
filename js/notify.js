// Sends a page's sign-up form to /api/notify and flips the page to its
// "You're in" state on success. Errors show under the form.
(function () {
  'use strict';

  function showError(form, msg) {
    var p = form.querySelector('.nerr');
    if (!p) {
      p = document.createElement('p');
      p.className = 'nerr';
      p.setAttribute('role', 'alert');
      form.appendChild(p);
    }
    p.textContent = msg;
  }

  window.stintNotify = function (e, comp, source, pickApps) {
    e.preventDefault();
    var form = e.currentTarget;
    if (form.dataset.busy) return;
    var emailEl = form.querySelector('input[type="email"]');
    var nameEl = form.querySelector('input[autocomplete="given-name"]');
    var hp = form.querySelector('input[name="website"]');
    var apps = pickApps(form);
    if (!apps.length) { showError(form, 'Pick at least one app.'); return; }

    var btn = form.querySelector('button[type="submit"]');
    var label = btn ? btn.textContent : '';
    form.dataset.busy = '1';
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

    fetch('/api/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: emailEl ? emailEl.value : '',
        firstName: nameEl ? nameEl.value : '',
        apps: apps,
        source: source,
        website: hp ? hp.value : '',
      }),
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (j) {
        if (j && j.ok) { comp.setState({ sent: true }); return; }
        throw new Error((j && j.error) || 'Something went wrong. Please try again in a minute.');
      })
      .catch(function (err) {
        delete form.dataset.busy;
        if (btn) { btn.disabled = false; btn.textContent = label; }
        showError(form, err && err.message && err.message !== 'Failed to fetch' ? err.message : 'Couldn’t reach the server. Check your connection and try again.');
      });
  };
})();
