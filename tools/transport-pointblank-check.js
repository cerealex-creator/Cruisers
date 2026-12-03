// В упор к транспорту: огонь / приз, а не «топтание» без повреждений.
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
class ClassList { constructor(){this.items=new Set()} add(c){this.items.add(c);return this} remove(){return this} toggle(){return this} contains(){return false} }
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
      if(sel.includes('doctrine')){const e=new Element('input');e.value='flank';e.checked=true;return [e];}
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
  return {elements, api:sandbox.__CRUISERS_DEBUG__, state:sandbox.__CRUISERS_DEBUG__.state};
}

function parkEscortsFar(state){
  for(const e of state.ships.filter(s=>s.side==='enemy'&&!s.objective)){
    e.x=38; e.y=2;
  }
}
function freezePlayers(api, state){
  for(const s of state.ships.filter(s=>s.side==='player')){
    const o=api.order(s.id);
    o.duty='individual'; o.route=[]; o.next=0; o.damageControl='none';
  }
}

(async()=>{
  let failed=false;
  // 1) Огонь в упор при приоритете «эскорт» и близком эскорте (приз запрещён).
  {
    const {elements, api, state}=build();
    elements.beginBattleBtn.listeners.click[0]();
    const vitiaz=state.ships.find(s=>s.id==='p1');
    const t=state.ships.find(s=>s.objective&&s.alive);
    const escort=state.ships.find(s=>s.side==='enemy'&&!s.objective&&!s.battery&&!s.warehouse&&!s.post&&!s.lighthouse&&s.alive);
    freezePlayers(api, state);
    parkEscortsFar(state);
    // Эскорт рядом — прикрывает от приза.
    escort.x=t.x; escort.y=t.y+1;
    vitiaz.x=t.x+1; vitiaz.y=t.y;
    const o=api.order('p1'); o.duty='individual'; o.targetMode='escort'; o.range='far'; o.weapon='guns'; o.shell='he'; o.fireMode='salvo'; o.route=[];
    t.contactLevel=1; t.hp=6;
    // Транспорт и эскорт не уезжают — проверяем именно удержание и огонь в упор.
    t.speed=0; t.speedKnots=0; escort.speed=0; escort.speedKnots=0;
    let leftEarly=false;
    for(let turn=0;turn<3&&t.alive;turn++){
      const before={x:vitiaz.x,y:vitiaz.y};
      await api.resolveOrders();
      if(vitiaz.x!==before.x||vitiaz.y!==before.y){leftEarly=true;break;}
      o.duty='individual'; o.targetMode='escort'; o.range='far'; o.route=[];
      escort.x=t.x; escort.y=t.y+1;
      vitiaz.x=t.x+1; vitiaz.y=t.y;
    }
    console.log('gun test:', {alive:t.alive, hp:t.hp, sunk:state.sunk, captured:t.captured, leftEarly});
    if(leftEarly){console.error('FAIL: ship left point-blank before finishing transport'); failed=true;}
    else if(t.alive){console.error('FAIL: point-blank did not neutralize transport'); failed=true;}
    else console.log('OK: point-blank fire vs covered transport, held position');
  }
  // 2) Приз без эскорта.
  {
    const {elements, api, state}=build();
    elements.beginBattleBtn.listeners.click[0]();
    const vitiaz=state.ships.find(s=>s.id==='p1');
    const t=state.ships.find(s=>s.objective&&s.alive);
    freezePlayers(api, state);
    parkEscortsFar(state);
    vitiaz.x=t.x+1; vitiaz.y=t.y;
    const o=api.order('p1'); o.duty='individual'; o.targetMode='escort'; o.range='far'; o.weapon='guns'; o.shell='he'; o.fireMode='salvo'; o.route=[];
    t.contactLevel=1;
    await api.resolveOrders();
    console.log('prize test:', {captured:t.captured, alive:t.alive, sunk:state.sunk, lossKind:t.lossKind});
    if(!t.captured){console.error('FAIL: expected prize capture without escort cover'); failed=true;}
    else console.log('OK: transport taken as prize');
  }
  if(failed)process.exitCode=1;
})().catch(e=>{console.error(e); process.exit(1);});
