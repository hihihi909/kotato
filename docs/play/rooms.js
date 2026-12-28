'use strict';

const quarryRooms = (() => {
  const shareURL = 'https://hihihi909.github.io/kotato/play/';
  const server = location.origin === new URL(shareURL).origin ? 'https://kotato-online.smilingether32.chatgpt.site' : '';
  async function request(action, body, key, keepalive = false) {
    if (globalThis.kotatoPrivate && ['create','join','host','peer'].includes(action)) body={...body,ruleSupport:true};
    if (location.protocol === 'file:') throw new Error('Open the hosted Kotato Online page to create or join a room.');
    const headers = { 'Content-Type': 'application/json' };
    if (typeof kotatoAccount!=='undefined' && kotatoAccount.roomToken) headers['X-Kotato-Save']=kotatoAccount.roomToken;
    if (key) headers['X-Kotato-Key'] = key;
    const controller = !keepalive && !globalThis.AbortSignal?.timeout ? new AbortController() : null;
    const timeout = controller && setTimeout(() => controller.abort(),4500);
    let response;
    try {
      response = await fetch(`${server}/api/room/${action}`, {
        method: 'POST', headers, redirect:'error', body: JSON.stringify(body), cache: 'no-store', keepalive,
        signal: keepalive ? undefined : controller?.signal ?? AbortSignal.timeout(4500),
      });
    } catch {
      throw new Error('Cannot reach online rooms on this connection. You can still play solo or use local co-op.');
    } finally {
      if (controller) clearTimeout(timeout);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'Unable to reach the room server.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function codeFrom(text) {
    const trimmed = text.trim();
    const match = trimmed.match(/^[a-f0-9]{12}$/i) || trimmed.match(/[?&]room=([a-f0-9]{12})(?:&|#|$)/i);
    return (match?.[1] ?? match?.[0] ?? '').toLowerCase();
  }

  function invite(code) {
    const url = new URL(shareURL);
    url.searchParams.set('room', code);
    return url.href;
  }

  return { request, codeFrom, invite, shareURL, server };
})();
