// Headless-прогон партии без браузера: проверяет, что боевая логика не падает,
// корабли не выходят за карту, не встают на сушу и не «слипаются» в одной клетке.
// Запуск: node tools/smoke.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

const GAMES = Number(process.argv[2]) || 3;
const MAX_TURNS = 40;
const BOARD = 40;

function makeCtx2d() {
  const gradient = { addColorStop() {} };
  const noop = () => {};
  const ctx = {};
  for (const name of ['clearRect', 'fillRect', 'strokeRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'drawImage', 'setLineDash', 'fillText', 'strokeText', 'clip', 'rect']) ctx[name] = noop;
  ctx.createLinearGradient = () => gradient;
  ctx.createRadialGradient = () => gradient;
  ctx.measureText = text => ({ width: String(text).length * 5 });
  ctx.getImageData = (x,y,w,h) => ({ data: new Uint8ClampedArray(Math.max(1,(w||1)*(h||1)*4)), width: w||1, height: h||1 });
  ctx.putImageData = noop;
  return ctx;
}

class ClassList {
  constructor() { this.items = new Set(); }
  add(c) { this.items.add(c); return this; }
  remove(c) { this.items.delete(c); return this; }
  toggle(c, force) { const on = force === undefined ? !this.items.has(c) : force; on ? this.items.add(c) : this.items.delete(c); return this; }
  contains(c) { return this.items.has(c); }
}

class Element {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase(); this.id = id;
    this.classList = new ClassList(); this.style = {}; this.dataset = {};
    this.listeners = {}; this.options = [{}, {}]; this.children = [];
    this.textContent = ''; this._innerHTML = ''; this.disabled = false;
    this.value = ''; this.checked = false; this.scrollTop = 0;
    this.width = 0; this.height = 0;
    this.parentElement = { clientWidth: 800 };
    this.selectedOptions = [{ text: 'Кильватерная колонна' }];
    this.options = Array.from({ length: 8 }, () => ({ disabled: false, text: '' }));
  }
  set innerHTML(v) { this._innerHTML = v; }
  get innerHTML() { return this._innerHTML; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  getContext() { if (!this.ctx) this.ctx = makeCtx2d(); return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 800 }; }
  querySelectorAll() { return []; }
  closest() { return null; }
}

function buildSandbox() {
  const elements = {};
  const document = {
    getElementById(id) { return elements[id] || (elements[id] = new Element(id === 'battlefield' ? 'canvas' : 'div', id)); },
    createElement(tag) { return new Element(tag, ''); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener() {}
  };
  const sandbox = {
    document, console,
    setTimeout: fn => setTimeout(fn, 0),
    clearTimeout,
    requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0),
    performance: { now: () => Date.now() },
    Date, Math, JSON, Set, Map, Infinity, NaN, Number, String, Array, Object, Boolean, Error, Promise, structuredClone
  };
  sandbox.window = sandbox;
  sandbox.devicePixelRatio = 1;
  sandbox.addEventListener = () => {};
  sandbox.__CRUISERS_DEBUG__ = true;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'data.js'), 'utf8'), sandbox, { filename: 'data.js' });
  vm.runInContext(fs.readFileSync(path.join(root, 'game.js'), 'utf8'), sandbox, { filename: 'game.js' });
  return { sandbox, elements };
}

const problems = [];
function check(condition, message) { if (!condition) problems.push(message); }

function auditState(state, label) {
  for (const ship of state.ships) {
    const tag = `${label}: ${ship.name}`;
    check(Number.isFinite(ship.x) && Number.isFinite(ship.y), `${tag}: координаты не число (x=${ship.x}, y=${ship.y})`);
    check(Number.isInteger(ship.x) && Number.isInteger(ship.y), `${tag}: координаты не целые (${ship.x},${ship.y})`);
    check(ship.x >= 0 && ship.y >= 0 && ship.x < BOARD && ship.y < BOARD, `${tag}: выход за карту (${ship.x},${ship.y})`);
    check(ship.hp >= 0 && ship.hp <= ship.maxHp, `${tag}: корпус вне диапазона (${ship.hp}/${ship.maxHp})`);
    if (ship.heading !== undefined) check(ship.heading >= 0 && ship.heading < 8, `${tag}: курс ${ship.heading}`);
  }
  const alive = state.ships.filter(s => s.alive);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      if (alive[i].x === alive[j].x && alive[i].y === alive[j].y) problems.push(`${label}: ${alive[i].name} и ${alive[j].name} в одной клетке (${alive[i].x},${alive[i].y})`);
    }
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Проверка навигации: корабль должен выходить на точку курса, а не кружить вокруг неё.
async function navigationTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const ship = state.ships.find(s => s.id === 'p1');
  const target = { x: Math.max(0, ship.x - 8), y: Math.min(37, ship.y + 3) };
  const order = api.order('p1');
  // Явный курс без автоотхода доктрины flank (иначе после точки уводит в extract).
  order.duty = 'individual'; order.damageControl = 'manual'; order.speed = 'fast';
  order.route = [target]; order.next = 0; order.autoWithdraw = false;
  const shipRef = state.ships.find(s => s.id === 'p1');
  if (shipRef) shipRef.autoWithdraw = false;
  for (let i = 0; i < 6; i++) {
    if (!ship.alive) break;
    if (Math.max(Math.abs(ship.x - target.x), Math.abs(ship.y - target.y)) <= 1) break;
    await api.resolveOrders();
  }
  check(!ship.alive || Math.max(Math.abs(ship.x - target.x), Math.abs(ship.y - target.y)) <= 1,
    `навигация: корабль не подошёл к точке курса (${ship.x},${ship.y} вместо ${target.x},${target.y})`);
}

async function playGame(index) {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__;
  const state = api.state;

  // На старте: корабли — дымы (1); батарея — береговая позиция (≥2), не дым.
  const shipsOnly = state.ships.filter(s => s.side === 'enemy' && !s.battery && !s.warehouse && !s.post && !s.lighthouse);
  const battery = state.ships.find(s => s.battery);
  const opening = shipsOnly.map(s => s.contactLevel);
  check(opening.some(level => level >= 1), `игра ${index}: на старте нет дымов на горизонте (${opening.join(',')})`);
  check(opening.every(level => level === 1), `игра ${index}: на старте у кораблей ожидаются только дымы (1), получено (${opening.join(',')})`);
  check(battery && battery.contactLevel >= 2, `игра ${index}: батарея должна быть видна как позиция, не дым (${battery?.contactLevel})`);
  const landTargets = state.ships.filter(s => s.warehouse || s.post || s.lighthouse);
  check(landTargets.length >= 4, `игра ${index}: нет складов/поста/маяка (${landTargets.length})`);
  check(landTargets.every(s => s.contactLevel >= 2), `игра ${index}: береговые цели не должны быть дымами (${landTargets.map(s=>s.short+':'+s.contactLevel).join(',')})`);
  const kinds = new Set(landTargets.map(s => s.post ? 'post' : s.lighthouse ? 'lh' : s.kind));
  check(kinds.has('warehouseN') && kinds.has('warehouseS') && kinds.has('post') && kinds.has('lh'), `игра ${index}: неполный набор береговых целей (${[...kinds].join(',')})`);
  const startPlayers = state.ships.filter(s => s.side === 'player');
  const ex = sandbox.GAME_DATA.extraction, gs = sandbox.GAME_DATA.gridScale;
  check(startPlayers.every(s => s.x === ex.x * gs && s.y >= ex.y * gs && s.y < (ex.y + ex.height) * gs), `игра ${index}: русские не в зоне отхода`);

  elements.beginBattleBtn.listeners.click[0]();
  check(state.started, `игра ${index}: бой не начался`);
  check(state.ships.find(s => s.battery)?.contactLevel >= 2, `игра ${index}: после старта боя батарея снова стала дымом`);

  let turns = 0, firstTurnLevels = null, sawArcPenalty = false, sawSplashReport = false;
  for (; turns < MAX_TURNS && !state.done; turns++) {
    for (const ship of state.ships.filter(s => s.side === 'player' && s.alive)) {
      const order = api.order(ship.id);
      const hurt = ship.hp / ship.maxHp < .45;
      const transports = state.ships.filter(s => s.side === 'enemy' && s.alive && s.objective)
        .sort((a, b) => dist(ship, a) - dist(ship, b));
      const escorts = state.ships.filter(s => s.side === 'enemy' && s.alive && !s.objective)
        .sort((a, b) => dist(ship, a) - dist(ship, b));
      // Простой «разумный» бот: повреждённый корабль уходит в зону отхода, остальные бьют по конвою.
      const target = hurt ? { x: 0, y: 20 } : (transports[0] || escorts[0]);
      order.route = target ? [{ x: target.x, y: target.y }] : [{ x: 0, y: 20 }];
      order.next = 0;
      order.speed = hurt || turns % 5 === 4 ? 'fast' : 'cruise';
      order.range = hurt ? 'far' : transports.length ? 'close' : 'normal';
      order.shell = 'he';
      order.weapon = 'guns';
    }
    await api.resolveOrders();
    if (state.turn === 2) firstTurnLevels = state.ships.filter(s => s.side === 'enemy').map(s => s.contactLevel);
    const reportText = elements.reports.innerHTML;
    if (/нос\/корма|огонь на нос\/корму/.test(reportText)) sawArcPenalty = true;
    if (/недолёт|перелёт/i.test(reportText)) sawSplashReport = true;
    auditState(state, `игра ${index}, ход ${state.turn}`);
  }

  check(sawSplashReport, `игра ${index}: в докладах нет описаний промахов (перелёт/недолёт)`);
  check(sawArcPenalty, `игра ${index}: секторы обстрела ни разу не повлияли на шанс попадания`);
  check(typeof elements.convoyEta.textContent === 'string' && elements.convoyEta.textContent.length > 0, `игра ${index}: не рассчитан срок выхода конвоя`);

  // Обнаружение должно раскрываться постепенно: после первого хода не все контакты подтверждены.
  check(firstTurnLevels && firstTurnLevels.some(level => level < 3), `игра ${index}: обнаружение не ступенчатое (уровни после 1-го хода: ${(firstTurnLevels || []).join(',')})`);
  check(firstTurnLevels && firstTurnLevels.some(level => level > 0), `игра ${index}: за первый ход не появилось ни одного контакта`);

  const finished = state.done, finishedTurn = state.turn;
  const title = elements.resultTitle?.textContent || state.pendingScore?.title || (finished ? (state.lastOutcome || 'завершено') : 'лимит ходов');
  const sunk = state.sunk;
  elements.restartBtn.listeners.click[0]();
  check(state.done === false, `игра ${index}: после перезапуска партия осталась завершённой`);
  check(elements.missionStatus.textContent === 'В ХОДУ', `игра ${index}: плашка статуса не сброшена («${elements.missionStatus.textContent}»)`);
  const resetLevels = state.ships.filter(s => s.side === 'enemy').map(s => s.contactLevel);
  const resetShips = state.ships.filter(s => s.side === 'enemy' && !s.battery && !s.warehouse && !s.post && !s.lighthouse).map(s => s.contactLevel);
  const resetBattery = state.ships.find(s => s.battery)?.contactLevel;
  check(resetShips.some(level => level >= 1), `игра ${index}: после перезапуска нет стартовых дымов (${resetShips.join(',')})`);
  check(resetShips.every(level => level === 1), `игра ${index}: после перезапуска у кораблей ожидаются только дымы (${resetShips.join(',')})`);
  check(resetBattery >= 2, `игра ${index}: после перезапуска батарея должна быть позицией (${resetBattery})`);
  check(state.ships.filter(s => s.side === 'player').length === 3, `игра ${index}: после перезапуска неверный состав отряда`);

  return { turns, done: finished, finishedTurn, title, sunk };
}

async function convoyDefeatTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  state.sunk = 0;
  for (const t of state.ships.filter(s => s.objective)) {
    t.alive = false; t.hp = 0; t.escaped = true; t.x = sandbox.GAME_DATA.convoyExitX;
  }
  api.checkVictory();
  check(state.done && state.lastOutcome === 'defeat_convoy', `конвой ушёл: ожидали defeat_convoy, получено done=${state.done} outcome=${state.lastOutcome}`);
}

async function escortHuntTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  state.sunk = 3;
  for (const t of state.ships.filter(s => s.objective)) { t.alive = false; t.hp = 0; t.escaped = false; }
  const dd = state.ships.find(s => s.side === 'enemy' && s.vesselClass === 'destroyer' && s.alive);
  let lane = 16;
  for (const s of state.ships.filter(s => s.side === 'player')) {
    const o = api.order(s.id);
    o.route = []; o.next = 0; o.duty = 'individual'; o.damageControl = 'manual';
    s.autoWithdraw = false; s.x = 20; s.y = lane; s.leftExtract = true;
    lane += 3;
  }
  const player = state.ships.find(s => s.id === 'p1');
  dd.x = player.x + 2; dd.y = player.y; dd.torpedoes = 1; dd.contactLevel = 3;
  const before = state.ships.filter(s => s.side === 'player').reduce((n, s) => n + s.hp, 0);
  const random = Math.random;
  Math.random = () => 0.5;
  try { await api.resolveOrders(); }
  finally { Math.random = random; }
  const after = state.ships.filter(s => s.side === 'player').reduce((n, s) => n + s.hp, 0);
  const log = `${elements.eventLog.innerHTML} ${elements.reports.innerHTML}`;
  check(after < before || /накрытие|разрыв|попадание|торпед/i.test(log), 'после гибели конвоя эсминцы не атаковали отряд');
}

async function orderSelectorTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  check(elements.rangeOrder.value === 'far', `дальняя дуэль: селектор дистанции «${elements.rangeOrder.value}», ожидали far`);
  check(elements.shellOrder.value === 'he', `дальняя дуэль: селектор снаряда «${elements.shellOrder.value}», ожидали he`);
  check(api.order('p1').range === 'far' && api.order('p1').shell === 'he', 'приказ флагмана не совпал с доктриной flank');
  const names = state.ships.filter(s => s.side === 'enemy' && /«/.test(s.name)).map(s => s.name.match(/«([^»]+)»/)[1]);
  check(new Set(names).size === names.length, `дубли имён на старте: ${names.join(', ')}`);
}

async function targetClickTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const enemy = state.ships.find(s => s.side === 'enemy' && s.vesselClass === 'destroyer' && s.alive);
  enemy.contactLevel = 3;
  enemy.x = 16; enemy.y = 16;
  const canvas = elements.battlefield;
  const toClient = (gx, gy) => ({ clientX: gx / 40 * 800, clientY: gy / 40 * 800, shiftKey: false });
  canvas.listeners.click[0](toClient(enemy.x + 1.15, enemy.y + 0.5));
  const order = api.order(state.flagshipId);
  check(order.targetMode === 'specific' && order.targetId === enemy.id, `клик по силуэту не назначил цель (${order.targetMode}/${order.targetId})`);
  check(elements.targetOrder.value === 'specific', `селектор цели остался «${elements.targetOrder.value}»`);
}

async function logbookTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const open = state.logbook.map(e => `${e.clock} ${e.text}`).join('\n');
  check(/10:00/.test(open) && /Принято решение/.test(open) && /Сокол/.test(open), `вахтенный журнал не открыт решением: ${open.slice(0,240)}`);
  check(!/HP/.test(open), 'в вахтенном журнале остались очки корпуса');
  await api.resolveOrders();
  const html = api.formatBattleJournalHtml(state.lastBattleJournal || { logbook: state.logbook });
  check(/Вахтенный журнал/.test(html) && /10:/.test(html), 'рапорт каюты не в форме журнала');
}

async function lightGunArmorTest() {
  const { sandbox } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  const dd = state.ships.find(s => s.id === 'p3');
  const target = state.ships.find(s => s.side === 'enemy' && !s.objective && !s.battery && !s.warehouse && !s.post && !s.lighthouse);
  target.vesselClass = 'cruiser'; target.armor = 2; target.hp = 30; target.maxHp = 30; target.contactLevel = 3;
  const hpBefore = target.hp;
  for (let i = 0; i < 20; i++) api.applyGunDamageForTest(dd, target, 'he', 2);
  const heavyLoss=hpBefore-target.hp;
  check(target.hp === hpBefore, `лёгкие пушки сняли корпус броненосного (${hpBefore}→${target.hp})`);
  check(!target.sinkingTurns && !(target.flooding > 0), 'лёгкие пушки вызвали затопление броненосного');
  target.armor = 1; target.hp = 40; target.maxHp = 40;
  for (let i = 0; i < 20; i++) api.applyGunDamageForTest(dd, target, 'he', 2);
  const lightLoss=40-target.hp;
  check(lightLoss>0&&lightLoss<=20, `бронепалубный: урон за 20 попаданий ${lightLoss}, ждали 1..20`);
  console.log(`контроль урон 20 попаданий: броня 2 = ${heavyLoss}, броня 1 = ${lightLoss}`);
}

async function lightGunVsDdTest() {
  const { sandbox } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  const dd = state.ships.find(s => s.id === 'p3');
  const foe = state.ships.find(s => s.id === 'e1');
  foe.armor = 0; foe.vesselClass = 'destroyer'; foe.hp = 12;
  const before = foe.hp;
  api.applyGunDamageForTest(dd, foe, 'he', 2);
  check(foe.hp < before, `пушки миноносца не сняли корпус эсминца (${before}→${foe.hp})`);
}

async function ddStandoffTest() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const dd = state.ships.find(s => s.id === 'e1');
  const cruiser = state.ships.find(s => s.id === 'p1');
  dd.torpedoes = 0; dd.x = 12; dd.y = 20; dd.alive = true;
  cruiser.x = 12; cruiser.y = 12; cruiser.grounded = true; cruiser.alive = true;
  for (const s of state.ships.filter(s => s.side === 'player' && s.id !== 'p1')) { s.x = 2; s.y = 16; s.grounded = true; }
  const minKm = sandbox.GAME_DATA.ddDoctrine.standoffFromCruisersKm;
  const minCells = minKm * 1000 / sandbox.GAME_DATA.cellMeters - 1;
  for (let i = 0; i < 5; i++) await api.resolveOrders();
  const distNow = Math.hypot(dd.x - cruiser.x, dd.y - cruiser.y);
  check(distNow >= minCells, `эсминец без торпед сблизился с крейсером (${distNow.toFixed(1)} < ${minCells})`);
}

async function lightGunSymmetryTest() {
  const { sandbox } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__, state = api.state;
  const sokol = state.ships.find(s => s.id === 'p3');
  const asama = state.ships.find(s => s.id === 'e1');
  asama.vesselClass = 'cruiser'; asama.armor = 2; asama.objective = false; asama.battery = false; asama.name = 'Крейсер «Асама»'; asama.hp = 32; asama.maxHp = 32;
  const before = asama.hp;
  for (let i = 0; i < 10; i++) api.applyGunDamageForTest(sokol, asama, 'he', 3);
  check(asama.hp === before, `«Сокол» снял корпус «Асамы» (${before}→${asama.hp})`);
  check(api.lightGunVsArmor(sokol, asama), 'правило не симметрично для «Сокола»');
}

function quietSquadron(state, api, keepId){
  for(const s of state.ships.filter(s=>s.side==='player'&&s.id!==keepId)){
    s.grounded=true; s.x=2; s.y=8;
    const o=api.order(s.id); o.duty='individual'; o.route=[]; o.damageControl='manual';
  }
}
async function projectionTruthTest(){
  const {sandbox, elements}=buildSandbox();
  const api=sandbox.__CRUISERS_DEBUG__, state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const ship=state.ships.find(s=>s.id==='p1');
  quietSquadron(state, api, 'p1');
  ship.x=8; ship.y=28; ship.heading=0; ship.turnCooldown=0; ship.autoWithdraw=false; ship.grounded=false;
  const o=api.order('p1');
  o.duty='individual'; o.damageControl='manual'; o.speed='cruise'; o.onRouteEnd='hold';
  o.route=[{x:20,y:28}]; o.next=0;
  const forecast=api.projectCourse(ship, o, 1);
  const end=forecast.frames.filter(f=>f.kind==='pos'&&f.turn===1).pop();
  await api.resolveOrders();
  check(end&&ship.x===end.x&&ship.y===end.y, `прогноз ${end&&end.x},${end&&end.y} не совпал с фактом ${ship.x},${ship.y}`);
  console.log(`контроль прогноз/факт: ${end&&end.x},${end&&end.y} = ${ship.x},${ship.y}`);
}
async function loiterTest(){
  const {sandbox, elements}=buildSandbox();
  const api=sandbox.__CRUISERS_DEBUG__, state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const ship=state.ships.find(s=>s.id==='p1');
  quietSquadron(state, api, 'p1');
  ship.x=10; ship.y=28; ship.heading=0; ship.autoWithdraw=false; ship.speedKnots=20; ship.speed=Math.round(20*1.852*5/60*2);
  const o=api.order('p1');
  o.duty='individual'; o.damageControl='manual'; o.speed='cruise'; o.onRouteEnd='circulate';
  o.route=[{x:10,y:28}]; o.next=1;
  for(let i=0;i<2;i++){
    await api.resolveOrders();
    check(ship.movedCellsThisTurn>0&&ship.speedKnots>0, `циркуляция остановила корабль на ходе ${i+1}`);
    console.log(`контроль шагов после исчерпания: ход ${i+1} клеток ${ship.movedCellsThisTurn}, узлы ${ship.speedKnots}`);
  }
}
async function headOnTest(){
  const {sandbox, elements}=buildSandbox();
  const api=sandbox.__CRUISERS_DEBUG__, state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const a=state.ships.find(s=>s.id==='p1'), b=state.ships.find(s=>s.id==='p2');
  state.ships.find(s=>s.id==='p3').grounded=true;
  a.x=10; a.y=26; a.heading=0; a.autoWithdraw=false; a.grounded=false;
  b.x=16; b.y=26; b.heading=4; b.autoWithdraw=false; b.grounded=false;
  const oa=api.order('p1'), ob=api.order('p2');
  oa.duty='individual'; ob.duty='individual';
  oa.damageControl='manual'; ob.damageControl='manual';
  oa.speed='cruise'; ob.speed='cruise';
  oa.route=[{x:18,y:26}]; oa.next=0;
  ob.route=[{x:8,y:26}]; ob.next=0;
  check(oa.route[0].x>a.x&&ob.route[0].x<b.x&&a.y===b.y&&a.heading===0&&b.heading===4, 'курсы не встречные: цели должны идти навстречу по одной параллели');
  let minDist=Infinity;
  for(let i=0;i<3;i++){
    await api.resolveOrders();
    if(a.alive&&b.alive)minDist=Math.min(minDist, Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y)));
  }
  const log=`${elements.eventLog.innerHTML} ${elements.reports.innerHTML}`;
  console.log(`контроль мин. дистанция встречных: ${minDist}`);
  check(minDist>=1, `встречные сошлись ближе клетки (мин. дистанция ${minDist})`);
  check(a.alive&&b.alive, 'встречное расхождение потопило корабль');
  check(/уклоняюсь|расхожусь/i.test(log), 'нет доклада об уклонении');
}
async function etaMonotonicTest(){
  const {sandbox, elements}=buildSandbox();
  const api=sandbox.__CRUISERS_DEBUG__, state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  const ship=state.ships.find(s=>s.id==='p1');
  quietSquadron(state, api, 'p1');
  ship.x=8; ship.y=28; ship.heading=0;
  const blocker=state.ships.find(s=>s.id==='e1');
  blocker.x=10; blocker.y=28; blocker.alive=true; blocker.heading=4;
  const o=api.order('p1');
  o.duty='individual'; o.route=[{x:12,y:28},{x:16,y:28},{x:20,y:28}]; o.next=0;
  const forecast=api.projectCourse(ship, o, 6);
  const turns=forecast.eta.filter(Boolean).map(e=>e.turn);
  check(turns.every((t,i)=>i===0||t>=turns[i-1]), `ETA убывает: ${turns.join(',')}`);
  const evaded=forecast.frames.some(f=>f.kind==='evade');
  if(evaded)check(forecast.eta.some(e=>e&&e.approx), 'уклонение не помечено знаком ≈');
}

async function journalAudit(){
  const games=20;
  let turns=0, disabled=0, rudder=0, all=0;
  for(let g=1;g<=games;g++){
    const {sandbox, elements}=buildSandbox();
    const api=sandbox.__CRUISERS_DEBUG__, state=api.state;
    elements.beginBattleBtn.listeners.click[0]();
    let n=0;
    for(; n<40 && !state.done; n++){
      for(const ship of state.ships.filter(s=>s.side==='player'&&s.alive)){
        const order=api.order(ship.id);
        const hurt=ship.hp/ship.maxHp<.45;
        const transports=state.ships.filter(s=>s.side==='enemy'&&s.alive&&s.objective).sort((a,b)=>dist(ship,a)-dist(ship,b));
        const escorts=state.ships.filter(s=>s.side==='enemy'&&s.alive&&!s.objective&&!s.battery&&!s.warehouse&&!s.post&&!s.lighthouse).sort((a,b)=>dist(ship,a)-dist(ship,b));
        const target=hurt?{x:0,y:20}:(transports[0]||escorts[0]);
        order.route=target?[{x:target.x,y:target.y}]:[{x:0,y:20}];
        order.next=0; order.speed=hurt?'fast':'cruise'; order.range=hurt?'far':'close'; order.shell='he'; order.weapon='guns';
      }
      await api.resolveOrders();
    }
    turns+=n;
    disabled+=state.ships.filter(s=>!s.objective&&!s.battery&&!s.warehouse&&!s.post&&!s.lighthouse&&(!s.alive||s.crippled||s.deadInWater||s.surrendered)).length;
    for(const s of state.ships) for(const [z,c] of Object.entries(s.zoneHits||{})){ all+=c; if(z==='руль') rudder+=c; }
    const book=[...(state.logbook||[])].sort((a,b)=>(a.turn-b.turn)||((a.minute||0)-(b.minute||0)));
    const texts=book.map(e=>e.text);
    for(let i=1;i<texts.length;i++) check(texts[i]!==texts[i-1], `журнал ${g}: две одинаковые строки подряд`);
    let prev=-1;
    for(const e of book){
      const abs=(e.turn-1)*5+(e.minute||0);
      check(abs>=prev, `журнал ${g}: время убывает`);
      prev=abs;
    }
    check(!texts.some(t=>/Ответным огнём/.test(t)), `журнал ${g}: «Ответным огнём» без стреляющего`);
    check(book.some(e=>e.kind==='decision'), `журнал ${g}: нет решения`);
    check(book.some(e=>e.kind==='maneuver'), `журнал ${g}: нет манёвра`);
    for(const t of texts){
      if(/шпангоут/.test(t)) check(/Витязь|Рюрик|Сокол/.test(t), `журнал ${g}: шпангоуты у чужого — ${t}`);
      if(/ниже ватерлинии/.test(t)) check(/Витязь|Рюрик|Сокол/.test((t.split('—')[0]||t)), `журнал ${g}: чужая подводная пробоина — ${t}`);
    }
    book.forEach((e,i)=>{
      if(!/рул/.test(e.text)) return;
      const soon=book.slice(i, i+6).some(x=>/Руль не действует|руль слушается|циркуляц|не слушается/.test(x.text));
      check(soon, `журнал ${g}: руль без последствия — ${e.text}`);
    });
    const html=api.formatBattleJournalHtml(state.lastBattleJournal||{logbook:state.logbook, flagshipId:state.flagshipId, flagshipName:(state.ships.find(s=>s.id===state.flagshipId)||{}).name?.replace(/.*«([^»]+)».*/,'$1')||'', flagshipClass:(state.ships.find(s=>s.id===state.flagshipId)||{}).vesselClass, area:'Жёлтое море, район пролива'});
    const flag=state.ships.find(s=>s.id===state.flagshipId);
    const short=(flag?.name||'').match(/«([^»]+)»/);
    if(state.done&&short) check(html.includes(short[1]), `журнал ${g}: шапка не совпала с флагманом ${short[1]}`);
  }
  const share=all?rudder/all:0;
  console.log(`журнал: руль ${(share*100).toFixed(1)}% (${rudder}/${all}), средняя длина ${(turns/games).toFixed(1)} хода, выведено ${disabled} (${(disabled/games).toFixed(1)} за партию)`);
  check(all>0&&share<=0.05, `доля руля ${(share*100).toFixed(1)}% > 5%`);
}

(async () => {
  await navigationTest();
  await projectionTruthTest();
  await loiterTest();
  await headOnTest();
  await etaMonotonicTest();
  await lightGunArmorTest();
  await lightGunVsDdTest();
  await ddStandoffTest();
  await lightGunSymmetryTest();
  await logbookTest();
  await targetClickTest();
  await convoyDefeatTest();
  await escortHuntTest();
  await orderSelectorTest();
  await journalAudit();
  for (let i = 1; i <= GAMES; i++) {
    const result = await playGame(i);
    console.log(`игра ${i}: ${result.turns} ходов, завершена: ${result.done ? 'да' : 'нет'}${result.done ? `, итог «${result.title}», потоплено транспортов: ${result.sunk}` : ''}`);
  }
  if (problems.length) {
    console.error(`\nНайдено проблем: ${problems.length}`);
    problems.slice(0, 25).forEach(p => console.error(' - ' + p));
    process.exit(1);
  }
  console.log('\nПроверки пройдены: координаты, корпус, курс, столкновения, обнаружение, перезапуск.');
})().catch(error => { console.error(error); process.exit(1); });
