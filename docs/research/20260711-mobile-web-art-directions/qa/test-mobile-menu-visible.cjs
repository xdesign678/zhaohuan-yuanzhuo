const assert = require('node:assert/strict');

async function run() {
  const target = await (await fetch('http://127.0.0.1:9229/json/new?about%3Ablank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let sequence = 0;

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const request = pending.get(message.id);
    pending.delete(message.id);
    message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
  };

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'http://127.0.0.1:43117/docs/art-direction-selection.html' });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const response = await send('Runtime.evaluate', {
      expression: `(async () => {
        const toggle = document.querySelector('#menu-toggle');
        const menu = document.querySelector('#mobile-menu');
        const beforeHidden = menu.hidden;
        toggle.click();
        await new Promise((resolve) => setTimeout(resolve, 250));
        const style = getComputedStyle(menu);
        const rect = menu.getBoundingClientRect();
        const openState = { display: style.display, opacity: style.opacity, width: rect.width, height: rect.height, hidden: menu.hidden };
        menu.querySelector('a').focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return { beforeHidden, openState, closedHidden: menu.hidden, expanded: toggle.getAttribute('aria-expanded'), activeElement: document.activeElement?.id };
      })()`,
      awaitPromise: true,
      returnByValue: true
    });
    const state = response.result.value;
    assert.equal(state.beforeHidden, true, 'closed mobile menu remains keyboard-reachable');
    assert.equal(state.openState.hidden, false, 'opening the mobile menu does not remove hidden state');
    assert.notEqual(state.openState.display, 'none', 'mobile menu stays display:none after the open action');
    assert.ok(state.openState.width > 0 && state.openState.height > 0, `mobile menu has no visible box: ${JSON.stringify(state)}`);
    assert.equal(state.openState.opacity, '1', 'mobile menu does not settle to full opacity');
    assert.equal(state.closedHidden, true, 'Escape closes visually but leaves menu links keyboard-reachable');
    assert.equal(state.expanded, 'false', 'Escape does not reset aria-expanded');
    assert.equal(state.activeElement, 'menu-toggle', 'Escape does not restore focus to the menu toggle');

    await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'http://127.0.0.1:43117/docs/art-direction-selection.html' });
    await new Promise((resolve) => setTimeout(resolve, 350));
    const midNav = await send('Runtime.evaluate', {
      expression: `({ links: getComputedStyle(document.querySelector('.nav-links')).display, menu: getComputedStyle(document.querySelector('#menu-toggle')).display })`,
      returnByValue: true
    });
    assert.notEqual(midNav.result.value.links, 'none', 'navigation disappears between tablet and mobile breakpoints');
    assert.equal(midNav.result.value.menu, 'none', 'mobile menu button appears before the mobile breakpoint');
    console.log(`PASS: mobile menu visible at ${state.openState.width}x${state.openState.height}, keyboard-safe when closed, and tablet navigation remains available`);
  } finally {
    try { await send('Page.close'); } catch { /* target already closed */ }
    ws.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
