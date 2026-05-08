// Electron/ブラウザ両対応 require
const _req = (typeof require !== 'undefined') ? require : (window.require || null);
const { ipcRenderer } = _req ? _req('electron') : { ipcRenderer: null };

const canvas = document.getElementById('mascot-canvas');
const ctx    = canvas.getContext('2d');
const img    = new Image();

// === スプライト座標（精密計測済み） ===
const frameData = [
  // Row0: 待機・歩行・睡眠
  [
    { x: 196,  y: 10,  w: 99,  h: 144 },
    { x: 356,  y: 10,  w: 95,  h: 144 },
    { x: 514,  y: 10,  w: 95,  h: 144 },
    { x: 654,  y: 10,  w: 88,  h: 144 },
    { x: 809,  y: 10,  w: 92,  h: 144 },
    { x: 965,  y: 10,  w: 107, h: 144 },
    { x: 1082, y: 10,  w: 123, h: 144 }
  ],
  // Row1: なでなで
  [
    { x: 178,  y: 154, w: 129, h: 145 },
    { x: 335,  y: 154, w: 130, h: 145 },
    { x: 492,  y: 154, w: 130, h: 145 },
    { x: 646,  y: 154, w: 122, h: 145 },
    { x: 795,  y: 154, w: 128, h: 145 },
    { x: 948,  y: 154, w: 124, h: 145 },
    { x: 1109, y: 154, w: 126, h: 145 }
  ],
  // Row2: 銃攻撃アニメーション
  [
    { x: 181,  y: 299, w: 118, h: 145 },
    { x: 345,  y: 299, w: 137, h: 145 },
    { x: 508,  y: 299, w: 135, h: 145 },
    { x: 667,  y: 299, w: 120, h: 145 },
    { x: 819,  y: 299, w: 147, h: 145 },
    { x: 975,  y: 299, w: 135, h: 145 },
    { x: 1135, y: 299, w: 132, h: 145 }
  ]
];

const animations = {
  idle:            { row: 0, startFrame: 0, frames: 1, speed: 800,  loop: true },
  walkRight:       { row: 0, startFrame: 3, frames: 1, speed: 600,  loop: false },
  walkLeft:        { row: 0, startFrame: 1, frames: 2, speed: 500,  loop: true },
  drag:            { row: 0, startFrame: 0, frames: 1, speed: 600,  loop: false },
  sleepTransition: { row: 0, startFrame: 4, frames: 1, speed: 500,  loop: false, next: 'sleeping' },
  sleeping:        { row: 0, startFrame: 5, frames: 1, speed: 800,  loop: true, flip: true },
  petting:         { row: 1, startFrame: 0, frames: 7, speed: 150,  loop: true },
  battle:          { row: 2, startFrame: 0, frames: 7, speed: 120,  loop: true }
};

// === アイテム・装備 ===
const ITEMS = {
  heal:   { name: '回復薬', emoji: '🧪', effect: 'hp+30' }
};

const GUNS = {
  rusty:  { name: 'サビた銃', atk: 5,  emoji: '🔫' },
  silver: { name: '銀の銃',   atk: 12, emoji: '🔫' },
  gold:   { name: '黄金の銃', atk: 30, emoji: '🔫' }
};

// === 敵データ（バリエーション増・難易度強化） ===
const ENEMIES = {
  // 草原 (Level 1〜)
  slime:    { name: 'スライム',  hp: 25,  atk: 7,   def: 1, exp: 5,  gold: 2,  emoji: '🟢' },
  goblin:   { name: 'ゴブリン',  hp: 45,  atk: 14,  def: 2, exp: 9,  gold: 4,  emoji: '👺' },
  bee:      { name: '軍隊バチ',  hp: 30,  atk: 18,  def: 0, exp: 7,  gold: 3,  emoji: '🐝' },
  wolf:     { name: 'ウルフ',    hp: 55,  atk: 22,  def: 3, exp: 12, gold: 6,  emoji: '🐺' },

  // 洞窟 (Level 5〜)
  bat:      { name: '大コウモリ', hp: 70,  atk: 32,  def: 2, exp: 18, gold: 8,  emoji: '🦇' },
  rock:     { name: '岩石兵',    hp: 120, atk: 28,  def: 8, exp: 25, gold: 12, emoji: '🪨' },
  skeleton: { name: 'ガイコツ',  hp: 95,  atk: 40,  def: 4, exp: 22, gold: 10, emoji: '💀' },
  spider:   { name: '毒グモ',    hp: 85,  atk: 48,  def: 2, exp: 24, gold: 15, emoji: '🕷️' },

  // 遺跡 (Level 10〜)
  golem:    { name: 'ゴーレム',  hp: 280, atk: 55,  def: 15, exp: 60, gold: 40, emoji: '🗿' },
  ghost:    { name: '亡霊',      hp: 180, atk: 72,  def: 6,  exp: 55, gold: 35, emoji: '👻' },
  dragon:   { name: 'ドラゴン',  hp: 500, atk: 90,  def: 18, exp: 130, gold: 120, emoji: '🐉' },
  eye:      { name: '魔王の眼',  hp: 350, atk: 110, def: 10, exp: 100, gold: 80,  emoji: '👁️' }
};

const FIELDS = {
  fieldA: { name: '草原', minLv: 1,  enemies: ['slime','goblin','bee','wolf'], boss: 'kingSlime', reward: 'rusty', spawnMs: 4000, expMult: 1.0 },
  fieldB: { name: '洞窟', minLv: 5,  enemies: ['bat','rock','skeleton','spider'], boss: 'spiderQueen', reward: 'silver', spawnMs: 3000, expMult: 1.4 },
  fieldC: { name: '遺跡', minLv: 10, enemies: ['golem','ghost','dragon','eye'], boss: 'dragonLord', reward: 'gold', spawnMs: 2500, expMult: 2.2 }
};

const BOSSES = {
  kingSlime:   { name: 'キングスライム', hp: 200, atk: 30, def: 5, exp: 100, gold: 50, emoji: '👑' },
  spiderQueen: { name: 'クモ女王',     hp: 600, atk: 70, def: 12, exp: 350, gold: 200, emoji: '🕸️' },
  dragonLord:  { name: 'ドラゴンロード', hp: 2000, atk: 180, def: 30, exp: 1500, gold: 800, emoji: '🔥' }
};

const LV_EXP = [0, 80, 250, 500, 850, 1300, 1900, 2700, 3700, 5000];
function expNeeded(lv) {
  return lv < LV_EXP.length ? LV_EXP[lv] : Math.round(LV_EXP[LV_EXP.length-1] * Math.pow(1.6, lv - LV_EXP.length + 1));
}

// === ゲームステート ===
const gs = {
  mode: 'base',
  field: null,
  p: { 
    hp: 50, maxHp: 50, atk: 8, def: 3, spd: 1.2, exp: 0, level: 1, gold: 0,
    items: {}, // { id: count }
    equips: { gun: null },
    ownedGuns: [],
    specialGauge: 0 // 必殺ゲージ (0-100)
  },
  enemy: null,
  fieldKills: 0, // 現在のフィールドでの撃破数
  warpDoor: false,
  specialBeamFrames: 0, // ビーム演出用フレームカウンタ
  battleAnimIdx: 0,
  battleAnimTimer: null,
  playerAtkTimer: null,
  enemyAtkTimer: null,
  healTimer: null,
  petHealActive: false,
  petHealTimeout: null,
  kills: 0,
  totalExp: 0
};

// セーブ/ロード
const SAVE_KEY = 'tsukineko_rpg_v2';
function saveGame() { localStorage.setItem(SAVE_KEY, JSON.stringify({ p: gs.p, kills: gs.kills, totalExp: gs.totalExp })); }
function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) { const o = JSON.parse(raw); Object.assign(gs.p, o.p); gs.kills = o.kills||0; gs.totalExp = o.totalExp||0; }
}

const BASE_W = 250, BASE_H = 200;
const BATTLE_SCALE = 0.5;

function drawHUD() {
  const p = gs.p;
  const w = canvas.width;
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.fillRect(0, 0, w, 18);
  const hpRatio = Math.max(0, p.hp / p.maxHp);
  ctx.fillStyle = '#2a2a3a';
  ctx.fillRect(4, 4, 72, 9);
  ctx.fillStyle = hpRatio > 0.5 ? '#4a9eff' : hpRatio > 0.25 ? '#ff8c00' : '#ef5350';
  ctx.fillRect(4, 4, Math.round(72 * hpRatio), 9);
  ctx.font = '8px sans-serif';
  ctx.fillStyle = '#ccc';
  ctx.fillText(p.hp + '/' + p.maxHp, 79, 12);
  ctx.font = 'bold 9px sans-serif';
  ctx.fillStyle = '#ffd700';
  ctx.fillText('Lv.' + p.level, 130, 13);
  const prev = expNeeded(p.level - 1), needed = expNeeded(p.level);
  const expR = needed > prev ? (p.exp - prev) / (needed - prev) : 1;
  ctx.fillStyle = '#2a2a3a';
  ctx.fillRect(160, 5, 50, 7);
  ctx.fillStyle = '#ffd700';
  ctx.fillRect(160, 5, Math.round(50 * Math.min(1, expR)), 7);
  ctx.fillStyle = 'rgba(74,158,255,0.2)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(w - 34, 3, 30, 13, 4) : ctx.rect(w - 34, 3, 30, 13);
  ctx.fill();
  ctx.strokeStyle = '#4a9eff';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.font = '8px sans-serif';
  ctx.fillStyle = '#7fffff';
  ctx.fillText('ステ', w - 26, 13);
}

// 描画ループ用タイマー
let currentAction = 'idle', frameIdx = 0, animTimer = null, idleTimeout = null;

function changeAnimation(name) {
  if (currentAction === name && name !== 'petting') return;
  currentAction = name; frameIdx = 0; clearInterval(animTimer);
  const tick = () => {
    if (gs.mode !== 'base') return;
    const anim = animations[currentAction];
    const fi = (anim.startFrame || 0) + (frameIdx % anim.frames);
    const f = frameData[anim.row][fi];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (f) {
      let dx = 10;
      const dy = canvas.height - f.h;
      ctx.save(); 
      if (anim.flip) { 
        ctx.translate(canvas.width, 0); 
        ctx.scale(-1, 1); 
        dx = canvas.width - 10 - f.w; 
      }
      ctx.drawImage(img, f.x, f.y, f.w, f.h, dx, dy, f.w, f.h); ctx.restore();
    }
    // 探索メニューまたはステータスモーダルが表示されている間はHUD（ステータスバー）を描画する
    if (!document.getElementById('explore-menu-area').classList.contains('hidden') || !document.getElementById('status-modal').classList.contains('hidden')) {
      drawHUD();
    }
    if (frameIdx >= anim.frames - 1 && !anim.loop) {
      if (anim.next) setTimeout(() => changeAnimation(anim.next), anim.speed);
      clearInterval(animTimer); return;
    }
    frameIdx = (frameIdx + 1) % anim.frames;
  };
  tick(); animTimer = setInterval(tick, animations[currentAction].speed);
}

function drawBattleScene() {
  if (gs.mode !== 'field') return;
  const cw = canvas.width, ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = 'rgba(5, 5, 20, 0.9)';
  ctx.fillRect(0, 18, cw, ch - 36);
  const baselineY = ch - 40;
  const bf = frameData[2][gs.battleAnimIdx % frameData[2].length];
  const dw = Math.round(bf.w * BATTLE_SCALE), dh = Math.round(bf.h * BATTLE_SCALE);
  const px = 20, py = baselineY - dh;

  // 虹色のオーラ（必殺ゲージMAX時）
  if (gs.p.specialGauge >= 100) {
    ctx.save();
    const hue = (Date.now() / 5) % 360;
    ctx.shadowBlur = 20;
    ctx.shadowColor = `hsl(${hue}, 100%, 50%)`;
    // オーラ本体
    ctx.strokeStyle = `hsl(${hue}, 100%, 70%)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 5, py - 5, dw + 10, dh + 10);
    ctx.drawImage(img, bf.x, bf.y, bf.w, bf.h, px, py, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(img, bf.x, bf.y, bf.w, bf.h, px, py, dw, dh);
  }

  // 虹色ビームの描画
  if (gs.specialBeamFrames > 0) {
    const beamY = py + dh / 2;
    const beamW = cw - px - 40;
    const colors = ['red','orange','yellow','lime','cyan','blue','violet'];
    ctx.save();
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.globalAlpha = gs.specialBeamFrames / 30;
      ctx.fillRect(px + dw - 10, beamY - 15 + (i * 4), beamW, 4);
    });
    ctx.restore();
    gs.specialBeamFrames--;
  }

  if (gs.enemy) {
    const e = gs.enemy;
    ctx.font = '76px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(ENEMIES[e.type].emoji, cw - 80, baselineY);
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = e.isBoss ? '#ffcc00' : '#fff';
    ctx.fillText((e.isBoss ? '[BOSS] ' : '') + e.name, cw - 80, baselineY + 18);
    const barW = 100, barX = cw - 130, barY = baselineY + 25;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'; ctx.fillRect(barX, barY, barW, 9);
    ctx.fillStyle = '#ff4444'; ctx.fillRect(barX, barY, Math.round(barW * Math.max(0, e.hp / e.maxHp)), 9);
    
    ctx.textAlign = 'left'; 
  } else {
    ctx.font = '12px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.textAlign = 'center';
    ctx.fillText('索敵中...', cw - 80, ch / 2);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, ch - 18, cw, 18);
  ctx.font = '10px sans-serif'; ctx.fillStyle = '#aaa';
  ctx.fillText('タップ：戻る', 10, ch - 6);
  ctx.fillStyle = '#ffd700'; ctx.fillText('撃破: ' + gs.kills, cw - 70, ch - 6);
  drawHUD();
}

function rand(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function spawnEnemy() {
  if (gs.mode !== 'field' || gs.warpDoor) return;
  const fd = FIELDS[gs.field];
  
  if (gs.fieldKills >= 10) {
    // ボス出現
    const base = BOSSES[fd.boss];
    gs.enemy = { ...base, type: 'boss', isBoss: true };
    floatText('WARNING: BOSS APPEARED!', 'player-dmg');
  } else {
    // 雑魚出現
    const type = fd.enemies[rand(0, fd.enemies.length - 1)], base = ENEMIES[type];
    gs.enemy = { type, name: base.name, hp: base.hp, maxHp: base.hp, atk: base.atk, def: base.def, exp: base.exp, gold: base.gold, isBoss: false };
  }
}

function floatText(text, cls) {
  const rect = canvas.getBoundingClientRect(), el = document.createElement('div');
  el.className = 'damage-float ' + cls; el.textContent = text;
  el.style.left = (rect.left + rand(60, 180)) + 'px'; el.style.top = (rect.top + rand(60, 140)) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
}

function playerAttack() {
  if (!gs.enemy || gs.mode !== 'field') return;
  const totalAtk = gs.p.atk + (gs.p.equips.gun ? GUNS[gs.p.equips.gun].atk : 0);
  const dmg = Math.max(1, totalAtk + rand(-1, 1) - gs.enemy.def);
  gs.enemy.hp -= dmg; floatText('-' + dmg, 'enemy-dmg');
  
  // ゲージ加算
  if (gs.p.specialGauge < 100) {
    gs.p.specialGauge = Math.min(100, gs.p.specialGauge + 8);
  }

  if (gs.enemy.hp <= 0) onEnemyDefeated();
}

function fireSpecialBeam() {
  if (!gs.enemy || gs.p.specialGauge < 100) return;
  const totalAtk = gs.p.atk + (gs.p.equips.gun ? GUNS[gs.p.equips.gun].atk : 0);
  const dmg = totalAtk * 6; // 大ダメージ
  gs.enemy.hp -= dmg;
  gs.p.specialGauge = 0;
  gs.specialBeamFrames = 30; // 演出開始
  floatText('RAINBOW BEAM!!!', 'exp-gain');
  floatText('-' + dmg, 'enemy-dmg');
  
  // 画面を揺らす
  document.getElementById('draggable-mascot').classList.add('shake');
  setTimeout(() => {
    document.getElementById('draggable-mascot').classList.remove('shake');
  }, 500);

  if (gs.enemy.hp <= 0) onEnemyDefeated();
}

function enemyAttack() {
  if (!gs.enemy || gs.mode !== 'field') return;
  const dmg = Math.max(1, gs.enemy.atk + rand(-1, 1) - gs.p.def);
  gs.p.hp = Math.max(0, gs.p.hp - dmg); floatText('-' + dmg, 'player-dmg');
  if (gs.p.hp <= 0) onPlayerDefeated();
}

function onEnemyDefeated() {
  const e = gs.enemy; const gain = Math.round(e.exp * FIELDS[gs.field].expMult);
  gs.p.exp += gain; gs.p.gold += e.gold; gs.kills++; gs.totalExp += gain;
  floatText('+' + gain + ' EXP', 'exp-gain');
  
  if (e.isBoss) {
    // ボス撃破報酬
    const reward = FIELDS[gs.field].reward;
    if (!gs.p.ownedGuns.includes(reward)) {
      gs.p.ownedGuns.push(reward);
      floatText('GET: ' + GUNS[reward].name, 'item-drop');
    }
    gs.fieldKills = 0; // カウントリセット
    showLevelUpBanner('CONGRATULATIONS! BOSS DEFEATED!');
  } else {
    gs.fieldKills++; // 雑魚撃破カウントアップ
    // 雑魚ドロップ（回復薬のみ）
    if (Math.random() < 0.15) {
      gs.p.items['heal'] = (gs.p.items['heal']||0) + 1; 
      floatText('GET: ' + ITEMS['heal'].name, 'item-drop');
    }
  }

  gs.enemy = null;
  setTimeout(spawnEnemy, FIELDS[gs.field].spawnMs);
  checkLevelUp(); saveGame();
}

function onPlayerDefeated() {
  gs.p.items = {}; // アイテム全ロス
  gs.p.hp = Math.max(1, Math.floor(gs.p.maxHp * 0.1));
  document.getElementById('defeat-overlay').classList.remove('hidden');
  saveGame();
}

function checkLevelUp() {
  const p = gs.p;
  while (p.exp >= expNeeded(p.level)) {
    p.level++; p.maxHp += 10 + rand(0, 5); p.atk += 2; p.def += 1; p.hp = p.maxHp;
    showLevelUpBanner('Lv.' + p.level + ' レベルアップ！ 🎉');
  }
}

function enterField(fieldKey) {
  gs.mode = 'field'; gs.field = fieldKey; gs.fieldKills = 0;
  document.getElementById('speech-bubble').classList.add('hidden');
  clearInterval(animTimer); animTimer = null;
  document.getElementById('draggable-mascot').classList.add('in-battle');
  stopHealTimer(); gs.battleAnimIdx = 0;
  gs.battleAnimTimer = setInterval(() => { gs.battleAnimIdx++; drawBattleScene(); }, 120);
  spawnEnemy();
  gs.playerAtkTimer = setInterval(playerAttack, Math.round(1000 / gs.p.spd));
  gs.enemyAtkTimer = setInterval(enemyAttack, 3500);
}

function returnToBase() {
  gs.mode = 'base'; gs.field = null; gs.enemy = null; gs.warpDoor = false;
  clearInterval(gs.playerAtkTimer); clearInterval(gs.enemyAtkTimer); clearInterval(gs.battleAnimTimer);
  document.getElementById('draggable-mascot').classList.remove('in-battle');
  startHealTimer(); changeAnimation('idle');
}

function startHealTimer() {
  stopHealTimer();
  gs.healTimer = setInterval(() => {
    if (gs.mode === 'base' && gs.p.hp < gs.p.maxHp) { gs.p.hp++; saveGame(); }
  }, gs.petHealActive ? 300 : 5000);
}
function stopHealTimer() { clearInterval(gs.healTimer); }

// UI
function openStatusModal() {
  const modal = document.getElementById('status-modal');
  if (!modal.classList.contains('hidden')) {
    modal.classList.add('hidden');
    return;
  }
  
  const p = gs.p;
  document.getElementById('st-lv-exp').textContent = `${p.level} (${p.exp}/${expNeeded(p.level)})`;
  document.getElementById('st-hp').textContent = `${p.hp}/${p.maxHp}`;
  document.getElementById('st-atk').textContent = p.atk + (p.equips.gun ? ' (+' + GUNS[p.equips.gun].atk + ')' : '');
  document.getElementById('st-def').textContent = p.def;
  document.getElementById('st-gold').textContent = p.gold + ' G';

  // 装備ボタン
  const area = document.getElementById('equip-btn-area'); area.innerHTML = '';
  p.ownedGuns.forEach(g => {
    const btn = document.createElement('button'); btn.className = 'equip-btn' + (p.equips.gun === g ? ' active' : '');
    btn.textContent = GUNS[g].name;
    btn.onclick = () => { p.equips.gun = (p.equips.gun === g ? null : g); openStatusModal(); saveGame(); };
    area.appendChild(btn);
  });

  // アイテム欄
  const itemBox = document.getElementById('st-items'); itemBox.innerHTML = '';
  const itemKeys = Object.keys(p.items);
  if (itemKeys.length === 0) itemBox.textContent = 'なし';
  itemKeys.forEach(k => {
    if (p.items[k] <= 0) return;
    const row = document.createElement('div'); row.className = 'stat-row';
    row.innerHTML = `<span>${ITEMS[k].emoji} ${ITEMS[k].name} x${p.items[k]}</span>`;
    const btn = document.createElement('button'); btn.className = 'use-item-btn'; btn.textContent = '使う';
    btn.onclick = () => useItem(k);
    row.appendChild(btn); itemBox.appendChild(row);
  });
  document.getElementById('status-modal').classList.remove('hidden');
}

function useItem(id) {
  if (!gs.p.items[id] || gs.p.items[id] <= 0) return;
  const item = ITEMS[id];
  if (id === 'heal') { gs.p.hp = Math.min(gs.p.maxHp, gs.p.hp + 30); floatText('+30 HP', 'exp-gain'); }
  else if (id === 'escape') { if (gs.mode === 'field') { returnToBase(); floatText('脱出！', 'exp-gain'); } }
  gs.p.items[id]--; openStatusModal(); saveGame();
}

document.getElementById('defeat-ok').onclick = () => {
  document.getElementById('defeat-overlay').classList.add('hidden'); returnToBase();
};// 画面のどこかをタップしたらステータスを閉じる（ボタン以外）
document.getElementById('status-modal').onclick = (e) => {
  if (e.target.tagName !== 'BUTTON') {
    document.getElementById('status-modal').classList.add('hidden');
  }
};

// === ショップロジック ===
const SHOP_ITEMS = [
  { id: 'heal',   type: 'item',  price: 30 }
];

function openShop() {
  const p = gs.p;
  document.getElementById('shop-gold-val').textContent = p.gold;
  const list = document.getElementById('shop-item-list');
  list.innerHTML = '';

  SHOP_ITEMS.forEach(item => {
    const isEquip = item.type === 'equip';
    const alreadyOwned = isEquip && p.ownedGuns.includes(item.id);
    const data = isEquip ? GUNS[item.id] : ITEMS[item.id];

    const row = document.createElement('div');
    row.className = 'shop-item-row';
    row.innerHTML = `
      <div class="shop-item-info">
        <div class="shop-item-name">${data.emoji} ${data.name}</div>
        <div class="shop-item-price">${item.price} G</div>
      </div>
      <button class="buy-btn" ${ (p.gold < item.price || alreadyOwned) ? 'disabled' : '' }>
        ${alreadyOwned ? '所持済' : '購入'}
      </button>
    `;
    const btn = row.querySelector('.buy-btn');
    if (!alreadyOwned) {
      btn.onclick = () => buyItem(item);
    }
    list.appendChild(row);
  });

  document.getElementById('shop-modal').classList.remove('hidden');
  document.getElementById('speech-bubble').classList.add('hidden');
}

function buyItem(shopItem) {
  const p = gs.p;
  if (p.gold < shopItem.price) return;

  p.gold -= shopItem.price;
  if (shopItem.type === 'item') {
    p.items[shopItem.id] = (p.items[shopItem.id] || 0) + 1;
    floatText('購入: ' + ITEMS[shopItem.id].name, 'exp-gain');
  } else {
    if (!p.ownedGuns.includes(shopItem.id)) {
      p.ownedGuns.push(shopItem.id);
      floatText('購入: ' + GUNS[shopItem.id].name, 'exp-gain');
    }
  }
  saveGame();
  openShop(); // 表示更新
}

document.getElementById('btn-open-shop').onclick = openShop;
document.getElementById('shop-close-btn').onclick = () => document.getElementById('shop-modal').classList.add('hidden');

document.getElementById('btn-fieldA').onclick = () => enterField('fieldA');
document.getElementById('btn-fieldB').onclick = () => { if (gs.p.level >= 5) enterField('fieldB'); };
document.getElementById('btn-fieldC').onclick = () => { if (gs.p.level >= 10) enterField('fieldC'); };
document.getElementById('btn-cancel').onclick = () => document.getElementById('speech-bubble').classList.add('hidden');

function resetIdleTimeout() {
  clearTimeout(idleTimeout);
  idleTimeout = setTimeout(() => {
    if (gs.mode === 'base' && currentAction === 'idle') changeAnimation('sleepTransition');
  }, 10000);
}

function wakeUp() { 
  if (currentAction === 'sleepTransition' || currentAction === 'sleeping') changeAnimation('idle'); 
  resetIdleTimeout(); 
}

// === なでなで（復活） ===
let petCount = 0, lastPetTime = 0;
function handlePetting(e) {
  if (gs.mode !== 'base' || isDragging) return;
  const now = Date.now();
  if (now - lastPetTime < 150) {
    petCount += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (petCount > 150) {
      wakeUp(); changeAnimation('petting');
      if (!gs.petHealActive) {
        gs.petHealActive = true;
        startHealTimer();
      }
      clearTimeout(gs.petHealTimeout);
      gs.petHealTimeout = setTimeout(() => {
        changeAnimation('idle'); petCount = 0; gs.petHealActive = false;
        startHealTimer();
      }, 2000);
    }
  } else { petCount = 0; }
  lastPetTime = now;
}

document.addEventListener('mousedown', (e) => {
  if (e.target.closest('#status-modal') || e.target.closest('#defeat-overlay') || e.target.closest('#speech-bubble')) return;
  
  if (gs.mode === 'field') {
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    // ステータスボタンの判定（フィールドモードのみ）
    if (cx >= canvas.width - 34 && cy <= 16) { openStatusModal(); return; }
    // 下部の帯部分をタップした時だけ戻る
    if (cy >= canvas.height - 18) {
      returnToBase();
    } else if (gs.p.specialGauge >= 100) {
      fireSpecialBeam();
    }
    return;
  }
  wakeUp(); document.getElementById('speech-bubble').classList.add('hidden');
  isDragging = true; isClick = true;
  const pos = ipcRenderer ? ipcRenderer.sendSync('get-window-pos') : [parseInt(document.getElementById('draggable-mascot').style.left)||0, parseInt(document.getElementById('draggable-mascot').style.top)||0];
  dragOffset = { x: e.screenX - pos[0], y: e.screenY - pos[1] }; changeAnimation('drag');
});

document.addEventListener('mouseup', () => { if (isDragging) { isDragging = false; changeAnimation('idle'); if (isClick) askExploreMode(); } });
let isIgnoringMouse = true;
document.addEventListener('mousemove', (e) => {
  // === クリックスルー制御（Electron） ===
  if (ipcRenderer) {
    const target = e.target;
    let shouldInteract = false;
    // bodyやhtmlといった「余白」以外のUI・キャンバス上なら反応させる
    if (isDragging || (target && target !== document.body && target !== document.documentElement)) {
      shouldInteract = true;
    }
    
    if (shouldInteract && isIgnoringMouse) {
      ipcRenderer.send('set-ignore-mouse-events', false);
      isIgnoringMouse = false;
    } else if (!shouldInteract && !isIgnoringMouse) {
      ipcRenderer.send('set-ignore-mouse-events', true);
      isIgnoringMouse = true;
    }
  }

  // === ドラッグと撫で判定 ===
  if (gs.mode !== 'base') return;
  if (isDragging) {
    if (Math.abs(e.movementX) > 2 || Math.abs(e.movementY) > 2) isClick = false;
    
    // 移動方向に応じてアニメーションを切り替え
    if (e.movementX > 1) {
      changeAnimation('walkRight');
    } else if (e.movementX < -1) {
      changeAnimation('walkLeft');
    }

    if (ipcRenderer) ipcRenderer.send('set-window-pos', { x: e.screenX - dragOffset.x, y: e.screenY - dragOffset.y });
  } else {
    handlePetting(e);
  }
});

let isDragging = false, isClick = true, dragOffset = { x: 0, y: 0 };
img.onload = () => { canvas.width = BASE_W; canvas.height = BASE_H; loadGame(); changeAnimation('idle'); startHealTimer(); };
img.src = 'tsukinecomini.png?v=' + Date.now();
function askExploreMode() {
  document.getElementById('mode-select-area').classList.remove('hidden');
  document.getElementById('explore-menu-area').classList.add('hidden');
  document.getElementById('speech-bubble').classList.remove('hidden');
}

document.getElementById('btn-mode-yes').onclick = () => showFieldSelect();
document.getElementById('btn-mode-no').onclick = () => document.getElementById('speech-bubble').classList.add('hidden');
document.getElementById('btn-open-status').onclick = () => openStatusModal();

function showFieldSelect() {
  document.getElementById('mode-select-area').classList.add('hidden');
  document.getElementById('explore-menu-area').classList.remove('hidden');
  ['fieldA','fieldB','fieldC'].forEach(k => document.getElementById('btn-'+k).classList.toggle('locked', gs.p.level < FIELDS[k].minLv));
}
function showLevelUpBanner(text) {
  const el = document.getElementById('levelup-banner'); el.textContent = text;
  el.classList.remove('hidden', 'anim'); void el.offsetWidth; el.classList.add('anim');
}
