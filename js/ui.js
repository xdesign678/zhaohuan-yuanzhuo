// ===================== DOM 界面 =====================
const UI = (() => {
  const $ = id => document.getElementById(id);
  let lastHud = '';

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
      default: info = { icon: 'gem', title: '经验结晶', tag: '补给', desc: `立即获得 ${Math.round(15 * rm)} 点经验` };
    }
    if (opt.rarity) info.rarity = opt.rarity;
    return info;
  }

  let banishMode = false;
  function closeLevelUp() {
    $('levelup').classList.add('hidden');
    banishMode = false;
    G.state = 'playing';
  }
  function nextLevelOrClose() {
    if (G.pendingLv > 0) showLevelUp(buildOptions());
    else closeLevelUp();
  }
  function showLevelUp(opts) {
    const wrap = $('lvupcards');
    wrap.innerHTML = '';
    for (const opt of opts) {
      const info = optionInfo(opt);
      const card = makeCard({
        ...info,
        onClick() {
          if (banishMode) {
            if (G.banishes > 0) {
              G.banishes--;
              G.banned.add(optSig(opt));
              banishMode = false;
              showLevelUp(buildOptions());
            }
            return;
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
    $('evotitle').textContent = '★ 进 化 仪 式 ★';
    $('evosub').textContent = d.name + ' 已满足进化条件，选择永久形态（本局生效）';
    // 主修分支 → 推荐形态
    const dom = dominantBranch(s);
    const recA = d.evoBranches && d.evoBranches.a && d.evoBranches.a.indexOf(dom) >= 0;
    const recB = d.evoBranches && d.evoBranches.b && d.evoBranches.b.indexOf(dom) >= 0;
    // A 形态卡
    wrap.appendChild(makeEvoCard(item, 'a', d.evoIcon, d.evoName, d.evoDesc, recA));
    // B 形态卡
    wrap.appendChild(makeEvoCard(item, 'b', d.evoBIcon, d.evoBName, d.evoBDesc, recB));
    $('evopick').classList.remove('hidden');
  }
  function hideEvoPick() {
    $('evopick').classList.add('hidden');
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

  // ---------- 宝箱 ----------
  function showChest({ infos, gold }) {
    const wrap = $('chestcards');
    wrap.innerHTML = '';
    for (const info of infos) {
      const c = makeCard({ ...info, onClick: null });
      c.classList.add('reveal');
      wrap.appendChild(c);
    }
    $('chestgoldtxt').innerHTML = `<img src="${spriteURL('coin', 18)}" style="vertical-align:-3px"> 金币 +${gold}`;
    $('chestov').classList.remove('hidden');
  }

  // ---------- HUD ----------
  function updateSummonBar() {
    const bar = $('summonbar');
    bar.innerHTML = '';
    for (const s of G.summons) {
      const d = SUMMON_DEFS[s.key];
      const clanDef = CLAN_DEFS[d.clan];
      const ic = el('div', 'sicon' + (s.evolved ? ' evolved' : ''));
      if (clanDef) {
        // 进化金色边框优先于系别色（系别信息由角标圆点承载）
        if (!s.evolved) ic.style.borderColor = clanDef.color;
        ic.title = d.name + ' · ' + clanDef.name + (ROLE_DEFS[d.role] ? ' / ' + ROLE_DEFS[d.role].name : '');
        const dot = el('span', 'sclandot');
        dot.style.background = clanDef.color;
        ic.appendChild(dot);
      }
      const img = document.createElement('img');
      img.src = spriteURL(s.isB() ? d.evoBIcon : (s.evolved ? d.evoIcon : d.icon), 24);
      ic.appendChild(img);
      ic.appendChild(el('span', 'slv', s.evolved ? (s.evoForm === 'b' ? 'B★' : '★') : 'L' + s.lvl));
      ic.appendChild(el('span', 'cxlv' + (s.clvl >= CLVL_MAX ? ' max' : ''), s.clvl));
      bar.appendChild(ic);
    }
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
    const hasUlt = G.summons.some(s => s.clvl >= CLVL_MAX);
    const key = `${G.time | 0}|${G.kills}|${G.xp | 0}|${G.level}|${G.goldRun}|${G.ultCharge}|${hasUlt ? 1 : 0}|${(G.pacts||[]).join(',')}`;
    if (key === lastHud) return;
    lastHud = key;
    $('timer').textContent = fmtTime(G.time);
    $('kills').textContent = '☠ ' + G.kills;
    $('goldhud').textContent = '◆ ' + G.goldRun;
    $('lvltext').textContent = 'Lv ' + G.level;
    $('xpfill').style.width = Math.min(100, G.xp / xpNeed(G.level) * 100) + '%';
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
    if (G.achUnlocked && G.achUnlocked.length) {
      const names = G.achUnlocked.map(a => `${a.icon} ${a.name}（+${a.gold}金）`).join('，');
      extra += `<div class="statrow"><span>解锁成就</span><b style="font-size:12px;color:#ffd866">${names}</b></div>`;
    }
    if (G.endless && G.mutations && G.mutations.length) {
      extra += `<div class="statrow"><span>变异因子</span><b style="font-size:12px;color:#ff5fa0">${G.mutations.length} 重</b></div>`;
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
    $('overstats').innerHTML = statsHTML() + dmgBarsHTML();
    renderOverUnlocks();
    $('gameover').classList.remove('hidden');
    $('hud').classList.add('hidden');
  }

  // ---------- 菜单 / 商店 / 图鉴 ----------
  let selStage = 'graveyard';
  let endlessOn = false;

  function stageLocked(key) {
    return !Unlocks.contentAvailable('stage', key);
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
    btn.textContent = endlessOn
      ? `∞ 无尽模式：开${best ? ' · 最佳 ' + fmtTime(best) : ''}`
      : `∞ 无尽模式：关${best ? ' · 最佳 ' + fmtTime(best) : ''}`;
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
  }

  function refreshStarters() {
    const mc = $('menucards');
    mc.className = 'startergrid';
    mc.innerHTML = '';
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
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
      }
      c.addEventListener('click', () => {
        if (!avail) {
          Sfx.click();
          const def = Unlocks.defByReward('summon', key);
          banner(def ? ('解锁条件：' + def.desc) : ('【' + d.name + '】尚未解锁'), 1);
          return;
        }
        Sfx.unlock();
        $('menu').classList.add('hidden');
        $('hud').classList.remove('hidden');
        lastHud = '';
        startRun(key, selStage, endlessOn, selSpell);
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
    // 任务按钮角标：已完成 / 总数
    const qb = $('questbtn');
    if (qb) {
      let total = 0, done = 0;
      for (const q of Unlocks.QUEST_DEFS) { total++; if (Save.hasQuest(q.id)) done++; }
      qb.textContent = `📋 任务 ${done}/${total}`;
    }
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
      const hasBase = Save.hasCodex(key);
      const hasB = Save.hasCodex(key + '_evoB');
      const row = el('div', 'codexrow');
      row.appendChild(el('div', 'codexcell',
        `<img src="${spriteURL(d.icon, 36)}"><div class="cxname">${d.name}</div>`));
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
      const tip = el('div', 'codextip', hasBase || hasB
        ? (hasBase ? d.evoDesc + ' ' : '') + (hasB ? d.evoBDesc : '')
        : `${d.name} 满级 + 持有【${PASSIVE_DEFS[d.pair].name}】时可进化`);
      const box = el('div', 'codexbox');
      box.appendChild(row);
      box.appendChild(tip);
      // 生涯熟练度
      const mk = Save.masteryKills(key);
      const mt = masteryTier(key);
      const next = MASTERY_TIERS[mt];
      const title = mt > 0 ? `<span class="mtitle t${mt}">${MASTERY_TITLES[mt]}</span> ` : '';
      const prog = next ? `${mk} / ${next}` : `${mk}（已满）`;
      box.appendChild(el('div', 'codextip mastery',
        `${title}生涯击杀 ${prog}${mt > 0 ? ` · 伤害 +${mt * 2}%${mt >= 2 ? '，开局战阶 Lv2' : '，开局自带经验'}` : ''}`));
      wrap.appendChild(box);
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
      c.addEventListener('click', () => { Sfx.click(); questTab = t.id; refreshQuests(); });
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
      wrap.appendChild(el('div', 'unlocktitle', '✦ 本局解锁'));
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
    G.state = 'menu';
    banishMode = false;
    G.unlockResult = null;
    Music.stop();
    $('gameover').classList.add('hidden');
    $('pausemenu').classList.add('hidden');
    $('levelup').classList.add('hidden');
    $('skillpick').classList.add('hidden');
    $('chestov').classList.add('hidden');
    $('merchantov').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('menu').classList.remove('hidden');
    refreshMenu();
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    Save.flush();
    Music.stop();
    $('pausestats').innerHTML = statsHTML();
    $('pausemenu').classList.remove('hidden');
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    Music.start();
    $('pausemenu').classList.add('hidden');
  }
  function togglePause() {
    if (G.state === 'playing') pauseGame();
    else if (G.state === 'paused') resumeGame();
  }

  function init() {
    // 开始菜单：初始随从（已解锁可选，未解锁灰显）
    refreshMenu();
    ensureMutationBar();
    ensureBondsPanel();

    $('endlessbtn').addEventListener('click', () => {
      Sfx.click();
      endlessOn = !endlessOn;
      refreshEndlessBtn();
    });

    $('shopbtn').addEventListener('click', () => { Sfx.click(); refreshShop(); $('shopov').classList.remove('hidden'); });
    $('shopclose').addEventListener('click', () => { Sfx.click(); $('shopov').classList.add('hidden'); refreshMenu(); });
    $('codexbtn').addEventListener('click', () => { Sfx.click(); refreshCodex(); $('codexov').classList.remove('hidden'); });
    $('codexclose').addEventListener('click', () => { Sfx.click(); $('codexov').classList.add('hidden'); });
    $('achbtn').addEventListener('click', () => { Sfx.click(); refreshAch(); $('achov').classList.remove('hidden'); });
    $('achclose').addEventListener('click', () => { Sfx.click(); $('achov').classList.add('hidden'); });
    $('questbtn').addEventListener('click', () => { Sfx.click(); refreshQuests(); $('questov').classList.remove('hidden'); });
    $('questclose').addEventListener('click', () => { Sfx.click(); $('questov').classList.add('hidden'); refreshMenu(); });

    $('chestok').addEventListener('click', () => {
      Sfx.click();
      $('chestov').classList.add('hidden');
      if (G.state === 'chest') G.state = 'playing';
    });

    $('mertclose').addEventListener('click', () => { Sfx.click(); closeMerchant(); });

    $('ultbtn').addEventListener('click', () => castUlt());
    $('spellbtn').addEventListener('click', () => castSpell());
    $('pausebtn').addEventListener('click', () => { Sfx.click(); pauseGame(); });
    $('resumebtn').addEventListener('click', () => { Sfx.click(); resumeGame(); });
    $('quitbtn').addEventListener('click', () => { Sfx.click(); backToMenu(); });
    $('restartbtn').addEventListener('click', () => { Sfx.click(); backToMenu(); });

    const mb = $('mutebtn');
    mb.textContent = Sfx.muted ? '✕' : '♪';
    mb.addEventListener('click', () => { mb.textContent = Sfx.toggleMute() ? '✕' : '♪'; });

    // 切到后台自动暂停
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseGame();
    });
  }

  return { init, showLevelUp, showChest, showMerchant, updateSummonBar, updateHUD, updateMutationBar, updateBondsPanel, showOver, pauseGame, togglePause, optionInfo, showSkillPick, hideSkillPick, showEvoPick, hideEvoPick, refreshCodex, refreshQuests, renderOverUnlocks };
})();
