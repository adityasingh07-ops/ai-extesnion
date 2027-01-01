/* Context Bridge — site adapters (shared by content script, popup, options, background). No network calls. */
(function (root) {
  'use strict';

  function s(id, name, short, color, hostnames, newChat, keyPatterns, opts) {
    return Object.assign({
      id, name, short, color, hostnames, newChat, keyPatterns: keyPatterns || [],
      strategies: [], inputSel: [], sendSel: [],
      input: ['textarea', '[contenteditable="true"]', '[role="textbox"]'],
      send: ['button[type="submit"]', 'button[aria-label*="Send" i]', 'button[aria-label*="Submit" i]', '[data-testid*="send" i]']
    }, opts || {});
  }

  var SITES = [
    s('chatgpt', 'ChatGPT', 'GPT', '#10a37f', ['chatgpt.com', 'chat.openai.com'], 'https://chatgpt.com/',
      [/\/c\/([A-Za-z0-9-]{8,})/],
      { strategies: [{ type: 'attr', sel: '[data-message-author-role]', attr: 'data-message-author-role',
          textSel: '.markdown, .whitespace-pre-wrap' }],
        inputSel: ['#prompt-textarea', 'textarea[data-id="root"]', 'div.ProseMirror[contenteditable="true"]', 'textarea'],
        sendSel: ['[data-testid="send-button"]', 'button[aria-label="Send prompt"]', 'button[aria-label*="Send" i]'] }),

    s('claude', 'Claude', 'CL', '#d97757', ['claude.ai'], 'https://claude.ai/new',
      [/\/chat\/([A-Za-z0-9-]{8,})/],
      { strategies: [{ type: 'pairs', pairs: [
            ['[data-testid="user-message"]', 'user', ''],
            ['.font-claude-message, [data-testid="assistant-message"]', 'assistant', ''] ] }],
        inputSel: ['div[contenteditable="true"].ProseMirror', '[data-testid="chat-input"]', 'div[contenteditable="true"]', 'textarea'],
        sendSel: ['button[aria-label="Send message"]', 'button[aria-label*="Send" i]', 'button[type="submit"]'] }),

    s('gemini', 'Gemini', 'GEM', '#4285f4', ['gemini.google.com'], 'https://gemini.google.com/app',
      [/\/app\/([A-Za-z0-9_-]{8,})/],
      { strategies: [{ type: 'pairs', pairs: [
            ['user-query', 'user', '.query-text'],
            ['model-response', 'assistant', 'message-content, .markdown'] ] }],
        inputSel: ['rich-textarea .ql-editor', 'div.ql-editor[contenteditable="true"]', 'div[contenteditable="true"]', 'textarea'],
        sendSel: ['button[aria-label*="Send message" i]', 'button.send-button', 'button[aria-label*="Send" i]'] }),

    s('copilot', 'Copilot', 'CO', '#0a7cff', ['copilot.microsoft.com'], 'https://copilot.microsoft.com/',
      [],
      { strategies: [
          { type: 'pairs', pairs: [ ['[data-content="user-message"]', 'user', ''], ['[data-content="ai-message"]', 'assistant', ''] ] },
          { type: 'pairs', pairs: [ ['[data-testid="user-message"]', 'user', ''], ['[data-testid="ai-message"], [data-testid="bot-message"]', 'assistant', ''] ] } ],
        inputSel: ['textarea#userInput', 'textarea[placeholder]', 'div[contenteditable="true"]', 'textarea'],
        sendSel: ['button[aria-label="Submit message"]', 'button[aria-label*="Submit" i]', 'button[aria-label*="Send" i]', '#submitButton'] }),

    s('perplexity', 'Perplexity', 'PX', '#20808d', ['perplexity.ai', 'www.perplexity.ai'], 'https://www.perplexity.ai/',
      [/\/search\/(?:[^/]+\/)?([A-Za-z0-9_-]{10,})/],
      { inputSel: ['textarea#ask-input', 'div[contenteditable="true"]', 'textarea'],
        sendSel: ['button[aria-label="Submit"]', 'button[aria-label*="Submit" i]', 'button[aria-label*="Send" i]', 'button[data-testid="submit-button"]'] }),

    s('deepseek', 'DeepSeek', 'DS', '#4d6bfe', ['chat.deepseek.com'], 'https://chat.deepseek.com/',
      [/\/chat\/s\/([A-Za-z0-9-]+)/, /\/a\/chat\/s\/([A-Za-z0-9-]+)/],
      { inputSel: ['textarea#chat-input', 'textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[aria-label*="Send" i]', '[data-testid*="send" i]', 'div[role="button"][aria-disabled]'] }),

    s('grok', 'Grok', 'GK', '#111111', ['grok.com', 'x.ai'], 'https://grok.com/',
      [/\/c\/([A-Za-z0-9-]{8,})/, /\/chat\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[aria-label*="Submit" i]', 'button[aria-label*="Send" i]', 'button[type="submit"]'] }),

    s('mistral', 'Le Chat (Mistral)', 'MS', '#fa520f', ['chat.mistral.ai'], 'https://chat.mistral.ai/chat',
      [/\/chat\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[type="submit"]', 'button[aria-label*="Send" i]'] }),

    s('qwen', 'Qwen', 'QW', '#615ced', ['chat.qwen.ai'], 'https://chat.qwen.ai/',
      [/\/c\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[aria-label*="Send" i]', 'button[type="submit"]', '[class*="send" i]'] }),

    s('poe', 'Poe', 'POE', '#5436da', ['poe.com'], 'https://poe.com/',
      [/\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]{10,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[aria-label*="Send" i]', 'button[type="submit"]'] }),

    s('lmarena', 'LMArena', 'LM', '#e8590c', ['lmarena.ai'], 'https://lmarena.ai/',
      [/\/c\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[aria-label*="Send" i]', 'button[type="submit"]'] }),

    s('kimi', 'Kimi', 'KM', '#1f2937', ['kimi.moonshot.cn'], 'https://kimi.moonshot.cn/',
      [/\/chat\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['div[contenteditable="true"]', 'textarea'],
        sendSel: ['button[aria-label*="Send" i]', '[class*="send" i]'] }),

    s('doubao', 'Doubao', 'DB', '#1664ff', ['www.doubao.com'], 'https://www.doubao.com/chat/',
      [/\/chat\/([A-Za-z0-9-]{8,})/],
      { inputSel: ['textarea', 'div[contenteditable="true"]'],
        sendSel: ['button[data-testid*="send" i]', 'button[aria-label*="Send" i]', '[class*="send-btn" i]'] })
  ];
  var LIMIT_PATTERNS = [
    /you(?:'|’)?ve (?:reached|hit|used up) (?:your |the )?(?:[\w-]+ )?(?:limit|quota|cap)/i,
    /(?:usage|message|daily|chat|free|plan|rate) limit (?:reached|exceeded|hit|will reset|resets)/i,
    /limit (?:will )?(?:reset|renew)s? (?:at|in|after|on)/i,
    /you(?:'|’)?re out of (?:messages|credits|quota|uses)/i,
    /(?:quota|limit|token budget|credits?) exceeded/i,
    /you have (?:reached|used) (?:your |all )?(?:limit|quota|messages)/i,
    /out of (?:messages|credits|free messages) for/i,
    /rate[\s-]?limit(?:ed)?\b/i,
    /too many requests/i,
    /(?:comes? back|try again) (?:later|tomorrow|in \d+ (?:hours?|minutes?|h|m))/i,
    /resets? (?:at|in) \d+/i,
    /upgrade (?:your plan|to (?:plus|pro|max|premium)) to continue/i,
    /limit (?:reached|exceeded)\.? (?:please )?wait/i,
    /you(?:'|’)?ve (?:hit|reached) the (?:limit|cap) for/i,
    /\b429\b.*(?:limit|request|rate)/i,
    /(?:daily|hourly) (?:message|request) limit/i,
    /conversation (?:is )?too long|context (?:window|length) (?:is )?full|maximum context/i
  ];

  function extractMessages(doc, host) {
    doc = doc || document;
    var best = [];
    if (host && host.strategies && host.strategies.length) {
      for (var i = 0; i < host.strategies.length; i++) {
        var st = host.strategies[i];
        var out = runStrategy(doc, st);
        if (out.length > best.length) best = out;
      }
    }
    if (!best.length) best = genericExtract(doc);
    return dedupeAdjacent(best);
  }

  function runStrategy(doc, st) {
    var out = [];
    if (st.type === 'attr' && st.sel) {
      var nodes = doc.querySelectorAll(st.sel);
      for (var i = 0; i < nodes.length; i++) {
        var r = (nodes[i].getAttribute(st.attr) || '').toLowerCase();
        var role = r.indexOf('user') >= 0 || r === 'human' ? 'user' : (r.indexOf('assistant') >= 0 || r.indexOf('model') >= 0 || r.indexOf('ai') >= 0 || r.indexOf('bot') >= 0 ? 'assistant' : null);
        if (!role) continue;
        var t = textOf(nodes[i], st.textSel);
        if (t) out.push({ role: role, text: t });
      }
      return out;
    }
    if (st.type === 'pairs') {
      var tagged = [];
      for (var p = 0; p < st.pairs.length; p++) {
        var item = st.pairs[p]; // [selector, role, textSel]
        var nodes;
        try { nodes = doc.querySelectorAll(item[0]); } catch (e) { continue; }
        for (var n = 0; n < nodes.length; n++) tagged.push({ el: nodes[n], role: item[1] === 'user' ? 'user' : 'assistant', textSel: item[2] || '' });
      }
      tagged.sort(function (x, y) {
        return (x.el.compareDocumentPosition(y.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
      });
      for (var k = 0; k < tagged.length; k++) {
        var txt = textOf(tagged[k].el, tagged[k].textSel);
        if (txt) out.push({ role: tagged[k].role, text: txt });
      }
      return out;
    }
    return out;
  }

  function textOf(el, textSel) {
    if (!el) return '';
    var target = el;
    if (textSel) {
      try {
        var inner = el.querySelector(textSel);
        if (inner && (inner.innerText || inner.textContent || '').trim()) target = inner;
      } catch (e) { /* bad selector, use root */ }
    }
    return ((target.innerText || target.textContent || '') + '').trim();
  }

  function genericExtract(doc) {
    var sel = [
      '[data-message-author-role]',
      '[data-testid*="user-message" i],[data-testid*="assistant-message" i],[data-testid*="bot-message" i],[data-testid*="human-message" i]',
      '[data-content="user-message"],[data-content="ai-message"]',
      'user-query,model-response',
      '.user-message,.assistant-message,.message.user,.message.assistant'
    ].join(',');
    var nodes = doc.querySelectorAll(sel);
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var role = roleGuess(el);
      if (!role) continue;
      var t = (el.innerText || el.textContent || '').trim();
      if (t) out.push({ role: role, text: t });
    }
    return out;
  }

  function roleGuess(el) {
    var a = (el.getAttribute('data-message-author-role') || '').toLowerCase();
    if (a) return a.indexOf('user') >= 0 ? 'user' : 'assistant';
    var d = (el.getAttribute('data-content') || el.getAttribute('data-testid') || '').toLowerCase();
    if (d.indexOf('user') >= 0 || d.indexOf('human') >= 0) return 'user';
    if (d.indexOf('assistant') >= 0 || d.indexOf('ai-message') >= 0 || d.indexOf('bot') >= 0) return 'assistant';
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'user-query') return 'user';
    if (tag === 'model-response') return 'assistant';
    var cls = (el.className || '').toString().toLowerCase();
    if (cls.indexOf('user') >= 0) return 'user';
    if (cls.indexOf('assistant') >= 0 || cls.indexOf('bot') >= 0) return 'assistant';
    return null;
  }

  function dedupeAdjacent(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      var prev = out[out.length - 1];
      if (prev && prev.role === cur.role && (prev.text === cur.text || prev.text.indexOf(cur.text) === 0 || cur.text.indexOf(prev.text) === 0)) {
        if (cur.text.length > prev.text.length) out[out.length - 1] = cur;
        continue;
      }
      out.push(cur);
    }
    return out;
  }

  function detectLimit(text) {
    if (!text) return null;
    var t = String(text).slice(-6000);
    for (var i = 0; i < LIMIT_PATTERNS.length; i++) {
      var m = t.match(LIMIT_PATTERNS[i]);
      if (m) return { pattern: m[0], index: i };
    }
    return null;
  }

  function conversationId(site, href) {
    href = href || location.href;
    if (!site) return '';
    for (var i = 0; i < site.keyPatterns.length; i++) {
      var m = href.match(site.keyPatterns[i]);
      if (m) return m[1];
    }
    return '';
  }

  function siteForHost(hostname) {
    hostname = (hostname || location.hostname || '').toLowerCase().replace(/^www\./, '');
    for (var i = 0; i < SITES.length; i++) {
      for (var j = 0; j < SITES[i].hostnames.length; j++) {
        var h = SITES[i].hostnames[j].replace(/^www\./, '');
        if (hostname === h || hostname.endsWith('.' + h)) return SITES[i];
      }
    }
    return null;
  }

  function isVisible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  }

  function findInput(site) {
    var sels = (site && site.inputSel && site.inputSel.length ? site.inputSel : []).concat(['textarea', '[contenteditable="true"]', '[role="textbox"]']);
    for (var i = 0; i < sels.length; i++) {
      var nodes;
      try { nodes = document.querySelectorAll(sels[i]); } catch (e) { continue; }
      for (var j = nodes.length - 1; j >= 0; j--) {
        if (isVisible(nodes[j]) && !nodes[j].disabled && nodes[j].getAttribute('aria-disabled') !== 'true') return nodes[j];
      }
    }
    return null;
  }

  function findSendButton(site) {
    var sels = (site && site.sendSel && site.sendSel.length ? site.sendSel : []).concat(['button[type="submit"]', 'button[aria-label*="Send" i]']);
    for (var i = 0; i < sels.length; i++) {
      var nodes;
      try { nodes = document.querySelectorAll(sels[i]); } catch (e) { continue; }
      for (var j = nodes.length - 1; j >= 0; j--) {
        var b = nodes[j];
        if (!isVisible(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') continue;
        return b;
      }
    }
    return null;
  }

  function insertPrompt(el, text) {
    if (!el) return false;
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    // contenteditable (ProseMirror / Quill / Slate)
    try {
      var sel = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('insertText', false, text);
      if ((el.innerText || '').trim().length < Math.min(20, text.length)) {
        el.innerText = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      }
      return true;
    } catch (e) {
      try {
        el.innerText = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
        return true;
      } catch (e2) { return false; }
    }
  }


  root.CBSites = {
    SITES: SITES,
    LIMIT_PATTERNS: LIMIT_PATTERNS,
    siteForHost: siteForHost,
    extractMessages: extractMessages,
    detectLimit: detectLimit,
    conversationId: conversationId,
    findInput: findInput,
    findSendButton: findSendButton,
    insertPrompt: insertPrompt,
    isVisible: isVisible
  };
})(typeof window !== 'undefined' ? window : globalThis);
