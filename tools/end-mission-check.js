// Завершение только после сбора всего отряда + подтверждения.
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

function placeAllInExtract(state){
  const gs=2, exX=1*gs; let y=5*gs;
  for(const s of state.ships.filter(s=>s.side==='player'&&s.alive)){
    s.x=exX; s.y=y; s.leftExtract=true; s.grounded=false; s.deadInWater=false; s.surrendered=false; s.captured=false;
    if(!state.extractedIds.includes(s.id)) state.extractedIds.push(s.id);
    y+=2;
  }
}

(async()=>{
  const {elements, api, state}=build();
  elements.beginBattleBtn.listeners.click[0]();

  state.sunk=2;
  for(const t of state.ships.filter(s=>s.objective)){ t.alive=false; t.hp=0; }
  const vitiaz=state.ships.find(s=>s.id==='p1');
  vitiaz.leftExtract=true; vitiaz.x=10; vitiaz.y=14;
  state.extractedIds=['p1'];
  await api.resolveOrders();
  if(state.done){ console.error('FAIL: auto-finished without full extract'); process.exitCode=1; return; }
  console.log('OK: no auto-finish after convoy break');

  placeAllInExtract(state);
  for(const s of state.ships.filter(s=>s.side==='player')){
    const o=api.order(s.id); o.route=[]; o.damageControl='withdraw'; o.duty='individual';
    s.autoWithdraw=false;
  }
  api.checkVictory();
  if(state.done){ console.error('FAIL: finished without confirm click'); process.exitCode=1; return; }
  if(!state.endConfirmVisible){ console.error('FAIL: expected end confirm modal'); process.exitCode=1; return; }
  console.log('OK: confirm modal shown when all extracted');

  elements.endMissionStayBtn.listeners.click[0]();
  if(state.done){ console.error('FAIL: stay should not finish'); process.exitCode=1; return; }
  console.log('OK: stay keeps mission open');

  placeAllInExtract(state);
  api.checkVictory();
  if(!state.endConfirmVisible){ console.error('FAIL: expected confirm again after return'); process.exitCode=1; return; }
  elements.endMissionFinishBtn.listeners.click[0]();
  if(!state.done || state.lastOutcome!=='success'){
    console.error('FAIL: confirm finish expected success', state.done, state.lastOutcome);
    process.exitCode=1; return;
  }
  console.log('OK: confirm finishes success');

  const westPack=build();
  westPack.elements.beginBattleBtn.listeners.click[0]();
  const westState=westPack.api.state;
  westState.sunk=1;
  westState.ships.filter(s=>s.objective).forEach((t,i)=>{ if(i===0){ t.alive=false; t.hp=0; } });
  for(const s of westState.ships.filter(s=>s.side==='player'&&s.alive)){
    s.x=0; s.y=12; s.leftExtract=true; s.grounded=false; s.deadInWater=false; s.surrendered=false;
    if(!westState.extractedIds.includes(s.id)) westState.extractedIds.push(s.id);
  }
  if(!westPack.api.allLivingExtracted()){ console.error('FAIL: ships west of extract line should count as extracted'); process.exitCode=1; return; }
  westPack.api.checkVictory();
  if(westPack.api.state.done){ console.error('FAIL: west extract auto-finished'); process.exitCode=1; return; }
  if(!westPack.api.state.endConfirmVisible){ console.error('FAIL: expected end modal with ships west of line even if a transport remains'); process.exitCode=1; return; }
  console.log('OK: west of line counts; modal even with remaining transport');
})().catch(e=>{ console.error(e); process.exit(1); });
