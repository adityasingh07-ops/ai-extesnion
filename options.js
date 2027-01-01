/* Context Bridge — options page controller */
(function () {
  'use strict';
  var S = window.CBSites;
  var $ = function (id) { return document.getElementById(id); };
  var state = { sites: [], settings: {}, convs: [] };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function send(msg) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(msg, function (r) {
        if (chrome.runtime.lastError) { resolve({ ok: false, error: chrome.runtime.lastError.message }); return; }
        resolve(r || { ok: false, error: 'No response' });
      });
    });
  }
  function flash() {
    var s = $('saveStatus');
    if (!s) return;
    s.classList.add('show');
    clearTimeout(flash._t);
    flash._t = setTimeout(function () { s.classList.remove('show'); }, 1400);
  }
  async function save(patch) {
    var r = await send({ type: 'CB_SAVE_SETTINGS', settings: patch });
    if (r && r.ok) { state.settings = r.settings; renderControls(); flash(); }
  }
  function timeAgo(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return 'just now';
    if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
    if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
    return Math.floor(d / 86400000) + 'd ago';
  }

  async function load() {
    var st = await send({ type: 'CB_GET_STATE' });
    if (!st || !st.ok) { alert('Could not load state'); return; }
    state.sites = st.sites || [];
    state.settings = st.settings || {};
    state.convs = st.conversations || [];
    renderControls();
    renderSites();
    renderTable();
  }

  function renderControls() {
    var s = state.settings;
    $('autoFill').checked = s.autoFill !== false;
    $('autoSend').checked = s.autoSend === true;
    $('notifyOnLimit').checked = s.notifyOnLimit !== false;
    $('handoffStyle').value = s.handoffStyle || 'structured';
    $('maxMessages').value = s.maxMessages || 8;
    $('maxMessageChars').value = s.maxMessageChars || 1400;
    var sel = $('defaultTarget');
    sel.innerHTML = '<option value="">Auto (first other AI)</option>';
    state.sites.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.id; o.textContent = t.name;
      sel.appendChild(o);
    });
    sel.value = s.defaultTarget || '';
  }

  function renderSites() {
    $('siteList').innerHTML = state.sites.map(function (s) {
      return '<span class="chip"><span class="dot" style="background:' + esc(s.color) + '"></span>' + esc(s.name) + '</span>';
    }).join('');
  }

  function renderTable() {
    $('count').textContent = state.convs.length ? '(' + state.convs.length + ')' : '';
    if (!state.convs.length) {
      $('convTableWrap').innerHTML = '<div class="muted" style="text-align:center;padding:14px">No conversations saved yet. Open a chat on a supported AI site and send a message.</div>';
      return;
    }
    var rows = state.convs.map(function (c) {
      var meta = state.sites.find(function (s) { return s.id === c.site; }) || { name: c.platform || c.site };
      return '<tr>' +
        '<td><div style="font-weight:600">' + esc(c.title || 'Untitled') + '</div><div class="muted">' + esc(meta.name) + ' · ' + (c.count || (c.messages || []).length) + ' msgs · ' + esc(timeAgo(c.updatedAt)) + (c.url ? ' · <a style="color:var(--ac)" href="' + esc(c.url) + '" target="_blank" rel="noreferrer">open chat</a>' : '') + '</div></td>' +
        '<td>' + (c.limitHit ? '<span class="badge red">limit reached</span>' : '') + ' ' + (c.handoffDone ? '<span class="badge green">handed off → ' + esc(c.handoffTo || '') + '</span>' : '') + '</td>' +
        '<td style="white-space:nowrap"><button class="btn ghost" data-preview="' + esc(c.key) + '">Preview prompt</button> <button class="btn danger" data-del="' + esc(c.key) + '">Delete</button></td>' +
        '</tr>';
    }).join('');
    $('convTableWrap').innerHTML = '<table><thead><tr><th>Conversation</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table><div id="previewWrap"></div>';
    $('convTableWrap').querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Delete saved progress for this conversation?')) return;
        await send({ type: 'CB_DELETE_CONV', key: b.getAttribute('data-del') });
        load();
      };
    });
    $('convTableWrap').querySelectorAll('[data-preview]').forEach(function (b) {
      b.onclick = async function () {
        var r = await send({ type: 'CB_BUILD_PROMPT', key: b.getAttribute('data-preview'), settings: {} });
        var wrap = $('previewWrap');
        if (!r || !r.ok) { wrap.innerHTML = '<div class="muted">' + esc((r && r.error) || 'Failed') + '</div>'; return; }
        wrap.innerHTML = '<details open style="margin-top:12px"><summary>Handoff prompt preview</summary><pre>' + esc(r.prompt) + '</pre><button class="btn" id="copyPrev">Copy prompt</button></details>';
        $('copyPrev').onclick = function () { navigator.clipboard.writeText(r.prompt); flash(); };
      };
    });
  }

  function bind() {
    $('autoFill').onchange = function () { save({ autoFill: this.checked }); };
    $('autoSend').onchange = function () { save({ autoSend: this.checked }); };
    $('notifyOnLimit').onchange = function () { save({ notifyOnLimit: this.checked }); };
    $('defaultTarget').onchange = function () { save({ defaultTarget: this.value }); };
    $('handoffStyle').onchange = function () { save({ handoffStyle: this.value }); };
    $('maxMessages').onchange = function () { save({ maxMessages: Math.max(2, Math.min(30, +this.value || 8)) }); };
    $('maxMessageChars').onchange = function () { save({ maxMessageChars: Math.max(200, Math.min(6000, +this.value || 1400)) }); };

    $('exportBtn').onclick = function () {
      var payload = JSON.stringify({ exportedAt: new Date().toISOString(), settings: state.settings, conversations: state.convs }, null, 2);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      a.download = 'context-bridge-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    };
    $('importBtn').onclick = function () { $('importFile').click(); };
    $('importFile').onchange = function () {
      var f = this.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = async function () {
        try {
          var data = JSON.parse(reader.result);
          var convs = await new Promise(function (res) { chrome.storage.local.get(['cb_convs'], function (r) { res((r && r.cb_convs) || {}); }); });
          var added = 0;
          (data.conversations || []).forEach(function (c) { if (c.key && !convs[c.key]) { convs[c.key] = c; added++; } });
          await chrome.storage.local.set({ cb_convs: convs });
          alert('Imported ' + added + ' saved conversation(s).');
          load();
        } catch (e) { alert('Invalid backup file: ' + e.message); }
      };
      reader.readAsText(f);
      this.value = '';
    };
    $('wipeBtn').onclick = async function () {
      if (!confirm('Delete all saved progress, settings and handoff state? This cannot be undone.')) return;
      await new Promise(function (res) { chrome.storage.local.clear(res); });
      load();
    };
  }

  bind();
  load();
})();