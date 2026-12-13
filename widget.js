/* =========================================================
   Vantra Studio — Star Blind Box (StreamElements custom widget)
   v0.5 — raretés, Rainbow, échanges (auto), cadeaux, !who, paris,
          fusion (auto), garantie, aide détaillée, classement, objectif communautaire,
          happy hour, vitrine, rappels, bot du chat, personnalisation
   ========================================================= */

const TIERS = ['common', 'rare', 'epic', 'legendary'];

let F = {};                 // fieldData
let DATA = { users: {}, community: { count: 0, times: 0 } };
// users: { login: { n: nom affiché, c: [12], r: [12] rainbow, p: compteur garantie, t: date collection complète } }
let STORE_KEY = 'vantraStarBox_season1';
let STARS = [];             // [{ name, color, tier, img }]
let TIER_COLORS = {};
let BROADCASTER = '';
let CHANNEL_ID = '';
let ready = false;

const queue = [];
let busy = false;
const cooldowns = {};       // { 'open:login': ts, 'bet:login': ts }
let offers = [];            // échanges en attente
let saveTimer = null;
let gradId = 0;
let happyUntil = 0;         // fin de la happy hour (ms)
let happyTimer = null;
let lastPull = null;        // vitrine : dernière étoile tirée
let bestPull = null;        // vitrine : plus rare du live
let lastTop = 0;

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v, d) => (v === '' || v === undefined || v === null || isNaN(Number(v)) ? d : Number(v));

/* =========================================================
   Chargement
   ========================================================= */
window.addEventListener('onWidgetLoad', async (obj) => {
  F = obj.detail.fieldData || {};
  const ch = obj.detail.channel || {};
  BROADCASTER = (ch.username || '').toLowerCase();
  CHANNEL_ID = ch.id || '';
  STORE_KEY = 'vantraStarBox_' + String(F.collectionId || 'season1').replace(/[^a-z0-9_-]/gi, '');
  buildStars();
  applyTheme();
  try {
    const saved = await SE_API.store.get(STORE_KEY);
    if (saved && saved.users) DATA = saved;
  } catch (e) { console.warn('[StarBox] store.get failed', e); }
  if (!DATA.community) DATA.community = { count: 0, times: 0 };
  Object.values(DATA.users).forEach(fixUser);
  renderGoal(DATA.community.count, false);
  startReminders();
  ready = true;
});

function buildStars() {
  STARS = [];
  for (let i = 1; i <= 12; i++) {
    STARS.push({
      name: F['star' + i + 'Name'] || ('Star ' + i),
      color: F['star' + i + 'Color'] || '#ffffff',
      tier: TIERS.includes(F['star' + i + 'Tier']) ? F['star' + i + 'Tier'] : 'common',
      img: F['star' + i + 'Image'] || ''
    });
  }
  TIER_COLORS = {
    common: F.tierColorCommon || '#b8b8c8',
    rare: F.tierColorRare || '#4da3ff',
    epic: F.tierColorEpic || '#b05cff',
    legendary: F.tierColorLegendary || '#ffc531'
  };
}

function applyTheme() {
  const root = $('#vs-root');
  const font = F.fontName || 'Space Grotesk';
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(font) + ':wght@400;600;700&display=swap';
  document.head.appendChild(link);
  root.style.setProperty('--font', "'" + font + "', sans-serif");
  root.style.setProperty('--text', F.textColor || '#ffffff');
  root.style.setProperty('--panel', F.panelColor || 'rgba(14,14,28,.82)');
  root.style.setProperty('--box', F.boxColor || '#6c5cff');
  root.style.setProperty('--ribbon', F.ribbonColor || '#ff6b5c');
  root.style.setProperty('--scale', num(F.scale, 85) / 100);
  $('#vs-stage').className = 'pos-' + (F.position || 'center');
  $('#vs-banner').classList.add(F.bannerPosition === 'top' ? 'at-top' : 'at-bottom');
  $('#vs-hud').className = 'hud-' + (F.hudPosition || 'top-left');
  root.style.setProperty('--hud-scale', num(F.hudScale, 100) / 100);
  buildPattern();
}

function buildPattern() {
  const p = $('#vs-pat');
  const type = F.boxPattern || 'none';
  const op = num(F.boxPatternOpacity, 25) / 100;
  document.querySelectorAll('.b-pat').forEach((el) => (el.style.display = type === 'none' ? 'none' : ''));
  p.removeAttribute('patternTransform');
  if (type === 'dots') {
    p.setAttribute('width', 20); p.setAttribute('height', 20);
    p.innerHTML = '<circle cx="5" cy="5" r="3" fill="#fff" opacity="' + op + '"/><circle cx="15" cy="15" r="3" fill="#fff" opacity="' + op + '"/>';
  } else if (type === 'stripes') {
    p.setAttribute('width', 16); p.setAttribute('height', 16);
    p.setAttribute('patternTransform', 'rotate(45)');
    p.innerHTML = '<rect width="6" height="16" fill="#fff" opacity="' + op + '"/>';
  } else if (type === 'stars') {
    p.setAttribute('width', 34); p.setAttribute('height', 34);
    p.innerHTML = '<polygon points="' + starPoints(9, 9, 7, 3) + '" fill="#fff" opacity="' + op + '"/>' +
      '<polygon points="' + starPoints(26, 26, 5, 2) + '" fill="#fff" opacity="' + op + '"/>';
  } else if (type === 'custom' && F.boxTexture) {
    p.setAttribute('x', 30); p.setAttribute('y', 110);
    p.setAttribute('width', 160); p.setAttribute('height', 140);
    p.innerHTML = '<image href="' + escapeAttr(F.boxTexture) + '" width="160" height="140" preserveAspectRatio="xMidYMid slice"/>';
  }
}

/* =========================================================
   Événements StreamElements
   ========================================================= */
window.addEventListener('onEventReceived', (obj) => {
  if (!ready) return;
  const listener = obj.detail.listener;
  const e = obj.detail.event || {};

  if (listener === 'widget-button') return onButton(e.field);
  if (listener === 'event:test' && e.listener === 'widget-button') return onButton(e.field);

  switch (listener) {
    case 'message':
      return onMessage(e.data || {});
    case 'follower-latest':
      if (F.followEnabled) grantBoxes(e.name, 1, 'follow');
      break;
    case 'subscriber-latest':
      return onSub(e);
    case 'cheer-latest': {
      const per = num(F.bitsPerBox, 100);
      if (F.cheerEnabled && e.amount >= per) grantBoxes(e.name, Math.floor(e.amount / per), 'cheer');
      break;
    }
    case 'tip-latest': {
      const per = num(F.tipPerBox, 5);
      if (F.tipEnabled && e.amount >= per) grantBoxes(e.name, Math.floor(e.amount / per), 'tip');
      break;
    }
    case 'superchat-latest': {
      const per = num(F.tipPerBox, 5);
      if (F.tipEnabled && e.amount >= per) grantBoxes(e.name, Math.floor(e.amount / per), 'superchat');
      break;
    }
    case 'raid-latest':
      if (F.raidEnabled && e.amount >= num(F.raidMinViewers, 5)) grantBoxes(e.name, 1, 'raid');
      break;
  }
});

function onSub(e) {
  if (!F.subEnabled) return;
  if (e.bulkGifted) return; // les subs offerts arrivent ensuite un par un
  let who = e.name;
  if (e.gifted && F.giftBoxTo === 'gifter' && e.sender) who = e.sender;
  grantBoxes(who, num(F.subBoxes, 1), 'sub');
}

function onButton(field) {
  const testers = ['TestViewer', 'PixelFox', 'NovaCat', 'LunaByte'];
  const who = testers[Math.floor(Math.random() * testers.length)];
  if (field === 'testOpen') grantBoxes(who, 1, 'test');
  if (field === 'testRainbow') grantBoxes(who, 1, 'test', true);
  if (field === 'testInventory') { grantBoxes(who, 0); enqueue({ type: 'inventory', login: who.toLowerCase() }); }
  if (field === 'testReminder') showReminder();
  if (field === 'testHappy') startHappy(num(F.happyMinutes, 10));
  if (field === 'testTop') { grantBoxes(who, 0); enqueue({ type: 'top' }); }
  if (field === 'testGoal') { DATA.community.count = Math.max(0, num(F.goalTarget, 500) - 1); renderGoal(DATA.community.count, false); grantBoxes(who, 1, 'test'); }
  if (field === 'testResetAll') { DATA = { users: {}, community: { count: 0, times: 0 } }; renderGoal(0, false); save(); toast('All collections reset'); }
}

/* =========================================================
   Chat
   ========================================================= */
function roleOf(data) {
  const badges = (data.badges || []).map((b) => b.type);
  const tags = data.tags || {};
  const login = (data.nick || '').toLowerCase();
  return {
    broadcaster: badges.includes('broadcaster') || login === BROADCASTER,
    mod: badges.includes('moderator') || tags.mod === '1',
    vip: badges.includes('vip'),
    sub: badges.includes('subscriber') || badges.includes('founder') || tags.subscriber === '1'
  };
}

function onMessage(data) {
  const text = (data.text || '').trim();
  const login = (data.nick || '').toLowerCase();
  const display = data.displayName || data.nick || 'viewer';
  const tags = data.tags || {};
  const role = roleOf(data);
  const staff = role.broadcaster || role.mod;
  if (!login) return;

  // Récompense de points de chaîne (récompense avec saisie de texte obligatoire)
  const rewardId = tags['custom-reward-id'];
  if (rewardId) {
    if (F.showRewardIds && staff) toast('Reward ID: ' + rewardId);
    if (F.rewardId && rewardId === F.rewardId) { grantBoxes(display, 1, 'points'); return; }
  }

  if (!text.startsWith('!')) return;
  const parts = text.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);
  const is = (c) => c && cmd === String(c).toLowerCase();

  if (is(F.cmdOpen)) return cmdOpen(login, display, role, staff);
  if (is(F.cmdInventory)) return cmdInventory(login, display, args);
  if (is(F.cmdTrade)) return cmdTrade(login, display, args);
  if (is(F.cmdAccept)) return cmdAccept(login, display, args);
  if (is(F.cmdDecline)) return cmdDecline(login, display);
  if (is(F.cmdBet)) return cmdBet(login, display, args, staff);
  if (is(F.cmdFuse)) return cmdFuse(login, display, args);
  if (is(F.cmdTop)) return cmdTop(staff);
  if (is(F.cmdHappy) && staff) return cmdHappy(args);
  if (is(F.cmdWho)) return cmdWho(display, args);
  if (is(F.cmdGift)) return cmdGift(login, display, args, staff);
  if (is(F.cmdHelp)) return cmdHelp(display, args);
  if (is(F.cmdGive) && staff && args[0]) {
    return grantBoxes(args[0].replace(/^@/, ''), Math.min(num(args[1], 1), 10), 'gift');
  }
  if (is(F.cmdReset) && staff && args[0]) return cmdReset(args[0].replace(/^@/, ''), role);
}

/* ---------- !starbox ---------- */
function cmdOpen(login, display, role, staff) {
  if (!canUseOpen(role)) return;
  const left = cooldownLeft('open:' + login, num(F.cooldown, 60));
  if (!staff && left) return reply(F.msgCooldown, { user: display, sec: left });
  setCooldown('open:' + login);
  grantBoxes(display, 1, 'command');
}

function canUseOpen(role) {
  switch (F.cmdOpenAccess) {
    case 'off': return false;
    case 'subs': return role.sub || role.vip || role.mod || role.broadcaster;
    case 'vips': return role.vip || role.mod || role.broadcaster;
    case 'mods': return role.mod || role.broadcaster;
    default: return true;
  }
}

/* ---------- !stars [@user] : ce que le viewer possède + ce qui lui manque ---------- */
function cmdInventory(login, display, args) {
  const who = (args[0] ? args[0].replace(/^@/, '') : login).toLowerCase();
  const u = DATA.users[who];
  if (!u) return reply(F.msgNoStars, { user: args[0] ? args[0].replace(/^@/, '') : display });
  const list = [];
  const missing = [];
  STARS.forEach((s, i) => {
    if (u.c[i]) list.push('#' + (i + 1) + ' ' + s.name + (u.c[i] > 1 ? ' x' + u.c[i] : ''));
    if (u.r[i]) list.push('#' + (i + 1) + 'R ' + s.name + ' ✦' + (u.r[i] > 1 ? ' x' + u.r[i] : ''));
    if (!u.c[i] && !u.r[i]) missing.push('#' + (i + 1));
  });
  say(fill(F.msgInventory, {
    user: u.n, found: foundCount(u), list: list.join(', '),
    missing: missing.length ? missing.join(' ') : (F.textNone || 'none')
  }).slice(0, 480));
  if (F.inventoryOnScreen !== false) enqueue({ type: 'inventory', login: who });
}

/* ---------- !who <id> : qui possède cette étoile (pour savoir à qui proposer un échange) ---------- */
function cmdWho(display, args) {
  const id = parseId(args[0]);
  if (!id) return reply(F.msgWhoUsage, cmdVars({ user: display }), true);
  const owners = Object.values(DATA.users)
    .filter((u) => owned(u, id) > 0)
    .sort((a, b) => owned(b, id) - owned(a, id))
    .slice(0, 8)
    .map((u) => u.n + ' x' + owned(u, id));
  if (!owners.length) return reply(F.msgWhoNone, { user: display, star: label(id) }, true);
  reply(F.msgWho, cmdVars({ user: display, star: label(id), list: owners.join(', '), id: args[0] }), true);
}

/* ---------- !trade : échange entre deux viewers ----------
   !trade @name 7    -> je demande l'étoile #7 à @name, le widget propose
                        automatiquement un de mes doublons (de préférence un qui lui manque)
   !trade 7          -> pareil, offre ouverte à tout le chat
   !trade @name 3 7  -> je choisis moi-même : je donne #3, je veux #7
   !trade 3 7        -> pareil, offre ouverte à tout le chat
   !trade cancel     -> annule mon offre
   L'autre viewer tape !accept (ou !decline). */
const tradeNeed = () => (F.tradeOnlyDuplicates ? 2 : 1);

// choisit automatiquement ce que je donne : seulement des étoiles en double (jamais mon dernier exemplaire,
// jamais une Rainbow), en priorité une qui manque à l'autre viewer, puis celle que j'ai le plus
function autoGive(u, want, other) {
  const picks = [];
  STARS.forEach((s, i) => {
    if (u.c[i] >= 2 && !(i === want.i && !want.rb)) {
      const theyMiss = other ? (other.c[i] + other.r[i] === 0 ? 1 : 0) : 0;
      picks.push({ id: { i, rb: false, key: String(i) }, score: theyMiss * 100 + u.c[i] });
    }
  });
  picks.sort((a, b) => b.score - a.score);
  return picks.length ? picks[0].id : null;
}

function cmdTrade(login, display, args) {
  if (!F.tradeEnabled) return;
  const vars = cmdVars({ user: display });
  if (args[0] && args[0].toLowerCase() === 'cancel') {
    offers = offers.filter((o) => o.from !== login);
    return reply(F.msgTradeCancelled, vars);
  }
  let target = null;
  if (args[0] && args[0].startsWith('@')) target = args.shift().slice(1).toLowerCase();
  if (target === login) return;
  const ids = args.map(parseId).filter(Boolean);
  if (!ids.length) return reply(F.msgTradeUsage, vars, true);
  const u = DATA.users[login];
  const other = target ? DATA.users[target] : null;
  const want = ids.length >= 2 ? ids[1] : ids[0];

  // la personne visée possède-t-elle l'étoile demandée ?
  if (target && (!other || owned(other, want) === 0)) {
    return reply(F.msgTradeMissing, Object.assign(vars, { target, star: label(want) }), true);
  }
  let give = ids.length >= 2 ? ids[0] : null;
  if (!give) {
    give = u ? autoGive(u, want, other) : null;
    if (!give) return reply(F.msgTradeNothing, vars, true);
  }
  if (give.key === want.key) return reply(F.msgTradeUsage, vars, true);
  if (!u || owned(u, give) < tradeNeed()) {
    return reply(F.msgNotEnough, { user: display, need: tradeNeed(), star: label(give) }, true);
  }

  offers = offers.filter((o) => o.from !== login); // une offre active par viewer
  const offer = {
    from: login, fromName: display, to: target, give, want,
    expires: Date.now() + num(F.tradeTimeout, 90) * 1000
  };
  offers.push(offer);
  reply(F.msgTradeOffer, Object.assign(vars, {
    give: label(give), want: label(want), target: target ? ' @' + (other ? other.n : target) : ''
  }), true);
  if (F.showTradeOffers !== false) {
    banner(
      '<b>' + esc(display) + '</b> ' + esc(F.textOffers || 'offers') + ' ' + miniStar(give) + esc(label(give)) +
      ' ⇄ ' + miniStar(want) + esc(label(want)) +
      (target ? ' → @' + esc(other ? other.n : target) : '') + ' · <b>' + esc(F.cmdAccept) + '</b>',
      Math.min(num(F.tradeTimeout, 90), 15)
    );
  }
}

/* ---------- !accept [@user] ---------- */
function cmdAccept(login, display, args) {
  if (!F.tradeEnabled) return;
  const now = Date.now();
  offers = offers.filter((o) => o.expires > now);
  const from = args[0] ? args[0].replace(/^@/, '').toLowerCase() : null;
  const me = DATA.users[login];
  const need = tradeNeed();
  const candidates = offers
    .filter((o) => o.from !== login && (!from || o.from === from) && (o.to === login || !o.to))
    .sort((a, b) => (b.to === login) - (a.to === login) || b.expires - a.expires);
  const offer = candidates.find((o) => me && owned(me, o.want) >= need) || candidates[0];
  if (!offer) return reply(F.msgNoOffer, cmdVars({ user: display }), true);
  if (!me || owned(me, offer.want) < need) return reply(F.msgNotEnough, { user: display, need, star: label(offer.want) }, true);
  const other = DATA.users[offer.from];
  if (!other || owned(other, offer.give) < tradeNeed()) {
    offers = offers.filter((o) => o !== offer);
    return reply(F.msgTradeFailed, { user: display });
  }
  // échange
  add(other, offer.give, -1); add(other, offer.want, 1);
  add(me, offer.want, -1); add(me, offer.give, 1);
  offers = offers.filter((o) => o !== offer);
  save();
  reply(F.msgTradeDone, { user: display, other: other.n, give: label(offer.give), want: label(offer.want) }, true);
  enqueue({ type: 'trade', a: offer.from, b: login, give: offer.give, want: offer.want });
}

/* ---------- !decline ---------- */
function cmdDecline(login, display) {
  const before = offers.length;
  offers = offers.filter((o) => o.to !== login);
  if (offers.length < before) reply(F.msgTradeDeclined, { user: display });
}

/* ---------- !bet <id> ---------- */
function cmdBet(login, display, args, staff) {
  if (!F.betEnabled) return;
  const id = parseId(args[0]);
  if (!id) return reply(F.msgBetUsage, { user: display, cmd: F.cmdBet });
  const left = cooldownLeft('bet:' + login, num(F.betCooldown, 120));
  if (!staff && left) return reply(F.msgCooldown, { user: display, sec: left });
  const u = DATA.users[login];
  const need = F.betOnlyDuplicates ? 2 : 1;
  if (!u || owned(u, id) < need) return reply(F.msgNotEnough, { user: display, need, star: label(id) });
  setCooldown('bet:' + login);
  const win = Math.random() * 100 < num(F.betWinChance, 45);
  const prize = num(F.betWinBoxes, 1);
  if (!win) add(u, id, -1);
  save();
  enqueue({ type: 'bet', login, id, win, prize });
  if (win) grantBoxes(display, prize, 'bet');
}

/* ---------- !gift @name <id> : donner une étoile, sans rien demander en retour ---------- */
function cmdGift(login, display, args, staff) {
  if (!F.giftEnabled) return;
  const vars = cmdVars({ user: display });
  const target = args[0] ? args[0].replace(/^@/, '') : '';
  const id = parseId(args[1]);
  if (!target || !id) return reply(F.msgGiftUsage, vars, true);
  if (target.toLowerCase() === login) return;
  const u = DATA.users[login];
  const need = F.giftOnlyDuplicates ? 2 : 1;
  if (!u || owned(u, id) < need) return reply(F.msgNotEnough, { user: display, need, star: label(id) }, true);
  const left = cooldownLeft('gift:' + login, num(F.giftCooldown, 30));
  if (!staff && left) return reply(F.msgCooldown, { user: display, sec: left });
  setCooldown('gift:' + login);
  const known = DATA.users[target.toLowerCase()];
  const to = getUser(known ? known.n : target);
  const isNew = owned(to, id) === 0;
  add(u, id, -1); add(to, id, 1);
  if (!to.t && foundCount(to) === 12) to.t = Date.now();
  save();
  reply(F.msgGiftDone, { user: display, target: to.n, star: label(id) }, true);
  enqueue({ type: 'trade', oneWay: true, a: login, b: to.n.toLowerCase(), give: id, isNew });
}

/* ---------- !fuse [id] : X exemplaires d'une même étoile -> 1 étoile au hasard de la rareté au-dessus ----------
   !fuse    -> le widget choisit l'étoile que le viewer a le plus en double
   !fuse 3  -> le viewer choisit l'étoile #3
   Commune -> Rare -> Épique -> Légendaire -> (fusion de légendaires) version Rainbow */
const fuseCost = () => num(F.fuseCost, 3);
const fuseNeed = () => fuseCost() + (F.fuseOnlyDuplicates !== false ? 1 : 0);   // on garde 1 exemplaire

function cmdFuse(login, display, args) {
  if (!F.fuseEnabled) return;
  const u = DATA.users[login];
  const vars = cmdVars({ user: display, n: fuseCost(), need: fuseNeed() });
  let id = parseId(args[0]);
  if (args[0] && (!id || id.rb)) return reply(F.msgFuseUsage, vars, true);
  if (!id) {
    // choix automatique : l'étoile qui a le plus d'exemplaires (à égalité, la moins rare)
    let best = -1;
    if (u) STARS.forEach((s, i) => {
      if (best < 0 || u.c[i] > u.c[best] || (u.c[i] === u.c[best] && TIERS.indexOf(s.tier) < TIERS.indexOf(STARS[best].tier))) best = i;
    });
    if (best < 0 || u.c[best] < fuseNeed()) {
      const bestTxt = best >= 0 && u.c[best] > 0 ? label({ i: best, rb: false }) + ' x' + u.c[best] : (F.textNone || 'none');
      return reply(F.msgFuseNone, Object.assign(vars, { best: bestTxt }), true);
    }
    id = { i: best, rb: false, key: String(best) };
  }
  if (!u || owned(u, id) < fuseNeed()) {
    return reply(F.msgNotEnough, { user: display, need: fuseNeed(), star: label(id) }, true);
  }
  // rareté cible : la suivante qui contient au moins une étoile ; au sommet -> version Rainbow
  let target = null;
  for (let t = TIERS.indexOf(STARS[id.i].tier) + 1; t < TIERS.length; t++) {
    if (STARS.some((s) => s.tier === TIERS[t])) { target = TIERS[t]; break; }
  }
  add(u, id, -fuseCost());
  grantBoxes(display, 1, 'fuse', {
    exactTier: target || STARS[id.i].tier,
    rainbow: !target,
    fuse: { idx: id.i, n: fuseCost() },
    verb: fill(F.textFused || 'fused {n}x {star}!', { n: fuseCost(), star: STARS[id.i].name })
  });
}

/* ---------- !starhelp [trade|fuse|rainbow|bet|gift] ---------- */
function cmdHelp(display, args) {
  const topic = (args[0] || '').toLowerCase().replace(/^!/, '');
  const vars = cmdVars({
    user: display, n: fuseCost(), need: fuseNeed(),
    chance: num(F.rainbowChance, 3), win: num(F.betWinChance, 45), prize: num(F.betWinBoxes, 1)
  });
  const map = {
    trade: F.msgHelpTrade, accept: F.msgHelpTrade, who: F.msgHelpTrade,
    fuse: F.msgHelpFuse, fusion: F.msgHelpFuse,
    rainbow: F.msgHelpRainbow, r: F.msgHelpRainbow, shiny: F.msgHelpRainbow,
    bet: F.msgHelpBet, gift: F.msgHelpGift
  };
  reply(map[topic] || F.msgHelp, vars, true);
}

/* ---------- !top : classement ---------- */
function ranking() {
  return Object.values(DATA.users)
    .filter((u) => foundCount(u) > 0)
    .sort((a, b) =>
      foundCount(b) - foundCount(a) ||
      rainbowCount(b) - rainbowCount(a) ||
      (a.t || Infinity) - (b.t || Infinity) ||
      totalCount(b) - totalCount(a));
}
function firstComplete() {
  let first = null;
  Object.values(DATA.users).forEach((u) => { if (u.t && (!first || u.t < first.t)) first = u; });
  return first;
}
function cmdTop(staff) {
  if (!staff && Date.now() - lastTop < num(F.topCooldown, 30) * 1000) return;
  lastTop = Date.now();
  const top = ranking().slice(0, num(F.topCount, 5));
  if (!top.length) return;
  const list = top.map((u, i) => (i + 1) + '. ' + u.n + ' ' + foundCount(u) + '/12' + (rainbowCount(u) ? ' ✦' + rainbowCount(u) : '')).join(' · ');
  say(fill(F.msgTop, { list }));
  if (F.topOnScreen !== false) enqueue({ type: 'top' });
}

/* ---------- !happyhour [minutes|off] ---------- */
function cmdHappy(args) {
  if (args[0] && args[0].toLowerCase() === 'off') return endHappy();
  startHappy(num(args[0], num(F.happyMinutes, 10)));
}
function happyOn() { return Date.now() < happyUntil; }
function startHappy(minutes) {
  happyUntil = Date.now() + Math.min(minutes, 180) * 60000;
  const vars = { min: minutes, effect: happyEffectText(), open: F.cmdOpen };
  say(fill(F.msgHappyStart, vars));
  banner('<b>' + esc(F.textHappy || 'HAPPY HOUR') + '</b> · ' + esc(happyEffectText()) + ' · ' + minutes + ' min', 8);
  $('.hh-title').textContent = (F.textHappy || 'HAPPY HOUR') + ' · ' + happyEffectText();
  $('.hud-happy').classList.remove('vs-hidden');
  clearInterval(happyTimer);
  const tick = () => {
    const left = happyUntil - Date.now();
    if (left <= 0) return endHappy();
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    $('.hh-time').textContent = m + ':' + String(s).padStart(2, '0');
  };
  tick();
  happyTimer = setInterval(tick, 1000);
}
function endHappy() {
  const was = happyUntil > 0;
  happyUntil = 0;
  clearInterval(happyTimer);
  $('.hud-happy').classList.add('vs-hidden');
  if (was) say(F.msgHappyEnd);
}
function happyEffectText() {
  const e = F.happyEffect || 'both';
  const x2 = F.textHappyBoxes || 'x2 boxes';
  const rb = fill(F.textHappyRainbow || 'rainbow x{m}', { m: num(F.happyRainbowMult, 3) });
  return e === 'boxes' ? x2 : e === 'rainbow' ? rb : x2 + ' + ' + rb;
}

/* ---------- !resetstars ---------- */
function cmdReset(target, role) {
  if (target.toLowerCase() === 'all') {
    if (!role.broadcaster) return;
    DATA = { users: {}, community: { count: 0, times: 0 } };
    renderGoal(0, false);
    toast('All collections reset');
  } else {
    delete DATA.users[target.toLowerCase()];
    toast('@' + target + ' collection reset');
  }
  save();
}

/* =========================================================
   Données
   ========================================================= */
function fixUser(u) {
  if (!u.c) u.c = new Array(12).fill(0);
  if (!u.r) u.r = new Array(12).fill(0);
  if (!u.p) u.p = 0;
  return u;
}
function getUser(displayName) {
  const login = String(displayName).toLowerCase();
  const u = DATA.users[login] || (DATA.users[login] = { n: displayName, c: new Array(12).fill(0), r: new Array(12).fill(0) });
  fixUser(u);
  u.n = displayName;
  return u;
}
// "5" -> étoile 5, "5R" -> étoile 5 version rainbow
function parseId(s) {
  const m = /^#?(\d{1,2})(r?)$/i.exec(String(s || '').trim());
  if (!m) return null;
  const i = Number(m[1]) - 1;
  if (i < 0 || i > 11) return null;
  const rb = !!m[2];
  return { i, rb, key: i + (rb ? 'r' : '') };
}
const owned = (u, id) => (id.rb ? u.r[id.i] : u.c[id.i]) || 0;
const add = (u, id, n) => { (id.rb ? u.r : u.c)[id.i] = Math.max(0, owned(u, id) + n); };
const label = (id) => '#' + (id.i + 1) + (id.rb ? 'R ' : ' ') + STARS[id.i].name + (id.rb ? ' ✦' : '');
const foundCount = (u) => STARS.filter((s, i) => u.c[i] + u.r[i] > 0).length;
const rainbowCount = (u) => u.r.filter((x) => x > 0).length;
const totalCount = (u) => u.c.reduce((a, x) => a + x, 0) + u.r.reduce((a, x) => a + x, 0);
const cmdVars = (v) => Object.assign({
  open: F.cmdOpen, stars: F.cmdInventory, trade: F.cmdTrade, accept: F.cmdAccept, bet: F.cmdBet,
  fuse: F.cmdFuse, top: F.cmdTop, help: F.cmdHelp,
  who: F.cmdWho, gift: F.cmdGift, decline: F.cmdDecline
}, v);

function cooldownLeft(key, sec) {
  if (!sec || !cooldowns[key]) return 0;
  const left = Math.ceil((cooldowns[key] + sec * 1000 - Date.now()) / 1000);
  return left > 0 ? left : 0;
}
function setCooldown(key) { cooldowns[key] = Date.now(); }

/* =========================================================
   Tirage
   ========================================================= */
// minTier : rareté minimale (garantie) — exactTier : rareté imposée (fusion)
function rollStar(minTier, exactTier) {
  const weights = {
    common: num(F.rateCommon, 60), rare: num(F.rateRare, 25),
    epic: num(F.rateEpic, 12), legendary: num(F.rateLegendary, 3)
  };
  const floor = minTier ? TIERS.indexOf(minTier) : 0;
  let pool = TIERS.filter((t, ti) => ti >= floor && STARS.some((s) => s.tier === t) && (exactTier ? t === exactTier : true));
  const weighted = pool.filter((t) => weights[t] > 0);
  if (weighted.length) pool = weighted; else pool.forEach((t) => (weights[t] = 1));
  const total = pool.reduce((a, t) => a + weights[t], 0);
  let tier = pool[0] || 'common';
  let r = Math.random() * total;
  for (const t of pool) { if ((r -= weights[t]) < 0) { tier = t; break; } }
  const candidates = STARS.map((s, i) => i).filter((i) => STARS[i].tier === tier);
  const list = candidates.length ? candidates : STARS.map((s, i) => i);
  return list[Math.floor(Math.random() * list.length)];
}

// opts : { rainbow: bool, exactTier: 'epic', verb: 'texte après le pseudo', fuse: { idx, n } }
function grantBoxes(displayName, count, source, opts) {
  opts = opts || {};
  if (!displayName) return;
  const u = getUser(String(displayName).replace(/^@/, ''));
  const login = u.n.toLowerCase();
  const happy = happyOn() && !['fuse', 'test', 'gift', 'bet'].includes(source);
  const eff = F.happyEffect || 'both';
  let n = Math.min(count, num(F.maxBoxesPerEvent, 5));
  if (happy && eff !== 'rainbow') n *= 2;
  let rbChance = num(F.rainbowChance, 3);
  if (happy && eff !== 'boxes') rbChance *= num(F.happyRainbowMult, 3);
  const pityTier = F.pityTier || 'epic';

  for (let k = 0; k < n; k++) {
    if (queue.length >= num(F.maxQueue, 50)) break;
    const before = foundCount(u);
    const beforeRb = rainbowCount(u);
    // garantie anti-malchance
    const pity = !opts.exactTier && F.pityEnabled !== false && u.p + 1 >= num(F.pityAfter, 15);
    const idx = rollStar(pity ? pityTier : null, opts.exactTier);
    if (TIERS.indexOf(STARS[idx].tier) >= TIERS.indexOf(pityTier)) u.p = 0; else u.p += 1;
    const rb = !!opts.rainbow || (F.rainbowEnabled !== false && Math.random() * 100 < rbChance);
    const id = { i: idx, rb, key: idx + (rb ? 'r' : '') };
    add(u, id, 1);
    if (!u.t && foundCount(u) === 12) u.t = Date.now();
    // objectif communautaire
    let goalReached = false;
    if (F.goalEnabled) {
      DATA.community.count += 1;
      if (DATA.community.count >= num(F.goalTarget, 500)) {
        goalReached = true;
        DATA.community.times += 1;
        if (F.goalRepeat !== false) DATA.community.count = 0;
      }
    }
    const job = {
      type: 'open', login, idx, rb, pity, verb: opts.verb, happy, fuse: opts.fuse || null,
      goalCount: goalReached ? num(F.goalTarget, 500) : DATA.community.count, goalReached,
      isNew: owned(u, id) === 1,
      copies: owned(u, id),
      found: foundCount(u),
      completed: before < 12 && foundCount(u) === 12,
      rainbowMaster: beforeRb < 12 && rainbowCount(u) === 12,
      snap: { n: u.n, c: u.c.slice(), r: u.r.slice() }   // état de la collection à ce moment-là
    };
    enqueue(job);
    if (F.botAnnounceReveals) {
      say(fill(F.msgReveal, {
        user: u.n, star: label(id), rarity: F['label_' + STARS[idx].tier] || STARS[idx].tier, found: job.found
      }));
    }
  }
  save();
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { SE_API.store.set(STORE_KEY, DATA); } catch (e) { console.warn('[StarBox] store.set failed', e); }
  }, 800);
}

/* =========================================================
   Bot du chat (optionnel — nécessite le JWT StreamElements)
   ========================================================= */
const chatQueue = [];
let chatBusy = false;
function say(msg) {
  if (!msg || !F.botEnabled || !F.jwtToken || !CHANNEL_ID) return false;
  chatQueue.push(msg);
  if (!chatBusy) flushChat();
  return true;
}
async function flushChat() {
  chatBusy = true;
  while (chatQueue.length) {
    const message = chatQueue.shift();
    try {
      await fetch('https://api.streamelements.com/kappa/v2/bot/' + CHANNEL_ID + '/say', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + F.jwtToken },
        body: JSON.stringify({ message })
      });
    } catch (e) { console.warn('[StarBox] bot say failed', e); }
    await sleep(1300);
  }
  chatBusy = false;
}
// répond dans le chat si le bot est actif, sinon petit message à l'écran
function reply(tpl, vars, important) {
  const msg = fill(tpl, vars);
  if (!msg) return;
  if (say(msg)) return;
  if (important || F.showErrorsOnScreen) toast(msg);
}
function fill(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
}

/* =========================================================
   Rappels automatiques
   ========================================================= */
function startReminders() {
  const min = num(F.reminderMinutes, 0);
  if (min > 0) setInterval(showReminder, min * 60000);
}
function showReminder() {
  const vars = { open: F.cmdOpen, stars: F.cmdInventory, trade: F.cmdTrade, bet: F.cmdBet, help: F.cmdHelp };
  const mode = F.reminderTarget || 'both';
  if (mode !== 'screen') say(fill(F.reminderText, vars));
  if (mode !== 'chat') banner(esc(fill(F.reminderText, vars)).replace(/(![\w]+)/g, '<b>$1</b>'), num(F.reminderSeconds, 10));
}

/* =========================================================
   File d'attente + rendu
   ========================================================= */
const feedQueue = [];
let feedBusy = false;
function enqueue(job) {
  if (job.type === 'open' && useFeed(job)) {
    feedQueue.push(job);
    if (!feedBusy) runFeed();
    return;
  }
  queue.push(job);
  if (!busy) runQueue();
}
async function runFeed() {
  feedBusy = true;
  while (feedQueue.length) {
    try { await playFeed(feedQueue.shift()); } catch (e) { console.error('[StarBox]', e); }
  }
  feedBusy = false;
}

// grande animation ou simple ligne dans le fil compact ?
function useFeed(job) {
  if (job.completed || job.rainbowMaster || job.goalReached || job.fuse) return false;
  const tier = TIERS.indexOf(STARS[job.idx].tier);
  const from = F.fullAnimFrom || 'all';
  const minTier = from === 'all' ? 0 : TIERS.indexOf(from);
  if (tier < minTier && !job.rb) return true;
  // une animation tourne déjà (ou attend) : la boîte part directement dans le fil, en parallèle.
  // Seules les légendaires et les rainbow gardent la grande animation.
  const pending = queue.length + (busy ? 1 : 0);
  if (pending >= num(F.feedQueueAt, 1) && tier < TIERS.length - 1 && !job.rb) return true;
  return false;
}

function playFeed(job) {
  const star = STARS[job.idx];
  const feed = $('#vs-feed');
  const row = document.createElement('div');
  row.className = 'vs-row-f';
  row.style.setProperty('--tier', job.rb ? '#ffffff' : TIER_COLORS[star.tier]);
  row.innerHTML = '<span class="mini">' + starVisual(job.idx, job.rb, false) + '</span>' +
    '<span class="tx">' + esc(job.snap ? job.snap.n : job.login) + ' · <b>' +
    esc((job.rb ? (F.textRainbow || 'Rainbow') + ' ' : '') + star.name) + '</b></span>' +
    (job.isNew ? '<span class="tg">' + esc(F.textNew || 'New!') + '</span>' : '');
  feed.appendChild(row);
  const max = num(F.feedMax, 4);
  while (feed.children.length > max) feed.removeChild(feed.firstChild);
  setTimeout(() => { row.classList.add('out'); setTimeout(() => row.remove(), 500); }, num(F.feedSeconds, 6) * 1000);
  play(F.soundReveal);
  updateShowcase(job);
  renderGoal(job.goalCount, job.goalReached);
  return sleep(450);
}

async function runQueue() {
  busy = true;
  while (queue.length) {
    const job = queue.shift();
    const fast = queue.length >= num(F.fastQueueAt, 4);
    try {
      if (job.type === 'open') await playOpen(job, fast);
      else if (job.type === 'inventory') await playInventory(job);
      else if (job.type === 'trade') await playTrade(job);
      else if (job.type === 'bet') await playBet(job);
      else if (job.type === 'top') await playTop();
    } catch (e) { console.error('[StarBox]', e); }
    $('#vs-card').classList.add('vs-gone');
    await sleep(fast ? 150 : 350);
  }
  busy = false;
}

function starPoints(cx, cy, R, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = (-90 + i * 36) * Math.PI / 180;
    pts.push((cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1));
  }
  return pts.join(' ');
}

function starSVG(color, rainbow) {
  const pts = starPoints(50, 52, 46, 20);
  if (rainbow) {
    const id = 'vsrb' + (gradId++);
    return '<svg class="rainbow" viewBox="0 0 100 100"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#ff4d5e"/><stop offset=".2" stop-color="#ff8a3d"/><stop offset=".4" stop-color="#ffd84d"/>' +
      '<stop offset=".6" stop-color="#3ddc97"/><stop offset=".8" stop-color="#4dc3ff"/><stop offset="1" stop-color="#b05cff"/>' +
      '</linearGradient></defs><polygon points="' + pts + '" fill="url(#' + id + ')" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
  }
  return '<svg viewBox="0 0 100 100"><polygon points="' + pts + '" fill="' + color +
    '" stroke="rgba(255,255,255,.55)" stroke-width="2.5" stroke-linejoin="round"/></svg>';
}

function starVisual(idx, rainbow, missing) {
  const s = STARS[idx];
  if (s.img) return '<img src="' + escapeAttr(s.img) + '" alt=""' + (rainbow ? ' class="rainbow" style="animation:vs-hue 2.5s linear infinite"' : '') + '>';
  return starSVG(missing ? '#9a9aae' : s.color, rainbow && !missing);
}

function renderSlots(login, freshIdx, snap) {
  const u = snap || DATA.users[login];
  const c = u ? u.c : new Array(12).fill(0);
  const r = u ? u.r : new Array(12).fill(0);
  let html = '';
  STARS.forEach((s, i) => {
    const total = c[i] + r[i];
    const has = total > 0;
    const cls = 'vs-slot' + (has ? '' : ' missing') + (i === freshIdx ? ' fresh' : '');
    html += '<div class="' + cls + '">' + starVisual(i, !c[i] && r[i] > 0, !has) +
      (F.showIds !== false ? '<span class="vs-id">' + (i + 1) + '</span>' : '') +
      (r[i] > 0 ? '<span class="vs-rbdot"></span>' : '') +
      (total > 1 ? '<span class="vs-count">x' + total + '</span>' : '') + '</div>';
  });
  const found = u ? foundCount(u) : 0;
  const rbs = u ? rainbowCount(u) : 0;
  html += '<div class="vs-progress">' + found + ' / 12' + (rbs ? ' · ✦ ' + rbs + ' / 12' : '') + '</div>';
  return html;
}

function resetCard(mode) {
  const card = $('#vs-card');
  card.className = 'mode-' + mode + (F.showPanel === false ? ' no-panel' : '') + (F.showBow === false ? ' no-bow' : '');
  card.classList.add('vs-hidden');
  ['.vs-burst', '.vs-rays', '.vs-prize', '.vs-caption', '.vs-slots', '.vs-complete']
    .forEach((s) => $(s).classList.remove('on'));
  card.classList.remove('vs-gone');
  $('.vs-box').className = 'vs-box';
  $('.vs-fuse').className = 'vs-fuse';
  $('.vs-fuse').innerHTML = '';
  $('.vs-prize').innerHTML = '';
  $('.vs-prize').className = 'vs-prize';
  $('.vs-complete').textContent = '';
  $('.vs-duo').innerHTML = '';
  $('.vs-duo').className = 'vs-duo';
  $('.vs-list').innerHTML = '';
  $('.vs-title').className = 'vs-title';
  $('.vs-meta').innerHTML = '';
  $('.vs-slots').innerHTML = '';
}

function play(sound) {
  if (!sound) return;
  try { const a = new Audio(sound); a.volume = num(F.volume, 50) / 100; a.play().catch(() => {}); } catch (e) {}
}

async function playOpen(job, fast) {
  const k = fast ? 0.5 : 1;
  const star = STARS[job.idx];
  const u = DATA.users[job.login];
  const card = $('#vs-card');
  const box = $('.vs-box');

  resetCard('open');
  if (fast) card.classList.add('fast');
  if (job.rb) card.classList.add('is-rainbow');
  card.style.setProperty('--tier', job.rb ? '#ffffff' : TIER_COLORS[star.tier]);
  $('.vs-prize').style.setProperty('--prize-glow', job.rb ? '#ffffff' : star.color);
  $('.vs-prize').innerHTML = starVisual(job.idx, job.rb, false);
  $('.vs-user').textContent = (job.snap ? job.snap.n : job.login) + ' ' + (job.verb || F.textOpened || 'opened a box!');
  $('.vs-title').innerHTML = '<span style="color:' + (job.rb ? '#fff' : star.color) + '">' +
    esc((job.rb ? (F.textRainbow || 'Rainbow') + ' ' : '') + star.name) + '</span>';
  $('.vs-meta').innerHTML =
    '<span class="vs-pill">' + esc(F['label_' + star.tier] || star.tier) + '</span>' +
    (job.rb ? '<span class="vs-pill rb">✦ ' + esc(F.textRainbow || 'Rainbow') + '</span>' : '') +
    (job.fuse ? '<span class="vs-pill fz">' + esc(F.textFusion || 'Fusion') + '</span>' : '') +
    (job.pity ? '<span class="vs-pill">' + esc(F.textGuaranteed || 'Guaranteed!') + '</span>' : '') +
    (job.isNew
      ? '<span class="vs-pill new">' + esc(F.textNew || 'New!') + '</span>'
      : '<span class="vs-pill dup">' + esc(F.textDuplicate || 'Duplicate') + ' x' + job.copies + '</span>');
  if (F.showCollectionAfterReveal !== false) $('.vs-slots').innerHTML = renderSlots(job.login, job.isNew ? job.idx : -1, job.snap);

  // 1. la boîte tombe — ou, pour une fusion, les exemplaires fusionnés plongent dans la boîte
  await sleep(30);
  if (job.fuse) {
    const fz = $('.vs-fuse');
    const n = Math.min(job.fuse.n, 5);
    let h = '';
    for (let j = 0; j < n; j++) {
      const dx = (j - (n - 1) / 2) * 80;
      h += '<div class="fs" style="--dx:' + dx + 'px;--d:' + (j * 0.12) + 's">' + starVisual(job.fuse.idx, false, false) + '</div>';
    }
    fz.innerHTML = h;
    const keepT = $('.vs-title').innerHTML, keepM = $('.vs-meta').innerHTML;
    $('.vs-title').innerHTML = '';
    $('.vs-meta').innerHTML = '';
    $('.vs-caption').classList.add('on');
    card.classList.remove('vs-hidden');
    play(F.soundOpen);
    fz.classList.add('on');
    await sleep(1700 * k);
    fz.classList.remove('on');
    fz.innerHTML = '';
    $('.vs-caption').classList.remove('on');
    $('.vs-title').innerHTML = keepT;
    $('.vs-meta').innerHTML = keepM;
  } else {
    card.classList.remove('vs-hidden');
    box.classList.add('drop');
    play(F.soundOpen);
    await sleep(600 * k);
  }

  // 2. suspense : plus c'est rare, plus ça tremble longtemps
  box.classList.remove('drop');
  box.classList.add('shake');
  await sleep((900 + TIERS.indexOf(star.tier) * 450 + (job.rb ? 450 : 0)) * k);

  // 3. ouverture : le couvercle saute, l'étoile sort de la boîte
  box.classList.remove('shake');
  box.classList.add('open');
  await sleep(150 * k);
  $('.vs-prize').classList.add('on');
  await sleep(fast ? 350 : 750);
  $('.vs-burst').classList.add('on');
  if (star.tier !== 'common' || job.rb) $('.vs-rays').classList.add('on');
  play((star.tier === 'legendary' || job.rb) && F.soundLegendary ? F.soundLegendary : F.soundReveal);
  await sleep(650 * k);
  $('.vs-caption').classList.add('on');
  await sleep(400 * k);
  $('.vs-slots').classList.add('on');
  updateShowcase(job);
  renderGoal(job.goalCount, job.goalReached);

  let hold = num(F.displaySeconds, 4) * 1000 * k;
  if (job.goalReached) {
    banner('<b>' + esc(F.textGoalReached || 'GOAL REACHED!') + '</b> ' + esc(F.goalText || ''), 12);
    say(fill(F.msgGoalReached, { goal: F.goalText || '' }));
    play(F.soundLegendary);
  }
  if (job.completed || job.rainbowMaster) {
    await sleep(600);
    $('.vs-complete').textContent = job.rainbowMaster ? (F.textRainbowMaster || 'RAINBOW MASTER!') : (F.textComplete || 'COLLECTION COMPLETE!');
    $('.vs-complete').classList.add('on');
    play(F.soundLegendary);
    hold += 2500;
  }
  await sleep(hold);
  card.classList.add('vs-hidden');
  await sleep(400);
}

async function playInventory(job) {
  const u = DATA.users[job.login];
  if (!u) return;
  const card = $('#vs-card');
  resetCard('inventory');
  card.style.setProperty('--tier', F.boxColor || '#6c5cff');
  $('.vs-user').textContent = u.n;
  $('.vs-title').textContent = F.textCollection || 'Star collection';
  $('.vs-slots').innerHTML = renderSlots(job.login, -1);
  await sleep(30);
  card.classList.remove('vs-hidden');
  $('.vs-caption').classList.add('on');
  $('.vs-slots').classList.add('on');
  await sleep(num(F.displaySeconds, 4) * 1000 + 1000);
  card.classList.add('vs-hidden');
  await sleep(400);
}

function miniStar(id) {
  return '<span class="bn-st">' + starVisual(id.i, id.rb, false) + '</span>';
}

function itemHTML(name, id) {
  return '<div class="vs-item in"><div class="st">' + starVisual(id.i, id.rb, false) + '</div>' +
    '<div class="who">' + esc(name) + '</div><div class="what">' + esc(label(id)) + '</div></div>';
}

async function playTrade(job) {
  const a = DATA.users[job.a], b = DATA.users[job.b];
  const card = $('#vs-card');
  resetCard('trade');
  card.style.setProperty('--tier', F.ribbonColor || '#ff6b5c');
  $('.vs-user').textContent = '';
  if (job.oneWay) {
    // cadeau : l'étoile passe de gauche à droite
    $('.vs-title').textContent = F.textGiftDone || 'Gift!';
    $('.vs-duo').innerHTML = itemHTML(a ? a.n : job.a, job.give) + '<div class="vs-arrow">→</div>' +
      '<div class="vs-item in"><div class="st"></div><div class="who">' + esc(b ? b.n : job.b) + '</div><div class="what">' +
      (job.isNew ? esc(F.textNew || 'New!') : '') + '</div></div>';
    await sleep(30);
    card.classList.remove('vs-hidden');
    play(F.soundTrade);
    await sleep(900);
    $('.vs-duo').classList.add('gift');
    await sleep(700);
    const st = document.querySelectorAll('.vs-duo .st');
    st[1].innerHTML = st[0].innerHTML;
    st[0].innerHTML = '';
    st[1].classList.add('won');
    $('.vs-caption').classList.add('on');
    await sleep(num(F.displaySeconds, 4) * 1000);
    card.classList.add('vs-hidden');
    await sleep(400);
    return;
  }
  $('.vs-title').textContent = F.textTradeDone || 'Trade complete!';
  // chacun montre ce qu'il donne, puis les étoiles changent de côté
  $('.vs-duo').innerHTML = itemHTML(a ? a.n : job.a, job.give) + '<div class="vs-arrow">⇄</div>' + itemHTML(b ? b.n : job.b, job.want);
  await sleep(30);
  card.classList.remove('vs-hidden');
  play(F.soundTrade);
  await sleep(900);
  $('.vs-duo').classList.add('swap');
  await sleep(400);
  ['.st', '.what'].forEach((sel) => {
    const els = document.querySelectorAll('.vs-duo ' + sel);
    const tmp = els[0].innerHTML; els[0].innerHTML = els[1].innerHTML; els[1].innerHTML = tmp;
  });
  await sleep(400);
  $('.vs-caption').classList.add('on');
  await sleep(num(F.displaySeconds, 4) * 1000);
  card.classList.add('vs-hidden');
  await sleep(400);
}

async function playBet(job) {
  const u = DATA.users[job.login];
  const card = $('#vs-card');
  resetCard('bet');
  card.style.setProperty('--tier', job.win ? '#3ddc97' : '#ff4d5e');
  $('.vs-duo').innerHTML = '<div class="vs-item in" style="width:auto"><div class="st spin" style="width:170px;height:170px">' +
    starVisual(job.id.i, job.id.rb, false) + '</div></div>';
  $('.vs-user').textContent = (u ? u.n : job.login) + ' ' + (F.textBets || 'bets') + ' ' + label(job.id);
  $('.vs-title').textContent = '…';
  $('.vs-caption').classList.add('on');
  await sleep(30);
  card.classList.remove('vs-hidden');
  play(F.soundBet);
  await sleep(2200);
  const st = $('.vs-duo .st');
  st.classList.remove('spin');
  st.classList.add(job.win ? 'won' : 'lost');
  $('.vs-title').classList.add(job.win ? 'win' : 'lose');
  $('.vs-title').textContent = job.win
    ? fill(F.textBetWin || 'WIN! +{n} box', { n: job.prize })
    : (F.textBetLose || 'Lost…');
  play(job.win ? F.soundReveal : F.soundLose);
  reply(job.win ? F.msgBetWin : F.msgBetLose, { user: u ? u.n : job.login, star: label(job.id), n: job.prize });
  await sleep(num(F.displaySeconds, 4) * 1000);
  card.classList.add('vs-hidden');
  await sleep(400);
}

async function playTop() {
  const top = ranking().slice(0, num(F.topCount, 5));
  if (!top.length) return;
  const first = firstComplete();
  const card = $('#vs-card');
  resetCard('top');
  card.style.setProperty('--tier', '#ffc531');
  $('.vs-user').textContent = '';
  $('.vs-title').textContent = F.textTop || 'Top collectors';
  $('.vs-list').innerHTML = top.map((u, i) =>
    '<div class="vs-row" style="animation-delay:' + (0.15 + i * 0.12) + 's">' +
      '<span class="rk">' + (i + 1) + '</span>' +
      '<span class="nm">' + esc(u.n) + (first === u ? '<small>' + esc(F.textFirstComplete || 'First to complete') + '</small>' : '') + '</span>' +
      '<span class="sc">' + foundCount(u) + '/12' + (rainbowCount(u) ? '<em>✦ ' + rainbowCount(u) + '</em>' : '') + '</span>' +
    '</div>').join('');
  await sleep(30);
  card.classList.remove('vs-hidden');
  $('.vs-caption').classList.add('on');
  await sleep(num(F.displaySeconds, 4) * 1000 + 2000);
  card.classList.add('vs-hidden');
  await sleep(400);
  $('.vs-list').innerHTML = '';
}

/* ---------- HUD : objectif communautaire + vitrine ---------- */
function renderGoal(count, reached) {
  const box = $('.hud-goal');
  if (!F.goalEnabled) return box.classList.add('vs-hidden');
  const target = num(F.goalTarget, 500);
  box.classList.remove('vs-hidden');
  $('.hg-text').textContent = (F.textGoal || 'Community goal') + ' · ' + (F.goalText || '');
  $('.hg-bar i').style.width = Math.min(100, (count / target) * 100) + '%';
  $('.hg-num').textContent = count + ' / ' + target + ' ' + (F.textGoalUnit || 'boxes');
  if (reached) {
    box.classList.remove('reached'); void box.offsetWidth; box.classList.add('reached');
    if (F.goalRepeat !== false) setTimeout(() => renderGoal(DATA.community.count, false), 4000);
  }
}
function pullScore(job) { return TIERS.indexOf(STARS[job.idx].tier) * 2 + (job.rb ? 5 : 0); }
function updateShowcase(job) {
  if (F.showcaseEnabled === false) return;
  const name = job.snap ? job.snap.n : job.login;
  const row = (lbl, j, who) =>
    '<span class="mini">' + starVisual(j.idx, j.rb, false) + '</span><span>' +
    '<span class="lb">' + esc(lbl) + '</span><br><span class="tx">' + esc(who) + ' · ' +
    esc((j.rb ? (F.textRainbow || 'Rainbow') + ' ' : '') + STARS[j.idx].name) + '</span></span>';
  lastPull = { job, who: name };
  if (!bestPull || pullScore(job) >= pullScore(bestPull.job)) bestPull = { job, who: name };
  $('.hs-last').innerHTML = row(F.textLast || 'Last pull', lastPull.job, lastPull.who);
  // la meilleure du live n'apparaît que si ce n'est pas la dernière tirée
  $('.hs-best').innerHTML = bestPull.job === job ? '' : row(F.textBest || 'Best of the stream', bestPull.job, bestPull.who);
  $('.hud-show').classList.remove('vs-hidden');
}

/* ---------- bannière + toast ---------- */
let bannerTimer = null;
function banner(html, seconds) {
  const b = $('#vs-banner');
  b.innerHTML = html;
  b.classList.remove('vs-hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('vs-hidden'), (seconds || 10) * 1000);
}
let toastTimer = null;
function toast(msg) {
  const t = $('#vs-toast');
  t.textContent = msg;
  t.classList.remove('vs-hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('vs-hidden'), 4500);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const escapeAttr = esc;
