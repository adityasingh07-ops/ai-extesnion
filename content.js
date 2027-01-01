/* Context Bridge — content script: observes the AI chat, snapshots progress, detects limits, fills prompts. */
(function () {
  'use strict';
  if (window.__ctxBridgeLoaded) return;
  window.__ctxBridgeLoaded = true;

  var S = window.CBSites;
  var site = S.siteForHost(location.hostname);
  if (!site) return;

  var state = {
    href: location.href,
    convId: S.conversationId(site, location.href),
    key: '',
    lastSig: '',
    lastCount: 0,
    lastRole: '',
    limitSentAt: 0,
    handoff: null,
    draft: null,
    inputSeen: false
  };

  state.key = S.conversationId(site, location.href) ? site.id + ':' + S.conversationId(site, location.href) : site.id + ':new:' + location.pathname;

  var settings = { autoFill: true, autoSend: false };

  function loadSettings() {
    try {
      chrome.storage.local.get(['cb_settings'], function (r) {
        var st = (r && r.cb_settings) || {};
        settings.autoFill = st.autoFill !== false;
        settings.autoSend = st.autoSend === true;
      });
    } catch (e) {}
  }

  function sendMsg(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (resp) {
          if (chrome.runtime.lastError) { resolve(null); return; }
          resolve(resp || null);
        });
      } catch (e) { resolve(null); }
    });
  }

  function buildSnapshot() {
    var msgs = S.extractMessages(document, site).map(function (m) {
      return { role: m.role, text: clip(m.text, 6000) };
    });
    var title = (document.title || '').replace(/\s*[-–|]\s*(ChatGPT|Claude|Gemini|Copilot|Perplexity|DeepSeek|Grok|Le Chat|Qwen|Poe|Kimi|Doubao|LMArena).*$/i, '').trim() || document.title || 'Untitled';
    return {
      site: site.id,
      platform: site.name,
      convId: state.convId,
      key: state.key,
      url: location.href,
      title: title,
      messages: msgs,
      lastText: msgs.length ? msgs[msgs.length - 1].text : '',
      capturedAt: Date.now()
    };
  }

  function clip(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 400) + '\n…[truncated]…\n' + s.slice(-400) : s;
  }

  function signature(msgs) {
    if (!msgs.length) return '0';
    var last = msgs[msgs.length - 1];
    return msgs.length + ':' + last.role + ':' + last.text.length + ':' + hash(last.text);
  }

  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return h;
  }

  var snapshotTimer = null;
  function scheduleSnapshot() {
    if (snapshotTimer) return;
    snapshotTimer = setTimeout(function () {
      snapshotTimer = null;
      snapshotNow();
    }, 900);
  }

  function snapshotNow() {
    var snap = buildSnapshot();
    var sig = signature(snap.messages);
    if (sig === state.lastSig) return;
    var prevCount = state.lastCount;
    state.lastSig = sig;
    state.lastCount = snap.messages.length;
    var last = snap.messages[snap.messages.length - 1];
    state.lastRole = last ? last.role : '';

    sendMsg({ type: 'CB_SNAPSHOT', snapshot: snap, fromHandoff: state.handoff ? state.handoff.sessionId : null }).then(function () {
      // Limit heuristics: newest assistant text (after snapshot is stored so the background finds the conversation)
      if (last && last.role === 'assistant') {
        var hit = S.detectLimit(last.text);
        if (hit && Date.now() - state.limitSentAt > 15000) {
          state.limitSentAt = Date.now();
          sendMsg({ type: 'CB_LIMIT_HIT', site: site.id, platform: site.name, pattern: hit.pattern, snapshot: snap });
        }
      }
    });
  }

  function checkPageForLimit() {
    if (Date.now() - state.limitSentAt < 15000) return;
    var body = (document.body && document.body.innerText) || '';
    var tail = body.slice(-2500);
    // Only consider limit text that looks like an alert/banner rather than normal conversation
    var lines = tail.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    for (var i = lines.length - 1; i >= Math.max(0, lines.length - 12); i--) {
      var ln = lines[i];
      if (ln.length < 160 && S.detectLimit(ln)) {
        state.limitSentAt = Date.now();
        sendMsg({ type: 'CB_LIMIT_HIT', site: site.id, platform: site.name, pattern: ln, snapshot: buildSnapshot() });
        return;
      }
    }
  }

  // ---- UI: toast banner (shadow DOM) ----
  var host = null, shadow = null, toastTimer = null;

  function ensureUi() {
    if (host && document.documentElement.contains(host)) return;
    host = document.createElement('div');
    host.id = 'cb-host';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:18px;bottom:18px;font-family:system-ui,Segoe UI,sans-serif;';
    shadow = host.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(host);
  }

  function toast(title, text, buttons, persist) {
    ensureUi();
    shadow.innerHTML = '';
    var box = document.createElement('div');
    box.style.cssText = 'max-width:360px;background:#18253d;color:#eef3ff;border:1px solid #3a4f78;border-radius:12px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.35);font-size:13px;line-height:1.45;';
    var h = document.createElement('div');
    h.textContent = title;
    h.style.cssText = 'font-weight:700;font-size:14px;margin-bottom:4px;color:#fff;';
    var p = document.createElement('div');
    p.textContent = text;
    p.style.cssText = 'color:#c9d6f2;white-space:pre-wrap;word-break:break-word;';
    box.appendChild(h); box.appendChild(p);
    if (buttons && buttons.length) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;';
      buttons.forEach(function (b) {
        var btn = document.createElement('button');
        btn.textContent = b.label;
        btn.style.cssText = 'background:' + (b.primary ? '#3b82f6' : '#24365a') + ';color:#fff;border:0;border-radius:7px;padding:6px 10px;font-size:12px;cursor:pointer;font-weight:600;';
        btn.onclick = function () { b.onClick(); };
        row.appendChild(btn);
      });
      box.appendChild(row);
    }
    shadow.appendChild(box);
    if (toastTimer) clearTimeout(toastTimer);
    if (!persist) toastTimer = setTimeout(clearToast, 7000);
  }

  function clearToast() {
    if (shadow) shadow.innerHTML = '';
  }

  // ---- Handoff handling ----
  // The background service worker records a pending handoff with the tab id it opened.
  // We ask it whether THIS tab is the handoff tab, so we never fill the wrong tab.
  function applyPendingHandoff() {
    sendMsg({ type: 'CB_CHECK_PENDING' }).then(function (h) {
      if (!h || !h.ok || !h.prompt) return;
      state.handoff = { sessionId: h.sessionId, fromPlatform: h.fromPlatform };
      var prompt = h.prompt;
      var attempts = 0;
      function attempt() {
        attempts++;
        var input = S.findInput(site);
        if (!input) {
          if (attempts < 24) return setTimeout(attempt, 500);
          toast('Context Bridge', 'Could not find the chat input box. Use the popup to copy your handoff prompt.', [
            { label: 'Copy prompt', primary: true, onClick: function () { navigator.clipboard.writeText(prompt); toast('Copied', 'Handoff prompt copied to clipboard.'); } },
            { label: 'Dismiss', onClick: clearToast }
          ], true);
          return;
        }
        if (h.autoFill !== false) {
          S.insertPrompt(input, prompt);
          toast('Context Bridge', 'Handoff prompt inserted. Review it, then press Send.' + (h.autoSend ? ' Sending automatically…' : ''), [
            { label: 'Send now', primary: true, onClick: function () { doSend(); } },
            { label: 'Dismiss', onClick: clearToast }
          ]);
          if (h.autoSend) setTimeout(doSend, 700);
        } else {
          toast('Context Bridge', 'Ready to continue your work from ' + (h.fromPlatform || 'the previous AI') + '.', [
            { label: 'Insert handoff prompt', primary: true, onClick: function () { S.insertPrompt(input, prompt); toast('Context Bridge', 'Handoff prompt inserted. Press Send when ready.'); } },
            { label: 'Dismiss', onClick: clearToast }
          ]);
        }
        sendMsg({ type: 'CB_HANDOFF_APPLIED', sessionId: h.sessionId, site: site.id });
      }
      setTimeout(attempt, 900);
    });
  }
  function doSend() {
    var btn = S.findSendButton(site);
    if (btn) { btn.click(); clearToast(); return; }
    var input = S.findInput(site);
    if (input) {
      input.focus();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      clearToast();
    }
  }

  // ---- Message handling from background/popup ----
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return;
    if (msg.type === 'CB_PING') {
      sendResponse({ ok: true, site: site.id, platform: site.name, convId: state.convId, key: state.key, count: state.lastCount, href: location.href, handoff: !!state.handoff });
      return false;
    }
    if (msg.type === 'CB_CAPTURE') {
      snapshotNow();
      sendResponse({ ok: true, snapshot: buildSnapshot() });
      return false;
    }
    if (msg.type === 'CB_FILL_PROMPT') {
      var input = S.findInput(site);
      if (!input) { sendResponse({ ok: false, error: 'No chat input box found on this page' }); return false; }
      S.insertPrompt(input, msg.text);
      if (msg.autoSend) setTimeout(doSend, 800);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'CB_SEND_NOW') {
      doSend();
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'CB_TOAST') {
      toast(msg.title || 'Context Bridge', msg.text || '', [], !!msg.persist);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'CB_LIMIT_UI') {
      var btns = (msg.targets || []).slice(0, 3).map(function (t) {
        return { label: 'Continue on ' + t.name, primary: t.id === (msg.targets[0] && msg.targets[0].id), onClick: function () {
          sendMsg({ type: 'CB_HANDOFF_FROM_TAB', key: msg.key, to: t.id }).then(function (r) {
            if (r && r.ok) { toast('Context Bridge', 'Opening ' + t.name + ' with your handoff prompt…'); }
            else { toast('Context Bridge', 'Could not start handoff: ' + ((r && r.error) || 'unknown error')); }
          });
        } };
      });
      toast('Limit reached on ' + site.name + '?', 'Your progress is saved. Pick where to continue — the prompt is built automatically.', btns.concat([{ label: 'Dismiss', onClick: clearToast }]), true);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'CB_START_HANDOFF') {
      // popup initiated: store current pre-existing messages so we track new ones only
      state.handoff = { sessionId: msg.sessionId, fromPlatform: msg.fromPlatform };
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });

  // ---- Observers ----
  function boot() {
    loadSettings();
    ensureUi();
    snapshotNow();
    setTimeout(checkPageForLimit, 2500);
    applyPendingHandoff();

    var mo = new MutationObserver(function () { scheduleSnapshot(); });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    window.addEventListener('beforeunload', function () { snapshotNow(); });
    setInterval(function () {
      var href = location.href;
      if (href !== state.href) {
        state.href = href;
        var newId = S.conversationId(site, href);
        state.convId = newId;
        state.key = newId ? site.id + ':' + newId : site.id + ':new:' + location.pathname;
        state.lastSig = '';
        snapshotNow();
      }
    }, 700);
    setInterval(snapshotNow, 12000);
    setInterval(checkPageForLimit, 8000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();