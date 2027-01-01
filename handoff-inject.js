/* Context Bridge — fallback injector for a handoff tab when the main content script is not attached. */
(function () {
  'use strict';
  if (window.__cbBridgeLoaded) return;          // main content script is present and will handle the handoff
  if (window.__cbHandoffInjected) return;
  window.__cbHandoffInjected = true;
  var S = window.CBSites;
  if (!S) return;
  var site = S.siteForHost(location.hostname);
  if (!site) return;
  var info = window.__cbInjectedPrompt;
  if (!info || !info.prompt) return;            // injected by background with the prompt payload
  var prompt = info.prompt;
  var tries = 0;
  (function attempt() {
    tries++;
    var input = S.findInput(site);
    if (!input) {
      if (tries < 40) return setTimeout(attempt, 500);
      try { chrome.runtime.sendMessage({ type: 'CB_INJECT_FAILED', sessionId: info.sessionId }); } catch (e) {}
      return;
    }
    S.insertPrompt(input, prompt);
    try { chrome.runtime.sendMessage({ type: 'CB_HANDOFF_APPLIED', sessionId: info.sessionId, site: site.id }); } catch (e) {}
    if (info.autoSend) {
      setTimeout(function () {
        var b = S.findSendButton(site);
        if (b) b.click();
      }, 900);
    }
  })();
})();