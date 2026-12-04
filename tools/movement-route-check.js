// Курс не стирается в зоне отхода; повторный выход на ост работает; ближние точки не «съедаются» уходом в сторону.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('node:assert/strict');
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
function build(ddMission='scout',art=false) {
  const elements={};
  let background=null;
  const document={
    getElementById(id){ return elements[id]||(elements[id]=new Element(id==='battlefield'?'canvas':'div',id)); },
    createElement(t){
      const el=new Element(t);
      if(art&&t==='canvas')el.getContext().getImageData=(_,__,w,h)=>({
        data:require('node:child_process').execFileSync('ffmpeg',['-v','error','-i',path.join(root,'assets/scenes/battlefield-sea-land.jpg'),'-vf',`scale=${w}:${h}`,'-frames:v','1','-f','rawvideo','-pix_fmt','rgba','pipe:1'])
      });
      return el;
    },
    querySelectorAll(sel){
      if(sel.includes('doctrine')){ const e=new Element('input'); e.value='flank'; e.checked=true; return [e]; }
      if(sel.includes('ddMission')){ const e=new Element('input'); e.value=ddMission; e.checked=true; return [e]; }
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
  sandbox.Math=Object.create(Math);
  if(art)sandbox.Image=class {set src(value){if(value.includes('battlefield-sea-land'))background=this;}};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root,'data.js'),'utf8'),sandbox,{filename:'data.js'});
  vm.runInContext(fs.readFileSync(path.join(root,'game.js'),'utf8'),sandbox,{filename:'game.js'});
  return {elements,data:sandbox.GAME_DATA,random:sandbox.Math,api:sandbox.__CRUISERS_DEBUG__,state:sandbox.__CRUISERS_DEBUG__.state,
    loadArt(){assert.ok(background);background.complete=true;background.onload();}};
}

function fail(msg){ console.error('FAIL:', msg); process.exitCode=1; }

function isolate(H){
  H.data.reinforcementWaves=[];
  H.random.random=()=>.5; // не подмешивать случайный перегрев машин в проверку навигации
  for(const s of H.state.ships){
    if(s.side==='enemy'&&!s.warehouse&&!s.post&&!s.lighthouse)s.alive=false;
    if(s.side==='player'&&s.id!=='p3')s.grounded=true;
  }
}
function checkPlottedCourse(H,ship){
  // Capture the actual turquoise polyline, including detours beyond the preview horizon.
  const c=H.elements.battlefield.getContext('2d'), size=H.data.mapSize*H.data.gridScale;
  const cell=H.elements.battlefield.width/size;
  let line=[],chart=[];
  c.beginPath=()=>{line=[];};
  c.moveTo=c.lineTo=(x,y)=>line.push([x/cell,y/cell]);
  c.stroke=()=>{if(c.strokeStyle==='#53d8bd'&&c.lineWidth===2)chart=line;};
  H.api.select(ship.id);
  assert.ok(chart.length>=2,'нет линии курса');
  for(let i=1;i<chart.length;i++){
    const [x,y]=chart[i-1],[u,v]=chart[i];
    const steps=Math.ceil(4*Math.max(Math.abs(x-u),Math.abs(y-v)));
    for(let n=0;n<=steps;n++){
      const xx=Math.floor(x+(u-x)*n/(steps||1)), yy=Math.floor(y+(v-y)*n/(steps||1));
      assert.ok(!H.api.isLand(xx,yy),`пунктир пересёк сушу ${xx},${yy}`);
    }
  }
}
async function southernCourse(art,detached){
  const H=build('shore_shell',art);
  H.api.beginBattle();
  if(art)H.loadArt(); // Реальный порядок событий при медленной загрузке JPEG.
  isolate(H);
  const dd=H.state.ships.find(s=>s.id==='p3'), o=H.api.order(dd.id);
  const targets=H.state.ships.filter(s=>s.warehouse||s.post||s.lighthouse);
  for(const s of targets){s.hp=s.maxHp=9999;}
  assert.ok(o.route.length>=3&&o.route.every(p=>!H.api.isLand(p.x,p.y)),'точки южного задания на суше');
  checkPlottedCourse(H,dd);
  const leader=H.state.ships.find(s=>s.id===H.state.flagshipId);
  if(detached){dd.detached=true;leader.x=2;leader.y=22;dd.zoneHits['надстройки']=2;H.data.formation.signalRangeCells=1;}
  for(let i=0;i<24&&o.next<o.route.length;i++){
    const frames=H.api.projectCourse(dd,o,1).frames;
    assert.ok(frames.every(f=>!H.api.isLand(f.x,f.y)),'прогноз пересекает сушу');
    const end=frames.filter(f=>f.kind==='pos').at(-1);
    await H.api.resolveOrders();
    assert.deepEqual([dd.x,dd.y],[end.x,end.y],`прогноз/ход ${i+1}, автономно=${detached}`);
  }
  assert.equal(o.next,o.route.length,'«Сокол» не добрался до последней южной точки');
  assert.ok(dd.y>=28,'корабль не обошёл мыс с юга');
  // После снятия целей корабль должен вернуться к текущей, занятой клетке флагмана.
  targets.forEach(s=>s.alive=false);
  leader.x=9; leader.y=21;
  for(let i=0;i<24&&Math.max(Math.abs(dd.x-leader.x),Math.abs(dd.y-leader.y))>1;i++)await H.api.resolveOrders();
  assert.equal(dd.shoreShellPhase,'return');
  assert.equal(Math.max(Math.abs(dd.x-leader.x),Math.abs(dd.y-leader.y)),1,'не вернулся к группе');
  console.log(`OK: southern course, water-only line, forecast and return (${art?'JPEG':'fallback'}, ${detached?'detached':'ordered'})`);
}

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
  // Из кармана к ручной точке на западе сначала обязательно пройти на восток.
  const H=build('hunt_dd');
  H.data.coast=[{x:8,y:6,w:6,h:1},{x:8,y:6,w:1,h:7},{x:8,y:12,w:6,h:1},
    {x:1,y:1,w:4,h:1},{x:1,y:4,w:4,h:1},{x:1,y:2,w:1,h:2},{x:4,y:2,w:1,h:2}];
  H.api.beginBattle();isolate(H);
  const dd=H.state.ships.find(s=>s.id==='p3'), ord=H.api.order(dd.id);
  Object.assign(dd,{x:21,y:19,heading:4});
  Object.assign(ord,{route:[],next:0,duty:'individual',damageControl:'manual',onRouteEnd:'station'});
  H.api.select(dd.id);
  const click=(x,y)=>H.elements.battlefield.listeners.click[0]({clientX:(x+.5)*20,clientY:(y+.5)*20});
  click(5,5);
  assert.equal(ord.route.length,0,'ручная точка в изолированном озере');
  click(13,19);
  assert.equal(ord.route.length,1,'не принята достижимая точка');
  checkPlottedCourse(H,dd);
  for(let i=0;i<16&&!ord.next;i++)await H.api.resolveOrders();
  assert.deepEqual([dd.x,dd.y,ord.next],[13,19,1],'ручной курс не огибает сушу');
  console.log('OK: manual course out of a cul-de-sac');
  for(const detached of [false,true])await southernCourse(false,detached);
  if(process.argv.includes('--art'))for(const detached of [false,true])await southernCourse(true,detached);
})().catch(e=>{ console.error(e); process.exit(1); });
