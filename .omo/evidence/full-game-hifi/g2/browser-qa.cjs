const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../../../..');
const OUT = __dirname;
const HTTP_PORT = 5178;
const CDP_PORT = 9231;
const BASE = `http://127.0.0.1:${HTTP_PORT}`;
const PROFILE = `/tmp/zhaohuan-g2-chromium-${process.pid}`;
const EXPECTED_BLOCKED_ATLAS_PATH = '/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function evidenceErrors(evidence) {
  return [...evidence.consoleErrors, ...evidence.exceptions, ...evidence.failed, ...evidence.http];
}

function classifyFallbackEvidence(evidence) {
  const expectedNetworkFailures = evidence.failed.filter(item => {
    try { return new URL(item.url).pathname === EXPECTED_BLOCKED_ATLAS_PATH; }
    catch { return false; }
  });
  return {
    expectedNetworkFailures,
    errors: {
      consoleErrors: evidence.consoleErrors,
      exceptions: evidence.exceptions,
      failed: evidence.failed.filter(item => !expectedNetworkFailures.includes(item)),
      http: evidence.http,
      requests: evidence.requests,
    },
  };
}

async function waitHttp(url) {
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await delay(100);
  }
  throw new Error(`HTTP timeout: ${url}`);
}

async function page(width, height) {
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about%3Ablank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const listeners = new Map();
  const evidence = { consoleErrors: [], exceptions: [], failed: [], http: [], requests: [] };
  const requestUrls = new Map();
  let nextId = 0;
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const task = pending.get(message.id); pending.delete(message.id);
      return message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
    }
    const waiting = listeners.get(message.method) || [];
    listeners.delete(message.method); waiting.forEach(resolve => resolve(message.params));
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      evidence.consoleErrors.push(message.params.args.map(arg => arg.value ?? arg.description ?? arg.type).join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') evidence.exceptions.push(message.params.exceptionDetails.text);
    if (message.method === 'Network.loadingFailed' && !message.params.canceled) {
      evidence.failed.push({ url: requestUrls.get(message.params.requestId) || '', errorText: message.params.errorText });
    }
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
      evidence.http.push(`${message.params.response.status} ${message.params.response.url}`);
    }
    if (message.method === 'Network.requestWillBeSent') {
      requestUrls.set(message.params.requestId, message.params.request.url);
      evidence.requests.push(message.params.request.url);
    }
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const event = (method, timeout = 15000) => Promise.race([
    new Promise(resolve => { const items = listeners.get(method) || []; items.push(resolve); listeners.set(method, items); }),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Event timeout: ${method}`)), timeout)),
  ]);
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async (expression, timeout = 20000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await evaluate(expression)) return; await delay(100); }
    throw new Error(`Condition timeout: ${expression}`);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 390, screenWidth: width, screenHeight: height });
  async function navigate(url) { const loaded = event('Page.loadEventFired'); await send('Page.navigate', { url }); await loaded; }
  async function shot(file) {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(result.data, 'base64'));
  }
  async function key(key, code) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
    await delay(80); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
  }
  return { send, evaluate, wait, navigate, shot, key, evidence, close: async () => { try { await send('Page.close'); } catch {} ws.close(); } };
}

async function startBattle(p) {
  await p.wait(`typeof G === 'object' && document.querySelector('#menucards .scard:not(.gated)')`);
  await p.evaluate(`document.querySelector('#menucards .scard:not(.gated)').click(); G.xp=-1e9; G.arcanaPickShown=999; true`);
  await p.wait(`G.state === 'playing' && G.player && G.enemies.length > 0`);
  await p.evaluate(`G.xp=0; G.pendingLv=0; true`);
}

async function capture(mode, viewport) {
  const p = await page(viewport.width, viewport.height);
  await p.navigate(`${BASE}/?art=${mode}&g2=${viewport.width}`);
  if (mode === 'illustrated') await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  await startBattle(p); await delay(1200);
  await p.shot(`${mode}/${mode}-${viewport.width}x${viewport.height}.png`);
  const state = await p.evaluate(`({game:G.state,stage:G.stageKey,enemies:G.enemies.length,summons:G.summons.length,art:IllustratedArt.status()})`);
  const illustratedRequests = p.evidence.requests.filter(url => url.includes('/assets/illustrated-outline/'));
  const result = { viewport, state, illustratedRequests, errors: p.evidence };
  await p.close(); return result;
}

async function interactions() {
  const p = await page(390, 844);
  await p.navigate(`${BASE}/?art=illustrated&g2=interactions`);
  await p.wait(`IllustratedArt.status().state === 'ready'`, 30000); await startBattle(p);
  const beforeKey = await p.evaluate(`({x:G.player.x,y:G.player.y})`);
  await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW' }); await delay(350);
  await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW' });
  const afterKey = await p.evaluate(`({x:G.player.x,y:G.player.y})`);
  const box = await p.evaluate(`(()=>{const r=document.querySelector('#game').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  const beforeTouch = await p.evaluate(`({x:G.player.x,y:G.player.y})`);
  await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y, id: 1 }] });
  await p.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 70, y: box.y, id: 1 }] });
  await delay(350); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const afterTouch = await p.evaluate(`({x:G.player.x,y:G.player.y})`);
  await p.key('p', 'KeyP'); await p.wait(`G.state === 'paused'`); await p.key('p', 'KeyP'); await p.wait(`G.state === 'playing'`);
  await p.evaluate(`(()=>{G.state='paused';const e=spawnEnemy('zombie',{x:G.player.x+65,y:G.player.y+10});killEnemy(e);compactEnemies();render(1);return true})()`);
  await p.shot('illustrated/death-frame-390x844.png');
  await p.evaluate(`G.state='playing'; true`);
  await p.evaluate(`spawnBoss(); G.bossRef.x=G.player.x+75; G.bossRef.y=G.player.y+5; G.bossRef.warns.push({kind:'radial',t:1,ttl:1,fired:false}); true`); await delay(250);
  await p.shot('illustrated/boss-telegraph-390x844.png');
  await p.evaluate(`(()=>{G.state='paused';G.enemies.length=0;const types=['coin','chest','chicken','union_token','soulmark','bomb','magnet'];G.items=types.map((type,i)=>({type,x:G.player.x-105+(i%4)*70,y:G.player.y+90+Math.floor(i/4)*75,bob:0,v:0}));G.gems=[{x:G.player.x-105,y:G.player.y+15,v:1},{x:G.player.x-35,y:G.player.y+15,v:10}];render(1);return true})()`);
  await p.shot('illustrated/drops-showcase-390x844.png');
  await p.evaluate(`G.state='playing'; true`);
  await p.evaluate(`endRun(false); true`); await p.wait(`G.state === 'over'`);
  await p.evaluate(`document.querySelector('#restartbtn').click(); true`); await p.wait(`G.state === 'menu'`);
  const result = { beforeKey, afterKey, beforeTouch, afterTouch, finalState: await p.evaluate(`G.state`), errors: p.evidence };
  await p.close(); return result;
}

async function failureFallback() {
  const p = await page(390, 844);
  await p.send('Network.setBlockedURLs', { urls: ['*heroes-actions.webp*'] });
  await p.navigate(`${BASE}/?art=illustrated&g2=failure`);
  await p.wait(`IllustratedArt.status().state === 'failed'`, 30000); await startBattle(p); await delay(600);
  await p.shot('fallback/blocked-atlas-pixel-fallback-390x844.png');
  const result = await p.evaluate(`({game:G.state,art:IllustratedArt.status(),enemies:G.enemies.length})`);
  Object.assign(result, classifyFallbackEvidence(p.evidence));
  await p.close(); return result;
}

async function delayedHotLoad() {
  const p = await page(390, 844);
  await p.send('Network.setBypassServiceWorker', { bypass: true });
  await p.send('Network.setCacheDisabled', { cacheDisabled: true });
  await p.send('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: 5 * 1024 * 1024, uploadThroughput: 5 * 1024 * 1024, connectionType: 'cellular4g' });
  await p.navigate(`${BASE}/?art=illustrated&g2=delay`); await startBattle(p);
  const stateWhilePlaying = await p.evaluate(`({game:G.state,art:IllustratedArt.status().state})`);
  await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  const result = { stateWhilePlaying, ready: await p.evaluate(`IllustratedArt.status()`), errors: p.evidence };
  await p.close(); return result;
}

async function deterministic(mode) {
  const p = await page(390, 844);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `Math.random=(()=>{let s=0x12345678;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296)})();` });
  await p.navigate(`${BASE}/?art=${mode}&g2=seed`);
  if (mode === 'illustrated') await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  await p.wait(`typeof G === 'object' && document.querySelector('#menucards .scard:not(.gated)')`);
  const snapshot = await p.evaluate(`(()=>{
    document.querySelector('#menucards .scard:not(.gated)').click(); G.state='paused'; G.xp=-1e9; G.arcanaPickShown=999;
    for(let i=0;i<600;i++) fixedUpdateStep(1/60);
    return {time:+G.time.toFixed(6),kills:G.kills,hp:+G.player.hp.toFixed(6),player:[+G.player.x.toFixed(6),+G.player.y.toFixed(6)],summons:G.summons.map(s=>[s.key,s.lvl,s.clvl]),enemies:G.enemies.map(e=>[e.type,+e.hp.toFixed(4),+e.x.toFixed(4),+e.y.toFixed(4)])};
  })()`);
  const result = { snapshot, errors: p.evidence }; await p.close(); return result;
}

async function offlineRecovery() {
  const p = await page(390, 844);
  await p.navigate(`${BASE}/?art=illustrated&g2=offline-prime`); await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  await p.evaluate(`navigator.serviceWorker.ready.then(()=>true)`); await delay(500);
  await p.navigate(`${BASE}/?art=illustrated&g2=offline-controlled`); await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0, connectionType: 'none' });
  await p.navigate(`${BASE}/?art=illustrated&g2=offline`); await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  const result = await p.evaluate(`({art:IllustratedArt.status(),controlled:!!navigator.serviceWorker.controller})`); result.errors = p.evidence;
  await p.close(); return result;
}

async function runtimeCoverage() {
  const p = await page(768, 900); await p.navigate(`${BASE}/?art=illustrated&g2=coverage`);
  await p.wait(`IllustratedArt.status().state === 'ready'`, 30000); await startBattle(p);
  const state = await p.evaluate(`(()=>{G.state='paused';G.enemies.length=0;for(const k of ['skeleton','firesprite','wolf'])if(!getSummon(k))G.summons.push(new SUMMON_CLASSES[k]());for(const s of G.summons)s.update(1/60);for(const [i,s] of G.summons.entries())for(const u of s.units||[]){u.x=G.player.x-80+i*80;u.y=G.player.y+125}const t=['bat','zombie','slime','ghost','brute','demon','goblin','archer','bomber','splitter','splitling','boss'];for(const [i,k] of t.entries()){const e=spawnEnemy(k,{x:G.player.x-120+(i%4)*80,y:G.player.y-130+Math.floor(i/4)*80});e.hp=e.maxhp=1e12}document.querySelector('#guideov').classList.add('hidden');render(1);return {summons:G.summons.map(s=>s.key),enemies:G.enemies.map(e=>e.type),art:IllustratedArt.status()}})()`);
  await p.shot('illustrated/runtime-coverage-768x900.png'); state.errors = p.evidence; await p.close(); return state;
}

function percentile(values, ratio) { return values[Math.min(values.length - 1, Math.max(0, Math.ceil(values.length * ratio) - 1))] || 0; }
async function performanceRun(mode) {
  const p = await page(390, 844);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__g2Frames=[];let p=0;requestAnimationFrame(function f(n){if(p)window.__g2Frames.push(n-p);p=n;requestAnimationFrame(f)})` });
  await p.navigate(`${BASE}/?art=${mode}&g2=performance`);
  if (mode === 'illustrated') await p.wait(`IllustratedArt.status().state === 'ready'`, 30000);
  await startBattle(p);
  const started = await p.evaluate(`(()=>{G.player.hp=G.player.maxhp=1e12;G.player.iframes=1e9;G.xp=-1e9;G.pendingLv=0;const t=['bat','zombie','slime','ghost','brute','demon','archer','splitter'];for(let i=0;i<180;i++){const a=i/180*Math.PI*2,r=80+(i%7)*18,e=spawnEnemy(t[i%t.length],{x:G.player.x+Math.cos(a)*r,y:G.player.y+Math.sin(a)*r});e.hp=e.maxhp=1e12}window.__g2Frames.length=0;return G.time})()`);
  await p.wait(`G.time-${started} >= 15`, 30000);
  const raw = await p.evaluate(`window.__g2Frames.slice()`);
  const values = raw.filter(value => Number.isFinite(value) && value > 0 && value < 1000).sort((a, b) => a - b);
  const median = percentile(values, 0.5); const p95 = percentile(values, 0.95);
  const scenario = await p.evaluate(`({state:G.state,enemies:G.enemies.length,simulationSeconds:G.time-${started},playerHp:G.player.hp})`);
  const result = { environment: 'headless Chromium, not physical-device evidence', mode, viewport: [390, 844], durationSeconds: 15,
    scenario, samplesMs: raw, summary: { samples: values.length, medianFrameMs: median, p95FrameMs: p95, medianFps: median ? 1000 / median : 0, performanceStage: await p.evaluate(`G.perf.stage`) }, errors: p.evidence };
  await p.shot(`performance/${mode}-peak-390x844.png`); await p.close(); return result;
}

async function run() {
  const server = spawn('python3', ['-m', 'http.server', String(HTTP_PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const chrome = spawn('/snap/bin/chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank'], { stdio: 'ignore' });
  try {
    await waitHttp(`${BASE}/`); await waitHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);
    if (process.argv.includes('--performance-only')) {
      const performance = [await performanceRun('pixel'), await performanceRun('illustrated')];
      fs.writeFileSync(path.join(OUT, 'performance-qa.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), performance }, null, 2)}\n`);
      console.log(JSON.stringify(performance.map(item => ({ scenario: item.scenario, summary: item.summary })), null, 2));
      if (!performance.every(item => item.scenario.state === 'playing' && item.scenario.enemies >= 180 && item.scenario.simulationSeconds >= 14.5)) process.exitCode = 1;
      return;
    }
    const viewports = [{ width: 390, height: 844 }, { width: 768, height: 900 }, { width: 1280, height: 900 }];
    const report = { generatedAt: new Date().toISOString(), pixel: [], illustrated: [] };
    for (const viewport of viewports) report.pixel.push(await capture('pixel', viewport));
    for (const viewport of viewports) report.illustrated.push(await capture('illustrated', viewport));
    report.interactions = await interactions(); report.failureFallback = await failureFallback();
    report.delayedHotLoad = await delayedHotLoad();
    report.fixedSeed = { pixel: await deterministic('pixel'), illustrated: await deterministic('illustrated') };
    report.fixedSeed.equal = JSON.stringify(report.fixedSeed.pixel.snapshot) === JSON.stringify(report.fixedSeed.illustrated.snapshot);
    report.offlineRecovery = await offlineRecovery();
    report.runtimeCoverage = await runtimeCoverage();
    report.performance = [await performanceRun('pixel'), await performanceRun('illustrated')];
    const pixelRequests = report.pixel.flatMap(item => item.illustratedRequests);
    const errors = [...report.pixel, ...report.illustrated].flatMap(item => evidenceErrors(item.errors));
    errors.push(...evidenceErrors(report.interactions.errors), ...evidenceErrors(report.failureFallback.errors),
      ...evidenceErrors(report.delayedHotLoad.errors), ...evidenceErrors(report.fixedSeed.pixel.errors), ...evidenceErrors(report.fixedSeed.illustrated.errors),
      ...evidenceErrors(report.offlineRecovery.errors), ...evidenceErrors(report.runtimeCoverage.errors), ...report.performance.flatMap(item => evidenceErrors(item.errors)));
    const performancePass = report.performance.every(item => item.scenario.state === 'playing' && item.scenario.enemies >= 180 && item.scenario.simulationSeconds >= 14.5);
    report.verdict = pixelRequests.length === 0 && errors.length === 0 && report.failureFallback.game === 'playing'
      && report.delayedHotLoad.stateWhilePlaying.game === 'playing' && report.delayedHotLoad.stateWhilePlaying.art === 'loading'
      && report.fixedSeed.equal && report.offlineRecovery.controlled && report.runtimeCoverage.enemies.length === 12
      && report.runtimeCoverage.summons.length === 3 && performancePass ? 'PASS' : 'FAIL';
    fs.writeFileSync(path.join(OUT, 'browser-qa.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({ verdict: report.verdict, pixelIllustratedRequests: pixelRequests.length, illustratedSequences: report.illustrated[0].state.art.sequenceCount, interactions: report.interactions, fallback: report.failureFallback, delayedHotLoad: report.delayedHotLoad.stateWhilePlaying, fixedSeedEqual: report.fixedSeed.equal, offlineRecovery: report.offlineRecovery, performance: report.performance.map(item => item.summary) }, null, 2));
    if (report.verdict !== 'PASS') process.exitCode = 1;
  } finally {
    chrome.kill('SIGTERM'); server.kill('SIGTERM'); await delay(300); fs.rmSync(PROFILE, { recursive: true, force: true });
  }
}

module.exports = { classifyFallbackEvidence, evidenceErrors };

if (require.main === module) {
  run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
}
