(() => {
  'use strict';
  const sim = window.NoirSimulation, renderer = window.NoirRenderer;
  const $ = id => document.getElementById(id);
  let paused = false, previous = performance.now(), accumulator = 0;
  const perf = { fps: 60, frames: 0, stamp: previous, ms: 0, dom: 0 };
  function togglePause() { paused = !paused; $('pause').textContent = paused ? '继续' : '暂停'; $('pause').setAttribute('aria-pressed', String(paused)); }
  function update(now) {
    perf.frames++; const elapsed=now-perf.stamp; if(elapsed>=500){perf.fps=perf.frames*1000/elapsed;perf.frames=0;perf.stamp=now;}
    if(now-perf.dom<200)return; perf.dom=now; $('fps').textContent=Math.round(perf.fps); $('ms').textContent=perf.ms.toFixed(2); $('enemies').textContent=sim.state.enemies.length; $('hp').style.width=`${sim.state.player.hp}%`;
  }
  function frame(now) {
    const delta=Math.min(.1,Math.max(0,(now-previous)/1000)); previous=now;
    if(!paused){accumulator+=delta;while(accumulator>=sim.FIXED_STEP){sim.step(sim.FIXED_STEP);accumulator-=sim.FIXED_STEP;}}
    const next=renderer.render(); perf.ms=perf.ms?perf.ms+(next-perf.ms)*.1:next; update(now); requestAnimationFrame(frame);
  }
  $('pause').addEventListener('click',togglePause); $('restart').addEventListener('click',()=>{sim.reset();accumulator=0;});
  window.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code))event.preventDefault();if(event.code==='KeyP'||event.code==='Space'){if(!event.repeat)togglePause();return;}if(event.code==='KeyR'){sim.reset();return;}sim.setKey(event.code,true);});
  window.addEventListener('keyup',event=>sim.setKey(event.code,false)); window.addEventListener('blur',()=>['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].forEach(k=>sim.setKey(k,false)));
  for(const button of document.querySelectorAll('[data-key]')){const down=event=>{event.preventDefault();button.setPointerCapture?.(event.pointerId);button.classList.add('active');sim.setKey(button.dataset.key,true);};const up=()=>{button.classList.remove('active');sim.setKey(button.dataset.key,false);};button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);}
  sim.reset(); requestAnimationFrame(frame);
})();
