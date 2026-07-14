(() => {
  'use strict';

  function canvas(width, height) {
    const node = document.createElement('canvas');
    node.width = width;
    node.height = height;
    return node;
  }

  function ellipse(ctx, x, y, rx, ry, fill, rotation = 0) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    ctx.fill();
  }

  function gradient(ctx, x0, y0, x1, y1, stops) {
    const paint = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([offset, color]) => paint.addColorStop(offset, color));
    return paint;
  }

  function makeUnit(kind) {
    const node = canvas(72, 72);
    const ctx = node.getContext('2d');
    ctx.translate(8, 5);
    if (kind === 'player') drawPlayer(ctx);
    else if (kind === 'skeleton') drawSkeleton(ctx);
    else if (kind === 'firesprite') drawFire(ctx);
    else if (kind === 'hawk') drawHawk(ctx);
    else drawEnemy(ctx, kind);
    return node;
  }

  function drawPlayer(ctx) {
    ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 7;
    ctx.fillStyle = gradient(ctx, 15, 10, 46, 56, [[0, '#356b68'], [.45, '#183b3c'], [1, '#091516']]);
    ctx.beginPath(); ctx.moveTo(30, 16); ctx.quadraticCurveTo(47, 29, 49, 57); ctx.lineTo(12, 57); ctx.quadraticCurveTo(14, 29, 30, 16); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#9b6a37'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(31, 22); ctx.lineTo(31, 51); ctx.stroke();
    ellipse(ctx, 30, 15, 8, 9, gradient(ctx, 24, 8, 36, 24, [[0, '#d7c29a'], [.5, '#856e52'], [1, '#30251f']]));
    ctx.fillStyle = '#111719'; ctx.beginPath(); ctx.moveTo(20, 13); ctx.quadraticCurveTo(30, -1, 41, 13); ctx.lineTo(36, 9); ctx.lineTo(30, 4); ctx.lineTo(24, 10); ctx.fill();
    ctx.strokeStyle = '#6d4c27'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(42, 16); ctx.lineTo(49, 50); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#b78c4f'; ctx.beginPath(); ctx.arc(41, 13, 7, -.7, 2.2); ctx.stroke();
    ellipse(ctx, 41, 13, 3.5, 3.5, '#bfffee'); ellipse(ctx, 40, 12, 1.4, 1.4, '#ffffff');
    ctx.strokeStyle = 'rgba(121,236,214,.48)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(18, 25); ctx.lineTo(42, 48); ctx.stroke();
  }

  function drawSkeleton(ctx) {
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 5; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 6;
    ellipse(ctx, 30, 17, 11, 9, gradient(ctx, 22, 9, 38, 27, [[0, '#f0dfb9'], [.55, '#a38d68'], [1, '#443a31']]));
    ctx.shadowColor = 'transparent';
    ellipse(ctx, 26, 16, 2.4, 2.8, '#101415'); ellipse(ctx, 34, 16, 2.4, 2.8, '#101415');
    ctx.fillStyle = '#4b3c2e'; ctx.fillRect(27, 22, 7, 2);
    ctx.strokeStyle = '#c4ad82'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(30, 25); ctx.lineTo(30, 46); ctx.moveTo(20, 30); ctx.lineTo(40, 30); ctx.moveTo(30, 46); ctx.lineTo(22, 56); ctx.moveTo(30, 46); ctx.lineTo(38, 56); ctx.stroke();
    ctx.strokeStyle = '#faf0d2'; ctx.lineWidth = 1; for (let y = 32; y < 43; y += 4) { ctx.beginPath(); ctx.moveTo(23, y); ctx.lineTo(37, y); ctx.stroke(); }
    ctx.strokeStyle = '#6b512f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(41, 34, 9, -1.4, 1.4); ctx.stroke();
  }

  function drawFire(ctx) {
    ctx.shadowColor = '#f05b22'; ctx.shadowBlur = 12;
    ctx.fillStyle = gradient(ctx, 18, 4, 43, 56, [[0, '#fff6b0'], [.32, '#ffb13d'], [.68, '#e64920'], [1, 'rgba(83,12,8,.2)']]);
    ctx.beginPath(); ctx.moveTo(30, 4); ctx.quadraticCurveTo(40, 19, 36, 28); ctx.quadraticCurveTo(49, 39, 32, 55); ctx.quadraticCurveTo(11, 41, 23, 27); ctx.quadraticCurveTo(18, 16, 30, 4); ctx.fill();
    ctx.shadowBlur = 4; ellipse(ctx, 30, 32, 8, 10, '#ffce4d'); ellipse(ctx, 27, 29, 3, 5, '#fffbd0');
    ellipse(ctx, 27, 31, 1.5, 2, '#43140d'); ellipse(ctx, 34, 31, 1.5, 2, '#43140d');
  }

  function drawHawk(ctx) {
    ctx.shadowColor = '#58d7ce'; ctx.shadowBlur = 8;
    ctx.fillStyle = gradient(ctx, 13, 12, 45, 50, [[0, '#d8fff3'], [.35, '#66cfc1'], [1, '#174d50']]);
    ctx.beginPath(); ctx.moveTo(30, 25); ctx.quadraticCurveTo(9, 7, 8, 20); ctx.quadraticCurveTo(16, 32, 26, 36); ctx.quadraticCurveTo(40, 51, 48, 43); ctx.quadraticCurveTo(45, 30, 37, 25); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ellipse(ctx, 31, 29, 6, 10, '#4c9f96', -.25);
    ctx.fillStyle = '#d6a956'; ctx.beginPath(); ctx.moveTo(37, 25); ctx.lineTo(47, 27); ctx.lineTo(38, 31); ctx.fill();
    ctx.strokeStyle = 'rgba(221,255,247,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(13, 17); ctx.lineTo(28, 31); ctx.moveTo(44, 39); ctx.lineTo(32, 33); ctx.stroke();
  }

  function drawEnemy(ctx, kind) {
    const colors = {
      bat: ['#9c8262', '#342b26', '#6f496c'],
      slime: ['#b5aa7d', '#3c5549', '#5f8c72'],
      zombie: ['#c3ad7d', '#403a2d', '#65563a'],
      ghost: ['#bcd1c6', '#324a4b', '#50777a'],
    }[kind];
    ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 5; ctx.shadowOffsetY = 7;
    ctx.fillStyle = gradient(ctx, 14, 11, 45, 51, [[0, colors[0]], [.45, colors[1]], [1, '#141313']]);
    ctx.beginPath(); ctx.moveTo(14, 19); ctx.lineTo(6, 9); ctx.lineTo(20, 15); ctx.quadraticCurveTo(32, 4, 45, 17); ctx.lineTo(54, 10); ctx.lineTo(49, 24); ctx.quadraticCurveTo(47, 48, 29, 51); ctx.quadraticCurveTo(10, 45, 14, 19); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = gradient(ctx, 18, 13, 41, 39, [[0, '#efe0bb'], [.52, '#a28c67'], [1, '#463b30']]);
    ctx.beginPath(); ctx.moveTo(20, 14); ctx.quadraticCurveTo(31, 8, 42, 17); ctx.lineTo(39, 37); ctx.lineTo(31, 43); ctx.lineTo(20, 34); ctx.closePath(); ctx.fill();
    ellipse(ctx, 25, 25, 3, 3.6, '#171415'); ellipse(ctx, 35, 24, 3, 3.6, '#171415');
    ctx.fillStyle = kind === 'bat' ? '#8b4967' : colors[2]; ctx.beginPath(); ctx.moveTo(14, 33); ctx.lineTo(5, 48); ctx.lineTo(23, 42); ctx.moveTo(43, 34); ctx.lineTo(54, 48); ctx.lineTo(38, 42); ctx.fill();
    ctx.strokeStyle = colors[0]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(23, 43); ctx.lineTo(18, 55); ctx.moveTo(38, 42); ctx.lineTo(43, 54); ctx.stroke();
  }

  function makeGround() {
    const node = canvas(480, 300);
    const ctx = node.getContext('2d');
    ctx.fillStyle = '#151a19'; ctx.fillRect(0, 0, 480, 300);
    let seed = 0x2d91a3;
    const rand = () => { seed = Math.imul(seed ^ seed >>> 15, 1 | seed); return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
    const tileW = 42; const tileH = 25;
    for (let row = -1; row < 14; row++) {
      for (let col = -1; col < 13; col++) {
        const x = col * tileW + (row % 2) * 21 + (rand() - .5) * 2;
        const y = row * tileH + (rand() - .5) * 2;
        const shade = 28 + Math.floor(rand() * 13);
        ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 3})`;
        ctx.strokeStyle = 'rgba(5,7,7,.65)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 3, y); ctx.lineTo(x + tileW - 2, y + 1); ctx.lineTo(x + tileW - 5, y + tileH - 3); ctx.lineTo(x, y + tileH - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(135,116,82,.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 4, y + 2); ctx.lineTo(x + tileW - 5, y + 3); ctx.stroke();
        if (rand() < .28) { ctx.strokeStyle = 'rgba(5,7,7,.55)'; ctx.beginPath(); ctx.moveTo(x + 12, y + 4); ctx.lineTo(x + 20, y + 11); ctx.lineTo(x + 16, y + 19); ctx.stroke(); }
      }
    }
    const light = ctx.createRadialGradient(90, 15, 10, 90, 15, 340); light.addColorStop(0, 'rgba(184,117,54,.22)'); light.addColorStop(.45, 'rgba(72,60,43,.06)'); light.addColorStop(1, 'rgba(0,4,7,.48)'); ctx.fillStyle = light; ctx.fillRect(0, 0, 480, 300);
    drawProps(ctx);
    return node;
  }

  function drawProps(ctx) {
    const rocks = [[24, 258, 24], [57, 279, 17], [430, 263, 28], [458, 231, 18], [34, 48, 15]];
    for (const [x, y, size] of rocks) {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ellipse(ctx, x + 7, y + 5, size, size * .35, 'rgba(0,0,0,.46)');
      ctx.fillStyle = gradient(ctx, x - size, y - size, x + size, y + size, [[0, '#665b47'], [.35, '#343a35'], [1, '#111616']]);
      ctx.beginPath(); ctx.moveTo(x - size, y); ctx.lineTo(x - size * .45, y - size); ctx.lineTo(x + size * .25, y - size * .72); ctx.lineTo(x + size, y + size * .2); ctx.lineTo(x + size * .2, y + size * .45); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(183,139,78,.18)'; ctx.beginPath(); ctx.moveTo(x - size * .45, y - size); ctx.lineTo(x + size * .25, y - size * .72); ctx.stroke();
    }
    ctx.fillStyle = '#1c2422'; ctx.fillRect(397, 18, 55, 38); ctx.fillStyle = '#3b4038'; ctx.fillRect(404, 12, 42, 35); ctx.fillStyle = '#161b1b'; ctx.fillRect(412, 22, 25, 25);
    ctx.strokeStyle = '#7c5b35'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(404, 12); ctx.lineTo(425, 3); ctx.lineTo(446, 12); ctx.moveTo(412, 22); ctx.lineTo(424, 14); ctx.lineTo(437, 22); ctx.stroke();
    ellipse(ctx, 424, 37, 3, 7, '#d78a36'); ellipse(ctx, 423, 35, 1.5, 3, '#ffe28a');
    ctx.strokeStyle = '#27231d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(47, 77); ctx.lineTo(42, 32); ctx.moveTo(42, 42); ctx.lineTo(24, 24); ctx.moveTo(41, 51); ctx.lineTo(62, 29); ctx.stroke();
    ctx.strokeStyle = '#7b6040'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(44, 39); ctx.lineTo(27, 24); ctx.stroke();
  }

  const sprites = {};
  ['player', 'skeleton', 'firesprite', 'hawk', 'bat', 'slime', 'zombie', 'ghost'].forEach(kind => { sprites[kind] = makeUnit(kind); });
  window.GothicArt = { sprites, ground: makeGround() };
})();
