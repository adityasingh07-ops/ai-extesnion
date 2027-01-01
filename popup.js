/* Context Bridge — popup controller */
(function () {
  'use strict';
  var S = window.CBSites;
  var $ = function (id) { return document.getElementById(id); };
  var state = { sites: [], settings: {}, convs: [], active: null, tabId: null, selectedKey: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function send(msg) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(msg, function (r) {
        if (chrome.runtime.lastError) { resolve({ ok: false, error: chrome.runtime.lastError.message }); return; }
        resolve(r || { ok: false, error: 'No response' });
      });
    });
  }
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.style.display = 'none'; }, 2600);
  }
  function timeAgo(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return 'just now';
    if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
    if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
    return Math.floor(d / 86400000) + 'd ago';
  }

  function siteMeta(id) {
    for (var i = 0; i < state.sites.length; i++) if (state.sites[i].id === id) return state.sites[i];
    return null;
  }

  async function init() {
    var r = await send({ type: 'CB_GET_STATE' });
    if (!r || !r.ok) { $('currentBody').textContent = 'Could not load extension state.'; return; }
    state.sites = r.sites || [];
    state.settings = r.settings || {};
    state.convs = r.conversations || [];
    $('gear').onclick = function () { chrome.runtime.openOptionsPage(); };
    renderList();
    await renderCurrent();
  }

  async function renderCurrent() {
    var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    var tab = tabs && tabs[0];
    state.tabId = tab ? tab.id : null;
    var host = '';
    try { host = new URL(tab.url).hostname; } catch (e) {}
    var site = S.siteForHost(host);
    var body = $('currentBody');
    $('quick').classList.add('hidden');

    if (!site) {
      body.innerHTML = '<div class="card"><div class="title">Not an AI chat page</div><div class="muted" style="margin-top:4px">Open ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Grok, Le Chat, Qwen, Poe or another supported site. This tab is: ' + esc(host || 'unknown') + '</div></div>';
      if (state.convs.length) { selectConv(state.convs[0].key); }
      return;
    }

    // Ask the page for its live snapshot
    var ping = null;
    try { ping = await chrome.tabs.sendMessage(tab.id, { type: 'CB_CAPTURE' }); } catch (e) {}
    var key = ping && ping.snapshot ? ping.snapshot.key : null;
    var conv = null;
    if (key) {
      // give background a moment to persist it
      await new Promise(function (r) { setTimeout(r, 120); });
      var st = await send({ type: 'CB_GET_STATE' });
      if (st && st.ok) { state.convs = st.conversations || []; conv = state.convs.find(function (c) { return c.key === key; }); }
    }
    if (!conv) conv = state.convs.find(function (c) { return c.site === site.id; }) || null;
    state.active = conv;
    if (ping && ping.ok) {
      var count = ping.count || 0;
      body.innerHTML = '<div class="card">' +
        '<div class="row"><span class="dot" style="background:' + esc(site.color) + '"></span><span class="title grow">' + esc(conv ? conv.title : site.name + ' chat') + '</span>' +
        (conv && conv.limitHit ? '<span class="badge red">limit reached</span>' : '<span class="badge green">capturing</span>') + '</div>' +
        '<div class="muted" style="margin-top:5px">' + esc(site.name) + ' · ' + count + ' message' + (count === 1 ? '' : 's') + ' captured' + (conv ? ' · updated ' + esc(timeAgo(conv.updatedAt)) : '') + '</div>' +
        '</div>';
      if (count > 0) {
        $('quick').classList.remove('hidden');
        renderTargets(site.id, conv ? conv.key : null);
      } else {
        body.innerHTML += '<div class="muted">Send a message in this chat and it will be captured automatically.</div>';
      }
    } else {
      body.innerHTML = '<div class="card"><div class="title">' + esc(site.name) + '</div><div class="muted" style="margin-top:4px">Page script not responding. Refresh this tab once so Context Bridge can attach.</div></div>';
    }
    if (conv) selectConv(conv.key, true);
    else if (state.convs.length) selectConv(state.convs[0].key);
  }

  function renderTargets(currentSiteId, key) {
    var wrap = $('targets');
    wrap.innerHTML = '';
    var targets = state.sites.filter(function (s) { return s.id !== currentSiteId; }).slice(0, 8);
    targets.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'tbtn';
      b.innerHTML = '<span class="dot" style="background:' + esc(t.color) + '"></span>' + esc(t.short);
      b.title = 'Continue on ' + t.name;
      b.onclick = async function () {
        b.disabled = true;
        var resp = await send({ type: 'CB_HANDOFF_FROM_TAB', key: key, to: t.id, tabId: state.tabId });
        b.disabled = false;
        if (resp && resp.ok) { toast('Opening ' + t.name + ' with your handoff prompt…'); }
        else { toast('Handoff failed: ' + ((resp && resp.error) || 'error')); }
      };
      wrap.appendChild(b);
    });
  }

  function renderList() {
    var wrap = $('convList');
    if (!state.convs.length) {
      wrap.innerHTML = '<div class="empty">Nothing captured yet. Open a chat on ChatGPT, Claude, Gemini and send a message.</div>';
      return;
    }
    wrap.innerHTML = '';
    state.convs.slice(0, 25).forEach(function (c) {
      var meta = siteMeta(c.site) || { name: c.platform || c.site, color: '#888', short: (c.platform || '?').slice(0, 3).toUpperCase() };
      var el = document.createElement('div');
      el.className = 'card';
      el.style.cursor = 'pointer';
      el.innerHTML = '<div class="row"><span class="dot" style="background:' + esc(meta.color) + '"></span>' +
        '<span class="title grow">' + esc(c.title || 'Untitled') + '</span>' +
        (c.limitHit ? '<span class="badge red">limit</span>' : '') +
        (c.handoffDone ? '<span class="badge green">handed off</span>' : '') +
        '</div><div class="muted" style="margin-top:4px">' + esc(meta.name) + ' · ' + (c.count || (c.messages || []).length) + ' msgs · ' + esc(timeAgo(c.updatedAt)) + '</div>';
      el.onclick = function () { selectConv(c.key); };
      wrap.appendChild(el);
    });
  }

  async function selectConv(key, silent) {
    state.selectedKey = key;
    var conv = state.convs.find(function (c) { return c.key === key; });
    if (!conv) return;
    $('promptSec').classList.remove('hidden');
    $('promptTarget').innerHTML = '';
    state.sites.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.name;
      $('promptTarget').appendChild(o);
    });
    var preferred = state.settings.defaultTarget || (state.sites.find(function (s) { return s.id !== conv.site; }) || {}).id || '';
    if (preferred) $('promptTarget').value = preferred;
    var r = await send({ type: 'CB_BUILD_PROMPT', key: key, settings: { handoffStyle: 'structured', maxMessages: state.settings.maxMessages, maxMessageChars: state.settings.maxMessageChars } });
    if (r && r.ok) {
      $('promptText').value = r.prompt;
      $('promptMeta').textContent = 'Built from ' + (conv.messages || []).length + ' captured messages. Copy it into any AI, or use the buttons above.';
    } else {
      $('promptText').value = '';
      $('promptMeta').textContent = 'Could not build prompt: ' + ((r && r.error) || 'error');
    }
    if (!silent) $('promptSec').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('copyPrompt').onclick = async function () {
    var text = $('promptText').value;
    if (!text) return;
    try { await navigator.clipboard.writeText(text); toast('Handoff prompt copied'); }
    catch (e) { $('promptText').select(); document.execCommand('copy'); toast('Handoff prompt copied'); }
  };
  $('promptTarget').onchange = async function () {
    if (!state.selectedKey) return;
    var conv = state.convs.find(function (c) { return c.key === state.selectedKey; });
    if (!conv) return;
    var target = $('promptTarget').value;
    if (target === conv.site) { toast('Pick a different AI to continue on (or use the prompt directly in a new chat).'); return; }
    var resp = await send({ type: 'CB_HANDOFF_REQUEST', key: state.selectedKey, to: target, tabId: state.tabId });
    if (resp && resp.ok) toast('Opening ' + resp.target + ' with your handoff prompt…');
    else toast('Handoff failed: ' + ((resp && resp.error) || 'error'));
  };

  init();
})();