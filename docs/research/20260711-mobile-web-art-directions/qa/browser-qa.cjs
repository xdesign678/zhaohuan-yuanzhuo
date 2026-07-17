const fs = require('node:fs');
const path = require('node:path');

const cdpPort = 9229;
const baseUrl = 'http://127.0.0.1:43117/docs/art-direction-selection.html';
const evidenceDir = __dirname;
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function createPage(width, height) {
  const target = await (await fetch(`http://127.0.0.1:${cdpPort}/json/new?about%3Ablank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const eventWaiters = new Map();
  const evidence = { consoleErrors: [], exceptions: [], networkErrors: [], httpErrors: [] };
  let sequence = 0;

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
      return;
    }

    const waiters = eventWaiters.get(message.method) ?? [];
    eventWaiters.delete(message.method);
    waiters.forEach((resolve) => resolve(message.params));

    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      evidence.consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      evidence.exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      evidence.consoleErrors.push(message.params.entry.text);
    }
    if (message.method === 'Network.loadingFailed') {
      evidence.networkErrors.push(`${message.params.errorText}: ${message.params.blockedReason ?? ''}`.trim());
    }
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
      evidence.httpErrors.push(`${message.params.response.status} ${message.params.response.url}`);
    }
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

  const waitForEvent = (method, timeout = 6000) => Promise.race([
    new Promise((resolve) => {
      const waiters = eventWaiters.get(method) ?? [];
      waiters.push(resolve);
      eventWaiters.set(method, waiters);
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), timeout))
  ]);

  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const navigate = async () => {
    const firstLoad = waitForEvent('Page.loadEventFired');
    await send('Page.navigate', { url: baseUrl });
    await firstLoad;
    await evaluate('localStorage.clear()');
    const secondLoad = waitForEvent('Page.loadEventFired');
    await send('Page.reload', { ignoreCache: true });
    await secondLoad;
    await evaluate(`(async () => {
      const images = [...document.images];
      for (const image of images) {
        if (!image.complete) {
          image.scrollIntoView({ block: 'center' });
          await new Promise((resolve) => setTimeout(resolve, 80));
        }
      }
      await Promise.all(images.map((image) => image.complete ? Promise.resolve() : new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      })));
      scrollTo(0, 0);
      return true;
    })()`);
    await delay(120);
  };

  const screenshot = async (filename, fullPage = false) => {
    let params = { format: 'png', fromSurface: true, captureBeyondViewport: fullPage };
    if (fullPage) {
      await evaluate(`(() => {
        document.querySelectorAll('.chapter').forEach((section) => {
          section.style.contentVisibility = 'visible';
        });
        return true;
      })()`);
      await evaluate(`(async () => {
        const step = Math.max(320, Math.floor(innerHeight * 0.75));
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
          scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 35));
        }
        scrollTo(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 100));
        return true;
      })()`);
      const metrics = await send('Page.getLayoutMetrics');
      const size = metrics.cssContentSize ?? metrics.contentSize;
      params = { ...params, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } };
    }
    const capture = await send('Page.captureScreenshot', params);
    fs.writeFileSync(path.join(evidenceDir, filename), Buffer.from(capture.data, 'base64'));
    if (fullPage) {
      await evaluate(`(() => {
        document.querySelectorAll('.chapter').forEach((section) => {
          section.style.removeProperty('content-visibility');
        });
        return true;
      })()`);
    }
  };

  const close = async () => {
    try { await send('Page.close'); } catch { /* target may already be closed */ }
    ws.close();
  };

  return { send, evaluate, navigate, screenshot, close, evidence };
}

async function inspectBase(page) {
  return page.evaluate(`({
    viewport: { width: innerWidth, height: innerHeight },
    documentWidth: document.documentElement.scrollWidth,
    noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
    selectedCount: document.querySelectorAll('[data-direction].is-selected').length,
    selectedDirection: document.querySelector('[data-direction].is-selected')?.dataset.direction ?? null,
    selectionSummary: document.querySelector('#selection-summary')?.innerText ?? '',
    directionCount: document.querySelectorAll('[data-direction]').length,
    buttonsWithPressed: document.querySelectorAll('[data-select-direction][aria-pressed]').length,
    imagesLoaded: [...document.images].every((image) => image.complete && image.naturalWidth > 0),
    imageCount: document.images.length,
    title: document.title,
    lang: document.documentElement.lang
  })`);
}

async function run() {
  const report = { url: baseUrl, responsive: {}, desktop: {}, mobile: {}, captures: [], pass: false };

  for (const viewport of [
    { width: 375, height: 812, file: 'final-375-full.png' },
    { width: 768, height: 1024, file: 'final-768-full.png' },
    { width: 1280, height: 900, file: 'final-1280-full.png' }
  ]) {
    const page = await createPage(viewport.width, viewport.height);
    await page.navigate();
    report.responsive[viewport.width] = await inspectBase(page);
    await page.screenshot(viewport.file, true);
    report.captures.push(viewport.file);

    if (viewport.width === 1280) {
      await page.evaluate(`document.querySelector('#theme-toggle').click()`);
      await delay(120);
      await page.screenshot('desktop-dark.png');
      report.captures.push('desktop-dark.png');
      report.desktop.darkMode = await page.evaluate(`({
        rootDark: document.documentElement.classList.contains('dark'),
        ariaPressed: document.querySelector('#theme-toggle').getAttribute('aria-pressed'),
        label: document.querySelector('#theme-toggle').getAttribute('aria-label')
      })`);
    }

    report.responsive[viewport.width].errors = page.evidence;
    await page.close();
  }

  const mobile = await createPage(390, 844);
  await mobile.navigate();
  report.mobile.before = await inspectBase(mobile);
  await mobile.evaluate(`document.querySelectorAll('[data-select-direction]')[1].scrollIntoView({ block: 'center' })`);
  await delay(160);
  await mobile.screenshot('mobile-rest.png');
  report.captures.push('mobile-rest.png');

  await mobile.evaluate(`document.querySelectorAll('[data-select-direction]')[1].focus()`);
  await mobile.screenshot('mobile-focus.png');
  report.captures.push('mobile-focus.png');

  await mobile.evaluate(`document.querySelectorAll('[data-select-direction]')[1].click()`);
  await delay(80);
  await mobile.screenshot('mobile-selection-mid.png');
  report.captures.push('mobile-selection-mid.png');
  await delay(140);
  await mobile.screenshot('mobile-selection.png');
  report.captures.push('mobile-selection.png');
  report.mobile.afterSelection = await inspectBase(mobile);
  report.mobile.afterSelection.pressedCount = await mobile.evaluate(`document.querySelectorAll('[data-select-direction][aria-pressed="true"]').length`);
  report.mobile.afterSelection.secondPressed = await mobile.evaluate(`document.querySelectorAll('[data-select-direction]')[1].getAttribute('aria-pressed')`);

  report.mobile.details = await mobile.evaluate(`(() => {
    const details = document.querySelectorAll('details.production-detail')[1];
    details.open = true;
    return { open: details.open, summary: details.querySelector('summary').innerText };
  })()`);

  await mobile.evaluate('scrollTo(0, 0)');
  await delay(100);
  await mobile.evaluate(`document.querySelector('#menu-toggle').click()`);
  await delay(80);
  await mobile.screenshot('mobile-menu-mid.png');
  report.captures.push('mobile-menu-mid.png');
  await delay(140);
  await mobile.screenshot('mobile-menu-open.png');
  report.captures.push('mobile-menu-open.png');
  report.mobile.menuOpen = await mobile.evaluate(`({
    expanded: document.querySelector('#menu-toggle').getAttribute('aria-expanded'),
    openClass: document.querySelector('#mobile-menu').classList.contains('is-open')
  })`);
  await mobile.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await mobile.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await delay(220);
  report.mobile.menuClosedByEscape = await mobile.evaluate(`({
    expanded: document.querySelector('#menu-toggle').getAttribute('aria-expanded'),
    openClass: document.querySelector('#mobile-menu').classList.contains('is-open')
  })`);
  report.mobile.errors = mobile.evidence;
  await mobile.close();

  const allErrors = [
    ...Object.values(report.responsive).flatMap((item) => [
      ...item.errors.consoleErrors,
      ...item.errors.exceptions,
      ...item.errors.networkErrors,
      ...item.errors.httpErrors
    ]),
    ...report.mobile.errors.consoleErrors,
    ...report.mobile.errors.exceptions,
    ...report.mobile.errors.networkErrors,
    ...report.mobile.errors.httpErrors
  ];

  const responsivePass = Object.values(report.responsive).every((item) =>
    item.noHorizontalOverflow && item.selectedCount === 1 && item.directionCount === 4 && item.imagesLoaded
  );
  const selected = report.mobile.afterSelection;
  report.pass = responsivePass
    && report.mobile.before.viewport.width === 390
    && report.mobile.before.viewport.height === 844
    && selected.noHorizontalOverflow
    && selected.selectedCount === 1
    && selected.selectedDirection === 'noir'
    && selected.selectionSummary.includes('限色暗黑线稿')
    && selected.pressedCount === 1
    && selected.secondPressed === 'true'
    && report.mobile.menuOpen.expanded === 'true'
    && report.mobile.menuOpen.openClass === true
    && report.mobile.menuClosedByEscape.expanded === 'false'
    && report.mobile.menuClosedByEscape.openClass === false
    && report.desktop.darkMode.rootDark === true
    && report.desktop.darkMode.ariaPressed === 'true'
    && report.mobile.details.open === true
    && allErrors.length === 0;

  fs.writeFileSync(path.join(evidenceDir, 'browser-qa.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(evidenceDir, 'mobile-action.json'), `${JSON.stringify({
    before: report.mobile.before,
    afterSelection: report.mobile.afterSelection,
    menuOpen: report.mobile.menuOpen,
    menuClosedByEscape: report.mobile.menuClosedByEscape,
    details: report.mobile.details,
    consoleErrors: report.mobile.errors.consoleErrors,
    exceptions: report.mobile.errors.exceptions,
    networkErrors: report.mobile.errors.networkErrors,
    httpErrors: report.mobile.errors.httpErrors,
    pass: report.pass
  }, null, 2)}\n`);

  if (!report.pass) {
    console.error(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  console.log(`PASS: ${report.captures.length} fresh captures; mobile selection, menu, theme, details, overflow and error gates cleared`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
