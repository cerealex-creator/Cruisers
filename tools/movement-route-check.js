// Курс не стирается в зоне отхода; повторный выход на ост работает; ближние точки не «съедаются» уходом в сторону.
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
  constructor(){ this.items=new Set(); }
  add(c){ this.items.add(c); return this; }
  remove(c){ this.items.delete(c); return this; }
  toggle(){ return this; }
  contains(c){ return this.items.has(c); }
}
class Element {
  constructor(tag='div',id=''){
    this.tagName=tag.toUpperCase(); this.id=id; this.classList=new ClassList(); this.style={}; this.dataset={};
    this.listeners={}; this.children=[]; this.textContent=''; this._innerHTML=''; this.disabled=false;
    this.value=''; this.checked=false; this.scrollTop=0; this.width=0; this.height=0;
    this.parentElement={clientWidth:800}; this.selectedOptions=[{text:'x'}];
    this.options=Array.from({length:8},()=>({disabled:false,text:''}));
  }
  set innerHTML(v){ this._innerHTML=v; } get innerHTML(){ return this._innerHTML; }
  addEventListener(t,f){ (this.listeners[t]=this.listeners[t]||[]).push(f); }
  getContext(){ return this.ctx||(this.ctx=makeCtx2d()); }
  getBoundingClientRect(){ return {left:0,top:0,width:800,height:800}; }
  querySelectorAll(){ return []; }
  closest(){ return null; }
}
function build() {
  const elements={};
  const document={
    getElementById(id){ return elements[id]||(elements[id]=new Element(id==='battlefield'?'canvas':'div',id)); },
    createElement(t){ return new Element(t); },
    querySelectorAll(sel){
      if(sel.includes('doctrine')){ const e=new Element('input'); e.value='flank'; e.checked=true; return [e]; }
      if(sel.includes('ddMission')){ const e=new Element('input'); e.value='scout'; e.checked=true; return [e]; }
      return [];
    },
    querySelector(sel){
      if(sel==='.app') return elements.app||(elements.app=new Element('div','app'));
      return document.querySelectorAll(sel)[0]||null;
    },
    addEventListener(){}
  };
  const localStorage={ _d:{}, getItem(k){ return this._d[k]??null; }, setItem(k,v){ this._d[k]=String(v); } };
  const sandbox={
    document, console, localStorage,
    setTimeout:fn=>setTimeout(fn,0), clearTimeout,
    requestAnimationFrame:fn=>setTimeout(()=>fn(Date.now()),0),
    performance:{now:()=>Date.now()},
    Date, Math, JSON, Set, Map, Infinity, NaN, Number, String, Array, Object, Boolean, Error, Promise, structuredClone,
    devicePixelRatio:1, addEventListener(){}, __CRUISERS_DEBUG__:true
  };
  sandbox.window=sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root,'data.js'),'utf8'),sandbox,{filename:'data.js'});
  vm.runInContext(fs.readFileSync(path.join(root,'game.js'),'utf8'),sandbox,{filename:'game.js'});
  return {elements, api:sandbox.__CRUISERS_DEBUG__, state:sandbox.__CRUISERS_DEBUG__.state};
}

function fail(msg){ console.error('FAIL:', msg); process.exitCode=1; }

(async()=>{
  // 1) После возврата в зону отхода новый курс на ост исполняется, точки не стираются.
  const A=build();
  A.elements.beginBattleBtn.listeners.click[0]();
  const ship=A.state.ships.find(s=>s.id==='p1');
  const o=A.api.order('p1');
  ship.x=8; ship.y=14; ship.leftExtract=true;
  A.api.checkVictory();
  ship.x=2; ship.y=14;
  A.api.checkVictory();
  if(!A.state.extractedIds.includes('p1')) fail('expected extracted after return');
  o.route=[{x:14,y:14},{x:20,y:14}]; o.next=0; o.damageControl='manual'; ship.autoWithdraw=false;
  const before=JSON.stringify(o.route);
  await A.api.resolveOrders();
  if(ship.x<=3) fail(`expected sortie east, stayed at ${ship.x},${ship.y}`);
  if(!o.route.length) fail(`route wiped after sortie; was ${before}`);
  console.log('OK: re-entry allows eastbound course', ship.x, ship.y, 'route left', o.route.length-o.next);

  // 2) Обычный ход с курсом — корабль двигается, точки остаются.
  const B=build();
  B.elements.beginBattleBtn.listeners.click[0]();
  const s2=B.state.ships.find(s=>s.id==='p1');
  const o2=B.api.order('p1');
  o2.route=[{x:12,y:14},{x:18,y:14}]; o2.next=0; o2.damageControl='manual';
  const x0=s2.x;
  await B.api.resolveOrders();
  if(s2.x<=x0) fail(`flagship did not advance east (${x0}→${s2.x})`);
  if(o2.route.length<2) fail('route points disappeared after first turn');
  console.log('OK: first turn follows course', x0, '→', s2.x);

  // 3) Все здоровые в зоне без «остаться» — автозавершение (не тир в зелёной полосе).
  const C=build();
  C.elements.beginBattleBtn.listeners.click[0]();
  C.state.sunk=2;
  for(const t of C.state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  let y=10;
  for(const s of C.state.ships.filter(s=>s.side==='player'&&s.alive)){
    s.x=2; s.y=y; s.leftExtract=true; s.grounded=false; s.deadInWater=false; s.surrendered=false;
    s.crippled=false; s.flooding=0; s.fireTurns=0; s.hp=s.maxHp;
    if(!C.state.extractedIds.includes(s.id))C.state.extractedIds.push(s.id);
    const ord=C.api.order(s.id); ord.route=[]; ord.duty='individual';
    y+=2;
  }
  C.api.checkVictory();
  if(!C.state.done) fail('expected auto-finish when all healthy hold in extract');
  console.log('OK: all healthy in extract auto-finishes');
})().catch(e=>{ console.error(e); process.exit(1); });
