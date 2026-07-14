(() => {
  'use strict';
  const directions = {
    illustrated: { name: '绘本粗描边 · 高保真图集', note: 'ImageGen 真实角色、敌群、Boss、场景和地面图集验证小屏战斗质感。', src: 'illustrated-outline-hifi/index.html' },
    noir: { name: '限色黑绘', note: '炭黑、骨白、青绿与朱红构成克制的战斗语法。', src: 'limited-noir/index.html' },
    gothic: { name: '预渲染哥特 2.5D', note: '离屏烘焙体积验证固定光照与材质深度。', src: 'prerendered-gothic/index.html' },
    paper: { name: '东方剪纸水墨', note: '分层纸片、墨影与朱砂法阵验证东方差异化。', src: 'paper-cut-ink/index.html' },
  };
  const frame = document.querySelector('#demo-frame');
  const shell = document.querySelector('.frame-shell');
  const status = document.querySelector('#frame-status');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  let active = 'illustrated';

  function selectDirection(key, focusTab = false) {
    const direction = directions[key];
    if (!direction || key === active) {
      if (focusTab) document.querySelector(`[data-direction="${key}"]`)?.focus();
      return;
    }
    active = key;
    shell.dataset.state = 'loading';
    status.textContent = `正在载入：${direction.name}`;
    document.querySelector('#active-name').textContent = direction.name;
    document.querySelector('#active-note').textContent = direction.note;
    const directLink = document.querySelector('#direct-link');
    directLink.href = direction.src;
    directLink.setAttribute('aria-label', `单独打开${direction.name}样板`);
    for (const tab of tabs) {
      const selected = tab.dataset.direction === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    }
    document.querySelectorAll('[data-card]').forEach(card => card.classList.toggle('is-active', card.dataset.card === key));
    frame.src = 'about:blank';
    requestAnimationFrame(() => {
      frame.title = `${direction.name} 可玩战斗样板`;
      frame.setAttribute('aria-labelledby', `tab-${key}`);
      frame.src = direction.src;
    });
  }

  frame.addEventListener('load', () => {
    if (frame.src === 'about:blank') return;
    shell.dataset.state = 'ready';
    status.textContent = `仅${directions[active].name}正在运行`;
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectDirection(tab.dataset.direction));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      selectDirection(tabs[next].dataset.direction, true);
    });
  });
  document.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => {
    selectDirection(button.dataset.open);
    document.querySelector('#live-stage').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }));
})();
