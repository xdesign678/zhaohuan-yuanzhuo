(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  const { WORLD_W, WORLD_H, state } = window.NoirSimulation;
  const C = { charcoal: '#111716', floor: '#1b2220', dark: '#090d0c', ivory: '#e9e1c9', bone: '#bdb6a1', teal: '#7bc5b5', red: '#d34b35', ember: '#db7b45' };
  let width = 1, height = 1, dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width)); height = Math.max(1, Math.round(rect.height));
    dpr = Math.max(1, Math.min(2, devicePixelRatio || 1)); canvas.width = width * dpr; canvas.height = height * dpr;
  }
  function path(points, close = false) { ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]); for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]); if (close) ctx.closePath(); }
  function inkFill(fill = C.dark, stroke = C.ivory, line = 1) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  function ground() {
    ctx.fillStyle = C.floor; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.strokeStyle = 'rgba(233,225,201,.055)'; ctx.lineWidth = .65;
    for (let y = -20; y < WORLD_H + 20; y += 18) for (let x = -18; x < WORLD_W + 20; x += 24) {
      const off = ((y / 18) & 1) * 12; ctx.strokeRect(x + off, y, 22, 16);
    }
    ctx.strokeStyle = 'rgba(123,197,181,.08)';
    for (let i = 0; i < 16; i++) { const x = (i * 83) % WORLD_W, y = (i * 47) % WORLD_H; path([[x - 9,y + 3],[x,y - 7],[x + 7,y + 4],[x + 2,y + 10]]); ctx.stroke(); }
  }
  function shadow(x, y, rx) { ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.ellipse(x, y + 4, rx, rx * .32, 0, 0, Math.PI * 2); ctx.fill(); }
  function enemy(e) {
    const s = e.elite ? 1.26 : 1, bob = Math.sin(state.time * 5 + e.sway) * 1.2;
    ctx.save(); ctx.translate(e.x, e.y + bob); shadow(0, 0, 7 * s);
    ctx.strokeStyle = e.hit > 0 ? C.red : C.bone; ctx.lineWidth = e.elite ? 1.25 : .8;
    ctx.fillStyle = C.dark;
    if (e.kind === 'bat') {
      path([[-3,-7],[-12,-11],[-8,-3],[-14,1],[-5,1],[0,6],[5,1],[14,1],[8,-3],[12,-11],[3,-7]], true); inkFill(C.dark, ctx.strokeStyle, ctx.lineWidth);
    } else if (e.kind === 'slime') {
      ctx.beginPath(); ctx.moveTo(-8,3); ctx.quadraticCurveTo(-7,-9,0,-9); ctx.quadraticCurveTo(8,-8,9,3); ctx.quadraticCurveTo(0,7,-8,3); inkFill(C.dark, ctx.strokeStyle, ctx.lineWidth);
    } else if (e.kind === 'ghost') {
      path([[-6,5],[-7,-5],[-3,-12],[3,-11],[7,-4],[5,8],[1,4],[-2,9]], true); inkFill(C.dark, ctx.strokeStyle, ctx.lineWidth);
    } else {
      ctx.beginPath(); ctx.arc(0,-7,4,0,Math.PI*2); inkFill(C.dark, ctx.strokeStyle, ctx.lineWidth); path([[-4,-2],[-6,8],[0,4],[5,9],[4,-2]]); ctx.stroke();
    }
    ctx.fillStyle = C.ivory; path([[-4,-7],[-2,-11],[4,-9],[5,-4],[0,-2],[-4,-4]], true); ctx.fill();
    ctx.fillStyle = C.dark; ctx.fillRect(-1.8,-7.8,1,1.4); ctx.fillRect(2,-7.2,1,1.4);
    if (e.elite) { ctx.strokeStyle = C.red; ctx.beginPath(); ctx.arc(0,0,12,0,Math.PI*2); ctx.stroke(); }
    if (e.hp < e.maxHp) { ctx.fillStyle = C.dark; ctx.fillRect(-7,-16,14,1.5); ctx.fillStyle = e.elite ? C.red : C.bone; ctx.fillRect(-7,-16,14*Math.max(0,e.hp/e.maxHp),1.5); }
    ctx.restore();
  }
  function player(p) {
    ctx.save(); ctx.translate(p.x, p.y + Math.sin(state.time * 5) * .5); shadow(0,0,9);
    ctx.strokeStyle = p.hit > 0 ? C.red : C.teal; ctx.lineWidth = 1.2;
    path([[-7,6],[-6,-7],[-3,-13],[3,-13],[7,-6],[8,7],[2,4],[0,9],[-3,4]], true); inkFill(C.dark, ctx.strokeStyle, 1.2);
    ctx.fillStyle = C.ivory; ctx.beginPath(); ctx.arc(0,-11,2.7,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = C.ivory; path([[4,-7],[8,-12],[8,5]]); ctx.stroke(); ctx.beginPath(); ctx.arc(8,-14,3,0,Math.PI*2); ctx.stroke();
    ctx.restore();
  }
  function summon(s) {
    ctx.save(); ctx.translate(s.x,s.y); shadow(0,0,5);
    const accent = s.kind === 'firesprite' ? C.ember : C.teal; ctx.strokeStyle = accent; ctx.lineWidth = 1;
    if (s.kind === 'hawk') { path([[-9,0],[-2,-5],[0,-2],[7,-7],[5,1],[0,4]],true); inkFill(C.dark, accent, 1); }
    else if (s.kind === 'firesprite') { path([[0,-10],[5,-3],[3,5],[-1,8],[-5,2],[-3,-4]],true); inkFill('rgba(219,123,69,.18)',accent,1); }
    else { ctx.beginPath(); ctx.arc(0,-5,3,0,Math.PI*2); inkFill(C.dark,C.ivory,1); path([[0,-2],[-4,5],[4,5],[0,-2],[-4,1],[4,1]]); ctx.stroke(); }
    ctx.restore();
  }
  function effects() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const fx of state.effects) { const t = fx.age/fx.life, alpha = Math.max(0,1-t); ctx.globalAlpha = alpha;
      if (fx.kind === 'nova') { ctx.strokeStyle = C.teal; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(fx.x,fx.y,fx.size*Math.min(1,t*1.25),0,Math.PI*2); ctx.stroke(); ctx.lineWidth=.5; ctx.beginPath(); ctx.arc(fx.x,fx.y,fx.size*Math.min(1,t)*.82,0,Math.PI*2); ctx.stroke(); }
      else { ctx.strokeStyle = fx.color === 0xff8b4c ? C.ember : C.teal; ctx.lineWidth = Math.max(.5,fx.size*(1-t)*.55); ctx.beginPath(); ctx.moveTo(fx.x,fx.y); ctx.lineTo(fx.x-fx.vx*.07,fx.y-fx.vy*.07); ctx.stroke(); }
    }
    for (const shot of state.projectiles) { ctx.globalAlpha=1; ctx.strokeStyle = shot.color === 0xff8b4c ? C.ember : C.teal; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(shot.x-shot.vx*.035,shot.y-shot.vy*.035); ctx.lineTo(shot.x,shot.y); ctx.stroke(); }
    ctx.restore();
  }
  function telegraph() {
    const urgency = Math.max(0, 1 - state.novaClock / .75); if (!urgency) return;
    ctx.save(); ctx.strokeStyle = C.red; ctx.globalAlpha = .35 + urgency*.5; ctx.lineWidth = 1;
    ctx.setLineDash([5,4]); ctx.beginPath(); ctx.arc(state.player.x,state.player.y,112,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
  function render() {
    const started = performance.now(); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.fillStyle=C.charcoal; ctx.fillRect(0,0,width,height);
    const scale=Math.min(width/WORLD_W,height/WORLD_H), ox=(width-WORLD_W*scale)/2, oy=(height-WORLD_H*scale)/2;
    const sx=Math.sin(state.time*173)*state.shake*4, sy=Math.cos(state.time*137)*state.shake*3;
    ctx.save(); ctx.translate(ox+sx*scale,oy+sy*scale); ctx.scale(scale,scale); ctx.beginPath(); ctx.rect(0,0,WORLD_W,WORLD_H); ctx.clip(); ground();
    for (const d of state.drops) { ctx.fillStyle=C.teal; ctx.save(); ctx.translate(d.x,d.y+Math.sin(d.bob)*1.5); ctx.rotate(Math.PI/4); ctx.fillRect(-2,-2,4,4); ctx.restore(); }
    const units=[state.player,...state.summons,...state.enemies].sort((a,b)=>a.y-b.y); for(const u of units) u.role==='enemy'?enemy(u):u.role==='player'?player(u):summon(u);
    effects(); telegraph(); if(state.flash){ctx.fillStyle=`rgba(123,197,181,${state.flash*.32})`;ctx.fillRect(0,0,WORLD_W,WORLD_H);} ctx.restore();
    return performance.now()-started;
  }
  new ResizeObserver(resize).observe(canvas); resize(); window.NoirRenderer={render,resize};
})();
