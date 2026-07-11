const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../../../..');
const OUT = __dirname;
const HTTP_PORT = 5177;
const CDP_PORT = 9230;
const BASE_URL = `http://127.0.0.1:${HTTP_PORT}`;
const CHROME = '/snap/bin/chromium';
const PROFILE = `/tmp/zhaohuan-g0-chromium-${process.pid}`;
const QUICK_NETWORK = process.argv.includes('--quick-network');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.mkdirSync(path.join(OUT, 'pixel'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'hifi-demo'), { recursive: true });

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error(`等待服务超时：${url}`);
}

async function createPage(width, height) {
  const target = await (await fetch(
    `http://127.0.0.1:${CDP_PORT}/json/new?about%3Ablank`,
    { method: 'PUT' }
  )).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const evidence = { consoleErrors: [], exceptions: [], networkErrors: [], httpErrors: [] };
  let id = 0;

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
      return;
    }
    const listeners = waiters.get(message.method) || [];
    waiters.delete(message.method);
    listeners.forEach((resolve) => resolve(message.params));
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      evidence.consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      evidence.exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    if (message.method === 'Network.loadingFailed' && !message.params.canceled) {
      evidence.networkErrors.push(message.params.errorText);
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
    const sequence = ++id;
    pending.set(sequence, { resolve, reject });
    ws.send(JSON.stringify({ id: sequence, method, params }));
  });
  const waitForEvent = (method, timeoutMs = 10000) => Promise.race([
    new Promise((resolve) => {
      const listeners = waiters.get(method) || [];
      listeners.push(resolve);
      waiters.set(method, listeners);
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`等待事件超时：${method}`)), timeoutMs))
  ]);
  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    }
    return response.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width <= 390,
    screenWidth: width,
    screenHeight: height
  });

  const navigate = async (url) => {
    const loaded = waitForEvent('Page.loadEventFired');
    await send('Page.navigate', { url });
    await loaded;
  };
  const waitFor = async (expression, timeoutMs = 15000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`等待页面条件超时：${expression}`);
  };
  const screenshot = async (relativePath) => {
    const capture = await send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false
    });
    fs.writeFileSync(path.join(OUT, relativePath), Buffer.from(capture.data, 'base64'));
  };
  const close = async () => {
    try { await send('Page.close'); } catch {}
    ws.close();
  };

  return { send, evaluate, navigate, waitFor, screenshot, close, evidence };
}

async function capturePixel(viewport) {
  const page = await createPage(viewport.width, viewport.height);
  await page.navigate(`${BASE_URL}/?art=pixel&g0=${viewport.width}`);
  await page.waitFor(`typeof G === 'object' && document.querySelector('#menucards .scard:not(.gated)')`);
  await page.evaluate(`document.querySelector('#menucards .scard:not(.gated)').click(); G.xp = -1000000000; G.arcanaPickShown = 999; true`);
  await page.waitFor(`G.state === 'playing' && G.player && G.enemies.length > 0 && document.querySelector('#menu').classList.contains('hidden')`);
  await delay(1600);
  await page.evaluate(`G.xp = 0; G.pendingLv = 0; UI.updateHUD(); true`);
  await page.screenshot(`pixel/pixel-${viewport.width}x${viewport.height}.png`);
  const state = await page.evaluate(`({
    viewport: [innerWidth, innerHeight],
    artQuery: new URLSearchParams(location.search).get('art'),
    state: G.state,
    stage: G.stageKey,
    enemies: G.enemies.length,
    summons: G.summons.length,
    canvas: [document.querySelector('#game').width, document.querySelector('#game').height],
    title: document.title
  })`);
  const result = { viewport, state, errors: page.evidence };
  await page.close();
  return result;
}

async function captureDemo(viewport) {
  const page = await createPage(viewport.width, viewport.height);
  await page.navigate(`${BASE_URL}/docs/combat-art-demos/illustrated-outline-hifi/index.html?g0=${viewport.width}`);
  await page.waitFor(`document.querySelector('#live-status')?.textContent.includes('已加载')`, 20000);
  await delay(1200);
  await page.screenshot(`hifi-demo/hifi-demo-${viewport.width}x${viewport.height}.png`);
  const state = await page.evaluate(`({
    viewport: [innerWidth, innerHeight],
    status: document.querySelector('#live-status')?.textContent,
    canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height],
    title: document.title
  })`);
  const result = { viewport, state, errors: page.evidence };
  await page.close();
  return result;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))];
}

async function capturePerformance() {
  const page = await createPage(1280, 900);
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__g0FrameIntervals = [];
      let previous = 0;
      function sample(now) {
        if (previous) window.__g0FrameIntervals.push(now - previous);
        previous = now;
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    })();`
  });
  await page.navigate(`${BASE_URL}/?art=pixel&bench=400&g0=performance`);
  await page.waitFor(`typeof G === 'object' && G.state === 'playing' && G.bench && G.bench.target === 400`, 20000);
  await page.evaluate(`window.__g0FrameIntervals.length = 0; true`);
  await page.waitFor(`document.querySelector('#p0bench')?.textContent.includes('P0 bench=400')`, 75000);
  const raw = await page.evaluate(`window.__g0FrameIntervals.slice()`);
  const sorted = raw.filter((value) => Number.isFinite(value) && value > 0 && value < 1000).sort((a, b) => a - b);
  const p50 = percentile(sorted, 0.5);
  const report = {
    environment: '本机无头 Chromium；非物理手机证据',
    viewport: [1280, 900],
    bench: 400,
    panel: await page.evaluate(`document.querySelector('#p0bench').textContent`),
    frameIntervalSamplesMs: raw,
    summary: {
      samples: sorted.length,
      medianFrameIntervalMs: p50,
      p95FrameIntervalMs: percentile(sorted, 0.95),
      p99FrameIntervalMs: percentile(sorted, 0.99),
      estimatedMedianFps: p50 ? 1000 / p50 : 0,
      performanceStage: await page.evaluate(`G.perf.stage`)
    },
    errors: page.evidence
  };
  await page.screenshot('pixel/performance-bench-1280x900.png');
  await page.close();
  return report;
}

async function run() {
  const server = spawn('python3', ['-m', 'http.server', String(HTTP_PORT), '--bind', '127.0.0.1'], {
    cwd: ROOT,
    stdio: 'ignore'
  });
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    await waitForHttp(`${BASE_URL}/`);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const viewports = [
      { width: 390, height: 844 },
      { width: 768, height: 900 },
      { width: 1280, height: 900 }
    ];
    const report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      pixel: [],
      hifiDemo: []
    };
    if (QUICK_NETWORK) {
      const pixel = await capturePixel({ width: 390, height: 844 });
      const errors = [
        ...pixel.errors.consoleErrors,
        ...pixel.errors.exceptions,
        ...pixel.errors.networkErrors,
        ...pixel.errors.httpErrors
      ];
      console.log(JSON.stringify({ verdict: errors.length ? 'FAIL' : 'PASS', pixel }, null, 2));
      if (errors.length) process.exitCode = 1;
      return;
    }
    for (const viewport of viewports) {
      report.pixel.push(await capturePixel(viewport));
      console.log(`[G0] pixel ${viewport.width}x${viewport.height} captured`);
    }
    for (const viewport of viewports) {
      report.hifiDemo.push(await captureDemo(viewport));
      console.log(`[G0] hifi-demo ${viewport.width}x${viewport.height} captured`);
    }
    console.log('[G0] performance bench=400 started; duration=60s');
    const performance = await capturePerformance();
    fs.writeFileSync(path.join(OUT, 'browser-baseline.json'), `${JSON.stringify(report, null, 2)}\n`);
    fs.writeFileSync(path.join(OUT, 'performance-baseline.json'), `${JSON.stringify(performance, null, 2)}\n`);
    const allErrors = [...report.pixel, ...report.hifiDemo].flatMap((item) => [
      ...item.errors.consoleErrors,
      ...item.errors.exceptions,
      ...item.errors.networkErrors,
      ...item.errors.httpErrors
    ]);
    if (allErrors.length) throw new Error(`浏览器基线出现 ${allErrors.length} 个错误`);
    console.log(JSON.stringify({
      verdict: 'PASS',
      captures: 7,
      performance: performance.summary
    }, null, 2));
  } finally {
    chrome.kill('SIGTERM');
    server.kill('SIGTERM');
    await delay(300);
    fs.rmSync(PROFILE, { recursive: true, force: true });
  }
}

run().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
