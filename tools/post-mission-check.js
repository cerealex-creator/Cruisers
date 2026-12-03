// После срыва конвоя отряд не должен болтаться на ост под огнём.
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
class ClassList { constructor(){this.items=new Set()} add(c){this.items.add(c);return this} remove(c){this.items.delete(c);return this} toggle(){return this} contains(){return false} }
class Element {
  constructor(tag='div',id=''){this.tagName=tag.toUpperCase();this.id=id;this.classList=new ClassList();this.style={};this.dataset={};this.listeners={};this.children=[];this.textContent='';this._innerHTML='';this.disabled=false;this.value='';this.checked=false;this.scrollTop=0;this.width=0;this.height=0;this.parentElement={clientWidth:800};this.selectedOptions=[{text:'x'}];this.options=Array.from({length:8},()=>({disabled:false,text:''}));}
  set innerHTML(v){this._innerHTML=v} get innerHTML(){return this._innerHTML}
  addEventListener(t,f){(this.listeners[t]=this.listeners[t]||[]).push(f)}
  getContext(){return this.ctx||(this.ctx=makeCtx2d())}
  getBoundingClientRect(){return{left:0,top:0,width:800,height:800}}
  querySelectorAll(){return[]} closest(){return null}
}
function build() {
  const elements={};
  const document={
    getElementById(id){return elements[id]||(elements[id]=new Element(id==='battlefield'?'canvas':'div',id));},
    createElement(t){return new Element(t);},
    querySelectorAll(sel){
      if(sel.includes('doctrine')){const e=new Element('input');e.value='convoy';e.checked=true;return [e];}
      if(sel.includes('ddMission')){const e=new Element('input');e.value='scout';e.checked=true;return [e];}
      return [];
    },
    querySelector(sel){return document.querySelectorAll(sel)[0]||null;},
    addEventListener(){}
  };
  const localStorage={_d:{},getItem(k){return this._d[k]??null},setItem(k,v){this._d[k]=String(v)}};
  const sandbox={document,console,localStorage,setTimeout:fn=>setTimeout(fn,0),clearTimeout,requestAnimationFrame:fn=>setTimeout(()=>fn(Date.now()),0),performance:{now:()=>Date.now()},Date,Math,JSON,Set,Map,Infinity,NaN,Number,String,Array,Object,Boolean,Error,Promise,structuredClone,devicePixelRatio:1,addEventListener(){},__CRUISERS_DEBUG__:true};
  sandbox.window=sandbox; vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root,'data.js'),'utf8'),sandbox,{filename:'data.js'});
  vm.runInContext(fs.readFileSync(path.join(root,'game.js'),'utf8'),sandbox,{filename:'game.js'});
  return {sandbox, elements, api:sandbox.__CRUISERS_DEBUG__};
}

(async()=>{
  const {elements, api}=build();
  const state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  // Ускоряем: сразу топим транспорты и смотрим реакцию отряда.
  for(const t of state.ships.filter(s=>s.objective)){t.hp=0;t.alive=false;state.sunk++;}
  api.state.ships.filter(s=>s.side==='player').forEach(s=>{s.x=22;s.y=16;});
  // Сбрасываем маршруты — как после выработки курса перехвата.
  for(const s of state.ships.filter(x=>x.side==='player')){const o=api.order(s.id);o.route=[];o.next=0;o.targetMode='transport';}
  // Один ход resolve должен включить автоотход.
  await api.resolveOrders();
  const journal=api.persistBattleJournal('probe');
  console.log('postMissionWithdrawn', state.postMissionWithdrawn);
  console.log('anomalies', journal.anomalies);
  for(const s of state.ships.filter(x=>x.side==='player'&&x.alive)){
    const o=api.order(s.id);
    console.log(s.name, 'pos', s.x,s.y, 'auto', s.autoWithdraw, 'dc', o.damageControl, 'route', o.route.slice(0,2));
  }
  const stillEast=state.ships.filter(s=>s.side==='player'&&s.alive&&s.x>18&&!s.autoWithdraw);
  if(stillEast.length){console.error('FAIL: ships still hanging east without withdraw', stillEast.map(s=>s.name)); process.exitCode=1;}
  else console.log('OK: post-mission withdraw engaged');
  fs.writeFileSync(path.join(root,'tools','last-journal-dump.json'), JSON.stringify(journal,null,2));
})().catch(e=>{console.error(e);process.exit(1);});
