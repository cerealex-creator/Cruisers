// Автозавершение при сборе здоровых; предложение при флагмане; кнопка «уходим».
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

function placeAllHealthyExtracted(state){
  let y=10;
  for(const s of state.ships.filter(s=>s.side==='player'&&s.alive)){
    s.x=2; s.y=y; s.leftExtract=true; s.grounded=false; s.deadInWater=false; s.surrendered=false; s.captured=false;
    s.crippled=false; s.flooding=0; s.fireTurns=0; s.hp=s.maxHp;
    if(!state.extractedIds.includes(s.id)) state.extractedIds.push(s.id);
    y+=2;
  }
}

function fail(msg){ console.error('FAIL:', msg); process.exitCode=1; }

(async()=>{
  // 1) После срыва конвоя без полного отхода — не автофиниш.
  const A=build();
  A.elements.beginBattleBtn.listeners.click[0]();
  A.state.sunk=2;
  for(const t of A.state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  const vitiaz=A.state.ships.find(s=>s.id==='p1');
  vitiaz.leftExtract=true; vitiaz.x=10; vitiaz.y=14;
  A.state.extractedIds=['p1'];
  await A.api.resolveOrders();
  if(A.state.done){ fail('auto-finished without full healthy extract'); return; }
  console.log('OK: no auto-finish after convoy break alone');

  // 2) Все здоровые в зоне — автозавершение.
  const B=build();
  B.elements.beginBattleBtn.listeners.click[0]();
  B.state.sunk=2;
  for(const t of B.state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  placeAllHealthyExtracted(B.state);
  B.api.checkVictory();
  if(!B.state.done || B.state.lastOutcome!=='success'){
    fail(`expected auto success, got done=${B.state.done} outcome=${B.state.lastOutcome}`);
    return;
  }
  console.log('OK: all healthy extracted auto-finishes success');

  // 3) Флагман в зоне, остальные восточнее — предложение с предупреждением.
  const C=build();
  C.elements.beginBattleBtn.listeners.click[0]();
  C.state.sunk=2;
  for(const t of C.state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  const flag=C.state.ships.find(s=>s.id==='p1');
  flag.x=2; flag.y=14; flag.leftExtract=true;
  if(!C.state.extractedIds.includes('p1')) C.state.extractedIds.push('p1');
  for(const s of C.state.ships.filter(s=>s.side==='player'&&s.id!=='p1')){
    s.x=12; s.y=14; s.leftExtract=true; s.grounded=false; s.deadInWater=false;
  }
  C.api.checkVictory();
  if(C.state.done){ fail('flagship-alone should not auto-finish'); return; }
  if(!C.state.endConfirmVisible || C.elements.endMissionModal.dataset.mode!=='flagship'){
    fail(`expected flagship modal, mode=${C.elements.endMissionModal.dataset.mode} visible=${C.state.endConfirmVisible}`);
    return;
  }
  console.log('OK: flagship-alone offers warning modal');

  // 4) Кнопка «уходим» / withdraw закрывает, если уже все здоровые на месте.
  const D=build();
  D.elements.beginBattleBtn.listeners.click[0]();
  D.state.sunk=1;
  D.state.ships.filter(s=>s.objective).forEach((t,i)=>{ if(i===0){ t.alive=false; t.hp=0; } });
  placeAllHealthyExtracted(D.state);
  D.api.orderSquadronWithdraw();
  if(!D.state.done){ fail('withdraw with all healthy should finish'); return; }
  console.log('OK: withdraw button finishes when already extracted');

  // 5) «Остаться» отключает автозавершение.
  const E=build();
  E.elements.beginBattleBtn.listeners.click[0]();
  E.state.sunk=2;
  for(const t of E.state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  const fE=E.state.ships.find(s=>s.id==='p1');
  fE.x=2; fE.y=14; fE.leftExtract=true; E.state.extractedIds=['p1'];
  for(const s of E.state.ships.filter(s=>s.side==='player'&&s.id!=='p1')){ s.x=12; s.y=16; s.leftExtract=true; }
  E.api.checkVictory();
  E.elements.endMissionStayBtn.listeners.click[0]();
  placeAllHealthyExtracted(E.state);
  E.api.checkVictory();
  if(E.state.done){ fail('stay should block auto-finish'); return; }
  if(!E.state.endConfirmVisible){ fail('expected ready modal after stay + full extract'); return; }
  E.elements.endMissionFinishBtn.listeners.click[0]();
  if(!E.state.done || E.state.lastOutcome!=='success'){ fail('manual finish after stay failed'); return; }
  console.log('OK: stay blocks auto-finish until confirm');

  // 6) Западнее линии считается извлечённым; автофиниш если все здоровые там.
  const F=build();
  F.elements.beginBattleBtn.listeners.click[0]();
  F.state.sunk=1;
  F.state.ships.filter(s=>s.objective).forEach((t,i)=>{ if(i===0){ t.alive=false; t.hp=0; } });
  for(const s of F.state.ships.filter(s=>s.side==='player'&&s.alive)){
    s.x=0; s.y=12; s.leftExtract=true; s.grounded=false; s.deadInWater=false; s.surrendered=false;
    s.crippled=false; s.flooding=0; s.fireTurns=0; s.hp=s.maxHp;
    if(!F.state.extractedIds.includes(s.id)) F.state.extractedIds.push(s.id);
  }
  if(!F.api.allHealthyExtracted()){ fail('west of line should count as healthy extracted'); return; }
  F.api.checkVictory();
  if(!F.state.done){ fail('west extract of all healthy should auto-finish'); return; }
  console.log('OK: west of line auto-finishes for healthy squadron');
})().catch(e=>{ console.error(e); process.exit(1); });
