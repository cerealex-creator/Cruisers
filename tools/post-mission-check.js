// После срыва конвоя маршрут меняется по решению командира и доводит отряд до зоны.
const assert = require('node:assert/strict');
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
  const {elements, api, sandbox}=build();
  const state=api.state;
  elements.beginBattleBtn.listeners.click[0]();
  // Ускоряем: сразу топим транспорты и смотрим реакцию отряда.
  for(const t of state.ships.filter(s=>s.objective)){t.hp=0;t.alive=false;state.sunk++;}
  const ships=state.ships.filter(s=>s.side==='player');
  ships.forEach((s,i)=>{s.x=22;s.y=16+i*2;});
  // Глухая бухта с выходом на восток. Прямая на запад пересекает сушу.
  sandbox.GAME_DATA.coast.push({x:7,y:5,w:1,h:7},{x:7,y:4,w:6,h:1},{x:7,y:12,w:6,h:1});
  sandbox.GAME_DATA.reinforcementWaves=[];
  state.ships.filter(s=>s.side==='enemy').forEach(s=>s.alive=false);
  // Сбрасываем маршруты — как после выработки курса перехвата.
  for(const s of state.ships.filter(x=>x.side==='player')){const o=api.order(s.id);o.route=[];o.next=0;o.targetMode='transport';}
  api.checkVictory();
  assert.equal(elements.endMissionModal.dataset.mode,'offer');
  assert.ok(!state.postMissionWithdrawn&&ships.every(s=>!api.order(s.id).route.length),'курсы нельзя менять до выбора');
  elements.endMissionWithdrawBtn.listeners.click[0]();
  assert.ok(ships.every(s=>api.order(s.id).route.length>0&&api.order(s.id).speed==='fast'));
  // Брешь занята уже после прокладки курса: у следующего корабля остаётся другой проход.
  const first=ships[0], route=api.order(first.id).route;
  const blockedX=first.x+Math.sign(route[0].x-first.x), blockedY=first.y+Math.sign(route[0].y-first.y);
  state.ships.push({id:'wreck',side:'enemy',alive:true,grounded:true,surrendered:true,
    name:'Остов',x:blockedX,y:blockedY,hp:1,maxHp:1,speed:0,speedKnots:0});
  for(let i=0;i<16&&!state.done;i++){
    await api.resolveOrders();
    assert.ok(ships.every(s=>s.x!==blockedX||s.y!==blockedY),'проход через занятую клетку');
    assert.ok(!state.endConfirmVisible,'повторный вопрос прервал исполнение отхода');
  }
  assert.equal(state.lastOutcome,'success');
  assert.ok(ships.every(api.shipIsExtracted),'не весь отряд достиг зоны');
  console.log('OK: post-convoy orders wait for the choice; all ships reroute around the cape and exit');
  if(!process.argv.includes('--no-dump'))
    fs.writeFileSync(path.join(root,'tools','last-journal-dump.json'), JSON.stringify(state.lastBattleJournal,null,2));
})().catch(e=>{console.error(e);process.exit(1);});
