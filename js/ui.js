// ===================== DOM 界面 =====================
const UI = (() => {
  const $ = id => document.getElementById(id);
  let lastHud = '';
  let startTransitionSession = null;
  let uiAudioFeedbackReady = false;
  const pixelSpriteURL = window.spriteURL;
  const illustratedSummonIcons = new Map();
  for (const [key, definition] of Object.entries(SUMMON_DEFS)) {
    for (const icon of [key, definition.icon, definition.evoIcon, definition.evoBIcon]) {
      if (icon) illustratedSummonIcons.set(icon, key);
    }
  }
  const illustratedStaticIcons = new Map([
    ['zombie', 'assets/illustrated-outline/runtime/graveyard/frames/enemy-zombie/idle-0.png'],
  ]);

  function spriteURL(name, px) {
    const illustratedRequested = document.documentElement.dataset.artMode === 'illustrated'
      && document.documentElement.dataset.artState !== 'failed';
    const illustratedKey = illustratedRequested ? illustratedSummonIcons.get(name) : null;
    const staticURL = illustratedRequested ? illustratedStaticIcons.get(name) : null;
    if (staticURL) return staticURL;
    if (illustratedKey) return `assets/illustrated-outline/runtime/graveyard/ui/summons/${illustratedKey}.webp`;
    return pixelSpriteURL(name, px);
  }

  const SUMMON_COLORS = {
    skeleton: '#e8e8d8', firesprite: '#ff8c1a', hawk: '#6ea8ff', turtle: '#4f8fd8',
    wolf: '#b08aff', butterfly: '#ffd6ee', orbitblade: '#bfe6ff', golem: '#a0a0b0', bomb: '#ffd866',
    frog: '#7ec850', reaper: '#b9a8e8', queenbee: '#ffd23f', spell: '#c8a0ff',
  };
  const SRC_NAMES = { bomb: '炸弹', spell: '召唤师法术', storm_bond: '风雷羁绊', infernal_bond: '炎狱羁绊' };

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function reducedMotionRequested() {
    return typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // P5-5：hover 只委托一次；忽略触屏、禁用项及在同一控件子节点间移动造成的重复事件。
  function installUIAudioFeedback() {
    if (uiAudioFeedbackReady) return;
    uiAudioFeedbackReady = true;
    const selector = 'button, a[href], [role="button"], [tabindex]:not([tabindex="-1"]), .archivable, .archsoul-slot:not(.locked)';
    document.addEventListener('pointerover', event => {
      if (event.pointerType === 'touch' || !event.target || typeof event.target.closest !== 'function') return;
      const target = event.target.closest(selector);
      if (!target || target.disabled || target.classList.contains('disabled') || target.getAttribute('aria-disabled') === 'true') return;
      if (event.relatedTarget && target.contains(event.relatedTarget)) return;
      if (typeof Sfx.hover === 'function') Sfx.hover();
    }, true);
  }

  function setRitualClass(id, ritualClass) {
    const overlay = $(id);
    if (!overlay) return;
    overlay.classList.remove('ritual-evolution', 'ritual-union', 'ritual-awaken');
    overlay.classList.add(ritualClass);
    overlay.dataset.ritual = ritualClass.replace('ritual-', '');
  }

  function stopStartTransition(session) {
    if (!session || startTransitionSession !== session) return;
    session.cancelled = true;
    for (const timer of session.timers) clearTimeout(timer);
    session.layer.remove();
    const menu = $('menu');
    if (menu) menu.classList.remove('is-starting');
    startTransitionSession = null;
  }

  // P4.1：UI 侧开局转场。回调只负责接线到现有 startRun，不改变玩法逻辑。
  function playStartTransition(stageName, onStart) {
    stopStartTransition(startTransitionSession);
    const menu = $('menu');
    const begin = typeof onStart === 'function' ? onStart : () => {};
    if (!menu || reducedMotionRequested()) {
      if (menu) menu.classList.remove('is-starting');
      begin();
      return null;
    }

    const layer = el('div', 'ui-start-transition');
    layer.id = 'ui-start-transition';
    layer.setAttribute('role', 'status');
    layer.setAttribute('aria-live', 'polite');
    const title = el('div', 'ui-start-title');
    title.textContent = stageName || '荒庭';
    layer.appendChild(title);
    document.body.appendChild(layer);

    const session = { layer, timers: [], cancelled: false };
    startTransitionSession = session;
    const schedule = (callback, delay) => {
      const timer = setTimeout(() => {
        if (!session.cancelled) callback();
      }, delay);
      session.timers.push(timer);
    };
    menu.classList.add('is-starting');
    requestAnimationFrame(() => {
      if (!session.cancelled) layer.classList.add('is-active');
    });
    schedule(() => {
      layer.classList.add('is-title');
      menu.classList.add('hidden');
      begin();
    }, 300);
    schedule(() => layer.classList.add('is-revealing'), 1500);
    schedule(() => stopStartTransition(session), 1860);
    return session;
  }

  const UI_ICON_ROOT = 'assets/illustrated-outline/runtime/shared/ui/icons/';

  function loadUIIcons() {
    if (document.documentElement.dataset.artMode !== 'illustrated') return;
    for (const img of document.querySelectorAll('img.ui-icon[data-icon]')) {
      const icon = img.dataset.icon;
      if (!/^[a-z0-9-]+$/.test(icon)) continue;
      img.decoding = 'async';
      img.addEventListener('load', () => {
        img.classList.add('is-loaded');
        img.dataset.iconState = 'ready';
      }, { once: true });
      img.addEventListener('error', () => {
        img.classList.remove('is-loaded');
        img.dataset.iconState = 'missing';
        img.removeAttribute('src');
      }, { once: true });
      img.src = UI_ICON_ROOT + icon + '.webp';
    }
  }

  function setIconLabel(id, text) {
    const host = $(id);
    if (!host) return;
    const label = host.querySelector('.ui-icon-label');
    if (label) label.textContent = text;
    else host.textContent = text;
  }

  function setIconFallback(id, text) {
    const host = $(id);
    if (!host) return;
    const fallback = host.querySelector('.ui-icon-fallback');
    if (fallback) fallback.textContent = text;
    else host.textContent = text;
  }

  function setMuteButton(muted) {
    const button = $('mutebtn');
    if (!button) return;
    button.dataset.muted = String(muted);
    button.setAttribute('aria-label', muted ? '开启音乐' : '关闭音乐');
  }

  function makeCard({ icon, title, tag, desc, gold, rarity, clan, bondHint, onClick }) {
    const r = (!gold && rarity && rarity.id !== 'common') ? rarity : null;
    const c = el('button', 'card' + (gold ? ' gold' : (r ? ' rarity-' + r.id : '')));
    const img = document.createElement('img');
    img.src = spriteURL(icon, 44);
    img.alt = '';
    const body = el('div');
    let titleHtml = `<span class="cname">${title}</span><span class="ctag">${tag}</span>`;
    if (r) titleHtml += `<span class="crarity" style="color:${r.color}">「${r.name}」</span>`;
    if (clan && CLAN_DEFS[clan]) titleHtml += clanBadgeHTML(clan);
    body.appendChild(el('div', null, titleHtml));
    let descHtml = desc;
    if (bondHint) descHtml += `<br><span class="bondhint">🔗 ${bondHint}</span>`;
    body.appendChild(el('div', 'cdesc', descHtml));
    c.appendChild(img);
    c.appendChild(body);
    if (onClick) c.addEventListener('click', () => { Sfx.click(); onClick(); });
    return c;
  }

  // 系别小徽标 HTML（颜色圆点 + 系别名）
  function clanBadgeHTML(clan) {
    const def = CLAN_DEFS[clan];
    if (!def) return '';
    return `<span class="clanbadge" style="border-color:${def.color};color:${def.color}"><i style="background:${def.color}"></i>${def.name}</span>`;
  }

  function optionInfo(opt) {
    const d = opt.key && SUMMON_DEFS[opt.key];
    const pd = opt.key && PASSIVE_DEFS[opt.key];
    const rm = opt.rmul || 1;
    let info;
    switch (opt.kind) {
      case 'snew': info = { icon: d.icon, title: d.name, tag: '新随从', desc: d.desc, clan: d.clan, bondHint: bondHintForSummon(opt.key) }; break;
      case 'sup': {
        const s = getSummon(opt.key);
        info = { icon: d.icon, title: `${d.name} Lv${s.lvl + 1}`, tag: '升级', desc: d.upDesc[s.lvl], clan: d.clan };
        break;
      }
      case 'evolve': info = FEATURES.branchEvo
        ? { icon: d.evoIcon, title: d.name + ' 进化', tag: '进 化', desc: '满级 + 被动达成！选择 A/B 形态进化', gold: true, clan: d.clan }
        : { icon: d.evoIcon, title: d.evoName, tag: '进 化', desc: d.evoDesc, gold: true, clan: d.clan }; break;
      case 'pnew': {
        // 该被动若能解锁某个满级随从的进化，特别标注
        let extra = '';
        for (const s of G.summons) {
          const sd = SUMMON_DEFS[s.key];
          if (sd.pair === opt.key && s.lvl >= SUMMON_MAX_LV && !s.evolved) {
            extra = `<br><span style="color:#ffd866">⭐ 解锁【${sd.evoName}】进化！</span>`;
            break;
          }
        }
        info = { icon: pd.icon, title: pd.name, tag: '新被动', desc: pd.desc + extra, gold: !!extra };
        break;
      }
      case 'pup': info = { icon: pd.icon, title: `${pd.name} Lv${plv(opt.key) + 1}`, tag: '强化', desc: pd.desc }; break;
      case 'heal': info = { icon: 'chicken', title: '战地口粮', tag: '补给', desc: `立即回复 ${Math.round(40 * rm)} 点生命` }; break;
      case 'gold': info = { icon: 'coin', title: '战利品袋', tag: '补给', desc: `立即获得 ${Math.round(30 * rm)} 金币` }; break;
      case 'rage': info = { icon: 'icon_banner', title: '血怒药剂', tag: '补给', desc: '随从伤害 +30%，持续 30 秒', gold: true }; break;
      case 'boom': info = { icon: 'bomb', title: '震爆符咒', tag: '补给', desc: rm > 1 ? `立即震爆周围的敌人（威力 ×${rm}）` : '立即震爆周围的敌人' }; break;
      case 'chestvoucher': info = { icon: 'chest', title: '宝箱券', tag: '补给', desc: '立即开启一个宝箱，获得随机强化', gold: true }; break;
    // P2.8：数量 vs 质量取舍轴
    case 'tradeoff': {
      const TP = BALANCE.tradeoff;
      if (opt.key === 'legion') info = { icon: 'icon_banner', title: '军团之路', tag: '取 舍', desc: `+1 召唤槽，但全体随从伤害 -${Math.round(TP.legionDmgPenalty * 100)}%`, gold: true, rarity: opt.rarity };
      else if (opt.key === 'elite') info = { icon: 'icon_banner', title: '精锐之路', tag: '取 舍', desc: `召唤槽 -1（至少 ${TP.eliteMinSlots}），在场随从全体 +${Math.round(TP.eliteDmgBonus * 100)}% 伤害`, gold: true, rarity: opt.rarity };
      else if (opt.key === 'solo') info = { icon: 'icon_banner', title: '独宠之路', tag: '取 舍', desc: `仅剩 1 只随从（选择保留哪只），该随从体型 +${Math.round((TP.soloSizeMul - 1) * 100)}%、伤害 ×${TP.soloDmgMul}、攻速 +${Math.round(TP.soloAtkBonus * 100)}%`, gold: true, rarity: opt.rarity };
      else info = { icon: 'icon_banner', title: '取舍', tag: '取舍', desc: '未知取舍' };
      if (opt.rarity) info.rarity = opt.rarity;
      return info;
    }
    // P5.2 Limit Break：满级随从突破升级
    case 'lbreak': {
      const s = getSummon(opt.key);
      const role = d.role;
      const lbDef = (typeof LIMIT_BREAK_DEFS !== 'undefined' && LIMIT_BREAK_DEFS[role]) || { name: '突破', desc: '+数值' };
      const nextLb = (s.lbLvl || 0) + 1;
      const isMilestone = (nextLb % BALANCE.p5.lb.milestoneInterval) === 0;
      info = {
        icon: d.evolved ? d.evoIcon : d.icon,
        title: `${d.name} 突破 +${nextLb}`,
        tag: '突 破',
        desc: lbDef.desc + (isMilestone ? ' ★ 里程碑机制强化' : '（每层递减防膨胀）'),
        gold: true,
      };
      return info;
    }
      default: info = { icon: 'gem', title: '经验结晶', tag: '补给', desc: `立即获得 ${Math.round(15 * rm)} 点经验` };
    }
    if (opt.rarity) info.rarity = opt.rarity;
    return info;
  }

  let banishMode = false;
  let levelupCloseTimer = 0;
  function closeLevelUp() {
    const remaining = Math.max(0, (G.levelupFreezeUntil || 0) - performance.now());
    if (remaining > 0) {
      if (!levelupCloseTimer) {
        levelupCloseTimer = setTimeout(() => {
          levelupCloseTimer = 0;
          closeLevelUp();
        }, remaining);
      }
      return;
    }
    $('levelup').classList.add('hidden');
    banishMode = false;
    G.levelupFreezeUntil = 0;
    G.hitstop = 0;
    G.state = 'playing';
  }
  function nextLevelOrClose() {
    if (G.pendingLv > 0) showLevelUp(buildOptions());
    else if (G.state === 'solopick' || G.state === 'sacrifice') $('levelup').classList.add('hidden');
    else closeLevelUp();
  }
  function showLevelUp(opts) {
    const wrap = $('lvupcards');
    wrap.innerHTML = '';
    let choosing = false;
    for (const opt of opts) {
      const info = optionInfo(opt);
      const card = makeCard({
        ...info,
        async onClick() {
          if (banishMode) {
            if (G.banishes > 0) {
              G.banishes--;
              G.banned.add(optSig(opt));
              banishMode = false;
              showLevelUp(buildOptions());
            }
            return;
          }
          if (choosing) return;
          choosing = true;
          if (opt.kind === 'snew' && typeof preloadIllustratedSummon === 'function') {
            card.disabled = true;
            await Promise.race([
              preloadIllustratedSummon(opt.key),
              new Promise(resolve => setTimeout(resolve, 1200)),
            ]);
          }
          G.pendingLv--;
          applyChoice(opt);
          nextLevelOrClose();
        }
      });
      if (banishMode) card.classList.add('banishable');
      wrap.appendChild(card);
    }
    // 操作栏：洗牌 / 跳过 / 封禁
    const bar = el('div', 'lvactions');
    const rr = el('button', 'lvact' + (G.rerolls <= 0 ? ' disabled' : ''), `🔄 洗牌 ${G.rerolls}`);
    rr.addEventListener('click', () => {
      if (banishMode) { banishMode = false; showLevelUp(opts); return; }
      if (G.rerolls > 0) { G.rerolls--; Sfx.click(); showLevelUp(buildOptions()); }
    });
    const sk = el('button', 'lvact' + (G.skips <= 0 ? ' disabled' : ''), `⏭ 跳过 ${G.skips}`);
    sk.addEventListener('click', () => {
      if (banishMode) { banishMode = false; showLevelUp(opts); return; }
      if (G.skips > 0) {
        G.skips--; Sfx.click();
        const g = Math.round(SKIP_GOLD * goldMul());
        G.goldRun += g; Save.addGold(g);
        G.pendingLv--;
        nextLevelOrClose();
      }
    });
    const bn = el('button', 'lvact' + (G.banishes <= 0 ? ' disabled' : '') + (banishMode ? ' on' : ''), `🚫 封禁 ${G.banishes}`);
    bn.addEventListener('click', () => {
      if (banishMode) { banishMode = false; Sfx.click(); showLevelUp(opts); return; }
      if (G.banishes > 0) { banishMode = true; Sfx.click(); showLevelUp(opts); }
    });
    bar.appendChild(rr); bar.appendChild(sk); bar.appendChild(bn);
    wrap.appendChild(bar);
    if (banishMode) wrap.appendChild(el('div', 'lvtip', '点击一张卡片永久封禁它（本局不再出现）· 再点 🚫 取消'));
    $('levelup').classList.remove('hidden');
  }

  // ---------- 召唤物技能二选一 ----------
  // 天赋树三选一卡片：分支徽标 + 技能名 + 描述 + 分支已点层数（●●○）+ 专精提示
  function makeTalentCard(item, opt, s, d) {
    const bd = talentBranchDef(item.key, opt.branch);
    const color = bd ? bd.color : '#8d7fff';
    const picked = s ? branchPickCount(s, opt.branch) : 0;
    const dots = '●'.repeat(picked) + '○'.repeat(3 - picked);
    const remaining = 3 - picked;
    let masteryHint = '';
    if (remaining === 1) masteryHint = '选此分支即触发专精！';
    else if (remaining > 0) masteryHint = '再选 ' + remaining + ' 层该分支可触发专精';
    else masteryHint = '该分支已满（专精已达成）';
    const c = el('button', 'card talentcard');
    c.style.borderColor = color;
    c.style.boxShadow = '0 0 10px ' + color + '55';
    const img = document.createElement('img');
    img.src = spriteURL(s && s.evolved ? d.evoIcon : d.icon, 44);
    img.alt = '';
    const body = el('div');
    let titleHtml = '<span class="tbranch" style="color:' + color + '">' + (bd ? bd.name : '') + '</span>'
      + '<span class="cname">' + opt.name + '</span>';
    body.appendChild(el('div', null, titleHtml));
    body.appendChild(el('div', 'cdesc', opt.desc));
    body.appendChild(el('div', 'tdots', '<span class="tdots-dots" style="color:' + color + '">' + dots + '</span> <span class="tdots-hint">' + masteryHint + '</span>'));
    c.appendChild(img);
    c.appendChild(body);
    c.addEventListener('click', () => { Sfx.click(); applySkillChoice(item, opt); });
    return c;
  }

  function showSkillPick(item) {
    const d = SUMMON_DEFS[item.key];
    const s = getSummon(item.key);
    const wrap = $('spcards');
    wrap.innerHTML = '';
    if (FEATURES.talentTree) {
      // P2.3 天赋树三选一
      const opts = talentOptions(item.key, item.tier);
      $('sptitle').textContent = d.name + ' 天赋觉醒！';
      $('spsub').textContent = '战斗等级达到 Lv' + item.tier + '，三选一习得专属天赋';
      for (const opt of opts) {
        wrap.appendChild(makeTalentCard(item, opt, s, d));
      }
    } else {
      // 旧二选一
      const opts = COMBAT_SKILLS[item.key][item.tier];
      $('sptitle').textContent = d.name + ' 战斗技能觉醒！';
      $('spsub').textContent = '战斗等级达到 Lv' + item.tier + '，二选一习得专属技能';
      for (const opt of opts) {
        wrap.appendChild(makeCard({
          icon: s && s.evolved ? d.evoIcon : d.icon,
          title: opt.name, tag: '战斗技能', desc: opt.desc, gold: item.tier >= 7,
          onClick() { applySkillChoice(item, opt); }
        }));
      }
    }
    $('skillpick').classList.remove('hidden');
  }
  function hideSkillPick() {
    $('skillpick').classList.add('hidden');
  }

  // ---------- P2.4 进化二选一 ----------
  function showEvoPick(item) {
    const d = SUMMON_DEFS[item.key];
    const s = getSummon(item.key);
    const wrap = $('evocards');
    wrap.innerHTML = '';
    $('evotitle').textContent = '进 化 仪 式';
    $('evosub').textContent = d.name + ' 已满足进化条件，选择永久形态（本局生效）';
    // 主修分支 → 推荐形态
    const dom = dominantBranch(s);
    const recA = d.evoBranches && d.evoBranches.a && d.evoBranches.a.indexOf(dom) >= 0;
    const recB = d.evoBranches && d.evoBranches.b && d.evoBranches.b.indexOf(dom) >= 0;
    // A 形态卡
    wrap.appendChild(makeEvoCard(item, 'a', d.evoIcon, d.evoName, d.evoDesc, recA));
    // B 形态卡
    wrap.appendChild(makeEvoCard(item, 'b', d.evoBIcon, d.evoBName, d.evoBDesc, recB));
    setRitualClass('evopick', 'ritual-evolution');
    $('evopick').classList.remove('hidden');
  }
  function hideEvoPick() {
    $('evopick').classList.add('hidden');
  }

  // ---------- P4.1 死神覆盖层：离开战场 / 继续搜刮 ----------
  function showDeathPrompt() {
    const ov = $('deathov');
    if (!ov) return;
    const leaveBtn = $('deathleave');
    const contBtn = $('deathcontinue');
    // 重绑按钮（避免重复监听）
    leaveBtn.onclick = () => { Sfx.click(); ov.classList.add('hidden'); chooseDeathLeave(); };
    contBtn.onclick = () => { Sfx.click(); ov.classList.add('hidden'); chooseDeathContinue(); };
    ov.classList.remove('hidden');
  }
  function makeEvoCard(item, form, icon, name, desc, recommend) {
    const c = el('button', 'card evocard' + (form === 'a' ? ' formA' : ' formB'));
    const img = document.createElement('img');
    img.src = spriteURL(icon, 64);
    img.alt = '';
    const body = el('div');
    let titleHtml = `<span class="evoname">${name}</span><span class="evotag">${form === 'a' ? '形态 A' : '形态 B'}</span>`;
    if (recommend) titleHtml += '<span class="evorec">推荐</span>';
    body.appendChild(el('div', null, titleHtml));
    body.appendChild(el('div', 'cdesc', desc));
    c.appendChild(img);
    c.appendChild(body);
    c.addEventListener('click', () => { Sfx.click(); applyEvoChoice(item, form); });
    return c;
  }

  // ---------- P2.5 Union 合体确认 ----------
  function showUnionPick(recipe) {
    const dA = SUMMON_DEFS[recipe.a], dB = SUMMON_DEFS[recipe.b], dR = SUMMON_DEFS[recipe.result];
    const wrap = $('unioncards');
    wrap.innerHTML = '';
    $('uniontitle').textContent = '合 体 仪 式';
    $('unionsub').textContent = recipe.name + '：' + recipe.desc;
    // 配对展示卡
    const card = el('div', 'card unioncard');
    const row = el('div', 'unionrow');
    const imgA = document.createElement('img');
    imgA.src = spriteURL(dA.evolved ? dA.evoIcon : dA.icon, 48);
    imgA.alt = '';
    row.appendChild(imgA);
    row.appendChild(el('div', 'unionplus', '✚'));
    const imgB = document.createElement('img');
    imgB.src = spriteURL(dB.evolved ? dB.evoIcon : dB.icon, 48);
    imgB.alt = '';
    row.appendChild(imgB);
    row.appendChild(el('div', 'unionplus', '➜'));
    const imgR = document.createElement('img');
    imgR.src = spriteURL(dR.icon, 56);
    imgR.alt = '';
    row.appendChild(imgR);
    card.appendChild(row);
    card.appendChild(el('div', 'cdesc', dA.name + ' + ' + dB.name + ' → ' + dR.name));
    card.appendChild(el('div', 'cdesc', '合体后占 1 槽，腾出 1 空位，数值 ×1.3'));
    wrap.appendChild(card);
    // 确认 / 取消
    const btns = el('div', 'unionbtns');
    const okBtn = el('button', 'bigbtn', '确认合体');
    okBtn.addEventListener('click', () => { Sfx.click(); applyUnionChoice(recipe); });
    btns.appendChild(okBtn);
    const noBtn = el('button', 'bigbtn dim', '取消');
    noBtn.addEventListener('click', () => { Sfx.back(); resumeAfterUnionPick(); });
    btns.appendChild(noBtn);
    wrap.appendChild(btns);
    setRitualClass('unionpick', 'ritual-union');
    $('unionpick').classList.remove('hidden');
  }
  function hideUnionPick() {
    $('unionpick').classList.add('hidden');
  }

  // ---------- 宝箱 ----------
  // P6.2：宝箱 reel-spin 开箱动画
  // 卡片先快速滚动切换内容，逐渐减速到停在最终结果
  // 多连爆：触发时依次播放 1/3/5 次翻牌，每次金币喷泉粒子
  function showChest({ infos, gold }) {
    const wrap = $('chestcards');
    wrap.innerHTML = '';
    $('chestgoldtxt').innerHTML = '';
    $('chestov').classList.remove('hidden');
    $('chestok').classList.add('hidden');  // 滚动期间隐藏确认按钮

    const P6R = BALANCE.p6 ? BALANCE.p6.reel : null;
    if (!P6R) {
      // 回退：直接展示
      _showChestFinal(infos, gold, wrap);
      return;
    }

    // 判定多连爆
    let comboCount = 1;
    if (Math.random() < P6R.comboChance) {
      comboCount = P6R.comboCounts[Math.floor(Math.random() * P6R.comboCounts.length)];
    }

    // 准备假内容池（用于滚动时快速切换）
    const fakePool = _reelFakePool(infos.length);

    // 依次播放 comboCount 次翻牌
    let comboIdx = 0;
    function playCombo() {
      if (comboIdx >= comboCount) {
        // 全部连爆完成，显示最终结果
        _showChestFinal(infos, gold, wrap);
        // 金币喷泉
        _coinFountain(wrap, P6R.coinFountainN * comboCount);
        return;
      }
      comboIdx++;
      _reelSpinCard(wrap, infos, fakePool, P6R, function() {
        // 每次翻牌完成时喷金币
        _coinFountain(wrap, P6R.coinFountainN);
        Sfx.coin();
        // 短暂延迟后开始下一次（如果有）
        setTimeout(playCombo, comboIdx < comboCount ? 200 : 0);
      });
    }
    playCombo();
  }

  // 生成滚动假内容池
  function _reelFakePool(n) {
    const pool = [];
    const icons = ['coin', 'gem', 'icon_horn', 'icon_banner', 'icon_boots', 'icon_magnet', 'icon_amulet', 'icon_charm', 'icon_drum', 'bomb', 'chicken'];
    const names = ['???', '强化', '升级', '进化', '新随从', '新被动', '补给', '宝物', '神秘', '惊喜'];
    for (let i = 0; i < n; i++) {
      pool.push({
        icon: icons[Math.floor(Math.random() * icons.length)],
        title: names[Math.floor(Math.random() * names.length)],
        tag: '?',
        desc: '滚动中...',
      });
    }
    return pool;
  }

  // 单次 reel-spin：卡片快速滚动 → 减速 → 停在最终结果
  function _reelSpinCard(wrap, finalInfos, fakePool, P6R, done) {
    wrap.innerHTML = '';
    const cards = [];
    for (let i = 0; i < finalInfos.length; i++) {
      const c = el('div', 'card reel-spin-card');
      c.appendChild(el('div', 'reel-icon', '?'));
      c.appendChild(el('div', null, `<span class="cname">???</span>`));
      c.appendChild(el('div', 'cdesc', '滚动中...'));
      wrap.appendChild(c);
      cards.push(c);
    }
    const startMs = P6R.spinStart * 1000;
    const endMs = P6R.spinEnd * 1000;
    const totalMs = P6R.duration * 1000;
    const startTime = performance.now();
    let lastSwitch = 0;
    let interval = startMs;

    function tick() {
      if (!wrap.isConnected) return;
      const elapsed = performance.now() - startTime;
      if (elapsed >= totalMs) {
        // 停在最终结果
        wrap.innerHTML = '';
        for (const info of finalInfos) {
          const c = makeCard({ ...info, onClick: null });
          c.classList.add('reveal');
          wrap.appendChild(c);
        }
        Sfx.chest();
        done();
        return;
      }
      // easing：interval 从 startMs 线性增到 endMs
      const k = elapsed / totalMs;
      interval = startMs + (endMs - startMs) * k;
      if (elapsed - lastSwitch >= interval) {
        lastSwitch = elapsed;
        for (let i = 0; i < cards.length; i++) {
          const fake = fakePool[i % fakePool.length];
          const c = cards[i];
          c.innerHTML = '';
          const img = document.createElement('img');
          img.src = spriteURL(fake.icon, 44);
          img.alt = '';
          c.appendChild(img);
          const body = el('div');
          body.appendChild(el('div', null, `<span class="cname">${fake.title}</span><span class="ctag">${fake.tag}</span>`));
          body.appendChild(el('div', 'cdesc', fake.desc));
          c.appendChild(body);
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // 显示最终宝箱结果
  function _showChestFinal(infos, gold, wrap) {
    wrap.innerHTML = '';
    for (const info of infos) {
      const c = makeCard({ ...info, onClick: null });
      c.classList.add('reveal');
      wrap.appendChild(c);
    }
    $('chestgoldtxt').innerHTML = `<img src="${spriteURL('coin', 18)}" style="vertical-align:-3px"> 金币 +${gold}`;
    $('chestok').classList.remove('hidden');
  }

  // P6.2：金币喷泉粒子（DOM 元素动画，从卡片区域向上喷射后下落）
  function _coinFountain(wrap, n) {
    const rect = wrap.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const coin = el('img', 'coin-fountain-particle');
      coin.src = spriteURL('coin', 16);
      coin.alt = '';
      const startX = rect.left + rect.width / 2 + rand(-rect.width / 3, rect.width / 3);
      const startY = rect.top + rect.height / 2;
      coin.style.left = startX + 'px';
      coin.style.top = startY + 'px';
      const vx = rand(-60, 60);
      const vy = rand(-120, -60);
      coin.style.setProperty('--vx', vx + 'px');
      coin.style.setProperty('--vy', vy + 'px');
      document.body.appendChild(coin);
      // 动画结束后移除
      setTimeout(() => { if (coin.parentNode) coin.parentNode.removeChild(coin); }, 900);
    }
  }

  // ---------- HUD ----------
  function updateSummonBar() {
    const bar = $('summonbar');
    bar.innerHTML = '';
    G.summons.forEach((s, idx) => {
      const d = SUMMON_DEFS[s.key];
      const clanDef = CLAN_DEFS[d.clan];
      const ic = el('div', 'sicon' + (s.evolved ? ' evolved' : '') + (s.clvl >= CLVL_MAX && FEATURES.sacrifice ? ' sacready' : ''));
      if (clanDef) {
        // 进化金色边框优先于系别色（系别信息由角标圆点承载）
        if (!s.evolved) ic.style.borderColor = clanDef.color;
        ic.title = d.name + ' · ' + clanDef.name + (ROLE_DEFS[d.role] ? ' / ' + ROLE_DEFS[d.role].name : '');
        // P6.5：色弱友好——系别角标加文字首字母（不仅靠颜色）
        const dot = el('span', 'sclandot');
        dot.style.background = clanDef.color;
        dot.textContent = clanDef.name.charAt(0);
        ic.appendChild(dot);
      }
      const img = document.createElement('img');
      img.src = spriteURL(s.isB() ? d.evoBIcon : (s.evolved ? d.evoIcon : d.icon), 24);
      img.alt = '';
      ic.appendChild(img);
      ic.appendChild(el('span', 'slv', s.evolved ? (s.evoForm === 'b' ? 'B★' : '★') : 'L' + s.lvl));
      ic.appendChild(el('span', 'cxlv' + (s.clvl >= CLVL_MAX ? ' max' : ''), s.clvl));
      // P5.2 突破层数角标：满级随从突破后显示 +N 角标
      if (s.lbLvl > 0) {
        ic.appendChild(el('span', 'slb-badge', '+' + s.lbLvl));
      }
      // P2.6：满级随从长按/右键弹出献祭面板
      if (FEATURES.sacrifice && s.clvl >= CLVL_MAX) {
        let pressTimer = null;
        ic.addEventListener('pointerdown', e => {
          pressTimer = setTimeout(() => { pressTimer = null; openSacrificePanel(idx); }, 500);
        });
        ic.addEventListener('pointerup', () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } });
        ic.addEventListener('pointerleave', () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } });
        ic.addEventListener('contextmenu', e => { e.preventDefault(); openSacrificePanel(idx); });
      }
      bar.appendChild(ic);
    });
  }

  // ---------- P2.7 随从 AI 三档指令按钮 ----------
  let lastStance = '';
  function updateStanceBtn() {
    const btn = $('stancebtn');
    if (!btn) return;
    if (G.state !== 'playing') { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    if (G.stance === lastStance) return;
    lastStance = G.stance;
    const def = BALANCE.stance[G.stance];
    setIconFallback('stancebtn', def.icon);
    btn.title = '随从指令：' + def.label + '（Tab 切换）';
    btn.dataset.stance = G.stance;
  }

  // ---------- P2.6 献祭面板 ----------
  function showSacrifice(idx) {
    const s = G.summons[idx];
    if (!s) { closeSacrificePanel(); return; }
    const d = SUMMON_DEFS[s.key];
    const ov = $('sacov');
    $('sactitle').textContent = '献祭 ' + d.name;
    $('sacdesc').innerHTML = `将 <b>${d.name}</b>（战斗等级 ${s.clvl}）献祭，化作星光助力全军。<br>此操作不可撤销。`;
    const wrap = $('saccards');
    wrap.innerHTML = '';
    const opts = [
      { id: 'a', icon: '✦', name: '大招充能', desc: '全队大招立即充能至满' },
      { id: 'b', icon: '⚔', name: '全队爆发', desc: `全体随从伤害+攻速 +${Math.round(BALANCE.sacrifice.burstDmgMul * 100 - 100)}%，持续 ${BALANCE.sacrifice.burstDur} 秒` },
      { id: 'c', icon: '◆', name: '腾位强化', desc: `移除该随从空出 1 槽，本局全队伤害永久 +${s.clvl * 3}%` },
    ];
    for (const o of opts) {
      const c = el('button', 'card saccard');
      c.appendChild(el('div', 'sacicon', o.icon));
      c.appendChild(el('span', 'cardtitle', o.name));
      c.appendChild(el('span', 'carddesc', o.desc));
      c.addEventListener('click', () => { Sfx.click(); applySacrifice(idx, o.id); });
      wrap.appendChild(c);
    }
    ov.classList.remove('hidden');
  }
  function hideSacrifice() {
    const ov = $('sacov');
    if (ov) ov.classList.add('hidden');
  }

  // ---------- P2.8 独宠之路：选择保留哪只随从 ----------
  function showSoloPick() {
    const ov = $('solov');
    const wrap = $('solocards');
    wrap.innerHTML = '';
    $('solodesc').textContent = '独宠之路：选择一只随从保留，其余将被移除。保留的随从将大幅强化。';
    G.summons.forEach((s, idx) => {
      const d = SUMMON_DEFS[s.key];
      const c = el('button', 'card solocard');
      const img = document.createElement('img');
      img.src = spriteURL(s.isB() ? d.evoBIcon : (s.evolved ? d.evoIcon : d.icon), 36);
      c.appendChild(img);
      c.appendChild(el('span', 'cardtitle', d.name));
      const info = 'Lv' + s.lvl + ' · CLv' + s.clvl + (s.evolved ? ' ★' : '');
      c.appendChild(el('span', 'carddesc', info));
      c.addEventListener('click', () => { Sfx.click(); applySoloChoice(idx); });
      wrap.appendChild(c);
    });
    ov.classList.remove('hidden');
  }
  function hideSoloPick() {
    const ov = $('solov');
    if (ov) ov.classList.add('hidden');
  }

  function fmtTime(t) {
    const m = (t / 60) | 0, s = (t % 60) | 0;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  let lastSpellCd = null;
  function updateSpellBtn() {
    const sb = $('spellbtn');
    const d = SPELL_DEFS[G.spell];
    if (!d) return;
    if (sb.dataset.spell !== G.spell) {
      sb.dataset.spell = G.spell;
      sb.innerHTML = `<img src="${spriteURL(d.icon, 28)}"><span class="cd"></span>`;
      lastSpellCd = null;
    }
    const ready = G.spellCd <= 0;
    const cdTxt = ready ? '' : String(Math.ceil(G.spellCd));
    if (cdTxt === lastSpellCd) return;
    lastSpellCd = cdTxt;
    sb.classList.toggle('ready', ready);
    const cdEl = sb.querySelector('.cd');
    if (cdEl) cdEl.textContent = cdTxt;
  }

  let lastPactKey = '';
  function updatePactBar() {
    const bar = $('pactbar');
    if (!bar) return;
    const pkey = (G.pacts || []).join(',');
    if (pkey === lastPactKey) return;
    lastPactKey = pkey;
    bar.innerHTML = '';
    if (!G.pacts || !G.pacts.length) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    for (const id of G.pacts) {
      const def = PACT_DEFS.find(p => p.id === id);
      if (!def) continue;
      const ic = el('div', 'pactic');
      ic.title = def.name + ' · ' + def.boon + ' / ' + def.cost;
      const img = document.createElement('img');
      img.src = spriteURL(def.icon, 18);
      ic.appendChild(img);
      ic.appendChild(el('span', 'pactlbl', def.name));
      bar.appendChild(ic);
    }
  }

  // ---------- 无尽变异因子 HUD ----------
  let lastMutKey = '';
  function ensureMutationBar() {
    let bar = $('mutationbar');
    if (!bar) {
      bar = el('div');
      bar.id = 'mutationbar';
      bar.className = 'hidden';
      $('hud').appendChild(bar);
    }
    return bar;
  }
  function updateMutationBar() {
    const bar = ensureMutationBar();
    const mkey = (G.mutations || []).join(',');
    if (mkey === lastMutKey) return;
    lastMutKey = mkey;
    bar.innerHTML = '';
    if (!G.mutations || !G.mutations.length) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    for (const id of G.mutations) {
      const def = MUTATION_DEFS.find(m => m.id === id);
      if (!def) continue;
      const ic = el('div', 'mutic');
      ic.style.borderColor = def.color;
      ic.title = def.name + ' · ' + def.desc;
      ic.appendChild(el('span', 'muticon', def.icon));
      ic.appendChild(el('span', 'mutlbl', def.name));
      bar.appendChild(ic);
    }
  }

  // ---------- P5.3 因子三选一（玩家挑毒药，复用 levelup 卡片样式）----------
  function showMutationPick(opts) {
    const ov = $('mutationpick');
    if (!ov) return;
    const wrap = $('mutpickcards');
    wrap.innerHTML = '';
    for (const def of opts) {
      const card = el('button', 'card mutpickcard');
      card.style.borderColor = def.color;
      const iconEl = el('div', 'mutpick-icon', def.icon);
      iconEl.style.color = def.color;
      card.appendChild(iconEl);
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname" style="color:${def.color}">${def.name}</span><span class="ctag" style="background:${def.color}">变异</span>`));
      body.appendChild(el('div', 'cdesc', def.desc));
      card.appendChild(body);
      card.addEventListener('click', () => { Sfx.click(); pickMutation(def.id); });
      wrap.appendChild(card);
    }
    $('mutpicksub').textContent = `已叠加 ${G.mutations.length} 个因子，选择下一个毒药（第 ${G.mutations.length + 1} 个）`;
    ov.classList.remove('hidden');
  }
  function hideMutationPick() {
    const ov = $('mutationpick');
    if (ov) ov.classList.add('hidden');
  }

  // ---------- 羁绊面板（P2.2）：系别阶梯 + 连携技 ----------
  let lastBondsKey = '';
  function ensureBondsPanel() {
    let bar = $('bondspanel');
    if (!bar) {
      bar = el('div');
      bar.id = 'bondspanel';
      bar.className = 'hidden';
      $('hud').appendChild(bar);
    }
    return bar;
  }
  function updateBondsPanel() {
    const bar = ensureBondsPanel();
    // 系别阶梯（FEATURES.bonds2=false 时不显示阶梯，仅连携技）
    const tierPart = (FEATURES.bonds2 ? Object.entries(G.clanTier || {}) : [])
      .filter(([c, t]) => t > 0).map(([c, t]) => c + ':' + t).join(',');
    const comboPart = COMBO_DEFS.filter(c => G.comboSet.has(c.id)).map(c => c.id).join(',');
    const key = tierPart + '|' + comboPart;
    if (key === lastBondsKey) {
      // 仅刷新新激活高亮闪烁态
      refreshBondsHighlight(bar);
      return;
    }
    lastBondsKey = key;
    bar.innerHTML = '';
    const hasTier = FEATURES.bonds2 && tierPart.length > 0;
    const hasCombo = comboPart.length > 0;
    if (!hasTier && !hasCombo) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    // 系别阶梯条目
    if (hasTier) {
      for (const c of CLAN_ORDER) {
        const t = (G.clanTier || {})[c] || 0;
        if (t <= 0) continue;
        const def = CLAN_DEFS[c], bdef = CLAN_BOND_DEFS[c];
        const label = t === 2 ? bdef.tier2.name : bdef.tier1.name;
        const ic = el('div', 'bondic clanbond');
        ic.style.borderColor = def.color;
        ic.title = label + ' · ' + (t === 2 ? bdef.tier2.desc : bdef.tier1.desc);
        ic.dataset.clan = c;
        ic.appendChild(el('span', 'bondicon', def.icon));
        const txt = el('span', 'bondlbl', label);
        txt.style.color = def.color;
        ic.appendChild(txt);
        ic.appendChild(el('span', 'bondtier', '×' + (t + 1)));
        bar.appendChild(ic);
      }
    }
    // 连携技条目
    if (hasCombo) {
      for (const c of COMBO_DEFS) {
        if (!G.comboSet.has(c.id)) continue;
        const ic = el('div', 'bondic combobond');
        ic.title = c.name + ' · ' + c.desc;
        ic.dataset.combo = c.id;
        ic.appendChild(el('span', 'bondicon', '🔗'));
        ic.appendChild(el('span', 'bondlbl', c.name));
        bar.appendChild(ic);
      }
    }
    refreshBondsHighlight(bar);
  }
  function refreshBondsHighlight(bar) {
    const items = bar.querySelectorAll('.clanbond');
    for (const it of items) {
      const c = it.dataset.clan;
      const fresh = G.clanNewT && G.clanNewT[c] > 0;
      it.classList.toggle('fresh', !!fresh);
    }
  }

  function updateHUD() {
    if (G.state === 'menu') return;
    updateSpellBtn();
    updatePactBar();
    updateMutationBar();
    updateBondsPanel();
    updateStanceBtn();
    const hasUlt = G.summons.some(s => s.clvl >= CLVL_MAX);
    // P6.6：引导提示放在 HUD 去重之前，步骤完成后立即刷新
    updateGuideOverlay();
    const key = `${G.time | 0}|${G.kills}|${G.xp | 0}|${G.level}|${G.goldRun}|${G.ultCharge}|${hasUlt ? 1 : 0}|${(G.pacts||[]).join(',')}|${G.curse||0}|${G.hyper?1:0}`;
    if (key === lastHud) return;
    lastHud = key;
    $('timer').textContent = fmtTime(G.time);
    setIconLabel('kills', String(G.kills));
    setIconLabel('goldhud', String(G.goldRun));
    $('lvltext').textContent = 'Lv ' + G.level;
    $('xpfill').style.width = Math.min(100, G.xp / xpNeed(G.level) * 100) + '%';
    // P4.0 诅咒等级 HUD 标记（含祭坛叠加后的总 G.curse）
    const cm = $('cursemark');
    if (cm) {
      if (G.curse > 0) { cm.classList.remove('hidden'); setIconLabel('cursemark', String(G.curse)); }
      else cm.classList.add('hidden');
    }
    // P4.2 Hyper 档 HUD 标记
    const hm = $('hypermark');
    if (hm) {
      if (G.hyper) { hm.classList.remove('hidden'); setIconLabel('hypermark', 'Hyper'); }
      else hm.classList.add('hidden');
    }
    // 大招按钮：任一随从战斗等级 10 级后出现，击杀攒怒气
    const ub = $('ultbtn');
    if (!hasUlt) {
      ub.classList.add('hidden');
    } else {
      ub.classList.remove('hidden');
      const pct = Math.min(100, G.ultCharge / ULT_KILLS * 100) | 0;
      if (pct >= 100) {
        ub.classList.add('ready');
        ub.style.background = '';
        ub.textContent = '爆';
      } else {
        ub.classList.remove('ready');
        ub.style.background = `linear-gradient(to top, rgba(255,216,102,.4) ${pct}%, rgba(28,23,48,.85) ${pct}%)`;
        ub.textContent = pct + '%';
      }
    }
  }

  // P6.6：新手引导半透明提示框渲染
  function updateGuideOverlay() {
    const ov = $('guideov');
    if (!ov) return;
    if (G.state !== 'playing') { ov.classList.add('hidden'); return; }
    const step = (typeof guideCurrentStep === 'function') ? guideCurrentStep() : null;
    if (!step) { ov.classList.add('hidden'); return; }
    ov.classList.remove('hidden');
    ov.className = 'guide-overlay';
    ov.innerHTML = '';
    const box = el('div', 'guide-box');
    box.appendChild(el('div', 'guide-step', '💡 ' + step.text));
    // 进度指示
    if (G._guide) {
      const dots = el('div', 'guide-dots');
      for (const s of G._guide.steps) {
        dots.appendChild(el('span', 'guide-dot' + (s.done ? ' done' : '')));
      }
      box.appendChild(dots);
    }
    ov.appendChild(box);
  }

  // ---------- 结算 ----------
  function statsHTML() {
    const sums = G.summons.map(s => {
      const d = SUMMON_DEFS[s.key];
      const c = '·战' + s.clvl;
      if (s.evolved) return (s.evoForm === 'b' ? d.evoBName : d.evoName) + ' ★' + c;
      let t = d.name + ' Lv' + s.lvl + c;
      if (s.lvl >= SUMMON_MAX_LV) t += `（需【${PASSIVE_DEFS[d.pair].name}】进化）`;
      return t;
    }).join('，') || '无';
    let extra = '';
    if (G.comboSet && G.comboSet.size) {
      const names = COMBO_DEFS.filter(c => G.comboSet.has(c.id)).map(c => c.name).join('，');
      extra += `<div class="statrow"><span>觉醒羁绊</span><b style="font-size:12px;color:#ffd866">${names}</b></div>`;
    }
    if (G.masteryUps && G.masteryUps.length) {
      extra += `<div class="statrow"><span>生涯晋升</span><b style="font-size:12px;color:#7dff9a">${G.masteryUps.join('，')}</b></div>`;
    }
    // P3.3 晋升升级结算显示
    if (G.promoUps && G.promoUps.length) {
      extra += `<div class="statrow"><span>资质晋升</span><b style="font-size:12px;color:#6ea8ff">${G.promoUps.join('，')}</b></div>`;
    }
    if (G.achUnlocked && G.achUnlocked.length) {
      const names = G.achUnlocked.map(a => `${a.icon} ${a.name}（+${a.gold}金）`).join('，');
      extra += `<div class="statrow"><span>解锁成就</span><b style="font-size:12px;color:#ffd866">${names}</b></div>`;
    }
    if (G.endless && G.mutations && G.mutations.length) {
      extra += `<div class="statrow"><span>变异因子</span><b style="font-size:12px;color:#ff5fa0">${G.mutations.length} 重</b></div>`;
    }
    // P5.3 无尽排行榜：显示本局排名
    if (G.endless && G.time >= stageDuration()) {
      const records = Save.endlessRecords();
      const rank = records.findIndex(r => r.date === G._endlessRecordDate) + 1;
      if (rank > 0) {
        extra += `<div class="statrow"><span>本局排名</span><b style="color:#ffd866">第 ${rank} 名 / ${records.length}</b></div>`;
      }
    }
    // P4.0/P4.2 结算显示诅咒与 Hyper
    if (G.curseLevel > 0) {
      extra += `<div class="statrow"><span>诅咒等级</span><b style="color:#ff5fa0">☠ ${G.curseLevel}</b></div>`;
    }
    if (G.hyper) {
      extra += `<div class="statrow"><span>Hyper 模式</span><b style="color:#ffd866">⚡ 开启</b></div>`;
    }
    return `
      <div class="statrow"><span>关卡</span><b>${STAGE_DEFS[G.stageKey].name}${G.endless ? ' · 无尽' : ''}</b></div>
      <div class="statrow"><span>存活时间</span><b>${fmtTime(G.time)}</b></div>
      <div class="statrow"><span>击杀数</span><b>${G.kills}</b></div>
      <div class="statrow"><span>本局金币</span><b>+${G.goldRun}</b></div>
      <div class="statrow"><span>召唤师等级</span><b>Lv ${G.level}</b></div>
      <div class="statrow"><span>麾下随从</span><b style="font-size:12px">${sums}</b></div>` + extra;
  }

  function fmtNum(v) {
    return v >= 10000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v);
  }

  function dmgBarsHTML() {
    const entries = Object.entries(G.dmgStats).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return '';
    const max = entries[0][1] || 1;
    let html = '<div class="dmgtitle">随从输出统计</div>';
    for (const [key, v] of entries) {
      const name = SUMMON_DEFS[key] ? SUMMON_DEFS[key].name : (SRC_NAMES[key] || key);
      const color = SUMMON_COLORS[key] || '#8d7fff';
      html += `<div class="dmgrow"><span class="dmgname">${name}</span>
        <span class="dmgbar"><i style="width:${Math.max(3, v / max * 100)}%;background:${color}"></i></span>
        <span class="dmgval">${fmtNum(v)}</span></div>`;
    }
    return html;
  }

  function showOver(win) {
    const t = $('overtitle');
    const stName = STAGE_DEFS[G.stageKey].name;
    // P5.5 每日挑战标注
    let dailyNote = '';
    if (G.dailyChallenge && G._dailyResult) {
      const r = G._dailyResult;
      dailyNote = r.alreadyDone ? '\n📅 每日挑战（今日已完成）' : '\n📅 每日挑战完成！+' + r.base + ' 金' + (r.streakBonus ? ' + 连续' + r.newStreak + '天奖励 ' + r.streakBonus + ' 金' : '');
    }
    if (G.endless && G.time >= GAME_DURATION) {
      t.textContent = `∞ ${stName} · 无尽存活 ${fmtTime(G.time)}`;
      t.className = 'win';
    } else if (win) {
      t.textContent = `胜利！${stName} 通关！`;
      t.className = 'win';
    } else {
      t.textContent = '你倒下了…';
      t.className = '';
    }
    $('overstats').innerHTML = statsHTML() + dmgBarsHTML() + (dailyNote ? '<div class="statrow daily-note">' + dailyNote.replace(/\n/g, '<br>') + '</div>' : '');
    // P6.6：死亡建议提示（失败时显示）
    const tipEl = $('overtip');
    if (tipEl) tipEl.remove();
    if (!win && G._deathTip) {
      const tip = el('div', 'death-tip');
      tip.id = 'overtip';
      tip.textContent = '💡 下局建议：' + G._deathTip;
      const panel = $('gameover').querySelector('.panel');
      panel.insertBefore(tip, $('overunlocks'));
    }
    renderOverUnlocks();
    // P5.3 无尽模式：添加导出成绩按钮
    const exportBtn = $('overexport');
    if (exportBtn) exportBtn.remove();
    if (G.endless && G.time >= stageDuration()) {
      const btn = el('button', 'bigbtn endless-export-btn', '📋 导出无尽成绩串');
      btn.id = 'overexport';
      btn.addEventListener('click', () => {
        const records = Save.endlessRecords();
        const data = btoa(new TextEncoder().encode(JSON.stringify(records)).reduce((t, b) => t + String.fromCharCode(b), ''));
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(data).then(() => banner('成绩串已复制到剪贴板', 1)).catch(() => fallbackCopy(data));
        } else { fallbackCopy(data); }
      });
      const panel = $('gameover').querySelector('.panel');
      panel.insertBefore(btn, $('restartbtn'));
    }
    // P5.4 冒险模式：通关且有下一关时显示"进入下一关"按钮
    const advBtn = $('overadvnext');
    if (advBtn) advBtn.remove();
    if (G._adventurePendingNext && G.adventure) {
      const btn = el('button', 'bigbtn adventure-next-btn', '⚔ 进入下一关 →');
      btn.id = 'overadvnext';
      btn.addEventListener('click', () => {
        Sfx.click();
        G._adventurePendingNext = false;
        $('gameover').classList.add('hidden');
        startAdventureNextStage();
      });
      const panel = $('gameover').querySelector('.panel');
      panel.insertBefore(btn, $('restartbtn'));
      // 修改返回按钮文字
      $('restartbtn').textContent = '放弃冒险';
    } else {
      $('restartbtn').textContent = '返回基地';
    }
    // 清理冒险/每日标记（返回菜单时）
    G._adventurePendingNext = false;
    G._dailyResult = null;
    $('gameover').dataset.outcome = win ? 'win' : 'loss';
    $('gameover').classList.remove('hidden');
    $('hud').classList.add('hidden');
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); banner('成绩串已复制到剪贴板', 1); }
    catch (e) { banner('复制失败，请手动复制', 1); }
    document.body.removeChild(ta);
  }

  // ---------- 菜单 / 商店 / 图鉴 ----------
  let selStage = 'graveyard';
  let endlessOn = false;
  let selCurse = 0;     // P4.0 诅咒等级选择
  let hyperOn = false;  // P4.2 Hyper 档开关

  function stageLocked(key) {
    return !Unlocks.contentAvailable('stage', key);
  }

  // P4.0 诅咒解锁等级：Save.counter('curseUnlocked') 记录最高已解锁级
  function maxCurseUnlocked() {
    return Math.min(BALANCE.p4.curse.maxLevel, Save.counter('curseUnlocked'));
  }

  // P4.0 诅咒选择条：仅在通关任意关卡后显示
  function refreshCurseBar() {
    const bar = $('cursebar');
    if (!bar) return;
    const anyCleared = STAGE_ORDER.some(k => Save.stageCleared(k));
    if (!anyCleared) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const maxLvl = maxCurseUnlocked();
    if (selCurse > maxLvl) selCurse = maxLvl;
    bar.innerHTML = '';
    const label = el('span', 'curselabel', '诅咒等级');
    bar.appendChild(label);
    for (let i = 0; i <= BALANCE.p4.curse.maxLevel; i++) {
      const btn = el('button', 'cursebtn' + (i <= maxLvl ? '' : ' locked') + (i === selCurse ? ' sel' : ''));
      btn.textContent = i === 0 ? '0' : String(i);
      btn.title = i === 0 ? '无诅咒' : (i <= maxLvl ? '诅咒 ' + i + ' 级' : '未解锁（以诅咒 ' + (i - 1) + ' 通关解锁）');
      if (i <= maxLvl) {
        btn.addEventListener('click', () => { Sfx.click(); selCurse = i; refreshCurseBar(); });
      } else {
        btn.addEventListener('click', () => { Sfx.click(); banner('需以诅咒 ' + (i - 1) + ' 级通关任意关卡来解锁', 1); });
      }
      bar.appendChild(btn);
    }
  }

  // P4.2 Hyper 档按钮：仅在该关卡已通关后显示
  function refreshHyperBtn() {
    const btn = $('hyperbtn');
    if (!btn) return;
    if (!Save.stageCleared(selStage)) {
      hyperOn = false;
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.classList.toggle('on', hyperOn);
    btn.textContent = hyperOn ? '⚡ Hyper：开' : '⚡ Hyper：关';
  }

  function refreshEndlessBtn() {
    const btn = $('endlessbtn');
    if (!Unlocks.contentAvailable('endless') || !Save.stageCleared(selStage)) {
      endlessOn = false;
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.classList.toggle('on', endlessOn);
    const best = Save.endlessBest(selStage);
    setIconLabel('endlessbtn', endlessOn
      ? `无尽模式：开${best ? ' · 最佳 ' + fmtTime(best) : ''}`
      : `无尽模式：关${best ? ' · 最佳 ' + fmtTime(best) : ''}`);
  }

  function refreshStages() {
    if (stageLocked(selStage)) selStage = 'graveyard';
    const row = $('stagerow');
    row.innerHTML = '';
    for (const key of STAGE_ORDER) {
      const d = STAGE_DEFS[key];
      const locked = stageLocked(key);
      const c = el('button', 'stagecard' + (key === selStage ? ' sel' : '') + (locked ? ' gated' : ''));
      if (locked) {
        c.appendChild(el('div', 'gateq', '???'));
        const def = Unlocks.defByReward('stage', key);
        c.appendChild(el('span', 'stname', def ? def.name : '???'));
        c.appendChild(el('span', 'stsub', def ? '未解锁' : d.sub));
        if (def) c.appendChild(el('div', 'gatehint', def.desc));
      } else {
        const img = document.createElement('img');
        img.src = spriteURL(d.icon, 34);
        c.appendChild(img);
        c.appendChild(el('span', 'stname', d.name));
        c.appendChild(el('span', 'stsub', d.sub));
        if (Save.stageCleared(key)) c.appendChild(el('span', 'stbest', '✓ 已通关'));
      }
      c.addEventListener('click', () => {
        Sfx.click();
        if (locked) { const def = Unlocks.defByReward('stage', key); banner(def ? ('解锁条件：' + def.desc) : '该关卡尚未解锁', 1); return; }
        selStage = key;
        refreshStages();
      });
      row.appendChild(c);
    }
    refreshEndlessBtn();
    refreshHyperBtn();    // P4.2 Hyper 档
    refreshCurseBar();    // P4.0 诅咒选择条
  }

  function refreshStarters() {
    const mc = $('menucards');
    mc.className = 'startergrid';
    mc.innerHTML = '';
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
      if (d.union) continue; // Union 超随从仅局内合体获得，不作为起始随从展示
      const avail = Unlocks.contentAvailable('summon', key);
      const c = el('button', 'scard' + (avail ? '' : ' gated'));
      if (avail) {
        const img = document.createElement('img');
        img.src = spriteURL(d.icon, 34);
        c.appendChild(img);
        c.appendChild(el('span', 'scname', d.name));
        if (CLAN_DEFS[d.clan]) c.appendChild(el('span', 'scclan', clanBadgeHTML(d.clan)));
      } else {
        c.appendChild(el('div', 'gateq', '???'));
        const def = Unlocks.defByReward('summon', key);
        c.appendChild(el('span', 'scname', def ? def.name : '???'));
        if (def) c.appendChild(el('div', 'gatehint', '解锁：' + def.desc));
        else if (d.hidden) c.appendChild(el('div', 'gatehint', '传闻某些战场上游荡着神秘的灵体……'));
      }
      c.addEventListener('click', () => {
        if (!avail) {
          Sfx.click();
          const def = Unlocks.defByReward('summon', key);
          banner(def ? ('解锁条件：' + def.desc) : (d.hidden ? '神秘随从：据说要在冒险中偶遇并驯服' : ('【' + d.name + '】尚未解锁')), 1);
          return;
        }
        Sfx.unlock();
        const stageName = STAGE_DEFS[selStage] ? STAGE_DEFS[selStage].name : selStage;
        playStartTransition(stageName, () => {
          $('menu').classList.add('hidden');
          $('hud').classList.remove('hidden');
          lastHud = '';
          // P4.0/P4.2：通过 G 预设变量传递诅咒等级和 Hyper 模式
          G.presetCurse = selCurse;
          G.presetHyper = hyperOn;
          // P5.4/P5.5：普通开局清理冒险/每日挑战状态
          G.adventure = null;
          G.adventureStageIdx = 0;
          G.adventureStarters = [];
          G.dailyChallenge = false;
          G.dailyChallengeData = null;
          // P3.5 亲密度 1 级：选随从时 banner 显示专属台词
          if (typeof BOND_QUOTES !== 'undefined' && BOND_QUOTES[key] && (Save.pet(key).bond || 0) >= 1) {
            banner('「' + BOND_QUOTES[key] + '」', 2);
          }
          startRun(key, selStage, endlessOn, selSpell);
        });
      });
      mc.appendChild(c);
    }
  }

  let selSpell = DEFAULT_SPELL;
  function refreshSpells() {
    if (!Unlocks.contentAvailable('spell', selSpell)) selSpell = DEFAULT_SPELL;
    const row = $('spellrow');
    row.innerHTML = '';
    for (const key of SPELL_KEYS) {
      const d = SPELL_DEFS[key];
      const avail = Unlocks.contentAvailable('spell', key);
      const c = el('button', 'spellcard' + (key === selSpell ? ' sel' : '') + (avail ? '' : ' gated'));
      if (avail) {
        const img = document.createElement('img');
        img.src = spriteURL(d.icon, 28);
        c.appendChild(img);
        c.appendChild(el('span', 'spname', d.name));
        c.appendChild(el('span', 'spdesc', d.desc));
      } else {
        c.appendChild(el('div', 'gateq', '???'));
        c.appendChild(el('span', 'spname', '？？？'));
        const def = Unlocks.defByReward('spell', key);
        if (def) c.appendChild(el('span', 'spdesc', '解锁：' + def.desc));
      }
      c.addEventListener('click', () => {
        Sfx.click();
        if (!avail) { const def = Unlocks.defByReward('spell', key); banner(def ? ('解锁条件：' + def.desc) : '该法术尚未解锁', 1); return; }
        selSpell = key; refreshSpells();
      });
      row.appendChild(c);
    }
  }

  function refreshMenu() {
    $('menugold').innerHTML = `<img src="${spriteURL('coin', 16)}" style="vertical-align:-2px"> ${Save.gold}`;
    $('bestline').textContent = Save.bestKills > 0
      ? `最佳纪录：存活 ${fmtTime(Save.bestTime)} · 击杀 ${Save.bestKills}`
      : '尚无战绩，开始第一局吧！';
    refreshStages();
    refreshStarters();
    refreshSpells();
    refreshAdventureBtn();
    refreshDailyBtn();
    // 任务按钮角标：已完成 / 总数
    const qb = $('questbtn');
    if (qb) {
      let total = 0, done = 0;
      for (const q of Unlocks.QUEST_DEFS) { total++; if (Save.hasQuest(q.id)) done++; }
      setIconLabel('questbtn', `任务 ${done}/${total}`);
    }
  }

  function updateArtModeBadge() {
    const badge = $('artmodebadge');
    if (!badge) return;
    const { artMode, artState } = document.documentElement.dataset;
    const visible = artMode === 'illustrated' && artState !== 'ready';
    badge.classList.toggle('hidden', !visible);
    if (!visible) return;
    badge.dataset.state = artState || 'loading';
    badge.textContent = artState === 'failed'
      ? '画卷加载失败 · 已安全回退像素'
      : '画卷加载中…';
  }

  function updateArtModeButton() {
    const button = $('artmodebtn');
    if (!button) return;
    const forcedMode = new URLSearchParams(location.search).get('art');
    const forced = forcedMode === 'pixel' || forcedMode === 'illustrated';
    const mode = forced ? forcedMode : Save.artMode;
    button.textContent = `画风：${mode === 'pixel' ? '复古像素' : '绘本手绘'}${forced ? '（URL 强制）' : ''}`;
    button.setAttribute('aria-pressed', String(mode === 'illustrated'));
    button.disabled = forced;
  }

  function refreshArtAssets() {
    updateArtModeBadge();
    updateArtModeButton();
    const menu = $('menu');
    if (menu && !menu.classList.contains('hidden')) {
      refreshMenu();
    }
  }

  // ---------- P5.4 冒险模式 ----------
  function refreshAdventureBtn() {
    const btn = $('adventurebtn');
    if (!btn) return;
    // 至少通关1关才显示冒险入口
    const anyCleared = STAGE_ORDER.some(k => Save.stageCleared(k));
    if (!anyCleared) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    // 统计已解锁冒险数
    let unlocked = 0;
    for (const adv of ADVENTURE_DEFS) if (adventureUnlocked(adv)) unlocked++;
    setIconLabel('adventurebtn', '冒险模式' + (unlocked > 0 ? ' (' + unlocked + '/' + ADVENTURE_DEFS.length + ')' : ''));
  }

  function refreshAdventures() {
    const wrap = $('adventurerows');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const adv of ADVENTURE_DEFS) {
      const unlocked = adventureUnlocked(adv);
      const c = el('button', 'card adventurecard' + (unlocked ? '' : ' gated'));
      if (unlocked) {
        const img = document.createElement('img');
        img.src = spriteURL(adv.icon, 48);
        img.alt = '';
        c.appendChild(img);
        const body = el('div');
        body.appendChild(el('div', null, `<span class="cname">${adv.name}</span>`));
        body.appendChild(el('div', 'cdesc', adv.desc));
        // 关卡序列
        const stageNames = adv.stages.map(k => STAGE_DEFS[k] ? STAGE_DEFS[k].name : k).join(' → ');
        body.appendChild(el('div', 'cdesc', '路线：' + stageNames));
        // 奖励
        const r = adv.reward;
        body.appendChild(el('div', 'cdesc', '奖励：' + r.gold + ' 金' + (r.egg ? ' + ' + r.egg + ' 金蛋' : '')));
        c.appendChild(body);
        c.addEventListener('click', () => {
          Sfx.unlock();
          const stageName = STAGE_DEFS[adv.stages[0]] ? STAGE_DEFS[adv.stages[0]].name : adv.stages[0];
          playStartTransition(stageName, () => {
            $('adventureov').classList.add('hidden');
            $('menu').classList.add('hidden');
            $('hud').classList.remove('hidden');
            lastHud = '';
            startAdventure(adv.id);
          });
        });
      } else {
        c.appendChild(el('div', 'gateq', '???'));
        c.appendChild(el('span', 'scname', '？？？'));
        const firstStage = STAGE_DEFS[adv.stages[0]];
        c.appendChild(el('div', 'gatehint', '通关「' + firstStage.name + '」后解锁'));
      }
      wrap.appendChild(c);
    }
  }

  // ---------- P5.5 每日挑战 ----------
  function refreshDailyBtn() {
    const btn = $('dailybtn');
    if (!btn) return;
    // 通关任意关卡后才显示
    const anyCleared = STAGE_ORDER.some(k => Save.stageCleared(k));
    if (!anyCleared) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    const dateStr = todayDateStr();
    const done = Save.dailyDone(dateStr);
    const streak = Save.dailyStreak();
    setIconLabel('dailybtn', '每日挑战' + (done ? ' ✓' : '') + (streak > 0 ? ' · 连续' + streak + '天' : ''));
  }

  function refreshDaily() {
    const wrap = $('dailycontent');
    if (!wrap) return;
    wrap.innerHTML = '';
    const dateStr = todayDateStr();
    const combo = buildDailyChallenge(dateStr);
    const done = Save.dailyDone(dateStr);
    const streak = Save.dailyStreak();
    // 标题
    wrap.appendChild(el('p', 'hint small', '📅 ' + dateStr + ' · 全球同题挑战'));
    // 今日组合
    const sDef = SUMMON_DEFS[combo.starter];
    const stDef = STAGE_DEFS[combo.stage];
    const mutNames = combo.mutations.map(m => {
      const d = MUTATION_DEFS.find(x => x.id === m);
      return d ? d.icon + ' ' + d.name : m;
    }).join(' · ');
    const info = el('div', 'daily-info');
    info.appendChild(el('div', 'statrow', '<span>起始随从</span><b>' + (sDef ? sDef.name : combo.starter) + '</b>'));
    info.appendChild(el('div', 'statrow', '<span>关卡</span><b>' + (stDef ? stDef.name : combo.stage) + '</b>'));
    info.appendChild(el('div', 'statrow', '<span>诅咒等级</span><b>' + combo.curse + '</b>'));
    info.appendChild(el('div', 'statrow', '<span>变异因子</span><b>' + mutNames + '</b>'));
    info.appendChild(el('div', 'statrow', '<span>Hyper</span><b>' + (combo.hyper ? '⚡ 开' : '关') + '</b>'));
    wrap.appendChild(info);
    // 连续天数
    wrap.appendChild(el('p', 'hint small', '🔥 连续 ' + streak + ' 天' + (streak > 0 ? '（再连续 ' + (DAILY_STREAK_TARGET - (streak % DAILY_STREAK_TARGET)) + ' 天可得 ' + DAILY_REWARD_STREAK + ' 金）' : '')));
    // 奖励说明
    wrap.appendChild(el('p', 'hint small', '完成奖励：' + DAILY_REWARD_BASE + ' 金 · 连续' + DAILY_STREAK_TARGET + '天额外 ' + DAILY_REWARD_STREAK + ' 金'));
    // 开始按钮
    const btn = el('button', 'bigbtn', done ? '📅 今日已完成（再玩不重复发奖）' : '📅 开始每日挑战');
    if (!done) {
      btn.addEventListener('click', () => {
        Sfx.unlock();
        const stageName = STAGE_DEFS[combo.stage] ? STAGE_DEFS[combo.stage].name : combo.stage;
        playStartTransition(stageName, () => {
          $('dailyov').classList.add('hidden');
          $('menu').classList.add('hidden');
          $('hud').classList.remove('hidden');
          lastHud = '';
          startDailyChallenge();
        });
      });
    } else {
      btn.classList.add('dim');
      btn.addEventListener('click', () => {
        Sfx.unlock();
        const stageName = STAGE_DEFS[combo.stage] ? STAGE_DEFS[combo.stage].name : combo.stage;
        playStartTransition(stageName, () => {
          $('dailyov').classList.add('hidden');
          $('menu').classList.add('hidden');
          $('hud').classList.remove('hidden');
          lastHud = '';
          startDailyChallenge();
        });
      });
    }
    wrap.appendChild(btn);
  }

  function refreshShop() {
    $('shopgold').innerHTML = `<img src="${spriteURL('coin', 18)}" style="vertical-align:-3px"> ${Save.gold}`;
    const wrap = $('shoprows');
    wrap.innerHTML = '';
    for (const key in SHOP_DEFS) {
      const d = SHOP_DEFS[key];
      const lvl = Save.shopLvl(key);
      const row = el('div', 'shoprow');
      const img = document.createElement('img');
      img.src = spriteURL(d.icon, 30);
      row.appendChild(img);
      let pips = '';
      for (let i = 0; i < d.max; i++) pips += `<i class="${i < lvl ? 'on' : ''}"></i>`;
      const body = el('div', 'shopbody',
        `<div class="shopname">${d.name} <span class="pips">${pips}</span></div><div class="shopdesc">${d.desc}</div>`);
      row.appendChild(body);
      const btn = el('button', 'buybtn');
      if (lvl >= d.max) {
        btn.textContent = '已满';
        btn.disabled = true;
      } else {
        const cost = shopCost(key, lvl);
        btn.textContent = '◆ ' + cost;
        if (Save.gold < cost) btn.disabled = true;
        btn.addEventListener('click', () => {
          if (Save.buyShop(key)) { Sfx.coin(); refreshShop(); refreshMenu(); }
        });
      }
      row.appendChild(btn);
      wrap.appendChild(row);
    }
  }

  function refreshCodex() {
    const wrap = $('codexrows');
    wrap.innerHTML = '';
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
      if (d.union) continue;   // P2.5 Union 超随从在合体配方区展示
      const hasBase = Save.hasCodex(key);
      const hasB = Save.hasCodex(key + '_evoB');
      const row = el('div', 'codexrow');
      // P3.1 隐藏随从：未解锁时名称显示 ???
      const nameDisplay = (d.hidden && !hasBase && !hasB) ? '？？？？' : d.name;
      row.appendChild(el('div', 'codexcell',
        `<img src="${spriteURL(d.icon, 36)}"><div class="cxname">${nameDisplay}</div>`));
      row.appendChild(el('div', 'codexarrow', '➜'));
      // P2.4：图鉴分 A/B 两形态条目
      const evoA = el('div', 'codexcell' + (hasBase ? ' unlocked' : ' locked'));
      evoA.innerHTML = hasBase
        ? `<img src="${spriteURL(d.evoIcon, 36)}"><div class="cxname gold">${d.evoName}</div>`
        : `<div class="cxq">?</div><div class="cxname">？？？</div>`;
      row.appendChild(evoA);
      const evoB = el('div', 'codexcell' + (hasB ? ' unlocked' : ' locked'));
      evoB.innerHTML = hasB
        ? `<img src="${spriteURL(d.evoBIcon, 36)}"><div class="cxname evoB">${d.evoBName}</div>`
        : `<div class="cxq">?</div><div class="cxname">？？？</div>`;
      row.appendChild(evoB);
      // P3.1 隐藏随从：未解锁时显示神秘提示
      let tipText;
      if (d.hidden && !hasBase && !hasB) {
        tipText = '？？？？·隐藏随从·特殊条件触发';
      } else if (hasBase || hasB) {
        tipText = (hasBase ? d.evoDesc + ' ' : '') + (hasB ? d.evoBDesc : '');
      } else {
        tipText = `${d.name} 满级 + 持有【${(PASSIVE_DEFS[d.pair] || { name: '???' }).name}】时可进化`;
      }
      const tip = el('div', 'codextip', tipText);
      const box = el('div', 'codexbox archivable');
      box.appendChild(row);
      box.appendChild(tip);
      // P3.6 点击图鉴卡 → 打开随从档案馆
      box.addEventListener('click', () => { Sfx.click(); showArchive(key); });
      // 生涯熟练度
      const mk = Save.masteryKills(key);
      const mt = masteryTier(key);
      const next = MASTERY_TIERS[mt];
      const title = mt > 0 ? `<span class="mtitle t${mt}">${MASTERY_TITLES[mt]}</span> ` : '';
      const prog = next ? `${mk} / ${next}` : `${mk}（已满）`;
      box.appendChild(el('div', 'codextip mastery',
        `${title}生涯击杀 ${prog}${mt > 0 ? ` · 伤害 +${mt * 2}%${mt >= 2 ? '，开局战阶 Lv2' : '，开局自带经验'}` : ''}`));
      // P3.2/P3.3 晋升等级 + 觉醒进度
      if (hasBase || hasB) {
        const pLvl = (typeof promoLvl === 'function') ? promoLvl(key) : 1;
        const pet = Save.pet(key);
        const awN = (pet.awakens || []).filter(w => w).length;
        const pMax = BALANCE.p3.promo.maxLvl;
        const aMax = BALANCE.p3.awaken.maxCount;
        let promoTxt = `资质晋升 Lv${pLvl}/${pMax}`;
        if (pLvl < pMax) {
          const nextTh = PROMO_THRESHOLDS[pLvl - 1] || 0;
          promoTxt += ` · ${pet.promoXp || 0}/${nextTh}`;
        }
        box.appendChild(el('div', 'codextip promo', promoTxt));
        if (pLvl >= pMax) {
          let awTxt = `觉醒 ${awN}/${aMax}`;
          if (awN > 0) awTxt += '（' + (pet.awakens || []).filter(w => w).map(w => {
            const def = AWAKEN_WORD_DEFS.find(d => d.id === w);
            return def ? def.name : w;
          }).join('·') + '）';
          box.appendChild(el('div', 'codextip awaken', awTxt));
          // 觉醒按钮（晋升满 10 且觉醒未满 5）
          if (awN < aMax) {
            const awBtn = el('button', 'bigbtn awakenbtn', '✦ 觉醒（三选一）');
            awBtn.addEventListener('click', (e2) => { e2.stopPropagation(); Sfx.click(); showAwakenPick(key); });
            box.appendChild(awBtn);
          }
        }
      }
      wrap.appendChild(box);
    }
    // P2.5 Union 合体配方区（打问号展示，配方发现文化）
    if (typeof UNION_RECIPES !== 'undefined' && FEATURES.union) {
      const header = el('div', 'codexunionheader', '✦ Union 合体配方 ✦');
      wrap.appendChild(header);
      for (const r of UNION_RECIPES) {
        const dA = SUMMON_DEFS[r.a], dB = SUMMON_DEFS[r.b], dR = SUMMON_DEFS[r.result];
        const hasR = Save.hasCodex(r.result);
        const box = el('div', 'codexbox unionrecipe' + (hasR ? ' unlocked' : ' locked'));
        const row = el('div', 'codexrow');
        const cellA = el('div', 'codexcell');
        cellA.innerHTML = `<img src="${spriteURL(dA.evoIcon, 32)}"><div class="cxname">${dA.evoName}</div>`;
        row.appendChild(cellA);
        row.appendChild(el('div', 'codexarrow', '✚'));
        const cellB = el('div', 'codexcell');
        cellB.innerHTML = `<img src="${spriteURL(dB.evoIcon, 32)}"><div class="cxname">${dB.evoName}</div>`;
        row.appendChild(cellB);
        row.appendChild(el('div', 'codexarrow', '➜'));
        const cellR = el('div', 'codexcell' + (hasR ? ' unlocked' : ' locked'));
        cellR.innerHTML = hasR
          ? `<img src="${spriteURL(dR.icon, 36)}"><div class="cxname gold">${dR.name}</div>`
          : `<div class="cxq">?</div><div class="cxname">？？？</div>`;
        row.appendChild(cellR);
        box.appendChild(row);
        box.appendChild(el('div', 'codextip', hasR ? r.desc : '？？？·收集合体符合体后解锁'));
        // P3.6 已发现 Union 超随从可点击查看档案
        if (hasR) {
          box.classList.add('archivable');
          box.addEventListener('click', () => { Sfx.click(); showArchive(r.result); });
        }
        wrap.appendChild(box);
      }
    }
  }

  // P6.7：生涯统计页签
  function refreshStats() {
    const wrap = $('statsrows');
    if (!wrap) return;
    wrap.innerHTML = '';
    const totalKills = Save.counter('totalKills') || 0;
    const totalRuns = Save.counter('totalRuns') || 0;
    const totalGoblins = Save.totalGoblins || 0;
    // 金蛋总数
    let totalEggs = 0;
    if (typeof Save.eggCount === 'function') totalEggs = Save.eggCount();
    // 最高诅咒
    const maxCurse = Save.counter('curseUnlocked') || 0;
    // 全图鉴进度
    let codexTotal = 0, codexGot = 0;
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
      if (d.union) continue;
      codexTotal++;
      if (Save.hasCodex(key)) codexGot++;
    }
    const stats = [
      { label: '总局数', value: totalRuns, icon: '🎮' },
      { label: '总击杀', value: totalKills, icon: '☠' },
      { label: '总金币', value: Save.gold || 0, icon: '◆' },
      { label: '财宝哥布林', value: totalGoblins, icon: '◆' },
      { label: '金蛋累计', value: totalEggs, icon: '🥚' },
      { label: '最高诅咒', value: maxCurse + ' 级', icon: '💀' },
      { label: '图鉴进度', value: codexGot + ' / ' + codexTotal, icon: '📖' },
      { label: '成就', value: ACHIEVEMENT_DEFS.filter(a => Save.hasAch(a.id)).length + ' / ' + ACHIEVEMENT_DEFS.length, icon: '🏅' },
    ];
    for (const s of stats) {
      const row = el('div', 'stat-row');
      row.appendChild(el('span', 'stat-icon', s.icon));
      row.appendChild(el('span', 'stat-label', s.label));
      row.appendChild(el('span', 'stat-value', String(s.value)));
      wrap.appendChild(row);
    }
  }

  function refreshAch() {
    const wrap = $('achrows');
    wrap.innerHTML = '';
    const total = ACHIEVEMENT_DEFS.length;
    const got = ACHIEVEMENT_DEFS.filter(a => Save.hasAch(a.id)).length;
    $('achprog').textContent = `已解锁 ${got} / ${total}`;
    for (const a of ACHIEVEMENT_DEFS) {
      const has = Save.hasAch(a.id);
      const row = el('div', 'achrow' + (has ? ' unlocked' : ' locked'));
      row.appendChild(el('div', 'achicon', a.icon));
      row.appendChild(el('div', 'achbody',
        `<div class="achname">${a.name}${has ? ' ✓' : ''}</div><div class="achdesc">${a.desc}</div>`));
      row.appendChild(el('div', 'achreward', `◆ ${a.gold}`));
      wrap.appendChild(row);
    }
  }

  // ---------- 任务板 ----------
  let questTab = 'main';
  const QUEST_TAB_INFO = [
    { id: 'main',   name: '主线' },
    { id: 'spec',   name: '专精' },
    { id: 'mile',   name: '里程碑' },
    { id: 'hidden', name: '隐藏' },
  ];

  function refreshQuests() {
    const boards = Unlocks.questBoard();
    let total = 0, done = 0;
    for (const t of QUEST_TAB_INFO) for (const q of boards[t.id]) { total++; if (q.done) done++; }
    $('questprog').textContent = `已完成 ${done} / ${total}`;
    const tabs = $('questtabs');
    tabs.innerHTML = '';
    for (const t of QUEST_TAB_INFO) {
      const cnt = boards[t.id].length;
      const dcnt = boards[t.id].filter(q => q.done).length;
      const c = el('button', 'questtab' + (t.id === questTab ? ' sel' : ''),
        `${t.name}<span class="qbadge">${dcnt}/${cnt}</span>`);
      c.addEventListener('click', () => { Sfx.page(); questTab = t.id; refreshQuests(); });
      tabs.appendChild(c);
    }
    const wrap = $('questrows');
    wrap.innerHTML = '';
    for (const q of boards[questTab]) {
      const row = el('div', 'questrow' + (q.done ? ' done' : '') + (q.hidden && !q.done ? ' locked' : ''));
      const icon = el('div', 'qicon');
      const img = document.createElement('img');
      img.src = spriteURL(q.icon, 26);
      icon.appendChild(img);
      row.appendChild(icon);
      const body = el('div', 'qbody');
      body.appendChild(el('div', 'qname', q.name));
      body.appendChild(el('div', 'qdesc', q.desc));
      if (!q.done) {
        const bar = el('div', 'qbar');
        const fill = el('i', '', '');
        fill.style.width = Math.floor(q.pct || 0) + '%';
        bar.appendChild(fill);
        body.appendChild(bar);
      }
      row.appendChild(body);
      row.appendChild(el('div', 'qreward', q.done ? '<span class="qcheck">✓</span>' : '◆ ' + q.gold));
      wrap.appendChild(row);
    }
  }

  // ---------- 结算：本局解锁 + 进度推进 ----------
  function rewardTag(reward) {
    if (!reward) return '解锁';
    switch (reward.type) {
      case 'summon': return '新随从';
      case 'spell': return '新法术';
      case 'stage': return '新关卡';
      case 'endless': return '无尽模式';
      case 'gold': return '金币 +' + (reward.gold || 0);
      case 'passive': return '新被动';
      case 'cosmetic': return '收藏';
      default: return '解锁';
    }
  }

  function renderOverUnlocks() {
    const wrap = $('overunlocks');
    wrap.innerHTML = '';
    const r = G.unlockResult;
    if (!r) return;
    const allNew = [];
    for (const def of (r.newUnlocks || [])) {
      allNew.push({ name: def.name, desc: def.desc, icon: def.icon, tag: rewardTag(def.reward) });
    }
    for (const a of (G.achUnlocked || [])) {
      allNew.push({ name: a.name, desc: a.desc, emoji: a.icon, tag: '成就' });
    }
    if (allNew.length) {
      wrap.appendChild(el('div', 'unlocktitle', '本局解锁'));
      for (const u of allNew) {
        const card = el('div', 'unlockcard');
        if (u.icon) {
          const img = document.createElement('img');
          img.src = spriteURL(u.icon, 36);
          card.appendChild(img);
        } else if (u.emoji) {
          card.appendChild(el('div', 'qicon', u.emoji));
        }
        const body = el('div', 'ubody');
        body.appendChild(el('div', null, `<span class="uname">${u.name}</span><span class="utag">${u.tag}</span>`));
        body.appendChild(el('div', 'udesc', u.desc));
        card.appendChild(body);
        wrap.appendChild(card);
      }
      // 新解锁音效钩子占位
      try { Sfx.chest(); } catch (e) {}
    }
    // 本局完成任务
    const nq = r.newQuests || [];
    if (nq.length) {
      const gold = nq.reduce((s, q) => s + (q.gold || 0), 0);
      wrap.appendChild(el('div', 'progtitle', `本局完成任务 ${nq.length} 个 · 获得 ◆${gold}`));
    }
    // 进度条推进（最快的 3 条）
    const prog = r.topProgress || [];
    if (prog.length) {
      if (!allNew.length) wrap.appendChild(el('div', 'progtitle', '进度推进'));
      for (const p of prog) {
        const row = el('div', 'progrow');
        row.appendChild(el('div', 'prhead', `<span>${p.name}</span><span>${Math.floor(p.cur)}/${p.max}</span>`));
        const bar = el('div', 'prbar');
        const fill = el('i', '', '');
        fill.style.width = Math.floor(p.pct) + '%';
        bar.appendChild(fill);
        row.appendChild(bar);
        wrap.appendChild(row);
      }
    } else if (!allNew.length && !nq.length) {
      wrap.appendChild(el('div', 'nothingrow', '继续战斗，解锁更多内容！'));
    }
  }

  // ---------- 神秘商人 ----------
  function showMerchant() {
    const m = G.merchant;
    if (!m) { $('merchantov').classList.add('hidden'); return; }
    $('mertgold').innerHTML = `<img src="${spriteURL('coin', 18)}" style="vertical-align:-3px"> ${G.goldRun}`;
    // 商品
    const gwrap = $('mertgoods');
    gwrap.innerHTML = '';
    for (let i = 0; i < m.goods.length; i++) {
      const g = m.goods[i];
      const card = el('button', 'card mertcard' + (g.sold ? ' sold' : ''));
      const img = document.createElement('img');
      img.src = spriteURL(g.icon, 44);
      card.appendChild(img);
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname">${g.name}</span><span class="ctag mprice">◆ ${g.price}</span>`));
      body.appendChild(el('div', 'cdesc', g.desc));
      card.appendChild(body);
      if (!g.sold) {
        card.addEventListener('click', () => { Sfx.click(); buyMerchantGood(i); });
        if (G.goldRun < g.price) card.classList.add('cannotafford');
      } else {
        card.disabled = true;
      }
      gwrap.appendChild(card);
    }
    // 恶魔契约槽位
    const pwrap = $('mertpacts');
    pwrap.innerHTML = '';
    if (m.pactId) {
      const def = PACT_DEFS.find(p => p.id === m.pactId);
      if (def) {
        const card = el('button', 'card pactcard');
        const img = document.createElement('img');
        img.src = spriteURL(def.icon, 44);
        card.appendChild(img);
        const body = el('div');
        body.appendChild(el('div', null, `<span class="cname pactname">${def.name}</span><span class="ctag pacttag">恶魔契约</span>`));
        body.appendChild(el('div', 'cdesc', def.desc));
        body.appendChild(el('div', 'pactdetail', `<span class="pactboon">▲ ${def.boon}</span><br><span class="pactcost">▼ ${def.cost}</span>`));
        card.appendChild(body);
        card.addEventListener('click', () => { Sfx.click(); applyPact(def.id); });
        pwrap.appendChild(card);
      }
    } else {
      const remaining = PACT_DEFS.filter(p => !hasPact(p.id));
      pwrap.appendChild(el('div', 'pactdone', remaining.length ? '本次契约已签订，等待下一位商人' : '所有契约已签订（本局）'));
    }
    $('merchantov').classList.remove('hidden');
  }

  function backToMenu() {
    stopStartTransition(startTransitionSession);
    // 取消仍在等待结算面板的墙钟演出；其回调会因对象不再相等而安全退出。
    G._endTransition = null;
    G._bossEntrance = null;
    G.state = 'menu';
    if (typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.setStage === 'function') {
      IllustratedArt.setStage(null);
    }
    banishMode = false;
    G.unlockResult = null;
    // P5.4/P5.5：清理冒险/每日挑战状态
    G.adventure = null;
    G.adventureStageIdx = 0;
    G.adventureStarters = [];
    G.dailyChallenge = false;
    G.dailyChallengeData = null;
    G._adventurePendingNext = false;
    G._dailyResult = null;
    if (typeof Music.startMenuIdle === 'function') Music.startMenuIdle();
    else Music.stop();
    $('gameover').classList.add('hidden');
    $('pausemenu').classList.add('hidden');
    $('levelup').classList.add('hidden');
    $('skillpick').classList.add('hidden');
    $('chestov').classList.add('hidden');
    $('merchantov').classList.add('hidden');
    const dov = $('deathov');
    if (dov) dov.classList.add('hidden');
    const advov = $('adventureov');
    if (advov) advov.classList.add('hidden');
    const dlyov = $('dailyov');
    if (dlyov) dlyov.classList.add('hidden');
    $('hud').classList.add('hidden');
    $('menu').classList.remove('hidden');
    refreshMenu();
    updateArtModeBadge();
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    Save.flush();
    if (typeof Music.pause === 'function') Music.pause();
    else Music.stop();
    $('pausestats').innerHTML = statsHTML();
    $('pausemenu').classList.remove('hidden');
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    if (typeof Music.resume === 'function') Music.resume();
    else Music.start();
    $('pausemenu').classList.add('hidden');
  }
  function togglePause() {
    if (G.state === 'playing') pauseGame();
    else if (G.state === 'paused') resumeGame();
  }

  function init() {
    // 开始菜单：初始随从（已解锁可选，未解锁灰显）
    installUIAudioFeedback();
    loadUIIcons();
    refreshMenu();
    updateArtModeBadge();
    updateArtModeButton();
    ensureMutationBar();
    ensureBondsPanel();

    // P4-5：浏览器允许播放音频后的首次交互，启动低强度菜单变奏。
    const unlockMenuMusic = () => {
      document.removeEventListener('pointerdown', unlockMenuMusic, true);
      document.removeEventListener('keydown', unlockMenuMusic, true);
      if (typeof Music.unlockMenu === 'function') Music.unlockMenu();
    };
    document.addEventListener('pointerdown', unlockMenuMusic, { once: true, capture: true });
    document.addEventListener('keydown', unlockMenuMusic, { once: true, capture: true });

    $('endlessbtn').addEventListener('click', () => {
      Sfx.click();
      endlessOn = !endlessOn;
      refreshEndlessBtn();
    });

    const artModeButton = $('artmodebtn');
    if (artModeButton) artModeButton.addEventListener('click', () => {
      Sfx.click();
      Save.setArtMode(Save.artMode === 'illustrated' ? 'pixel' : 'illustrated');
      Save.flush();
      window.location.reload();
    });

    // P4.2 Hyper 档开关
    const hb = $('hyperbtn');
    if (hb) hb.addEventListener('click', () => {
      Sfx.click();
      hyperOn = !hyperOn;
      refreshHyperBtn();
    });

    $('shopbtn').addEventListener('click', () => { Sfx.click(); refreshShop(); $('shopov').classList.remove('hidden'); });
    $('shopclose').addEventListener('click', () => { Sfx.back(); $('shopov').classList.add('hidden'); refreshMenu(); });
    $('codexbtn').addEventListener('click', () => { Sfx.click(); refreshCodex(); $('codexov').classList.remove('hidden'); });
    $('codexclose').addEventListener('click', () => { Sfx.back(); $('codexov').classList.add('hidden'); });
    // P3.3 觉醒浮层关闭按钮
    const awCloseBtn = $('awakenclose');
    if (awCloseBtn) awCloseBtn.addEventListener('click', () => { Sfx.back(); hideAwakenPick(); });
    $('achbtn').addEventListener('click', () => { Sfx.click(); refreshAch(); $('achov').classList.remove('hidden'); });
    $('achclose').addEventListener('click', () => { Sfx.back(); $('achov').classList.add('hidden'); });
    $('questbtn').addEventListener('click', () => { Sfx.click(); refreshQuests(); $('questov').classList.remove('hidden'); });
    $('questclose').addEventListener('click', () => { Sfx.back(); $('questov').classList.add('hidden'); refreshMenu(); });

    // P5.4 冒险模式
    const advBtn = $('adventurebtn');
    if (advBtn) advBtn.addEventListener('click', () => { Sfx.click(); refreshAdventures(); $('adventureov').classList.remove('hidden'); });
    const advClose = $('adventureclose');
    if (advClose) advClose.addEventListener('click', () => { Sfx.back(); $('adventureov').classList.add('hidden'); });

    // P5.5 每日挑战
    const dlyBtn = $('dailybtn');
    if (dlyBtn) dlyBtn.addEventListener('click', () => { Sfx.click(); refreshDaily(); $('dailyov').classList.remove('hidden'); });
    const dlyClose = $('dailyclose');
    if (dlyClose) dlyClose.addEventListener('click', () => { Sfx.back(); $('dailyov').classList.add('hidden'); });

    // P6.7 统计页签
    const statsBtn = $('statsbtn');
    if (statsBtn) statsBtn.addEventListener('click', () => { Sfx.click(); refreshStats(); $('statsov').classList.remove('hidden'); });
    const statsClose = $('statsclose');
    if (statsClose) statsClose.addEventListener('click', () => { Sfx.back(); $('statsov').classList.add('hidden'); });

    $('chestok').addEventListener('click', () => {
      Sfx.click();
      $('chestov').classList.add('hidden');
      if (G.state === 'chest') G.state = 'playing';
    });

    $('mertclose').addEventListener('click', () => { Sfx.back(); closeMerchant(); });

    $('ultbtn').addEventListener('click', () => castUlt());
    $('spellbtn').addEventListener('click', () => castSpell());
    $('pausebtn').addEventListener('click', () => { Sfx.click(); pauseGame(); });
    // P2.7：随从 AI 三档指令按钮
    const sb = $('stancebtn');
    if (sb) sb.addEventListener('click', () => { Sfx.click(); cycleStance(); });
    // P2.6：献祭面板关闭按钮
    const sacclose = $('sacclose');
    if (sacclose) sacclose.addEventListener('click', () => { Sfx.back(); closeSacrificePanel(); });
    // P2.8：独宠面板取消按钮
    const soloclose = $('soloclose');
    if (soloclose) soloclose.addEventListener('click', () => { Sfx.back(); closeSoloPick(); });
    // P3.4 魂印选择浮层关闭
    const smClose = $('soulmarkclose');
    if (smClose) smClose.addEventListener('click', () => { Sfx.back(); hideSoulMarkPick(); });
    // P3.6 档案馆关闭
    const arcClose = $('archiveclose');
    if (arcClose) arcClose.addEventListener('click', () => { Sfx.back(); hideArchive(); });
    $('resumebtn').addEventListener('click', () => { Sfx.click(); resumeGame(); });
    $('quitbtn').addEventListener('click', () => { Sfx.back(); backToMenu(); });
    $('restartbtn').addEventListener('click', () => { Sfx.back(); backToMenu(); });

    const mb = $('mutebtn');
    setMuteButton(Sfx.muted);
    mb.addEventListener('click', () => { setMuteButton(Sfx.toggleMute()); });

    // 切到后台自动暂停
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseGame();
    });
  }

  // ---------- P2.9 奥义卡选择 ----------
  function showArcanaPick(optIds) {
    const wrap = $('arcanacards');
    wrap.innerHTML = '';
    $('arcanatitle').textContent = '奥 义 卡';
    $('arcanasub').textContent = '选择一张奥义卡，改写本局规则！（单局最多 ' + ARCANUM_MAX_PER_RUN + ' 张）';
    $('arcanaov').classList.remove('hidden');

    const P6R = BALANCE.p6 ? BALANCE.p6.reel : null;
    if (!P6R) {
      _showArcanaFinal(optIds, wrap);
      return;
    }
    // P6.2：奥义卡箱 reel-spin（快速滚动 → 减速 → 停在可选结果）
    const allIds = Object.keys(ARCANUM_DEFS);
    const startMs = P6R.spinStart * 1000;
    const endMs = P6R.spinEnd * 1000;
    const totalMs = P6R.duration * 1000 * 0.6;  // 奥义卡滚动稍短
    const startTime = performance.now();
    let lastSwitch = 0;
    let interval = startMs;

    // 初始占位卡
    for (let i = 0; i < optIds.length; i++) {
      const c = el('div', 'card reel-spin-card');
      c.appendChild(el('div', null, `<span class="cname">???</span><span class="ctag">?</span>`));
      c.appendChild(el('div', 'cdesc', '滚动中...'));
      wrap.appendChild(c);
    }

    function tick() {
      if (!wrap.isConnected) return;
      const elapsed = performance.now() - startTime;
      if (elapsed >= totalMs) {
        _showArcanaFinal(optIds, wrap);
        Sfx.chest();
        return;
      }
      const k = elapsed / totalMs;
      interval = startMs + (endMs - startMs) * k;
      if (elapsed - lastSwitch >= interval) {
        lastSwitch = elapsed;
        const cards = wrap.children;
        for (let i = 0; i < cards.length; i++) {
          const fakeId = allIds[Math.floor(Math.random() * allIds.length)];
          const fakeDef = ARCANUM_DEFS[fakeId];
          const c = cards[i];
          c.innerHTML = '';
          const img = document.createElement('img');
          img.src = spriteURL(fakeDef.icon, 48);
          img.alt = '';
          c.appendChild(img);
          const body = el('div');
          body.appendChild(el('div', null, `<span class="cname">${fakeDef.name}</span><span class="ctag">奥义</span>`));
          body.appendChild(el('div', 'cdesc', fakeDef.desc));
          c.appendChild(body);
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function _showArcanaFinal(optIds, wrap) {
    wrap.innerHTML = '';
    for (const id of optIds) {
      const def = ARCANUM_DEFS[id];
      const c = el('button', 'card arcanacard');
      const img = document.createElement('img');
      img.src = spriteURL(def.icon, 48);
      img.alt = '';
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname">${def.name}</span><span class="ctag">奥义</span>`));
      body.appendChild(el('div', 'cdesc', def.desc));
      c.appendChild(img);
      c.appendChild(body);
      c.addEventListener('click', () => { Sfx.click(); applyArcana(id); });
      wrap.appendChild(c);
    }
  }
  function hideArcanaPick() {
    $('arcanaov').classList.add('hidden');
  }

  // ---------- P3.3 觉醒三选一浮层（最小版，独立函数供档案馆复用） ----------
  let _awakenKey = null;       // 当前觉醒的随从 key
  let _awakenRerolled = false; // 本轮是否已重选过

  function showAwakenPick(key) {
    _awakenKey = key;
    _awakenRerolled = false;
    renderAwakenCards();
    setRitualClass('awakenov', 'ritual-awaken');
    $('awakenov').classList.remove('hidden');
  }
  function hideAwakenPick() {
    _awakenKey = null;
    $('awakenov').classList.add('hidden');
    // 刷新图鉴以反映觉醒变化；若档案馆正打开则刷新档案
    if (_archiveKey) { renderArchive(); } else { refreshCodex(); }
  }
  function renderAwakenCards() {
    const key = _awakenKey;
    if (!key) return;
    const d = SUMMON_DEFS[key];
    const pet = Save.pet(key);
    const awN = (pet.awakens || []).filter(w => w).length;
    const aMax = BALANCE.p3.awaken.maxCount;
    if (awN >= aMax) { hideAwakenPick(); return; }
    // 从池中随机 3 条不重复已选
    const chosen = new Set((pet.awakens || []).filter(w => w));
    const pool = AWAKEN_WORD_DEFS.filter(def => !chosen.has(def.id));
    // 洗牌取前 3
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picks = pool.slice(0, 3);
    const wrap = $('awakencards');
    wrap.innerHTML = '';
    $('awakentitle').textContent = d.name + ' · 觉醒 ' + (awN + 1) + '/' + aMax;
    $('awakensub').textContent = '选择一条觉醒词条（小机制，非大数值）。词条永久绑定该随从。';
    for (const def of picks) {
      const c = el('button', 'card awakencard');
      const img = document.createElement('img');
      img.src = spriteURL(d.evolved ? d.evoIcon : d.icon, 48);
      img.alt = '';
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname">${def.name}</span><span class="ctag">觉醒</span>`));
      body.appendChild(el('div', 'cdesc', def.desc));
      c.appendChild(img);
      c.appendChild(body);
      c.addEventListener('click', () => {
        if (typeof Sfx.awaken === 'function') Sfx.awaken();
        else Sfx.evolve();
        Save.setAwaken(key, awN, def.id);
        banner(d.name + ' 觉醒【' + def.name + '】', 1);
        hideAwakenPick();
      });
      wrap.appendChild(c);
    }
    // 重选按钮：花 200 金重新随机 3 条
    const bar = el('div', 'lvactions');
    const rr = el('button', 'lvact' + (_awakenRerolled ? ' disabled' : ''), `🔄 重选（${BALANCE.p3.awaken.rerollCost}金）`);
    rr.addEventListener('click', () => {
      if (_awakenRerolled) return;
      if (!Save.spend(BALANCE.p3.awaken.rerollCost)) { Sfx.hurt(); banner('金币不足', 1); return; }
      _awakenRerolled = true;
      Sfx.click();
      renderAwakenCards();
    });
    bar.appendChild(rr);
    wrap.appendChild(bar);
  }
  function updateArcanaBar() {
    const bar = $('arcanabar');
    if (!bar) return;
    bar.innerHTML = '';
    if (!FEATURES.arcana || !G.arcana || !G.arcana.length) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    for (const id of G.arcana) {
      const def = ARCANUM_DEFS[id];
      if (!def) continue;
      const ic = el('div', 'arcanahud');
      ic.title = def.name + '：' + def.desc;
      const img = document.createElement('img');
      img.src = spriteURL(def.icon, 22);
      img.alt = '';
      ic.appendChild(img);
      bar.appendChild(ic);
    }
  }

  // ---------- P3.4 魂印镶嵌选择浮层 ----------
  let _soulMarkKey = null;
  let _soulMarkSlot = 0;

  function showSoulMarkPick(key, slot) {
    _soulMarkKey = key;
    _soulMarkSlot = slot;
    const d = SUMMON_DEFS[key];
    $('soulmarktitle').textContent = d.name + ' · 魂印槽 ' + (slot + 1);
    $('soulmarksub').textContent = '选择一枚魂印镶嵌（替换时旧魂印退回背包）。晋升 Lv3 解锁槽1，Lv6 解锁槽2。';
    const wrap = $('soulmarkcards');
    wrap.innerHTML = '';
    const inv = Save.soulInv();
    const pet = Save.pet(key);
    const current = (pet.soulMarks || [])[slot];
    // 卸下按钮
    if (current) {
      const def = SOUL_MARK_DEFS.find(s => s.id === current);
      const offBtn = el('button', 'card soulmarkcard equipped');
      const img = document.createElement('img');
      img.src = spriteURL(def.icon, 44);
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname">${def.name}</span><span class="ctag soulmarktag">已装备</span>`));
      body.appendChild(el('div', 'cdesc', def.desc));
      offBtn.appendChild(img);
      offBtn.appendChild(body);
      offBtn.addEventListener('click', () => {
        Sfx.click();
        Save.removeSoulMark(key, slot);
        banner('卸下魂印【' + def.name + '】', 1);
        hideSoulMarkPick();
      });
      wrap.appendChild(offBtn);
    }
    // 背包中的魂印
    let hasAny = false;
    for (const smDef of SOUL_MARK_DEFS) {
      const cnt = inv[smDef.id] || 0;
      if (cnt <= 0) continue;
      hasAny = true;
      const c = el('button', 'card soulmarkcard');
      const img = document.createElement('img');
      img.src = spriteURL(smDef.icon, 44);
      img.alt = '';
      const body = el('div');
      body.appendChild(el('div', null, `<span class="cname">${smDef.name}</span><span class="ctag soulmarktag">×${cnt}</span>`));
      body.appendChild(el('div', 'cdesc', smDef.desc));
      c.appendChild(img);
      c.appendChild(body);
      c.addEventListener('click', () => {
        Sfx.click();
        Save.consumeSoul(smDef.id);
        Save.setSoulMark(key, slot, smDef.id);
        banner('镶嵌魂印【' + smDef.name + '】', 1);
        hideSoulMarkPick();
      });
      wrap.appendChild(c);
    }
    if (!hasAny && !current) {
      wrap.appendChild(el('div', 'codextip', '背包中暂无魂印。击败 Boss 或精英可获得魂印。'));
    }
    $('soulmarkov').classList.remove('hidden');
  }
  function hideSoulMarkPick() {
    _soulMarkKey = null;
    $('soulmarkov').classList.add('hidden');
    // 若档案馆正打开则刷新档案以反映魂印变化
    if (_archiveKey) { renderArchive(); } else { refreshCodex(); }
  }

  // ---------- P3.6 随从档案馆（全屏档案页） ----------
  let _archiveKey = null;

  function showArchive(key) {
    _archiveKey = key;
    renderArchive();
    $('archiveov').classList.remove('hidden');
  }
  function hideArchive() {
    _archiveKey = null;
    $('archiveov').classList.add('hidden');
    refreshCodex();
  }

  // 五维资质雷达图（canvas 绘制）
  function drawRadarChart(canvas, apt) {
    const cx = canvas.width / 2, cy = canvas.height / 2, R = Math.min(cx, cy) - 20;
    const ctx2 = canvas.getContext('2d');
    ctx2.clearRect(0, 0, canvas.width, canvas.height);
    const dims = [
      { key: 'atk', label: '攻', val: apt.atk || 60 },
      { key: 'spd', label: '速', val: apt.spd || 60 },
      { key: 'vit', label: '体', val: apt.vit || 60 },
      { key: 'domain', label: '域', val: apt.domain || 60 },
      { key: 'luck', label: '运', val: apt.luck || 60 },
    ];
    const n = dims.length;
    // 背景五边形网格
    for (let ring = 1; ring <= 4; ring++) {
      const rr = R * ring / 4;
      ctx2.strokeStyle = ring === 4 ? 'rgba(140,130,180,0.35)' : 'rgba(80,72,120,0.2)';
      ctx2.lineWidth = 1;
      ctx2.beginPath();
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / n;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      }
      ctx2.closePath();
      ctx2.stroke();
    }
    // 轴线
    ctx2.strokeStyle = 'rgba(80,72,120,0.2)';
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n;
      ctx2.beginPath();
      ctx2.moveTo(cx, cy);
      ctx2.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx2.stroke();
    }
    // 填充多边形
    ctx2.fillStyle = 'rgba(110,168,255,0.22)';
    ctx2.strokeStyle = '#6ea8ff';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n;
      const v = dims[i].val / 100;
      const x = cx + Math.cos(a) * R * v, y = cy + Math.sin(a) * R * v;
      if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
    }
    ctx2.closePath();
    ctx2.fill();
    ctx2.stroke();
    // 顶点 + 数值 + 标签
    ctx2.font = '10px sans-serif';
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n;
      const v = dims[i].val / 100;
      const x = cx + Math.cos(a) * R * v, y = cy + Math.sin(a) * R * v;
      ctx2.fillStyle = '#6ea8ff';
      ctx2.beginPath(); ctx2.arc(x, y, 3, 0, Math.PI * 2); ctx2.fill();
      // 标签
      const lx = cx + Math.cos(a) * (R + 12), ly = cy + Math.sin(a) * (R + 12);
      ctx2.fillStyle = '#cfc6ee';
      ctx2.fillText(dims[i].label, lx, ly);
      ctx2.fillStyle = '#8d83b8';
      ctx2.fillText(String(dims[i].val), lx, ly + 11);
    }
  }

  function roleBadgeHTML(role) {
    const def = ROLE_DEFS[role];
    if (!def) return '';
    return `<span class="rolebadge">${def.name}</span>`;
  }

  function renderArchive() {
    const key = _archiveKey;
    if (!key) return;
    const d = SUMMON_DEFS[key];
    const wrap = $('archivecontent');
    wrap.innerHTML = '';
    const isUnion = !!d.union;
    const hasBase = Save.hasCodex(key);
    const hasB = Save.hasCodex(key + '_evoB');
    const isHidden = d.hidden && !hasBase && !hasB;

    // —— 隐藏随从未驯服：??? 剪影 + 神秘提示 ——
    if (isHidden) {
      wrap.appendChild(el('div', 'archheader',
        `<div class="archsilhouette">？？？</div><h2 class="archname">未知随从</h2>`));
      wrap.appendChild(el('div', 'codextip archtip', '传闻某些战场上游荡着神秘的灵体……驯服后可见完整档案。'));
      return;
    }

    // —— 标题区：立绘 + 名称 + 双维标签 ——
    const header = el('div', 'archheader');
    const portrait = el('div', 'archportrait');
    const portraitImg = document.createElement('img');
    portraitImg.src = spriteURL(d.icon, 64);
    portraitImg.alt = '';
    portrait.appendChild(portraitImg);
    // P3.5 bond≥4 可抚摸：点击立绘出爱心粒子 + 音效
    const pet = Save.pet(key);
    const bond = pet.bond || 0;
    if (bond >= 4) {
      portrait.classList.add('pettable');
      portrait.title = '点击抚摸 ❤';
      // P5.6 彩蛋4：连续点击5次触发隐藏台词
      let petClickCnt = 0;
      let petClickTimer = null;
      portrait.addEventListener('click', () => {
        Sfx.heal();
        // 爱心粒子
        for (let i = 0; i < 5; i++) {
          const heart = el('span', 'heart-particle', '❤');
          heart.style.left = (20 + Math.random() * 40) + 'px';
          heart.style.top = (10 + Math.random() * 20) + 'px';
          heart.style.animationDelay = (i * 0.1) + 's';
          portrait.appendChild(heart);
          setTimeout(() => heart.remove(), 1500);
        }
        // 连续点击5次 → 隐藏台词 banner
        petClickCnt++;
        clearTimeout(petClickTimer);
        petClickTimer = setTimeout(() => { petClickCnt = 0; }, 2000);
        if (petClickCnt >= 5) {
          petClickCnt = 0;
          const quote = (typeof BOND_QUOTES !== 'undefined' && BOND_QUOTES[key]) ? BOND_QUOTES[key] : ('「' + d.name + '：……谢谢你」');
          banner('💫 ' + quote, 2);
          Sfx.evolve();
        }
      });
    }
    header.appendChild(portrait);
    const titleBox = el('div', 'archtitlebox');
    titleBox.appendChild(el('h2', 'archname', d.name));
    const tagRow = el('div', 'archtags');
    if (CLAN_DEFS[d.clan]) tagRow.appendChild(el('span', 'scclan', clanBadgeHTML(d.clan)));
    if (ROLE_DEFS[d.role]) tagRow.appendChild(el('span', 'scclan', roleBadgeHTML(d.role)));
    titleBox.appendChild(tagRow);
    header.appendChild(titleBox);
    wrap.appendChild(header);

    // P5.1 金蛋累计：在档案馆顶部显示召唤师累计金蛋数与各轴分布
    if (!isUnion) {
      const eggCount = Save.eggCount();
      if (eggCount > 0) {
        const eggBox = el('div', 'archsection archegg-section');
        eggBox.appendChild(el('div', 'archsection-title', '🥚 金蛋 (' + eggCount + ')'));
        const eggRow = el('div', 'archegg-row');
        const axes = (typeof EGG_AXES !== 'undefined') ? EGG_AXES : [];
        for (const ax of axes) {
          const cnt = Save.eggStat(ax.key);
          const chip = el('span', 'archegg-chip' + (cnt > 0 ? ' has' : ''));
          chip.textContent = ax.name + ' ' + cnt;
          chip.title = ax.desc + '（累计 ' + cnt + ' 颗）';
          eggRow.appendChild(chip);
        }
        eggBox.appendChild(eggRow);
        wrap.appendChild(eggBox);
      }
    }

    // —— a. 五维资质雷达图 ——
    if (!isUnion && APTITUDE_DEFS[key]) {
      const radarBox = el('div', 'archsection');
      radarBox.appendChild(el('div', 'archsection-title', '📊 五维资质'));
      const canvas = document.createElement('canvas');
      canvas.width = 160; canvas.height = 160;
      canvas.className = 'radar-canvas';
      radarBox.appendChild(canvas);
      wrap.appendChild(radarBox);
      // 延迟绘制（等 DOM 挂载后）
      setTimeout(() => drawRadarChart(canvas, APTITUDE_DEFS[key]), 0);
    }

    // —— b. 双维标签徽章（已在标题区显示，此处补定位描述）——
    if (ROLE_DEFS[d.role]) {
      wrap.appendChild(el('div', 'codextip', '定位：' + ROLE_DEFS[d.role].name + ' · ' + ROLE_DEFS[d.role].desc));
    }

    // —— c. 形态收集 ——
    if (!isUnion) {
      const formBox = el('div', 'archsection');
      formBox.appendChild(el('div', 'archsection-title', '🔄 形态收集'));
      const formRow = el('div', 'codexrow');
      // 基础形态
      const baseCell = el('div', 'codexcell unlocked');
      baseCell.innerHTML = `<img src="${spriteURL(d.icon, 36)}"><div class="cxname">${d.name}</div>`;
      formRow.appendChild(baseCell);
      // 进化 A
      const evoACell = el('div', 'codexcell' + (hasBase ? ' unlocked' : ' locked'));
      evoACell.innerHTML = hasBase
        ? `<img src="${spriteURL(d.evoIcon, 36)}"><div class="cxname gold">${d.evoName}</div>`
        : `<div class="cxq">?</div><div class="cxname">？？？</div>`;
      formRow.appendChild(evoACell);
      // 进化 B
      const evoBCell = el('div', 'codexcell' + (hasB ? ' unlocked' : ' locked'));
      evoBCell.innerHTML = hasB
        ? `<img src="${spriteURL(d.evoBIcon, 36)}"><div class="cxname evoB">${d.evoBName}</div>`
        : `<div class="cxq">?</div><div class="cxname">？？？</div>`;
      formRow.appendChild(evoBCell);
      formBox.appendChild(formRow);
      formBox.appendChild(el('div', 'codextip',
        (hasBase ? d.evoDesc : '未收集') + (hasB ? ' ｜ B形态：' + d.evoBDesc : '')));
      wrap.appendChild(formBox);
    } else {
      // Union 超随从：形态 1 格 + 配方展示
      const formBox = el('div', 'archsection');
      formBox.appendChild(el('div', 'archsection-title', '🔄 合体形态'));
      const formRow = el('div', 'codexrow');
      const cell = el('div', 'codexcell unlocked');
      cell.innerHTML = `<img src="${spriteURL(d.icon, 40)}"><div class="cxname gold">${d.name}</div>`;
      formRow.appendChild(cell);
      formBox.appendChild(formRow);
      // 配方展示
      const recipe = UNION_RECIPES.find(r => r.result === key);
      if (recipe) {
        const dA = SUMMON_DEFS[recipe.a], dB = SUMMON_DEFS[recipe.b];
        formBox.appendChild(el('div', 'codextip',
          `配方：${dA.evoName} ✚ ${dB.evoName} → ${d.name}`));
      }
      wrap.appendChild(formBox);
    }

    // —— d. 天赋树 3 分支预览 ——
    if (!isUnion && TALENT_TREES[key]) {
      const tree = TALENT_TREES[key];
      const treeBox = el('div', 'archsection');
      treeBox.appendChild(el('div', 'archsection-title', '🌳 天赋树'));
      for (const br of tree.branches) {
        const brRow = el('div', 'archbranch');
        brRow.style.borderLeftColor = br.color;
        brRow.appendChild(el('span', 'archbranch-name', br.name));
        brRow.appendChild(el('span', 'archbranch-tag', br.tagline));
        // 层数指示（3 层）
        let dots = '';
        for (let t = 0; t < 3; t++) dots += '●';
        brRow.appendChild(el('span', 'archbranch-dots', dots));
        treeBox.appendChild(brRow);
      }
      wrap.appendChild(treeBox);
    }

    // —— e. 晋升进度 + 觉醒 5 槽 ——
    if (!isUnion) {
      const promoBox = el('div', 'archsection');
      promoBox.appendChild(el('div', 'archsection-title', '⭐ 晋升与觉醒'));
      const pLvl = (typeof promoLvl === 'function') ? promoLvl(key) : 1;
      const pMax = BALANCE.p3.promo.maxLvl;
      const pet2 = Save.pet(key);
      // 晋升进度条
      const promoRow = el('div', 'archpromo');
      promoRow.appendChild(el('span', 'archpromo-lvl', `Lv${pLvl}/${pMax}`));
      const barWrap = el('div', 'qbar archpromo-bar');
      const barFill = el('i', '', '');
      if (pLvl < pMax) {
        const nextTh = PROMO_THRESHOLDS[pLvl - 1] || 0;
        const prevTh = pLvl > 1 ? PROMO_THRESHOLDS[pLvl - 2] : 0;
        const pct = Math.floor((pet2.promoXp - prevTh) / (nextTh - prevTh) * 100);
        barFill.style.width = Math.max(0, Math.min(100, pct)) + '%';
        promoRow.appendChild(el('span', 'archpromo-txt', `${pet2.promoXp || 0}/${nextTh}`));
      } else {
        barFill.style.width = '100%';
        promoRow.appendChild(el('span', 'archpromo-txt', '满级'));
      }
      barWrap.appendChild(barFill);
      promoRow.appendChild(barWrap);
      promoBox.appendChild(promoRow);
      // 觉醒 5 槽
      const awN = (pet2.awakens || []).filter(w => w).length;
      const aMax = BALANCE.p3.awaken.maxCount;
      const awRow = el('div', 'archawaken-row');
      for (let i = 0; i < aMax; i++) {
        const w = (pet2.awakens || [])[i];
        const slot = el('div', 'archawaken-slot' + (w ? ' filled' : ''));
        if (w) {
          const def = AWAKEN_WORD_DEFS.find(a => a.id === w);
          slot.textContent = def ? def.name : '?';
          slot.title = def ? def.desc : '';
        } else {
          slot.textContent = '○';
        }
        awRow.appendChild(slot);
      }
      promoBox.appendChild(awRow);
      // 觉醒按钮
      if (pLvl >= pMax && awN < aMax) {
        const awBtn = el('button', 'bigbtn awakenbtn', '✦ 觉醒（三选一）');
        awBtn.addEventListener('click', (e) => { e.stopPropagation(); Sfx.click(); showAwakenPick(key); });
        promoBox.appendChild(awBtn);
      }
      wrap.appendChild(promoBox);
    }

    // —— f. 魂印 2 槽 ——
    if (!isUnion) {
      const soulBox = el('div', 'archsection');
      soulBox.appendChild(el('div', 'archsection-title', '🔮 魂印'));
      const soulRow = el('div', 'archsoul-row');
      const pet3 = Save.pet(key);
      const pLvl2 = (typeof promoLvl === 'function') ? promoLvl(key) : 1;
      for (let slot = 0; slot < 2; slot++) {
        const unlocked = (slot === 0 && pLvl2 >= 3) || (slot === 1 && pLvl2 >= 6);
        const smId = (pet3.soulMarks || [])[slot];
        const slotEl = el('div', 'archsoul-slot' + (unlocked ? '' : ' locked') + (smId ? ' filled' : ''));
        if (!unlocked) {
          slotEl.textContent = '🔒';
          slotEl.title = slot === 0 ? '晋升 Lv3 解锁' : '晋升 Lv6 解锁';
        } else if (smId) {
          const def = SOUL_MARK_DEFS.find(s => s.id === smId);
          const img = document.createElement('img');
          img.src = spriteURL(def.icon, 28);
          img.alt = '';
          slotEl.appendChild(img);
          slotEl.appendChild(el('div', 'archsoul-name', def.name));
          slotEl.title = def.desc;
        } else {
          slotEl.textContent = '＋';
          slotEl.title = '点击镶嵌魂印';
        }
        if (unlocked) {
          slotEl.addEventListener('click', () => { Sfx.click(); showSoulMarkPick(key, slot); });
        }
        soulRow.appendChild(slotEl);
      }
      soulBox.appendChild(soulRow);
      wrap.appendChild(soulBox);
    }

    // —— g. 亲密度爱心条 + 台词 + 小传 ——
    if (!isUnion) {
      const bondBox = el('div', 'archsection');
      bondBox.appendChild(el('div', 'archsection-title', '❤ 亲密度'));
      const bondBar = el('div', 'archbond-bar');
      for (let i = 0; i < BOND_MAX; i++) {
        const heart = el('span', 'bond-heart' + (i < bond ? ' filled' : ''), '❤');
        bondBar.appendChild(heart);
      }
      bondBox.appendChild(bondBar);
      bondBox.appendChild(el('div', 'codextip', `等级 ${bond}/${BOND_MAX} · 经验 ${pet.bondXp || 0}`));
      // 1 级解锁专属台词
      if (bond >= 1 && BOND_QUOTES[key]) {
        bondBox.appendChild(el('div', 'archquote', '「' + BOND_QUOTES[key] + '」'));
      } else {
        bondBox.appendChild(el('div', 'codextip', '亲密度 1 级解锁专属台词'));
      }
      // 2 级待机小动画（立绘轻微跳动）
      if (bond >= 2) {
        portraitImg.classList.add('bond-idle-anim');
        bondBox.appendChild(el('div', 'codextip', '✓ 待机小动画已解锁'));
      }
      // 3 级图鉴小传第二章
      if (bond >= 3 && LORE_MORE && LORE_MORE[key]) {
        bondBox.appendChild(el('div', 'archlore', '📖 ' + LORE_MORE[key]));
      } else if (bond < 3) {
        bondBox.appendChild(el('div', 'codextip', '亲密度 3 级解锁小传第二章'));
      }
      // 5 级 +2% 全属性
      if (bond >= 5) {
        bondBox.appendChild(el('div', 'codextip promo', '✓ 亲密度满级：全属性 +2%'));
      }
      wrap.appendChild(bondBox);
    }

    // —— h. 生涯统计 ——
    if (!isUnion) {
      const statBox = el('div', 'archsection');
      statBox.appendChild(el('div', 'archsection-title', '📈 生涯统计'));
      const mk = Save.masteryKills(key);
      const mt = masteryTier(key);
      const pLvl3 = (typeof promoLvl === 'function') ? promoLvl(key) : 1;
      const awN2 = (Save.pet(key).awakens || []).filter(w => w).length;
      statBox.appendChild(el('div', 'codextip mastery',
        `生涯击杀 ${mk}${mt > 0 ? '（' + MASTERY_TITLES[mt] + '）' : ''} · 晋升 Lv${pLvl3} · 觉醒 ${awN2}/${BALANCE.p3.awaken.maxCount}`));
      wrap.appendChild(statBox);
    }
  }

  return { init, refreshArtAssets, playStartTransition, showLevelUp, showChest, showMerchant, updateSummonBar, updateHUD, updateMutationBar, updateBondsPanel, showOver, pauseGame, togglePause, optionInfo, showSkillPick, hideSkillPick, showEvoPick, hideEvoPick, showUnionPick, hideUnionPick, refreshCodex, refreshQuests, renderOverUnlocks, updateStanceBtn, showSacrifice, hideSacrifice, showSoloPick, hideSoloPick, showArcanaPick, hideArcanaPick, updateArcanaBar, showDeathPrompt, showAwakenPick, hideAwakenPick, showArchive, hideArchive, showSoulMarkPick, hideSoulMarkPick, showMutationPick, hideMutationPick };
})();
