// Прогон партии с акцентом на повреждённый крейсер + разбор журнала боя.
// Запуск: node tools/journal-analyze.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

function makeCtx2d() {
  const gradient = { addColorStop() {} };
  const noop = () => {};
  const ctx = {};
  for (const name of ['clearRect', 'fillRect', 'strokeRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'drawImage', 'setLineDash', 'fillText', 'strokeText', 'clip', 'rect']) ctx[name] = noop;
  ctx.createLinearGradient = () => gradient;
  ctx.createRadialGradient = () => gradient;
  ctx.measureText = text => ({ width: String(text).length * 5 });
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
  const localStorage = {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  };
  const sandbox = {
    document, console, localStorage,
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

async function run() {
  const { sandbox, elements } = buildSandbox();
  const api = sandbox.__CRUISERS_DEBUG__;
  const state = api.state;
  elements.beginBattleBtn.listeners.click[0]();

  // Сценарий «глупый отход»: повредить Витязь у восточного края и включить автоотход.
  const vitiaz = state.ships.find(s => s.id === 'p1');
  vitiaz.hp = Math.ceil(vitiaz.maxHp * 0.35);
  vitiaz.flooding = 2;
  vitiaz.x = 28; vitiaz.y = 18;
  const o = api.order('p1');
  o.duty = 'individual';
  o.damageControl = 'withdraw';
  o.speed = 'fast';
  o.range = 'far';
  o.route = [{ x: 36, y: 18 }, { x: 38, y: 22 }]; // курс НА ост — ловушка старой логики
  o.next = 0;
  vitiaz.autoWithdraw = false;

  const track = [];
  for (let t = 0; t < 8 && !state.done; t++) {
    const before = { x: vitiaz.x, y: vitiaz.y, hp: vitiaz.hp, aw: vitiaz.autoWithdraw };
    await api.resolveOrders();
    track.push({
      turn: state.turn - 1,
      x: vitiaz.x, y: vitiaz.y, hp: vitiaz.hp,
      autoWithdraw: vitiaz.autoWithdraw,
      dx: vitiaz.x - before.x,
      dy: vitiaz.y - before.y
    });
  }

  const journal = api.persistBattleJournal(state.lastOutcome || 'probe');
  const anomalies = journal.anomalies || [];
  const withdrawSteps = (journal.log || []).filter(e => e.kind === 'withdraw-step' && e.shipId === 'p1');
  const eastSteps = withdrawSteps.filter(e => e.dx > 0);
  const heal = (journal.hpLedger?.p1?.events || []).filter(e => e.delta > 0);
  const underFireRepair = (journal.log || []).filter(e => e.kind === 'anomaly' && /ремонт|под огнём|сближается/.test(e.text));

  console.log('=== Трек «Витязь» (ожидаем уход на вест, x↓) ===');
  for (const row of track) {
    console.log(`ход ${row.turn}: (${row.x},${row.y}) Δ${row.dx},${row.dy} HP ${row.hp} auto=${row.autoWithdraw}`);
  }
  console.log('\n=== Леджер HP ===');
  for (const [id, row] of Object.entries(journal.hpLedger || {})) {
    console.log(`${row.name}: −${row.lost} / +${row.healed}`);
    for (const e of (row.events || []).slice(0, 12)) console.log(`  х${e.turn} ${e.delta > 0 ? '+' : ''}${e.delta} ${e.reason}`);
  }
  console.log('\n=== Нелогичности журнала ===');
  console.log(anomalies.length ? anomalies.join('\n') : '(нет)');
  console.log('\n=== Шаги отхода на ост (баг) ===', eastSteps.length);
  console.log('Ремонт/аномалии под огнём:', underFireRepair.length);
  console.log('Восстановления HP Витязя:', heal.map(e => `х${e.turn}+${e.delta}(${e.reason})`).join(', ') || 'нет');

  const movedEastWhileWithdraw = track.some(r => r.autoWithdraw && r.dx > 0);
  if (movedEastWhileWithdraw) {
    console.error('\nFAIL: крейсер при автоотходе ушёл на ост');
    process.exitCode = 1;
  } else {
    console.log('\nOK: автоотход не уводит на ост к противнику');
  }

  const outPath = path.join(root, 'tools', 'last-journal-dump.json');
  fs.writeFileSync(outPath, JSON.stringify(journal, null, 2));
  console.log('Дамп:', outPath);
}

run().catch(err => { console.error(err); process.exit(1); });
