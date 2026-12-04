(() => {
  const D = window.GAME_DATA;
  const canvas = document.getElementById('battlefield');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const state = { ships: [], orders: {}, selected: null, turn: 1, sunk: 0, done: false, resolving: false, reports: [], effects: [], effectFrameScheduled:false, doctrine: 'flank', destroyerMission: 'scout', formation:'column', flagshipId:'p1', commandDisruptedThrough:0, disruptedFlagshipId:null, started: false, pace: 1, skip: false, hover: null, marks: [], repairs: {}, commandedTargetId: null, flights: [], scoreLog: [], extractedIds: [], pendingScore: null, lastOutcome: null, lastTacticalAdvice:'', advicePlans:{}, acceptedPlans:{}, adviceSeq:0, liveReports:[], seenRailIds:{}, reportUid:0, battleLog:[], hpLedger:{}, postMissionWithdrawn:false, endOfferDeferred:false, endConfirmVisible:false, secondaryStay:false, flagshipEndOffered:false, convoyChoiceOffered:false, cruiserDuel:false };
  const CAREER_KEY = 'cruisers_career_v1';
  const JOURNAL_KEY = 'cruisers_last_battle_v1';
  function defaultCareer(){return {prestige:0,operations:0,rankId:'destroyer'};}
  function loadCareer(){try{return {...defaultCareer(),...JSON.parse(localStorage.getItem(CAREER_KEY)||'{}')};}catch{return defaultCareer();}}
  function saveCareer(career){try{localStorage.setItem(CAREER_KEY,JSON.stringify(career));}catch{/* ignore */}}
  function careerRank(prestige){const ranks=D.brigade.ranks;let current=ranks[0];for(const rank of ranks)if(prestige>=rank.need)current=rank;return current;}
  let career=loadCareer();
  const boardSize = D.mapSize * D.gridScale;
  let cell = 32;

  function reset() {
    chartLegs.clear();
    const usedNames = new Set();
    $('eventLog').innerHTML='';
    state.doctrine = 'flank'; state.destroyerMission = 'scout'; state.formation='column'; state.flagshipId='p1'; state.commandDisruptedThrough=0; state.disruptedFlagshipId=null; state.pace = 1; state.skip = false; state.hover = null; state.marks = []; state.repairs = {}; state.commandedTargetId = null; state.flights = []; state.scoreLog = []; state.extractedIds = []; state.pendingScore = null; state.lastOutcome = null; state.lastTacticalAdvice=''; state.advicePlans={}; state.acceptedPlans={}; state.adviceSeq=0; state.liveReports=[]; state.seenRailIds={}; state.reportUid=0; state.battleLog=[]; state.hpLedger={}; state.postMissionWithdrawn=false; state.endOfferDeferred=false; state.endConfirmVisible=false; state.secondaryStay=false; state.flagshipEndOffered=false; state.convoyChoiceOffered=false; state.cruiserDuel=false;
    hideEndMissionModal();
    career = loadCareer();
    hideMetaScreens();
    document.querySelector('.app')?.classList.remove('hidden');
    state.ships = D.startingFleet.map(item => {
      const profile = item.kind === 'akebono' ? randomEnemyProfile('destroyer', usedNames) : item.kind === 'izumi' ? randomEnemyProfile('cruiser', usedNames) : null;
      const spec = profile || D.ships[item.kind];
      const enemy = spec.side === 'enemy';
      return { ...item, ...structuredClone(spec), x: item.x * D.gridScale, y: item.y * D.gridScale, speed: cellsForKnots(spec.speedKnots), range: cellsForKm(spec.rangeKm), torpedo: spec.torpedo ? {...spec.torpedo, range: cellsForKm(spec.torpedo.rangeKm)} : undefined, maxHp: spec.hp, alive: true, torpedoes: spec.torpedo?.uses || 0, disabledTurns: 0, suppressedTurns: 0, suppressedThisTurn: false, retreating: false, autoWithdraw: false, contactLevel: enemy?(spec.battery||spec.warehouse||spec.post||spec.lighthouse?2:0):3, rangefinderTurns:0, signalLostTurns:0, zoneHits:{}, routeIndex:0, fireTurns:0, steeringLost:0, magazinePenalty:0, designSpeed: spec.speedKnots, heading: 0, turnCooldown: 0, wake: [], visualMotion: null, movedCellsThisTurn: 0, immobileThisTurn: false, crippled:false, grounded:false, surrendered:false, captured:false, detached:false, scuttled:false, deadInWater:false, heavyEngineHits:0, pressureTurns:0, missionBehavior:null, shotsAt:{}, rangingScore:{}, heFragHits:0, torpedoHits:0, sinkingTurns:0, abandonPending:false, abandonDecision:null, crewRescued:false, survivedRoulette:false, floodWarned:false, lossKind:null, repairing:false, leftExtract:false, smokeLockUntil: enemy?1:null };
    });
    if(mosaicKit?.mask){ runtimeLandMask=mosaicKit.mask; snapUnitsToTerrain(); }
    for(const s of state.ships){ if(s.side==='player') s.frameMap={...(D.frameCharts?.[s.vesselClass]||D.frameCharts?.cruiser||{})}; }
    state.orders = {};
    state.ships.filter(s => s.side === 'player').forEach(s => state.orders[s.id] = { route: [], next: 0, speed: 'cruise', range: state.doctrine==='preserve'||state.doctrine==='flank'?'far':'normal', weapon: 'guns', shell: state.doctrine==='screen'?'ap':'he', fireMode:'salvo', targetMode:'doctrine', targetId:null, damageControl:'manual', duty:'formation', onRouteEnd:D.course?.onRouteEndDefault||'circulate' });
    Object.assign(state, { selected: null, turn: 1, sunk: 0, done: false, resolving: false, started:false, reportHistory: [], reportTurn: 1, turnReports: emptyReportGroups(), effects: [], repairs: {}, logbook: [], hitNotes: [], sightings: {silhouettes:[], names:[]}, preview:null, previewOn:state.previewOn!==false, damagePhraseCount:{}, lastExecutedOrders:{} });
    $('resultModal').classList.add('hidden'); $('councilModal').classList.remove('hidden');
    document.querySelectorAll('input[name="doctrine"]').forEach(input => { input.checked = input.value === 'flank'; });
    document.querySelectorAll('input[name="ddMission"]').forEach(input => { input.checked = input.value === 'scout'; });
    $('missionStatus').textContent = 'В ХОДУ'; $('missionStatus').style.color = '';
    report('Отряд готовится к перехвату. Конвой ещё далеко от края района: идёт к восточному мысу под батарею, затем уйдёт южным фарватером.', 'nav');
    report(`Служба: ${careerRank(career.prestige).title} · престиж ${career.prestige}. Главное — сорвать конвой; батарея, эсминцы и бой с крейсерами дают престиж для повышения.`, 'mate', reporterNames.flag, 'problems');
    seedOpeningContacts(true);
    updateCouncilAdvice();
    update(); draw();
  }
  function rosterKey(name){
    const hit=String(name||'').match(/«([^»]+)»/);
    return hit?hit[1]:String(name||'');
  }
  function randomEnemyProfile(category, usedNames = new Set()) {
    const taken=new Set([...usedNames].map(rosterKey));
    let candidates = D.enemyRoster[category].flatMap(group => group.names.filter(name => !taken.has(rosterKey(name))).map(name => ({group, name})));
    if(!candidates.length){
      const group=D.enemyRoster[category]?.[0];
      const baseName=group?.names?.[0]||(category==='destroyer'?'Неизвестный':'Неизвестный');
      candidates=[{group, name:`${baseName} II`}];
    }
    const { group, name } = candidates[Math.floor(Math.random() * candidates.length)];
    usedNames.add(name);
    usedNames.add(rosterKey(name));
    const base = category === 'destroyer' ? D.ships.akebono : D.ships.izumi;
    const portrait = category === 'destroyer' ? D.portraits.enemyDestroyer : D.portraits.enemyCruiser;
    return { ...structuredClone(base), ...group.stats, name: `${category === 'destroyer' ? 'Эсминец' : 'Крейсер'} «${name}»`, className: group.className, vesselClass:category, short: name[0], portrait };
  }
  const cellsForKnots = knots => knots * 1.852 * D.turnMinutes / 60 * 1000 / D.cellMeters;
  const cellsForKm = km => km * 1000 / D.cellMeters;
  const isStructure = s => !!(s&&(s.battery||s.warehouse||s.post||s.lighthouse));
  function structureSpotPhrase(s){
    if(s.battery)return 'на берегу видна орудийная позиция батареи';
    if(s.lighthouse)return 'на южной скале виден маяк';
    if(s.post)return 'на мысу виден сигнальный пост с телеграфной вышкой';
    if(s.kind==='warehouseS')return 'на южном берегу видны пакгаузы на берегу, море за ними';
    if(s.warehouse)return 'на кромке берега видны склады и причал';
    return 'на берегу видна постройка';
  }
  function landTargetTitle(s){
    if(s.battery)return 'Береговая батарея';
    if(s.lighthouse)return 'Маяк';
    if(s.post)return 'Сигнальный пост';
    if(s.kind==='warehouseS')return 'Причал мыса';
    if(s.warehouse)return 'Склады мыса';
    return 'Береговая цель';
  }
  function landHitPhrase(s){
    if(s.lighthouse)return 'маяк и смотровая';
    if(s.post)return 'бараки и телеграфная вышка';
    if(s.kind==='warehouseS')return 'пакгаузы на берегу';
    if(s.warehouse)return 'склады и причал';
    return 'береговая постройка';
  }
  const alive = side => state.ships.filter(s => s.alive && (!side || s.side === side));
  // Корабль, уже засчитанный в зоне отхода, вне боя — иначе зелёная полоса превращается в тир.
  const fighting = side => alive(side).filter(s => !s.surrendered && !s.captured && !(side==='player'&&shipIsExtracted(s)));
  const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const chebyshev = (a,b) => Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y));
  const at = (x,y) => state.ships.find(s => s.alive && s.x === x && s.y === y);
  // runtimeLandMask — логическая сетка mapSize×mapSize после анализа арта; иначе fallback на coast.
  let runtimeLandMask = null;
  const isLand = (x,y) => {
    const lx=Math.floor(x/D.gridScale), ly=Math.floor(y/D.gridScale);
    if(runtimeLandMask)return !!runtimeLandMask[ly]?.[lx];
    return D.coast.some(c => x >= c.x*D.gridScale && x < (c.x+c.w)*D.gridScale && y >= c.y*D.gridScale && y < (c.y+c.h)*D.gridScale);
  };
  function separationBlocked(x,y,ship){
    return !!separationOffender(snapshotWorld(), x, y, ship);
  }
  const canMoveTo = (x,y,ship) => {
    if(!(x>=0&&y>=0&&x<boardSize&&y<boardSize)||isLand(x,y))return false;
    if(state.ships.some(s=>s!==ship&&s.alive&&s.x===x&&s.y===y))return false;
    return !separationBlocked(x,y,ship);
  };
  function stepToward(ship,target,allowDiagonal=true){
    const dx=Math.sign(target.x-ship.x),dy=Math.sign(target.y-ship.y);
    const candidates=allowDiagonal?[[dx,dy],[dx,0],[0,dy]]:[[dx,0],[0,dy]];
    for(const [sx,sy] of candidates)if((sx||sy)&&canMoveTo(ship.x+sx,ship.y+sy,ship)){ship.x+=sx;ship.y+=sy;return true;}
    return false;
  }
  // Курс задаётся восемью румбами; шаг на клетку строго по курсу, поэтому диагональ не даёт прибавки хода.
  const RUMBES=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const headingAngle = ship => Math.atan2(RUMBES[ship.heading||0][1], RUMBES[ship.heading||0][0]);
  function headingToward(from,to){
    const dx=to.x-from.x,dy=to.y-from.y;
    if(!dx&&!dy)return from.heading||0;
    return (Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;
  }
  function rumberDiff(a,b){const d=Math.abs((a||0)-(b||0))%8;return Math.min(d,8-d);}
  function turnCostFor(ship){return ship.objective?D.movement.turnCost.transport:D.movement.turnCost.warship;}
  function snapshotWorld(){
    return {ships:state.ships.filter(s=>s.alive).map(s=>({id:s.id,x:s.x,y:s.y,heading:s.heading||0,side:s.side,objective:!!s.objective,battery:!!s.battery,warehouse:!!s.warehouse,post:!!s.post,lighthouse:!!s.lighthouse,surrendered:!!s.surrendered,captured:!!s.captured,vesselClass:s.vesselClass}))};
  }
  function syncGhost(world, ghost){
    const row=world.ships.find(s=>s.id===ghost.id);
    if(row){row.x=ghost.x;row.y=ghost.y;row.heading=ghost.heading||0;}
  }
  function separationOffender(world, x, y, ship){
    if(!ship||ship.objective||ship.battery||ship.surrendered)return null;
    const enemySep=D.movement.separationCells||2;
    const friendSep=D.avoidance?.friendlySeparationCells??1;
    for(const s of world.ships){
      if(s.id===ship.id||s.objective||s.battery||s.warehouse||s.post||s.lighthouse||s.surrendered||s.captured)continue;
      if(ship.id===state.flagshipId&&s.side==='player'&&state.formation!=='loose'&&state.orders[s.id]?.duty!=='individual')continue;
      const sep=s.side===ship.side?friendSep:enemySep;
      if(sep>0&&Math.max(Math.abs(s.x-x),Math.abs(s.y-y))<sep)return s;
    }
    return null;
  }
  function evadeDeltas(ghost, other){
    const base=D.avoidance?.preferStarboard===false?[-1,1,-2,2]:[1,-1,2,-2];
    if(!other||D.avoidance?.passAstern===false)return base;
    const [fx,fy]=RUMBES[other.heading||0];
    return base.map(delta=>{
      const h=(ghost.heading+delta+8)%8,[dx,dy]=RUMBES[h];
      const astern=-((ghost.x+dx-other.x)*fx+(ghost.y+dy-other.y)*fy);
      const star=delta>0?0.05:0;
      return {delta, score:astern+star};
    }).sort((a,b)=>b.score-a.score).map(s=>s.delta);
  }
  function headingStepOn(world, ghost, point, opts={}){
    const turnCost=turnCostFor(ghost);
    if((ghost.steeringLost||0)>0){
      if(ghost.turnCooldown>0)ghost.turnCooldown--;
      else{ghost.heading=((ghost.heading||0)+(opts.dryRun?1:(Math.random()<.5?1:7))+8)%8;ghost.turnCooldown=1;}
    }else if(point){
      const desired=headingToward(ghost, point);
      if(ghost.turnCooldown>0)ghost.turnCooldown--;
      else if(desired!==(ghost.heading||0)){
        const raw=(desired-(ghost.heading||0)+8)%8;
        const step=raw<=4?1:-1;
        ghost.heading=((ghost.heading||0)+step+8)%8;
        ghost.turnCooldown=Math.max(0,turnCost-1);
      }
    }
    const probe=(heading)=>{
      const [dx,dy]=RUMBES[heading||0];
      const nx=ghost.x+dx, ny=ghost.y+dy;
      if(!(nx>=0&&ny>=0&&nx<boardSize&&ny<boardSize)||isLand(nx,ny))return {ok:false,blocked:true,land:true};
      const occ=world.ships.find(s=>s.id!==ghost.id&&s.x===nx&&s.y===ny);
      if(occ)return {ok:false,blocked:true,otherId:occ.id,other:occ};
      const sep=separationOffender(world, nx, ny, ghost);
      if(sep)return {ok:false,blocked:true,otherId:sep.id,other:sep};
      return {ok:true,nx,ny};
    };
    const forward=probe(ghost.heading||0);
    if(forward.ok){ghost.x=forward.nx;ghost.y=forward.ny;syncGhost(world,ghost);return {moved:true,evaded:false,otherId:null,blocked:false};}
    if(opts.evade!==false){
      for(const delta of evadeDeltas(ghost, forward.other)){
        const heading=(ghost.heading+delta+8)%8;
        const alt=probe(heading);
        if(!alt.ok)continue;
        ghost.heading=heading;ghost.turnCooldown=Math.max(ghost.turnCooldown||0,1);ghost.x=alt.nx;ghost.y=alt.ny;syncGhost(world,ghost);
        return {moved:true,evaded:true,otherId:forward.otherId||null,blocked:false};
      }
    }
    return {moved:false,evaded:false,otherId:forward.otherId||null,blocked:true};
  }
  function headingStep(ship,point,options={}){
    const world=snapshotWorld();
    const result=headingStepOn(world, ship, point, options);
    if(result.evaded&&D.avoidance?.reportEvade&&!options.dryRun&&ship.evadeReported!==state.turn){
      ship.evadeReported=state.turn;
      report(`${ship.name}: расхожусь кормой, уклоняюсь вправо.`,'nav',reporterNames.navigator,ship.side==='player'?'own':'enemy');
      logEvent('maneuver', `${journalName(ship)}: расхожусь кормой, уклоняюсь вправо.`, {minute:1, shipId:ship.id});
    }
    return result.moved;
  }
  const moveToward=(ship,point)=>D.movement.headingMode?headingStep(ship,point):stepToward(ship,point);
  function stepsForTurn(ship, o){
    if(ship.side!=='player')return Math.max(1, Math.round(ship.speed||0));
    if(isFormationFollower(ship)){
      const leader=flagship(), leaderOrder=leader&&order(leader.id);
      const factor=leaderOrder?.speed==='slow'?.5:leaderOrder?.speed==='fast'?1.5:1;
      const leadPace=(leader?.speed||ship.speed)*factor;
      return Math.max(0, Math.round(ship.vesselClass==='destroyer'
        ? Math.min(ship.speed, Math.max(leadPace, ship.speed*(factor>=1?1:factor)))
        : Math.min(ship.speed, leadPace)));
    }
    const factor=o?.speed==='slow'?.5:o?.speed==='fast'?1.5:1;
    return Math.max(0, Math.round((ship.speed||0)*factor));
  }
  function onRouteEndMode(o){return o?.onRouteEnd||D.course?.onRouteEndDefault||'circulate';}
  function routeIsExhausted(o){return !!(o?.route?.length&&(o.next||0)>=o.route.length);}
  function holdPoint(ghost){const [dx,dy]=RUMBES[ghost.heading||0];return {x:ghost.x+dx*8,y:ghost.y+dy*8};}
  function circulateAim(ghost){const [dx,dy]=RUMBES[ghost.heading||0];return {x:ghost.x+dx*4,y:ghost.y+dy*4};}
  function steerLoiter(ghost, last){
    const radius=D.course?.loiter?.radiusCells??2;
    const every=D.course?.loiter?.turnEverySteps??2;
    if(Math.hypot(ghost.x-last.x, ghost.y-last.y)>radius+0.5)return {x:last.x,y:last.y};
    ghost.loiterSteps=(ghost.loiterSteps||0)+1;
    if(ghost.loiterSteps%every===0){
      const dir=ghost.loiterDir||1;
      const next=((ghost.heading||0)+dir+8)%8;
      const [dx,dy]=RUMBES[next];
      const nx=ghost.x+dx, ny=ghost.y+dy;
      if(nx<0||ny<0||nx>=boardSize||ny>=boardSize||isLand(nx,ny))ghost.loiterDir=-dir;
      ghost.heading=((ghost.heading||0)+(ghost.loiterDir||1)+8)%8;
      ghost.turnCooldown=Math.max(ghost.turnCooldown||0,1);
    }
    return circulateAim(ghost);
  }
  function reachedWaypointGeom(ghost, target, prev){
    if(!target)return {hit:false,d:Infinity};
    const reach=D.movement.headingMode?D.movement.waypointReach:0;
    const d=Math.max(Math.abs(ghost.x-target.x),Math.abs(ghost.y-target.y));
    if(d<=reach)return {hit:true,d};
    if(prev!=null&&d>prev&&prev<=reach+1&&d<=reach+2)return {hit:true,d};
    return {hit:false,d};
  }
  function projectCourse(ship, o, horizon=D.course?.previewHorizonTurns??6){
    const world=snapshotWorld();
    const ghost={id:ship.id,x:ship.x,y:ship.y,heading:ship.heading||0,turnCooldown:ship.turnCooldown||0,steeringLost:ship.steeringLost||0,objective:!!ship.objective,vesselClass:ship.vesselClass,side:ship.side,loiterSteps:ship.loiterSteps||0,loiterDir:ship.loiterDir||1};
    syncGhost(world, ghost);
    const active=activePassages.get(ship);
    if(active)activePassages.set(ghost,{...active});
    const route=(o?.route||[]).slice(o?.next||0);
    if(o.withdrawToZone){
      const plan={route,next:0}, frames=[], eta=[];
      for(let t=1;t<=horizon&&!inExtractZone(ghost);t++){
        for(let i=0;i<stepsForTurn(ship,o)&&!inExtractZone(ghost);i++){
          const moved=fleetExitStep(ghost,plan,world,true);
          if(!moved&&!ghost.steeringLost&&!plan.route[plan.next]){frames.push({turn:t,kind:'blocked',x:ghost.x,y:ghost.y});break;}
          if(plan.route===route&&plan.next>eta.length)eta.push({turn:t,approx:false});
        }
        frames.push({turn:t,kind:'pos',x:ghost.x,y:ghost.y,heading:ghost.heading});
      }
      return {frames,eta,exhaustedTurn:null};
    }
    const mode=onRouteEndMode(o);
    const frames=[]; const eta=[]; let wp=0, prev=null, approx=false;
    const exitPlan={route:[],next:0};
    const waterCourse=ship.vesselClass==='destroyer';
    for(let t=1;t<=horizon;t++){
      const steps=ship.detached&&ship.missionBehavior==='shore_shell'?Math.max(1,Math.round(ship.speed*.6)):stepsForTurn(ship, o);
      for(let i=0;i<steps;i++){
        if(wp>=route.length&&mode==='station')break;
        let point=route[wp];
        const shoreApproach=waterCourse&&ship.missionBehavior==='shore_shell'&&(ship.detached||mode==='circulate');
        if(waterCourse&&(point||shoreApproach)){
          const result=sailToWaypoint(ghost,point||shoreMovementGoal(ghost,ship),world,true);
          if(result.moved)frames.push({turn:t,kind:'step',x:ghost.x,y:ghost.y});
          if(result.blocked){frames.push({turn:t,kind:'blocked',x:ghost.x,y:ghost.y});break;}
          if(result.arrived&&point){eta[wp++]={turn:t,approx:false};if(wp>=route.length&&!shoreApproach)break;}
          continue;
        }
        if(!point){
          const last=route.length?route[route.length-1]:(o.route||[])[ (o.route||[]).length-1 ]||{x:ghost.x,y:ghost.y};
          if(mode==='circulate')point=steerLoiter(ghost, last);
          else if(mode==='hold')point=holdPoint(ghost);
          else if(mode==='withdraw'&&o.route.length){
            if(inExtractZone(ghost))break;
            fleetExitStep(ghost,exitPlan,world,true);continue;
          }
          else break;
        }
        const result=headingStepOn(world, ghost, point, {evade:true, dryRun:true});
        if(waterCourse&&result.moved)frames.push({turn:t,kind:'step',x:ghost.x,y:ghost.y});
        if(result.evaded){approx=true;frames.push({turn:t,kind:'evade',x:ghost.x,y:ghost.y,other:result.otherId});}
        if(result.blocked)frames.push({turn:t,kind:'blocked',x:ghost.x,y:ghost.y});
        if(route[wp]){
          const got=reachedWaypointGeom(ghost, route[wp], prev);
          prev=got.d;
          if(got.hit){eta[wp]={turn:t,approx};wp++;prev=null;approx=false;if(wp>=route.length)break;}
        }
      }
      frames.push({turn:t,kind:'pos',x:ghost.x,y:ghost.y,heading:ghost.heading});
      if(wp>=route.length&&mode==='station')break;
    }
    return {frames, eta, exhaustedTurn:route.length&&wp>=route.length?(eta[route.length-1]?.turn??null):null};
  }
  function refreshPreview(){
    if(state.previewOn===false||!state.selected||state.resolving){state.preview=null;return;}
    const ship=state.ships.find(s=>s.id===state.selected&&s.alive&&s.side==='player');
    const o=ship&&order(ship.id);
    if(!ship||!o||isFormationFollower(ship)){state.preview=null;return;}
    state.preview=projectCourse(ship, o);
  }
  function visualPosition(ship,now=performance.now()){
    const m=ship.visualMotion;if(!m)return {x:ship.x,y:ship.y};
    const p=Math.max(0,Math.min(1,(now-m.started)/m.duration)),ease=p*p*(3-2*p);
    if(p>=1){ship.visualMotion=null;return {x:ship.x,y:ship.y};}
    return {x:m.fromX+(m.toX-m.fromX)*ease,y:m.fromY+(m.toY-m.fromY)*ease};
  }
  function startVisualMotion(ship,from,duration){
    ship.visualMotion={fromX:from.x,fromY:from.y,toX:ship.x,toY:ship.y,started:performance.now(),duration:Math.max(1,duration)};
  }
  function reachWaypoint(ship,o,target){
    if(!target)return false;
    const reach=D.movement.headingMode?D.movement.waypointReach:0;
    const d=Math.max(Math.abs(ship.x-target.x),Math.abs(ship.y-target.y));
    if(d<=reach){o.next=(o.next||0)+1;o.wpPrev=null;return true;}
    const prev=o.wpPrev;o.wpPrev=d;
    // Перелёт только если уже почти дошли (иначе уход в сторону «съедает» ближние точки курса).
    if(prev!=null&&d>prev&&prev<=reach+1&&d<=reach+2){o.next=(o.next||0)+1;o.wpPrev=null;return true;}
    return false;
  }
  function arcPenalty(ship,target){
    if(!D.movement.headingMode)return 0;
    const diff=rumberDiff(ship.heading,headingToward(ship,target));
    return (diff===0||diff===4)?D.arcs.endOnPenaltyFaces:0;
  }
  function inTorpedoArc(ship,target){
    if(!D.movement.headingMode)return true;
    return rumberDiff(ship.heading,headingToward(ship,target))<=D.arcs.torpedoRumbes;
  }
  function plural(n,forms){const abs=Math.abs(n)%100,tail=abs%10;if(abs>10&&abs<20)return forms[2];if(tail===1)return forms[0];if(tail>=2&&tail<=4)return forms[1];return forms[2];}
  function nearestPlayer(ship){return fighting('player').sort((a,b)=>distance(ship,a)-distance(ship,b))[0];}
  function nearestTransport(ship){return alive('enemy').filter(s=>s.objective).sort((a,b)=>distance(ship,a)-distance(ship,b))[0];}
  const order = id => state.orders[id];
  function emptyReportGroups(){return {contacts:[],enemy:[],own:[],problems:[]};}
  const reporterNames={flag:D.officers.flag.name,navigator:D.officers.navigator.name,xo:D.officers.xo?.name||D.officers.flag.name,engine:D.officers.engine.name,lookout:D.officers.lookout.name};
  const officerPortraitByName=Object.fromEntries(Object.values(D.officers).map(o=>[o.name,o.portrait]));
  const artilleryNames={p1:'лейтенант Штакельберг',p2:'мичман Губонин',p3:'лейтенант Арсеньев'};
  function hullName(ship){return ship.name.match(/[«»]([^«»]+)[»]/)?.[1]||ship.name;}
  function gunnerySpeaker(ship){
    const officer=artilleryNames[ship.id]||'старший артиллерийский офицер';
    return `Комендоры плутонга «${hullName(ship)}», ${officer}`;
  }
  function report(text, kind='', speaker=null, bucket=null, detail=null, planId=null) {
    const group=bucket||(kind==='guns'?'enemy':'problems');
    const defaultSpeaker=kind==='nav'?reporterNames.navigator:kind==='eng'?reporterNames.engine:kind==='guns'?reporterNames.flag:reporterNames.flag;
    const who=speaker||defaultSpeaker;
    const entry={uid:++state.reportUid,text,detail:detail||null,speaker:who,kind,portrait:officerPortraitByName[who]||null,planId:planId||null,group,turn:state.reportTurn};
    state.turnReports[group].push(entry);
    state.liveReports.push(entry);
    if(state.liveReports.length>14)state.liveReports=state.liveReports.slice(-14);
    renderReports();
  }
  function lightGunVsArmor(shooter, target){
    return !!(shooter&&target&&shooter.vesselClass==='destroyer'&&!shooter.battery&&!target.objective&&!isStructure(target)&&(target.armor||0)>=1);
  }
  function applyGunDamageForTest(shooter, target, ammo='he', baseDamage=1){
    const amount=Math.max(0, baseDamage??shooter?.damage??1);
    if(ammo==='torpedo'){
      const loss=Math.max(2, Math.ceil(target.maxHp*(D.combat.torpedoSingleHpFrac??0.28)));
      target.hp=Math.max(0, target.hp-loss);
      return loss;
    }
    if(lightGunVsArmor(shooter, target)){
      const LG=D.lightGunnery;
      const heavy=(target.armor||0)>=2;
      const hull=heavy
        ? Math.round(amount*(LG.vsHeavyArmorHullMult??0))
        : Math.min(Math.round(amount*(LG.vsArmorHullMult??1)), LG.vsArmorHullCap??1);
      target.hp=Math.max(0, target.hp-hull);
      if(Math.random()<(LG.superstructureFireChance??0)){
        target.fireTurns=Math.max(target.fireTurns||0, 2);
        target.superstructureFire=true;
      }
      if(Math.random()<(LG.rangefinderKillChance??0))target.rangefinderTurns=Math.max(target.rangefinderTurns||0, 2);
      if(Math.random()<(LG.suppressionChance??0))target.magazinePenalty=Math.max(target.magazinePenalty||0, 1);
      return hull;
    }
    target.hp=Math.max(0, target.hp-amount);
    return amount;
  }
  function zoneClassOf(target){
    if(target?.objective)return 'transport';
    if(target?.vesselClass==='destroyer')return 'destroyer';
    return 'cruiser';
  }
  function sternAspect(shooter, target, km){
    const cfg=D.hitZones||{};
    if((km||0)>(cfg.sternAspectKm??3))return false;
    const stern=((target.heading||0)+4)%8;
    return rumberDiff(headingToward(target, shooter), stern)<=(cfg.sternAspectRhumbs??1);
  }
  function pickHitZone(shooter, target, ammo, km){
    const table=D.hitZones?.[zoneClassOf(target)]?.[ammo]||D.hitZones?.[zoneClassOf(target)]?.he||[['надстройки',1]];
    const boost=sternAspect(shooter, target, km);
    const mult=D.hitZones?.sternAspectMult??3;
    const rows=table.map(([name,w])=>[name, boost&&/рул|кормов/.test(name)?w*mult:w]).filter(([,w])=>w>0);
    let sum=0; for(const [,w] of rows) sum+=w;
    let roll=Math.random()*sum;
    for(const [name,w] of rows){roll-=w; if(roll<=0)return name;}
    return rows[rows.length-1][0];
  }
  function gunLabel(ship){
    if(ship.battery)return 'береговыми орудиями';
    if(ship.vesselClass==='destroyer')return 'орудиями миноносца';
    if(ship.armor>=2||ship.damage>=3)return 'орудиями главного калибра';
    return 'орудиями среднего калибра';
  }
  function targetCallsign(target){
    if(target.battery)return 'береговую батарею';
    if(target.objective)return target.name||'транспорт';
    return target.name||'цель';
  }
  function zoneSpeech(zone){
    const map={
      'носовая башня':'носовую башню главного калибра','кормовая башня':'кормовую башню главного калибра',
      'носовое орудие':'носовое орудие','кормовое орудие':'кормовое орудие','кочегарка':'кочегарку / котлы',
      'машинное отделение':'машинное отделение','руль':'штуртросы и рулевое','погреб боезапаса':'погреб / крюйт-камеру',
      'борт ниже ватерлинии':'борт ниже ватерлинии','борт выше ватерлинии':'надводный борт',
      'надстройки':'мостик и надстройки','дымовая труба':'район фок-мачты и дымовой трубы',
      'орудийный двор':'орудийный двор','наблюдательный пост':'дальномерный пост','каземат':'каземат','склад боеприпасов':'склад боеприпасов'
    };
    return map[zone]||zone;
  }
  const flagship = () => state.ships.find(ship=>ship.id===state.flagshipId);
  const flagshipIncapacitated = ship => !ship||!ship.alive||ship.hp<=Math.ceil(ship.maxHp*.4);
  const commandDisrupted = () => state.turn<=state.commandDisruptedThrough;
  function refreshCommandStatus(){
    if(state.resolving)return;
    const current=flagship();
    if(flagshipIncapacitated(current)&&state.disruptedFlagshipId!==state.flagshipId){
      state.disruptedFlagshipId=state.flagshipId;state.commandDisruptedThrough=state.turn;
      report(`${current?.name||'Флагман'}: управление отрядом потеряно. Корабли один ход действуют самостоятельно; приказы временно не принимаются.`,'mate',reporterNames.flag,'problems');
      return;
    }
    if(state.disruptedFlagshipId&&state.turn>state.commandDisruptedThrough){
      const oldId=state.disruptedFlagshipId,oldOrder=order(oldId);
      const replacement=alive('player').filter(ship=>ship.id!==oldId).sort((a,b)=>(a.vesselClass==='cruiser'?0:1)-(b.vesselClass==='cruiser'?0:1)||b.hp-a.hp)[0];
      if(replacement){
        const nextOrder=order(replacement.id);
        if(oldOrder&&nextOrder){nextOrder.route=oldOrder.route.map(point=>({...point}));nextOrder.next=oldOrder.next;nextOrder.speed=oldOrder.speed;nextOrder.range=oldOrder.range;}
        state.flagshipId=replacement.id;state.disruptedFlagshipId=null;state.selected=replacement.id;
        report(`После потери управления флаг перенесён на ${replacement.name}. Корабли снова принимают приказы.`,'mate',reporterNames.flag,'problems');
      }
    }
  }
  function canReceiveOrders(ship){
    if(!ship||ship.surrendered||ship.detached||commandDisrupted())return false;
    const leader=flagship();
    if(state.formation==='loose'&&leader&&leader.alive&&ship.id!==leader.id&&distance(ship,leader)>D.formation.signalRangeCells)return false;
    return true;
  }
  function isFormationFollower(ship){return state.formation!=='loose'&&ship.id!==state.flagshipId&&order(ship.id)?.duty!=='individual';}
  function formationPoint(ship,leader){
    const rawForward=RUMBES[leader.heading||0],length=Math.hypot(rawForward[0],rawForward[1])||1,forward={x:rawForward[0]/length,y:rawForward[1]/length},side={x:-forward.y,y:forward.x},spacing=D.formation.spacingCells;
    const followers=alive('player').filter(candidate=>candidate.id!==leader.id&&order(candidate.id)?.duty!=='individual');
    const rank=Math.max(1,followers.findIndex(candidate=>candidate.id===ship.id)+1);
    let along=0,across=0;
    if(order(ship.id)?.duty==='escort'){
      // Охранение: чуть впереди флагмана на пеленге — раньше видит дымы.
      const ahead=ship.missionBehavior==='guard'?1.25:.75;
      return {x:leader.x+forward.x*spacing*ahead+side.x*spacing,y:leader.y+forward.y*spacing*ahead+side.y*spacing};
    }
    if(state.formation==='column')along=-spacing*rank;
    else if(state.formation==='abreast')across=(rank%2? -1:1)*spacing*Math.ceil(rank/2);
    else {along=-spacing*rank;across=(state.formation==='echelon-port'?-1:1)*spacing*rank;}
    return {x:leader.x+forward.x*along+side.x*across,y:leader.y+forward.y*along+side.y*across};
  }
  function destroyerMissionSpec(id){
    return D.destroyerMissions?.[id]||D.destroyerMissions?.scout||{title:'Разведка',short:'',advice:''};
  }
  function updateCouncilAdvice(){
    const choice=document.querySelector('input[name="doctrine"]:checked')?.value||'flank';
    const dd=document.querySelector('input[name="ddMission"]:checked')?.value||'scout';
    const cruiserAdvice={
      flank:'Крейсера: дальняя дуэль, не наползать. Приоритет — охранение; конвой бьют, когда дистанция удобна.',
      convoy:'Крейсера: полный ход прямо на конвой. Высокий риск батареи и эсминцев на встречных курсах.',
      screen:'Крейсера: связать охранение бронебойным, не давать эсминцам прикрыть транспорты.',
      preserve:'Крейсера: максимальная дистанция и автоотход при критических. Главное — сохранить отряд.'
    };
    const mission=destroyerMissionSpec(dd);
    $('councilAdvice').innerHTML=`${cruiserAdvice[choice]||cruiserAdvice.flank}<span class="dd-line"><b>«Сокол» · ${mission.title}.</b> ${mission.advice}</span>`;
  }
  function averagePoint(ships){
    if(!ships.length)return null;
    return {x:Math.round(ships.reduce((n,s)=>n+s.x,0)/ships.length),y:Math.round(ships.reduce((n,s)=>n+s.y,0)/ships.length)};
  }
  function primaryObjectiveDone(){
    return state.sunk>=D.objectiveTransports||!alive('enemy').some(s=>s.objective);
  }
  function applyDestroyerMission(ship, convoy, screen, approach){
    const o=order(ship.id);
    const mission=state.destroyerMission||'scout';
    ship.missionBehavior=mission;
    o.next=0;o.targetId=null;o.route=[];o.shell='he';
    const scoutOut={x:Math.min(boardSize-5, ship.x+12), y:Math.max(2, Math.min(boardSize-3, convoy.y-4))};
    if(mission==='scout'){
      // Вперёд донести пеленг, затем вернуться к флагману — без петли обратно в зону огня.
      o.duty='individual';o.speed='fast';o.range='far';o.weapon='guns';o.targetMode='escort';o.damageControl='withdraw';
      o.route=[
        scoutOut,
        {x:Math.min(boardSize-4, scoutOut.x+4), y:scoutOut.y},
        {x:Math.max(ship.x, approach.x-2), y:ship.y}
      ];
    }else if(mission==='divert'){
      o.duty='individual';o.speed='fast';o.range='normal';o.weapon='guns';o.targetMode='escort';o.damageControl='withdraw';
      o.route=[
        {x:Math.max(ship.x+6, Math.min(boardSize-4, screen.x-8)), y:Math.min(boardSize-3, screen.y+10)},
        {x:Math.max(ship.x+4, Math.min(boardSize-4, screen.x-4)), y:Math.min(boardSize-2, screen.y+6)},
        {x:Math.max(ship.x+2, approach.x), y:ship.y}
      ];
    }else if(mission==='hunt_dd'){
      o.duty='individual';o.speed='fast';o.range='normal';o.weapon='guns';o.targetMode='escort';o.damageControl='manual';
      o.route=[
        {x:Math.max(ship.x+6, screen.x-10), y:screen.y},
        {x:Math.max(ship.x+8, screen.x-4), y:Math.max(2, Math.min(boardSize-3, screen.y+(ship.y<screen.y?-2:2)))}
      ];
    }else if(mission==='flank'){
      o.duty='individual';o.speed='fast';o.range='close';o.weapon='torpedo';o.targetMode='transport';o.damageControl='manual';
      o.route=[
        {x:Math.max(ship.x+6, Math.min(boardSize-4, convoy.x-2)), y:Math.min(boardSize-3, convoy.y+10)},
        {x:Math.max(approach.x, convoy.x-4), y:Math.min(boardSize-3, convoy.y+5)},
        {x:Math.max(approach.x, convoy.x-1), y:Math.min(boardSize-2, convoy.y+2)}
      ];
    }else if(mission==='shore_shell'){
      o.duty='individual';o.speed='fast';o.range='normal';o.weapon='guns';o.targetMode='shore';o.shell='he';o.damageControl='manual';
      o.fireMode='rapid';
      o.onRouteEnd='circulate';
      ship.shoreShellPhase='outbound';
      o.route=[
        {x:Math.min(boardSize-6, Math.max(ship.x+8, 24)), y:Math.min(boardSize-4, Math.max(ship.y+4, 18))},
        {x:Math.min(boardSize-5, 28), y:Math.min(boardSize-3, 22)},
        {x:Math.min(boardSize-4, 28), y:Math.min(boardSize-2, 28)},
        {x:Math.min(boardSize-3, 30), y:Math.min(boardSize-2, 34)}
      ];
    }else{
      // guard
      o.duty='escort';o.speed='cruise';o.range='far';o.weapon='guns';o.targetMode='escort';o.damageControl='withdraw';
      o.route=[];
    }
    chartDestroyerOrders(ship);
  }
  function southernShoreTargets(){
    return alive('enemy').filter(s=>(s.lighthouse||s.post||s.kind==='warehouseS')&&!s.battery);
  }
  function shoreShellReturnPoint(ship){
    const leader=flagship();
    if(leader&&leader.alive)return {x:leader.x,y:leader.y};
    return extractionPointFor(ship);
  }
  function shoreMovementGoal(from,ship){
    const shore=ship.shoreShellPhase!=='return'&&southernShoreTargets().sort((a,b)=>distance(from,a)-distance(from,b))[0];
    return shore?{x:Math.max(2,shore.x-6),y:shore.y}:shoreShellReturnPoint(ship);
  }
  function approachShoreOrGroup(ship){
    return !!sailToWaypoint(ship,shoreMovementGoal(ship,ship),snapshotWorld()).moved;
  }
  function refreshShoreShellOrders(ship){
    if(!ship||ship.vesselClass!=='destroyer'||(ship.missionBehavior||state.destroyerMission)!=='shore_shell')return;
    if(ship.surrendered||ship.grounded||ship.deadInWater||ship.autoWithdraw)return;
    const o=order(ship.id); if(!o||o.withdrawToZone)return;
    const left=southernShoreTargets();
    if(ship.shoreShellPhase==='return'&&o.route.length===1&&o.route[0].rendezvous){
      const home=shoreShellReturnPoint(ship), last=o.route[0];
      if(last.x!==home.x||last.y!==home.y){o.route=[{...home,rendezvous:true}];o.next=0;}
    }else if(!left.length&&ship.shoreShellPhase!=='return'){
      ship.shoreShellPhase='return';
      o.targetMode='escort'; o.speed='fast'; o.range='far'; o.duty='individual';
      o.route=[{...shoreShellReturnPoint(ship),rendezvous:true}]; o.next=0; o.exhaustedOnTurn=null;
      report(`${ship.name}: южные цели обстреляны / выведены — возвращаюсь к отряду.`,'nav',reporterNames.navigator,'own');
      logEvent('maneuver', `${journalName(ship)}: обстрел юга выполнен, курс к флагману.`, {minute:1, shipId:ship.id});
    }
  }
  function applyDoctrineDisposition(){
    const transports=state.ships.filter(s=>s.objective&&s.alive);
    const escorts=state.ships.filter(s=>s.side==='enemy'&&s.alive&&!s.objective&&!isStructure(s));
    const convoy=averagePoint(transports)||{x:16,y:16};
    const screen=averagePoint(escorts)||convoy;
    // Подход и отстой считаем от текущей позиции флагмана, а не «магической» клеткой 6.
    const leader=flagship()||alive('player').find(s=>s.vesselClass==='cruiser')||alive('player')[0];
    const leadX=leader?.x??2;
    const approach={x:Math.round((leadX+convoy.x)/2), y:convoy.y};
    const standoffPoint={x:Math.max(leadX+2, Math.min(convoy.x-14, screen.x-12)), y:screen.y};
    for(const ship of alive('player')){
      if(ship.vesselClass==='destroyer'){
        applyDestroyerMission(ship, convoy, screen, approach);
        continue;
      }
      const o=order(ship.id);
      o.next=0;o.targetId=null;o.route=[];o.duty='formation';o.weapon='guns';
      if(state.doctrine==='flank'){
        o.speed='cruise';o.range='far';o.shell='he';o.damageControl='withdraw';o.targetMode='escort';
        if(ship.id===state.flagshipId)o.route=[{x:standoffPoint.x,y:standoffPoint.y},{x:Math.max(standoffPoint.x,screen.x-10),y:screen.y}];
      }else if(state.doctrine==='convoy'){
        // Прямой перехват: полный ход в гущу конвоя, ближняя дистанция — без дуэльного отворота.
        o.speed='fast';o.range='close';o.shell='he';o.damageControl='manual';o.targetMode='transport';
        if(ship.id===state.flagshipId){
          o.route=[
            {x:approach.x,y:approach.y},
            {x:convoy.x,y:convoy.y},
            {x:Math.min(boardSize-3, convoy.x+4), y:convoy.y}
          ];
        }
      }else if(state.doctrine==='screen'){
        o.speed='cruise';o.range='normal';o.shell='ap';o.damageControl='manual';o.targetMode='escort';
        if(ship.id===state.flagshipId)o.route=[{x:Math.max(leadX+4,screen.x-10),y:screen.y},{x:Math.max(leadX+6,screen.x-4),y:screen.y}];
      }else{
        o.speed='cruise';o.range='far';o.shell='he';o.damageControl='withdraw';o.targetMode='doctrine';
        if(ship.id===state.flagshipId)o.route=[{x:standoffPoint.x,y:standoffPoint.y}];
      }
    }
  }
  function beginBattle(){
    state.doctrine=document.querySelector('input[name="doctrine"]:checked')?.value||'flank';
    state.destroyerMission=document.querySelector('input[name="ddMission"]:checked')?.value||'scout';
    applyDoctrineDisposition();
    state.started=true;$('councilModal').classList.add('hidden');
    const leader=flagship();
    const convoy=state.ships.filter(s=>s.objective&&s.alive);
    const cx=averagePoint(convoy)||{x:16,y:16};
    const bearing=leader?compassBearing(leader,cx):'ост';
    const km=leader?(distance(leader,cx)*D.cellMeters/1000).toFixed(0):'?';
    const ddMission=destroyerMissionSpec(state.destroyerMission);
    report('Диспозиция крейсеров утверждена. '+($('councilAdvice').textContent||'').split('«Сокол»')[0].trim(),'nav',reporterNames.flag,'problems');
    report(`Миноносцу «Сокол» — задание «${ddMission.title}»: ${ddMission.short}.`,'nav',reporterNames.xo,'problems');
    const formationLabel=$('formationOrder').selectedOptions?.[0]?.text||'кильватерная колонна';
    report(`Флагман ${leader?.name||'не назначен'} ведёт крейсера в строю «${formationLabel}»; курс по диспозиции уже проложен.`,'nav',reporterNames.flag,'problems');
    report(`Конвой пеленг ${bearing}, около ${km} км, идёт к восточному мысу под прикрытие батареи, затем зюйдом к выходу из района.`,'nav',reporterNames.navigator,'contacts');
    report('Комендорам: фугасный — по небронированным целям; бронебойный — по поясу и машинам. Дуэль крейсеров — настольная: попадания бьют пожары, дальномеры, плутонги и ход, а не топят с двух залпов.','guns',gunnerySpeaker({id:'p1',name:'Крейсер «Витязь»'}),'problems');
    report(`Штурман: на восточном мысу — 10-дм батарея устаревшего образца, опасная зона ~${D.combat.batteryRangeKm||10} км; уверенный огонь лишь ближе середины. Склады и причал на кромке берега; на юге — пост и маяк. Подкрепления: «Касаги», затем «Ниссин», потом «Асама».`,'nav',reporterNames.navigator,'problems');
    // Старт боя = начало хода: снимаем дымовые блокировки, силуэты по дистанции.
    clearOpeningSmokeLocks();
    refreshContacts(true);
    state.selected=state.flagshipId;issueTacticalAdvice();logDeparture();update();draw();
  }
  function registerAdvicePlan(plan){
    const id=plan.id||`advice-${++state.adviceSeq}`;
    const full={...plan,id};
    state.advicePlans[id]=full;
    return full;
  }
  function adviceButtonHtml(plan){
    if(!plan?.id||!plan.actions?.length)return '';
    if(state.acceptedPlans[plan.id])return `<button type="button" class="accept-plan-btn done" disabled>Принято</button>`;
    if(state.done||state.resolving||!state.started)return '';
    return `<button type="button" class="accept-plan-btn" data-accept-plan="${plan.id}">Принять</button>`;
  }
  function findWaterNear(x,y){
    const board=D.mapSize*D.gridScale;
    let best=null,bestD=Infinity;
    for(let yy=0;yy<board;yy++)for(let xx=0;xx<board;xx++){
      if(isLand(xx,yy))continue;
      const d=Math.hypot(xx-x,yy-y);
      if(d<bestD){bestD=d;best={x:xx,y:yy};}
    }
    return best||{x,y};
  }
  function plotEscapeRoute(ship){
    const o=order(ship.id); if(!o||isStructure(ship))return;
    o.duty='individual'; o.next=0; o.route=[];
    const escape=extractionPointFor(ship);
    // Только точки на вест от текущей позиции — иначе корабль разворачивается «назад» к устаревшему waypoint.
    const midX=Math.round((ship.x+escape.x)/2);
    const points=[];
    if(midX<ship.x-1)points.push(findWaterNear(midX, escape.y));
    points.push(escape);
    for(const p of points){
      if(p.x>ship.x)continue;
      const last=o.route.at(-1);
      if(!last||last.x!==p.x||last.y!==p.y)o.route.push({x:p.x,y:p.y});
    }
    if(!o.route.length)o.route.push(escape);
  }
  // Общий отход заканчивается на любой свободной клетке зоны, а не у одной
  // общей точки. Поиск по воде допускает и временный обход мыса на восток.
  const exitHeadings=[4,3,5,2,6,1,7,0];
  function exitCellOpen(world,ship,x,y){
    return x>=0&&y>=0&&x<boardSize&&y<boardSize&&!isLand(x,y)
      &&(!world||(!world.ships.some(s=>s.id!==ship.id&&s.x===x&&s.y===y)&&!separationOffender(world,x,y,ship)));
  }
  // Без goal ищем вход в зону; с goal — заданную точку. Точку на суше
  // переносим только на достижимую воду (ближняя клетка за перешейком не годится).
  function waterPassage(ship,world,goal,allowNearest=false){
    const start=ship.y*boardSize+ship.x, queue=[start];
    const parent=new Int32Array(boardSize*boardSize).fill(-1);
    const headings=goal?exitHeadings.slice().sort((a,b)=>rumberDiff(a,headingToward(ship,goal))-rumberDiff(b,headingToward(ship,goal))):exitHeadings;
    const exact=goal&&exitCellOpen(world,ship,goal.x,goal.y);
    let end=-1, best=Infinity;
    parent[start]=start;
    for(let i=0;i<queue.length;i++){
      const cell=queue[i], x=cell%boardSize, y=Math.floor(cell/boardSize);
      if(goal?x===goal.x&&y===goal.y:x<=extractXMax()){end=cell;break;}
      if(goal&&(!exact||allowNearest)){
        const d=(x-goal.x)**2+(y-goal.y)**2;
        if(d<best){best=d;end=cell;}
      }
      for(const h of headings){
        const [dx,dy]=RUMBES[h], nx=x+dx, ny=y+dy, next=ny*boardSize+nx;
        if(parent[next]!==-1||!exitCellOpen(world,ship,nx,ny))continue;
        if(goal&&dx&&dy&&(isLand(x+dx,y)||isLand(x,y+dy)))continue;
        parent[next]=cell; queue.push(next);
      }
    }
    if(end<0)return null;
    const turns=[]; let lastDirection=null;
    for(let p=end;p!==start;p=parent[p]){
      const direction=p-parent[p];
      if(direction!==lastDirection)turns.push({x:p%boardSize,y:Math.floor(p/boardSize)});
      lastDirection=direction;
    }
    return turns.reverse();
  }
  function fleetExitRoute(ship,world){return waterPassage(ship,world,null)||[];}
  const chartLegs=new Map(), activePassages=new WeakMap();
  function chartLeg(from,to){
    const key=`${from.x},${from.y}:${to.x},${to.y}`;
    if(!chartLegs.has(key)){
      if(chartLegs.size>=1024)chartLegs.clear();
      chartLegs.set(key,waterPassage(from,null,to));
    }
    return chartLegs.get(key);
  }
  function chartDestroyerOrders(ship){
    const o=order(ship.id);
    if(!o||o.withdrawToZone)return;
    let from=ship;
    for(let i=o.next||0;i<o.route.length;i++){
      const p=o.route[i].chartGoal||o.route[i];
      const drawn=chartLeg(from,p);
      if(isLand(p.x,p.y)||!drawn){
        const path=drawn||waterPassage(from,null,p,true);
        if(path)o.route[i]={...(path.at(-1)||{x:from.x,y:from.y}),chartGoal:p};
      }else o.route[i]=p;
      from=o.route[i];
    }
  }
  function steerPassageStep(ship,wp,world){
    const desired=headingToward(ship,wp), diff=(desired-(ship.heading||0)+8)%8;
    if(D.movement.headingMode){
      if(ship.turnCooldown>0)ship.turnCooldown--;
      else if(diff){
        ship.heading=((ship.heading||0)+(diff<=4?1:7))%8;
        ship.turnCooldown=Math.max(0,turnCostFor(ship)-1);
      }
      if(ship.heading!==desired)return false;
    }else ship.heading=desired;
    ship.x+=Math.sign(wp.x-ship.x); ship.y+=Math.sign(wp.y-ship.y);
    syncGhost(world,ship);
    return true;
  }
  function sailToWaypoint(ship,goal,world,dryRun=false){
    if(ship.alive===false||ship.grounded||ship.deadInWater||ship.captured||ship.surrendered)return {};
    if(ship.steeringLost>0){
      activePassages.delete(ship);
      return headingStepOn(world,ship,null,{dryRun});
    }
    let plan=activePassages.get(ship);
    if(!plan||plan.gx!==goal.x||plan.gy!==goal.y||plan.x!==ship.x||plan.y!==ship.y||plan.mask!==runtimeLandMask){
      plan={gx:goal.x,gy:goal.y,x:ship.x,y:ship.y,mask:runtimeLandMask,path:chartLeg(ship,goal),i:0};
      activePassages.set(ship,plan);
    }
    if(!plan.path)return {blocked:true};
    let wp=plan.path[plan.i];
    if(wp&&!exitCellOpen(world,ship,ship.x+Math.sign(wp.x-ship.x),ship.y+Math.sign(wp.y-ship.y))){
      plan.path=waterPassage(ship,world,goal); plan.i=0;
      if(!plan.path){activePassages.delete(ship);return {blocked:true};}
      wp=plan.path[0];
    }
    const moved=!!wp&&steerPassageStep(ship,wp,world);
    plan.x=ship.x;plan.y=ship.y;
    if(wp&&ship.x===wp.x&&ship.y===wp.y)plan.i++;
    // Занятый флагманом пункт сбора достигается рядом, не на клетке его корпуса.
    const arrived=plan.i===plan.path.length&&(isLand(goal.x,goal.y)||chebyshev(ship,goal)<=1);
    if(!arrived&&plan.i===plan.path.length)activePassages.delete(ship);
    return {moved,arrived};
  }
  function followDestroyerCourse(ship,o){
    const result=sailToWaypoint(ship,o.route[o.next||0],snapshotWorld());
    if(result.arrived){
      o.next=(o.next||0)+1; o.wpPrev=null;
      if(o.next===o.route.length)o.exhaustedOnTurn=state.turn;
    }
    return !!result.moved;
  }
  function fleetExitStep(ship,o,world,dryRun=false){
    if(inExtractZone(ship)||ship.alive===false||ship.grounded||ship.deadInWater||ship.captured||ship.surrendered)return false;
    if(ship.steeringLost>0){
      // Приказ не чинит руль. После рыскания проложим путь от фактической позиции.
      o.route=[]; o.next=0;
      return headingStepOn(world,ship,null,{dryRun}).moved;
    }
    let wp=o.route[o.next];
    const nextFree=p=>p&&exitCellOpen(world,ship,ship.x+Math.sign(p.x-ship.x),ship.y+Math.sign(p.y-ship.y));
    if(!nextFree(wp)){
      o.route=fleetExitRoute(ship,world); o.next=0; wp=o.route[0];
      if(!wp)return false; // вход занят; повторить после перемещения остальных
    }
    if(!steerPassageStep(ship,wp,world))return false;
    if(ship.x===wp.x&&ship.y===wp.y)o.next++;
    return true;
  }
  function moveOnExitOrder(ship,o){
    if(inExtractZone(ship))return false;
    const moved=fleetExitStep(ship,o,snapshotWorld());
    if(inExtractZone(ship)){
      ship.autoWithdraw=false;
      noteExtractProgress();
    }
    return moved;
  }
  function assignFleetExit(ship){
    const o=order(ship.id);
    Object.assign(o,{withdrawToZone:true,duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',
      targetMode:'escort',targetId:null,weapon:'guns',route:fleetExitRoute(ship,snapshotWorld()),next:0,wpPrev:null});
    ship.autoWithdraw=!inExtractZone(ship);
  }
  function releaseFleetExit(ship){
    const o=ship&&order(ship.id);
    if(!o?.withdrawToZone)return;
    o.withdrawToZone=false;
    ship.autoWithdraw=false;
    state.postMissionWithdrawn=false;
    state.flagshipEndOffered=false;
  }
  function targetShipsForAction(action, fallbackShip){
    if(action.shipId==='all-cruisers')return alive('player').filter(s=>s.vesselClass==='cruiser'&&!s.surrendered);
    if(action.shipId==='all-players')return alive('player').filter(s=>!s.surrendered&&!isStructure(s));
    if(action.shipId==='destroyer')return alive('player').filter(s=>s.vesselClass==='destroyer'&&!s.surrendered);
    if(action.shipId){const s=state.ships.find(x=>x.id===action.shipId&&x.alive);return s?[s]:[];} 
    return fallbackShip?[fallbackShip]:[];
  }
  function acceptAdvicePlan(planId){
    const plan=state.advicePlans[planId];
    if(!plan||state.acceptedPlans[planId]||state.done||state.resolving||!state.started)return false;
    const focus=plan.shipId?state.ships.find(s=>s.id===plan.shipId):null;
    for(const action of (plan.actions||[])){
      const ships=targetShipsForAction(action, focus);
      for(const ship of ships){
        if(!canReceiveOrders(ship)&&ship.id!==state.flagshipId)continue;
        const o=order(ship.id); if(!o)continue;
        const patch=action.patch||{};
        if(patch.route||patch.duty||action.escapeRoute)releaseFleetExit(ship);
        for(const [k,v] of Object.entries(patch)){
          if(k==='autoWithdraw'){ship.autoWithdraw=!!v;continue;}
          o[k]=v;
        }
        if(action.escapeRoute)plotEscapeRoute(ship);
        if(action.prizeCapture)tryWarshipPrize(ship, state.ships.find(s=>s.id===action.prizeCapture));
        if(action.select)state.selected=ship.id;
      }
    }
    state.acceptedPlans[planId]=true;
    report(`Принят план: ${plan.title||'рекомендация офицера'}. Приказы обновлены.`,'nav',reporterNames.flag,'problems');
    issueTacticalAdvice(true);
    update();draw();
    return true;
  }
  function bindAdviceButtons(root=document){
    root.querySelectorAll('[data-accept-plan]').forEach(btn=>{
      btn.addEventListener('click',e=>{
        e.preventDefault();e.stopPropagation();
        acceptAdvicePlan(btn.dataset.acceptPlan);
      });
    });
  }
  function recommendationPlanFor(ship){
    if(!ship.alive||ship.surrendered)return null;
    const nearest=fighting('enemy').filter(e=>!e.objective).reduce((best,e)=>Math.min(best,distance(ship,e)),Infinity);
    const torpedoThreat=fighting('enemy').filter(e=>e.vesselClass==='destroyer'&&e.torpedoes>0).find(e=>distance(ship,e)<=cellsForKm(D.combat.torpedoThreatKm));
    const mk=(id,title,text,actions)=>registerAdvicePlan({id:`${ship.id}:${id}`,shipId:ship.id,title,text,actions});
    if(ship.detached)return mk('detached','Связь потеряна','Связь с флагманом потеряна: держать прежний курс отхода на вест либо сдаться, если враг на абордаже.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'cruise',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(mainBatteryOut(ship))return mk('battery-out','Огонь потерян','Главный калибр / плутонги выведены — предложить сдачу или отойти; потопление сейчас маловероятно.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(ship.sinkingTurns>0)return mk('sinking','Спасти корабль','Корабль тонет: полный ход из зоны огня, аварийная партия — пластырь и откачка; за 1–2 хода можно снять угрозу затопления.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',weapon:'guns',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if((ship.flooding||0)>=2)return mk('flood','Пластырь','Вода в трюмах: разорвать дистанцию и завести пластырь — при отходе партия чинит за 1–2 хода.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(ship.hp<=Math.ceil(ship.maxHp*.4))return mk('critical','Срочный отход','Срочно выйти из боя: отход за пределы огня и аварийный ремонт (пластырь, машины, пожар).',[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(ship.fireTurns>0)return mk('fire','Тушение','Пожар: отвернуть, снизить интенсивность боя — аварийная партия тушит быстрее на отходе.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'cruise',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(ship.steeringLost>0)return mk('steer','Управление','Повреждено управление: снизить ход и запросить механиков; курс корабля неустойчив.',[
      {shipId:ship.id,patch:{speed:'slow',range:'far',damageControl:'withdraw'},select:true}
    ]);
    if(ship.magazinePenalty>0)return mk('mag','Боезапас','Подача боезапаса повреждена: избегать интенсивного огня до ремонта.',[
      {shipId:ship.id,patch:{range:'far',shell:'he',damageControl:'withdraw'},select:true}
    ]);
    const prize=fighting('enemy').filter(e=>!e.objective&&!isStructure(e)&&(e.deadInWater||e.surrendered||(e.crippled&&e.speedKnots<=speedFloor(e)))&&chebyshev(ship,e)<=3)
      .sort((a,b)=>chebyshev(ship,a)-chebyshev(ship,b))[0];
    if(prize)return mk('prize',`Приз ${prize.name}`,`${prize.name} не управляется. Сближение в упор — расстрел / снятие команды в плен. Подтвердите высадку призовой партии.`,[
      {shipId:ship.id,patch:{duty:'individual',speed:'slow',range:'close',targetMode:'specific',targetId:prize.id},prizeCapture:prize.id,select:true}
    ]);
    if(torpedoThreat&&ship.vesselClass==='cruiser')return mk('torpedo',`Угроза ${torpedoThreat.name}`,`Торпедная угроза с ${torpedoThreat.name}: отвернуть и увеличить ход — не подпускать ближе ${D.combat.torpedoThreatKm} км.`,[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',targetMode:'escort',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    const patchDist=D.repair.combatPatchDistanceCells||8;
    const safeDist=D.repair.safeDistanceCells||12;
    if(ship.hp<ship.maxHp*.75&&nearest>safeDist)return mk('repair-far','Ремонт без помех','Вне обстрела прирост ремонта не съедают попадания: трюмная партия чинит корпус и машины.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'cruise',range:'far',damageControl:'withdraw'},escapeRoute:true,select:true}
    ]);
    if((ship.hp<ship.maxHp*.85||ship.flooding||ship.fireTurns)&&nearest>patchDist)return mk('repair-near','Аварийный ремонт','Партия уже работает; оторваться дальше — чтобы новые попадания не обнуляли ремонт.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'cruise',range:'far',damageControl:'withdraw'},select:true}
    ]);
    if(ship.hp<ship.maxHp*.75&&nearest<=patchDist)return mk('break-contact','Разорвать контакт','Повреждения: полный ход из зоны огня — ремонт идёт и под обстрелом, но прирост съедают попадания.',[
      {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
    ]);
    if(ship.vesselClass==='destroyer'){
      const mission=ship.missionBehavior||state.destroyerMission;
      if(mission==='scout'&&nearest<cellsForKm(8))return mk('scout-break','Разведка','Разведка: отвернуть от столкновения, донести пеленг флагману, не принимать бой.',[
        {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'far',weapon:'guns',targetMode:'escort'},escapeRoute:true,select:true}
      ]);
      if(mission==='guard')return mk('guard','Охранение','Охранение: держать пеленг у флагмана, докладывать дымы раньше крейсеров.',[
        {shipId:ship.id,patch:{duty:'escort',speed:'cruise',range:'far',weapon:'guns'},select:true}
      ]);
      if(nearest<cellsForKm(6))return mk('dd-flank','Фланговый обход','Крейсерский огонь опасен: обходить с фланга на полном ходу, торпедная атака — только с носового сектора.',[
        {shipId:ship.id,patch:{duty:'individual',speed:'fast',range:'close',weapon:'torpedo',targetMode:'transport'},select:true}
      ]);
    }
    if(nearest<12)return mk('hold-duel','Дуэль с дистанции','Противник близко. Крейсеру — держать дуэль на дистанции; миноносцу — не идти в кильватере отряда под батарею.',[
      {shipId:ship.id,patch:ship.vesselClass==='destroyer'?{duty:'individual',speed:'fast',range:'far'}:{speed:'cruise',range:'far',damageControl:'withdraw'},select:true}
    ]);
    return null;
  }
  function recommendationFor(ship){return recommendationPlanFor(ship)?.text||'';}
  function recommendationSpeaker(ship){return ship.fireTurns||ship.steeringLost||ship.magazinePenalty?reporterNames.engine:ship.detached||ship.hp<ship.maxHp*.75?reporterNames.xo:reporterNames.navigator;}
  function issueRecommendations(){
    for(const ship of alive('player')){
      const plan=recommendationPlanFor(ship);if(!plan)continue;
      const key=`${ship.detached?'det':''}:${ship.hp<ship.maxHp*.75?'damaged':'ready'}:${ship.fireTurns>0}:${ship.steeringLost>0}:${ship.magazinePenalty>0}:${mainBatteryOut(ship)}:${plan.id}`;
      if(ship.lastAdvice===key)continue;ship.lastAdvice=key;
      report(`${ship.name}: ${plan.text}`, 'mate',recommendationSpeaker(ship),'problems',null,plan.id);
    }
    issueTacticalAdvice();
  }
  function buildTacticalAdvicePlan(){
    const leader=flagship();
    const transports=alive('enemy').filter(s=>s.objective);
    const threatDD=fighting('enemy').filter(e=>e.vesselClass==='destroyer'&&e.torpedoes>0&&e.contactLevel>=2)
      .sort((a,b)=>distance(leader||a,a)-distance(leader||b,b))[0];
    const closeCruiser=fighting('enemy').filter(e=>e.vesselClass==='cruiser'&&e.contactLevel>=2)
      .sort((a,b)=>distance(leader||a,a)-distance(leader||b,b))[0];
    const sokol=alive('player').find(s=>s.vesselClass==='destroyer');
    let speaker=reporterNames.navigator, title='Диспозиция', text='', actions=[];
    if(threatDD&&leader&&distance(leader,threatDD)<=cellsForKm(D.combat.torpedoThreatKm+2)){
      speaker=reporterNames.xo; title='Торпедная угроза';
      text=`Эсминец ${threatDD.name} на торпедной дистанции. Рекомендую крейсерам отвернуть на ${compassBearing(leader,threatDD)==='ост'?'вест':'норд-вест'} и дать полный ход; «Соколу» — занять носовой сектор для торпедного залпа.`;
      actions=[
        {shipId:'all-cruisers',patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',targetMode:'escort',autoWithdraw:true},escapeRoute:true},
        {shipId:'destroyer',patch:{duty:'individual',speed:'fast',range:'close',weapon:'torpedo',targetMode:'escort'},select:true}
      ];
    }else if(sokol&&!sokol.surrendered){
      const mission=sokol.missionBehavior||state.destroyerMission;
      const spec=destroyerMissionSpec(mission);
      if(mission==='scout'){
        speaker=reporterNames.navigator; title='Разведка «Сокола»';
        text=`«Сокол» на разведке: держать полный ход впереди, докладывать дымы и не принимать бой с крейсером.`;
        actions=[{shipId:sokol.id,patch:{duty:'individual',speed:'fast',range:'far',weapon:'guns'},select:true}];
      }else if(mission==='guard'){
        speaker=reporterNames.xo; title='Охранение';
        text=`«Сокол» в охранении: пеленг у флагмана, раннее предупреждение о дымах — в атаку без приказа не ходить.`;
        actions=[{shipId:sokol.id,patch:{duty:'escort',speed:'cruise',range:'far',weapon:'guns'},select:true}];
      }else if(mission==='flank'&&order(sokol.id)?.duty==='formation'){
        speaker=reporterNames.navigator; title='Отделить «Сокол»';
        text=`Задание «${spec.title}», но «Сокол» снова в строю — верните индивидуальный курс, иначе под батареей он почти обречён.`;
        actions=[{shipId:sokol.id,patch:{duty:'individual',speed:'fast',range:'normal',weapon:'torpedo',targetMode:'transport'},select:true}];
      }else if(mission==='shore_shell'){
        speaker=reporterNames.xo; title='Обстрел юга';
        text=`«Сокол» идёт на юг: фугасом по маяку, посту и складам, затем возврат к отряду. Батарею в упор не брать.`;
        actions=[{shipId:sokol.id,patch:{duty:'individual',speed:'fast',range:'normal',weapon:'guns',shell:'he',targetMode:'shore',fireMode:'rapid'},select:true}];
      }else if(mission==='divert'||mission==='hunt_dd'||mission==='flank'){
        speaker=reporterNames.xo; title=spec.title;
        text=`«Сокол» по заданию «${spec.title}» — ${spec.short}.`;
        actions=[{shipId:sokol.id,patch:{duty:'individual',speed:'fast',range:mission==='flank'?'close':'far',weapon:mission==='flank'?'torpedo':'guns',targetMode:mission==='flank'?'transport':'escort'},select:true}];
      }
    }
    if(!text){
      if(closeCruiser&&leader&&distance(leader,closeCruiser)<cellsForKm(D.combat.duelMinKm)){
        speaker=reporterNames.xo; title='Разомкнуть дистанцию';
        text=`Дистанция до ${closeCruiser.name} меньше ${D.combat.duelMinKm} км — это уже не дуэль, а свалка. Разомкнуть до ${D.combat.duelPreferKm} км и вести огонь с дальней.`;
        actions=[{shipId:'all-cruisers',patch:{speed:'fast',range:'far',damageControl:'withdraw',targetMode:'escort'}}];
      }else if(primaryObjectiveDone()){
        speaker=reporterNames.flag; title='Отход после конвоя';
        text='Конвой сорван. Не болтаться под огнём — полный ход в зелёную зону отхода, «Соколу» прикрыть отход или оторваться.';
        actions=[
          {shipId:'all-cruisers',patch:{duty:'individual',speed:'fast',range:'far',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true},
          {shipId:'destroyer',patch:{duty:'individual',speed:'fast',range:'far',weapon:'guns',damageControl:'withdraw',autoWithdraw:true},escapeRoute:true,select:true}
        ];
      }else if(transports.length&&leader){
        const cx=averagePoint(transports);
        const ddHint=destroyerMissionSpec(state.destroyerMission).title;
        title='Курс по диспозиции';
        text=`Конвой пеленг ${compassBearing(leader,cx)}, ~${(distance(leader,cx)*D.cellMeters/1000).toFixed(0)} км. Крейсерам — по диспозиции; «Сокол» — задание «${ddHint}».`;
        actions=[]; // информационный совет без смены приказов
      }else{
        title='Спокойно';
        text='Угроз по пеленгу нет. Держать строй и курс по диспозиции.';
      }
    }
    return registerAdvicePlan({id:`tactical:${title}:${text.slice(0,48)}`,title,text,speaker,actions,scope:'squadron'});
  }
  function issueTacticalAdvice(skipReport=false){
    const box=$('tacticalAdvice'); if(!box)return;
    const plan=buildTacticalAdvicePlan();
    const speaker=plan.speaker||reporterNames.navigator;
    box.innerHTML=`<b>${speaker}</b><span>${plan.text}</span>${adviceButtonHtml(plan)}`;
    bindAdviceButtons(box);
    const key=`${speaker}|${plan.text}|${plan.id}`;
    if(!skipReport&&state.lastTacticalAdvice!==key&&state.started&&!state.resolving){
      state.lastTacticalAdvice=key;
      report(plan.text,'mate',speaker,'problems',null,plan.actions?.length?plan.id:null);
    }else state.lastTacticalAdvice=key;
  }
  function battleJournal(kind, text, data={}){
    const entry={turn:state.turn, kind, text, t:Date.now(), ...data};
    state.battleLog.push(entry);
    const log=$('eventLog');
    if(log){
      const cls=kind==='repair'||kind==='heal'?'good':kind==='damage'||kind==='anomaly'?'bad':kind==='decision'?'warn':'';
      log.innerHTML=`<p class="${cls}"><b>Х${entry.turn}</b> · ${text}</p>`+log.innerHTML;
    }
    return entry;
  }
  function shipGunReachCells(ship){
    if(!ship)return 0;
    if(ship.battery)return ship.range||cellsForKm(10);
    if(ship.vesselClass==='destroyer')return Math.min(ship.range||0, cellsForKm(D.combat.ddEffectiveGunKm||4.5));
    return ship.range||cellsForKm(ship.rangeKm||8);
  }
  function gunneryThreats(ship){
    return fighting(ship.side==='player'?'enemy':'player').filter(e=>!e.objective&&!e.surrendered&&!e.deadInWater&&(e.battery||(e.range||0)>0));
  }
  function repairSafety(ship){
    const threats=gunneryThreats(ship);
    if(!threats.length)return {safeFull:true, safePatch:true, underFire:false, nearest:null, margin:Infinity};
    let nearest=null, minDist=Infinity, minMargin=Infinity;
    for(const e of threats){
      const d=distance(ship,e), margin=d-shipGunReachCells(e);
      if(d<minDist){minDist=d;nearest=e;}
      if(margin<minMargin)minMargin=margin;
    }
    return {safeFull:minMargin>2, safePatch:minMargin>0, underFire:minMargin<=0, nearest, margin:minMargin};
  }
  function warnBatteryEnvelope(){
    const battery=state.ships.find(s=>s.battery&&s.alive);
    if(!battery)return;
    const reach=shipGunReachCells(battery);
    for(const ship of alive('player')){
      if(!ship.alive||ship.surrendered)continue;
      const inside=distance(ship,battery)<=reach;
      if(inside&&!ship.batteryInside){
        report(`${ship.name}: входим в опасную зону 10-дм батареи мыса (~${(reach*D.cellMeters/1000).toFixed(0)} км). Устаревшие орудия бьют реже; на краю зоны первые залпы по полному ходу ненадёжны.`,'nav',reporterNames.navigator,'problems');
      }
      ship.batteryInside=inside;
    }
  }
  function extractXMax(){
    const gs=D.gridScale, ex=D.extraction;
    // Нарисованная зелёная полоса — gs клеток в ширину; западнее линии тоже «за отходом».
    return (ex.x+1)*gs-1;
  }
  function extractionPointFor(ship){
    const gs=D.gridScale, ex=D.extraction;
    const ty=Math.max(ex.y*gs, Math.min((ex.y+ex.height-1)*gs, ship.y|0));
    return findWaterNear(ex.x*gs, ty);
  }
  function inExtractZone(ship){
    if(!ship||ship.grounded||ship.surrendered)return false;
    return ship.x<=extractXMax();
  }
  function holdingInExtract(ship){
    return !!(ship&&inExtractZone(ship)&&(ship.leftExtract||state.extractedIds.includes(ship.id)));
  }
  function outboundExtractWaypoint(o){
    const wp=o?.route?.[o.next||0];
    return wp&&wp.x>extractXMax()?wp:null;
  }
  // Стоим в зоне отхода после возврата — но не блокируем новый курс на ост и не стираем точки игрока.
  function shouldHoldInExtract(ship,o){
    if(!holdingInExtract(ship))return false;
    if(outboundExtractWaypoint(o))return false;
    return true;
  }
  function operationalPlayerShips(){
    // Живые и способные уйти: мель/сдача/приз не требуют зоны отхода.
    return alive('player').filter(s=>!s.surrendered&&!s.captured&&!s.grounded&&!s.deadInWater);
  }
  function isHealthyForExtract(ship){
    return !!(ship&&ship.alive&&!ship.surrendered&&!ship.captured&&!ship.grounded&&!ship.deadInWater
      &&!ship.crippled&&ship.hp>=Math.ceil(ship.maxHp*.55)&&(ship.flooding||0)<2&&(ship.fireTurns||0)<2);
  }
  function healthyPlayerShips(){
    return operationalPlayerShips().filter(isHealthyForExtract);
  }
  function shipIsExtracted(ship){
    return !!(ship&&ship.alive&&inExtractZone(ship)&&state.extractedIds.includes(ship.id));
  }
  function noteExtractProgress(){
    for(const ship of alive('player')){
      if(ship.surrendered||ship.captured||ship.grounded||ship.deadInWater)continue;
      if(ship.x>extractXMax())ship.leftExtract=true;
      else if((ship.leftExtract||order(ship.id)?.withdrawToZone)&&!state.extractedIds.includes(ship.id)){
        state.extractedIds.push(ship.id);
        report(`${ship.name}: ${ship.leftExtract?'вошёл в зону отхода':'уже в зоне отхода'} — выход из района засчитан.`,'nav',reporterNames.navigator,'own');
      }
    }
  }
  function cruiserExtracted(){
    noteExtractProgress();
    return state.extractedIds.some(id=>{
      const s=state.ships.find(x=>x.id===id);
      return s&&s.vesselClass==='cruiser';
    });
  }
  function allLivingExtracted(){
    noteExtractProgress();
    const living=operationalPlayerShips();
    if(!living.length)return false;
    return living.every(shipIsExtracted);
  }
  function allHealthyExtracted(){
    noteExtractProgress();
    const healthy=healthyPlayerShips();
    if(healthy.length)return healthy.every(shipIsExtracted);
    // Здоровых не осталось — засчитываем полный сбор живых.
    return allLivingExtracted();
  }
  function flagshipExtractedWithStragglers(){
    noteExtractProgress();
    const flag=flagship();
    if(!flag||!shipIsExtracted(flag))return false;
    const stragglers=operationalPlayerShips().filter(s=>s.id!==flag.id&&!shipIsExtracted(s));
    return stragglers.length>0;
  }
  function missionEndOutcome(){
    return pendingEndOutcome()||(primaryObjectiveDone()?'success':'raid_report');
  }
  function squadronSafeForEndOffer(){
    const living=operationalPlayerShips();
    if(!living.length)return false;
    const healthy=living.every(isHealthyForExtract);
    const withdrawing=living.every(s=>{
      const o=order(s.id);
      return !!(s.autoWithdraw||o?.damageControl==='withdraw'||inExtractZone(s)||state.postMissionWithdrawn);
    });
    const underFire=living.some(s=>repairSafety(s).underFire);
    return healthy&&withdrawing&&!underFire;
  }
  function pendingEndOutcome(){
    const transportsRemaining=state.ships.filter(s=>s.objective&&s.alive).length;
    const primaryFailed=state.sunk+transportsRemaining<D.objectiveTransports;
    if(state.sunk>=D.objectiveTransports)return 'success';
    if(primaryFailed)return transportsRemaining<=0?'raid_report':'raid_report';
    return null;
  }
  function recordHpDelta(ship, delta, reason, meta={}){
    if(!ship||!delta)return;
    const row=state.hpLedger[ship.id]||(state.hpLedger[ship.id]={name:ship.name,side:ship.side,maxHp:ship.maxHp,lost:0,healed:0,events:[]});
    if(delta<0)row.lost+=-delta; else row.healed+=delta;
    row.events.push({turn:state.turn, delta, reason, hp:ship.hp});
    battleJournal(delta<0?'damage':'heal', `${ship.name}: ${delta>0?'+':''}${delta} HP · ${reason} (стало ${ship.hp}/${ship.maxHp})`, {shipId:ship.id, delta, reason});
    if(delta<0&&meta.ammo)state.hitNotes.push({id:ship.id,name:ship.name,side:ship.side,zone:meta.zone||reason,ammo:meta.ammo,shooterSide:meta.shooterSide||'',shooterId:meta.shooterId||null,shooterName:meta.shooterName||'',km:meta.km||0,fireStarted:!!meta.fireStarted});
  }
  function parseStartClock(){
    const raw=D.scenario?.startClock||'10:00';
    const [h,m]=String(raw).split(':').map(n=>Number(n)||0);
    return h*60+m;
  }
  function watchClock(turn, minute){
    const abs=parseStartClock()+(Math.max(1,turn||1)-1)*(D.turnMinutes||5)+(minute||0);
    const h=Math.floor(abs/60)%24, m=abs%60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  }
  function absLogMinute(turn, minute){return (Math.max(1,turn)-1)*(D.turnMinutes||5)+(minute||0);}
  function phraseHash(text){
    let h=2166136261;
    for(let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i), 16777619);
    return h>>>0;
  }
  function journalName(ship){
    const raw=ship?.name||'корабль';
    return raw.replace(/Эсминец/g,'Миноносец').replace(/эсминец/g,'миноносец');
  }
  function logEvent(kind, text, extra={}){
    if(!text)return;
    const turn=extra.turn||state.turn||1;
    let minute=extra.minute||0;
    const last=state.logbook[state.logbook.length-1];
    if(last&&absLogMinute(turn, minute)<absLogMinute(last.turn, last.minute||0)) minute=(last.turn===turn?(last.minute||0):minute);
    if(last&&last.turn===turn&&minute<(last.minute||0)) minute=last.minute||0;
    let line=text;
    if(last&&last.text===line){
      const alt=D.logPhrases?.repeatBreak||['Повторяю донесение короче.','Та же картина с мостика.','Сигнал подтверждён вторично.'];
      line=alt[phraseHash(line+turn)%alt.length];
    }
    if(kind==='damage'){
      state.damagePhraseCount=state.damagePhraseCount||{};
      const key=line;
      state.damagePhraseCount[key]=(state.damagePhraseCount[key]||0)+1;
      if(state.damagePhraseCount[key]>2) return;
    }
    state.logbook.push({turn, minute, clock:watchClock(turn, minute), text:line, kind, shipId:extra.shipId||null});
  }
  function appendLog(text, extra){logEvent(extra?.kind||'note', text, extra||{});}
  function relativePoint(ship,target){
    const desired=headingToward(ship,target);
    const rel=(desired-(ship.heading||0)+8)%8;
    return ['прямо по курсу','справа по носу','на правом траверзе','справа по корме','прямо за кормой','слева по корме','на левом траверзе','слева по носу'][rel];
  }
  function frameSpan(ship, zone){
    const pair=ship?.frameMap?.[zone];
    if(!pair)return '';
    return pair[0]===pair[1]?`шпангоут ${pair[0]}`:`шпангоуты ${pair[0]}–${pair[1]}`;
  }
  function ownDamagePhrase(ship, zone){
    const span=frameSpan(ship, zone);
    const tail=span?`, ${span}`:'';
    if(zone==='кормовая башня')return `попадание в кормовую башню${tail}`;
    if(zone==='носовая башня')return `попадание в носовую башню${tail}`;
    if(zone==='борт ниже ватерлинии')return `пробоина ниже ватерлинии${tail}`;
    if(zone==='борт выше ватерлинии')return `пробоина выше ватерлинии${tail}`;
    if(zone==='руль')return `руль и штуртросы${tail}`;
    if(zone==='машинное отделение'||zone==='кочегарка')return `машины и кочегарка${tail}`;
    if(zone==='дымовая труба')return `дымовая труба${tail}`;
    if(zone==='надстройки')return `надстройки${tail}`;
    if(zone==='мостик')return `мостик${tail}`;
    if(zone==='дальномер')return `дальномерный пост${tail}`;
    return `${zone}${tail}`;
  }
  function observedHitPhrase(target, zone){
    if(zone==='кормовая башня'||zone==='кормовое орудие')return 'попадание в кормовую надстройку';
    if(zone==='носовая башня'||zone==='носовое орудие')return 'попадание в носовую башню';
    if(zone==='борт ниже ватерлинии')return 'осел, дифферент растёт';
    if(zone==='борт выше ватерлинии')return 'пробоина в надводном борту';
    if(zone==='руль')return 'рыскает, руль не слушается';
    if(zone==='машинное отделение'||zone==='кочегарка')return 'ход сбавлен, пар из котельных кожухов';
    if(zone==='дымовая труба')return 'попадание у дымовой трубы';
    if(zone==='надстройки')return 'попадание в надстройку';
    if(zone==='мостик')return 'попадание в мостик';
    if(zone==='дальномер')return 'разбит дальномерный пост';
    if(zone==='погреб боезапаса')return 'вспышка у погреба';
    return 'попадание по корпусу';
  }
  function ammoPhrase(ammo){
    if(ammo==='torpedo')return 'торпедой';
    if(ammo==='ap')return 'бронебойным снарядом';
    return 'фугасным снарядом';
  }
  function receivedVerb(name,n){
    const fem=/батарея|труба|позиция/i.test(name);
    return `${fem?'получила':'получил'} ${n} ${plural(n,['попадание','попадания','попаданий'])}`;
  }
  function logDeparture(){
    const flag=flagship();
    const foes=alive('enemy').filter(e=>!isStructure(e)&&(e.contactLevel||0)>=1);
    const groups={};
    for(const e of foes){
      const rel=flag?relativePoint(flag,e):`по пеленгу ${e.bearing||'ост'}`;
      groups[rel]=(groups[rel]||0)+1;
    }
    const bits=Object.entries(groups).map(([rel,n])=>`${rel} — ${n} ${plural(n,['дым','дыма','дымов'])}`);
    if(bits.length){
      const line=bits.join('; ');
      appendLog(`${line.charAt(0).toUpperCase()}${line.slice(1)}. Силуэты не читаются.`);
    }
    const formation={column:'кильватерной колонной',abreast:'строем фронта','echelon-port':'пеленгом влево','echelon-starboard':'пеленгом вправо',loose:'разрозненно, отдельными курсами'}[state.formation]||'кильватерной колонной';
    const sokol={
      scout:'вперёд на разведку дымов',
      divert:'в ложный заход, чтобы оттянуть охранение',
      hunt_dd:'на охоту за японскими миноносцами',
      flank:'в обходной манёвр для атаки с направления зюйд-зюйд-вест',
      guard:'в охранение, на пеленг у флагмана',
      shore_shell:'на юг — обстрел маяка, поста и складов, затем к отряду'
    }[state.destroyerMission]||'отдельным заданием';
    const aims={flank:'дальняя дуэль с охранением',screen:'связать охранение',preserve:'сохранить отряд, держась вне решительного боя',convoy:'прямой перехват конвоя'};
    const convoy=averagePoint(state.ships.filter(s=>s.objective&&s.alive))||{x:16,y:16};
    const sokolShip=state.ships.find(s=>s.id==='p3'&&s.alive)||flag;
    const aimPoint=state.destroyerMission==='shore_shell'&&sokolShip?{x:Math.min(boardSize-3,sokolShip.x+10),y:Math.min(boardSize-2,sokolShip.y+12)}:state.destroyerMission==='flank'&&sokolShip?{x:sokolShip.x,y:Math.min(boardSize-2,sokolShip.y+8)}:convoy;
    const sokolBearing=sokolShip?compassBearing(sokolShip, aimPoint):'ост';
    logEvent('decision', `Принято решение: ${aims[state.doctrine]||aims.flank}. Крейсера — ${formation}.`, {minute:0, shipId:flag?.id});
    logEvent('maneuver', `Миноносец «Сокол» направлен ${sokol}, пеленг ${sokolBearing}.`, {minute:0, shipId:'p3'});
  }
  function flushSightings(){
    const sil=(state.sightings.silhouettes||[]).splice(0);
    const named=(state.sightings.names||[]).splice(0);
    if(sil.length){
      const counts={};
      for(const s of sil)counts[s.type]=(counts[s.type]||0)+1;
      const word={транспорт:['транспорт','транспорта','транспортов'],крейсер:['крейсер','крейсера','крейсеров'],эсминец:['миноносец','миноносца','миноносцев'],миноносец:['миноносец','миноносца','миноносцев']};
      const bits=Object.entries(counts).map(([type,n])=>`${n} ${plural(n,word[type]||[type,type,type])}`);
      const rel=sil[0].rel||`по пеленгу ${sil[0].bearing||'ост'}`;
      const head=rel.charAt(0).toUpperCase()+rel.slice(1);
      logEvent('contact', `${head} опознаны силуэты: ${bits.join(' и ')}.`, {minute:0});
    }
    if(named.length){
      const bag={};
      for(const n of named){const key=journalName({name:n.name});bag[key]=(bag[key]||0)+1;}
      const bits=Object.entries(bag).map(([name,n])=>n>1&&/транспорт/i.test(name)?`${n} ${plural(n,['транспорт','транспорта','транспортов'])}`:n>1?`${n} — ${name}`:name);
      logEvent('contact', `Опознаны: ${bits.join(', ')}.`, {minute:1});
    }
  }
  function flushCombatLog(){
    const notes=(state.hitNotes||[]).splice(0).filter(n=>n.ammo==='he'||n.ammo==='ap'||n.ammo==='torpedo');
    const grouped=new Map();
    for(const n of notes){
      const key=`${n.id}|${n.ammo}|${n.shooterId||n.shooterName||''}`;
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(n);
    }
    let i=0;
    for(const list of grouped.values()){
      const ship=state.ships.find(s=>s.id===list[0].id);
      const zone=list[0].zone;
      const own=list[0].side==='player';
      const place=own?ownDamagePhrase(ship, zone):observedHitPhrase(ship, zone);
      const cables=Math.max(1, Math.round((list[0].km||1)*1000/185.2));
      const shooter=journalName({name:list[0].shooterName||'неизвестный'});
      const who=journalName(ship)||list[0].name;
      logEvent('damage', `${who} — ${place}. Огонь «${shooter}», ${cables} каб.`, {minute:2+(i%3), shipId:list[0].id});
      if(zone==='руль'){
        logEvent('maneuver', `${who}: заклинило руль, описывает циркуляцию. Управление машинами, сигнал «Руль не действует».`, {minute:4, shipId:list[0].id});
      }
      if(list.some(n=>n.fireStarted)){
        logEvent('damage', `${who}: пожар в надстройке.`, {minute:3, shipId:list[0].id});
      }
      i++;
    }
  }
  function snapshotOrders(label){
    for(const s of alive('player')){
      const o=order(s.id); if(!o)continue;
      const routeN=(o.route||[]).length-(o.next||0);
      battleJournal('decision', `${s.name}: ${label} · ${o.duty}/${o.speed}/${o.range}/${o.damageControl}${s.autoWithdraw?' · АВТООТХОД':''}${s.retreating?' · ОТХОД':''} · курс ${routeN} точ. · поз. ${s.x},${s.y} · HP ${s.hp}/${s.maxHp}`, {shipId:s.id, label});
    }
    for(const s of alive('enemy')){
      if(s.objective||isStructure(s))continue;
      battleJournal('ai', `${s.name}: ${s.retreating?'отходит':'в линии'} · поз. ${s.x},${s.y} · HP ${s.hp}/${s.maxHp}`, {shipId:s.id});
    }
  }
  function analyzeBattleAnomalies(log=state.battleLog){
    const notes=[];
    for(const e of log){
      if(e.kind==='anomaly')notes.push(`Х${e.turn}: ${e.text}`);
      if(e.kind==='withdraw'&&e.towardEnemy)notes.push(`Х${e.turn}: ${e.text}`);
    }
    const withdrawMoves=log.filter(e=>e.kind==='withdraw-step');
    for(const e of withdrawMoves){
      if(e.dx>0&&e.escapeWest)notes.push(`Х${e.turn}: ${e.shipName||'корабль'} при автоотходе сдвинулся на ост (к противнику), зона отхода на вест`);
    }
    // После срыва конвоя корабли не должны долго оставаться глубоко на ост без курса отхода.
    const post=log.find(e=>e.label==='post-mission');
    if(post){
      const late=log.filter(e=>e.kind==='decision'&&e.turn>post.turn+2&&/поз\./.test(e.text||''));
      for(const e of late){
        const m=String(e.text).match(/поз\. (\d+),/);
        if(m&&Number(m[1])>18)notes.push(`Х${e.turn}: ${e.text.split(':')[0]} после конвоя всё ещё глубоко на ост (${m[1]}) — риск болтаться под огнём`);
      }
    }
    return [...new Set(notes)];
  }
  function persistBattleJournal(outcome){
    const payload={
      savedAt:new Date().toISOString(),
      outcome:outcome||state.lastOutcome,
      turns:state.turn,
      doctrine:state.doctrine,
      destroyerMission:state.destroyerMission,
      sunk:state.sunk,
      extracted:state.extractedIds.slice(),
      hpLedger:state.hpLedger,
      log:state.battleLog,
      logbook:(state.logbook||[]).slice(),
      flagshipId:state.flagshipId,
      flagshipName:hullName(state.ships.find(s=>s.id===state.flagshipId)||{}),
      flagshipClass:(state.ships.find(s=>s.id===state.flagshipId)||{}).vesselClass,
      area:D.scenario?.area,
      anomalies:analyzeBattleAnomalies(),
      ships:state.ships.map(s=>({id:s.id,name:s.name,side:s.side,alive:s.alive,hp:s.hp,maxHp:s.maxHp,x:s.x,y:s.y,objective:!!s.objective,battery:!!s.battery,vesselClass:s.vesselClass,retreating:!!s.retreating,escaped:!!s.escaped,lossKind:s.lossKind||null}))
    };
    try{localStorage.setItem(JOURNAL_KEY,JSON.stringify(payload));}catch{/* ignore */}
    state.lastBattleJournal=payload;
    return payload;
  }
  function loadLastBattleJournal(){
    try{return JSON.parse(localStorage.getItem(JOURNAL_KEY)||'null');}catch{return null;}
  }
  function diaryParagraphs(book){
    const span=D.scenario?.journalSpanMinutes??10;
    const groups=[];
    for(const e of book){
      const bucket=Math.floor(absLogMinute(e.turn, e.minute||0)/span);
      let g=groups[groups.length-1];
      if(!g||g.bucket!==bucket){g={bucket, items:[]}; groups.push(g);}
      g.items.push(e);
    }
    return groups.map(g=>{
      const a=g.items[0].clock, b=g.items[g.items.length-1].clock;
      const when=a===b?a:`${a}–${b}`;
      return `<p><b>${when}.</b> ${composeDiary(g.items)}</p>`;
    }).join('');
  }
  function composeDiary(items){
    const sentences=[];
    const told=new Set();
    for(const e of items){
      if(e.kind==='damage')continue;
      if(e.kind==='action'&&/открыт огонь|пущена торпеда/.test(e.text))continue;
      const line=String(e.text||'').replace(/\s+/g,' ').trim().replace(/\.$/,'');
      if(!line||told.has(line))continue;
      told.add(line);
      sentences.push(line);
    }
    const hits=items.filter(e=>e.kind==='damage'&&/—/.test(e.text));
    const byShip=new Map();
    for(const e of hits){
      const who=(e.text.split('—')[0]||'').trim();
      if(!byShip.has(who))byShip.set(who,[]);
      byShip.get(who).push(e.text);
    }
    for(const [who, lines] of byShip){
      const places=[...new Set(lines.map(t=>{
        const m=t.match(/—\s*([^.]*)/);
        return m?m[1].replace(/\s*Огонь.*/i,'').trim():'';
      }).filter(Boolean))].slice(0,4);
      const n=lines.length;
      const fire=/пожар/i.test(lines.join(' '))||items.some(e=>e.kind==='damage'&&/пожар/i.test(e.text)&&e.text.includes(who));
      const out=/руль слушается|потуш/i.test(items.map(e=>e.text).join(' '));
      let s=`${who} ${n>1?`за эти минуты получил ${n} ${plural(n,['попадание','попадания','попаданий'])}`:'принял попадание'}${places.length?`: ${places.join('; ')}`:''}`;
      if(fire)s+=out?'. Пожар вспыхнул у надстроек и был скоро локализован':'. Вспыхнул пожар, с ним ещё бьются';
      if(/надстрой|оруд|башн|мостик|труб/i.test(places.join(' ')))s+='. На верхней палубе раненые, в том числе у орудия';
      sentences.push(s);
    }
    const shots=items.filter(e=>e.kind==='action'&&/открыт огонь|пущена торпеда/.test(e.text));
    const missed=shots.filter(e=>{
      const m=e.text.match(/по ([^,]+),/);
      return m&&!items.some(d=>d.kind==='damage'&&d.text.includes(m[1].trim()));
    });
    if(missed.length){
      const cables=missed.map(e=>Number((e.text.match(/(\d+)\s*каб/)||[])[1])).filter(n=>n>0);
      const range=cables.length?(Math.min(...cables)===Math.max(...cables)?`${cables[0]} кабельтовых`:`${Math.min(...cables)}–${Math.max(...cables)} кабельтовых`):'';
      const who=[...new Set(missed.map(e=>(e.text.match(/С «([^»]+)»/)||[])[1]).filter(Boolean))];
      const subject=who.length===1?`«${who[0]}»`:'Отряд';
      sentences.push(`${subject}, маневрируя, вёл огонь${range?` с ${range}`:''} — в эти минуты попаданий по тем целям не отмечено`);
    }
    if((hits.length||missed.length)&&items.some(e=>/транспорт/i.test(e.text)))sentences.push('Транспорты между тем тянутся к мысу, под защиту береговой батареи');
    return sentences.join('. ').replace(/\.\s*\./g,'. ').replace(/\s+\./g,'.')+'.';
  }
  function formatBattleJournalHtml(journal){
    if(!journal)return '<p>Вахтенный журнал ещё не записан.</p>';
    const book=[...(journal.logbook||[])].sort((a,b)=>(a.turn-b.turn)||((a.minute||0)-(b.minute||0)));
    if(!book.length)return '<p class="logbook-head">Вахтенный журнал этой вахты не сохранился.</p>';
    const flagName=journal.flagshipName||'флагман';
    const kind=journal.flagshipClass==='destroyer'?'Миноносец':'Крейсер';
    const area=journal.area||D.scenario?.area||'район пролива';
    return `<div class="logbook"><p class="logbook-head">Вахтенный журнал. ${kind} «${flagName}», флагман. ${area}.</p>${diaryParagraphs(book)}</div>`;
  }
  function parseHitReason(reason){
    const m=String(reason||'').match(/^(торпеда|ББ|ФУГ|арт\.) с «([^»]*)» · (.+)$/);
    if(!m)return null;
    const ammo=m[1]==='торпеда'?'торпедой':m[1]==='ББ'?'бронебойным':m[1]==='ФУГ'?'фугасным':'артиллерийским';
    return {ammo, shooter:m[2], zone:m[3]};
  }
  function hitSummary(hits){
    const groups=new Map();
    for(const h of hits){
      if(!groups.has(h.ammo))groups.set(h.ammo,{n:0,zones:new Map()});
      const g=groups.get(h.ammo);
      g.n++;
      g.zones.set(h.zone,(g.zones.get(h.zone)||0)+1);
    }
    return [...groups.entries()].map(([ammo,g])=>{
      const zones=[...g.zones.entries()].map(([z,c])=>c>1?`${z} — ${c}`:z).join(', ');
      if(ammo==='торпедой')return `${g.n} ${plural(g.n,['торпедное попадание','торпедных попадания','торпедных попаданий'])}${zones?` (${zones})`:''}`;
      return `${g.n} ${plural(g.n,['попадание','попадания','попаданий'])} ${ammo} снарядом${zones?` (${zones})`:''}`;
    }).join('; ');
  }
  function closingClause(ship, lost, healed){
    if(ship.lossKind==='captured')return 'Взят призом, флаг спущен.';
    if(ship.lossKind==='surrendered')return 'Спустил флаг.';
    if(ship.lossKind==='beached')return 'Сел на мель и вышел из боя.';
    if(ship.escaped)return 'Ушёл из района.';
    if(!ship.alive)return 'Выведен из строя.';
    if((lost||0)<=0)return `Повреждений не было, в строю (${ship.hp}/${ship.maxHp}).`;
    if(ship.hp>=ship.maxHp)return `К концу боя всё заделано и снова в строю (${ship.hp}/${ship.maxHp}).`;
    const left=Math.max(0,(ship.maxHp||0)-(ship.hp||0));
    if((healed||0)>0)return `К концу боя в строю: заделано ${healed}, незакрытыми остались ${left} (${ship.hp}/${ship.maxHp}).`;
    return `К концу боя в строю с незакрытыми повреждениями (${ship.hp}/${ship.maxHp}).`;
  }
  function shipDamageAccount(ship, ledger){
    const name=journalName(ship);
    const events=ledger?.[ship.id]?.events||[];
    const hits=[];
    let fires=0, floods=0, magazine=0, healed=0, lost=0;
    for(const e of events){
      if(e.delta>0){healed+=e.delta;continue;}
      lost+=-e.delta;
      const hit=parseHitReason(e.reason);
      if(hit){hits.push(hit);continue;}
      if(/погреб/.test(e.reason||''))magazine++;
      else if(/пожар/.test(e.reason||''))fires++;
      else if(/затоп/.test(e.reason||''))floods++;
    }
    const bits=[];
    if(hits.length)bits.push(hitSummary(hits));
    if(fires)bits.push(fires===1?'пожар':`пожар (${fires})`);
    if(floods)bits.push(floods===1?'вода в трюмах':`вода в трюмах (${floods})`);
    if(magazine)bits.push('огонь у погреба');
    const body=bits.length?bits.join('; '):((lost||ledger?.[ship.id]?.lost)?'повреждения корпуса':'повреждений за бой не отмечено');
    return `${name} — ${body}. ${closingClause(ship, lost||ledger?.[ship.id]?.lost||0, healed)}`;
  }
  function damageRoster(journal, side){
    const ledger=journal.hpLedger||{};
    const ships=(journal.ships||[]).filter(s=>s.side===side);
    const skip=s=>s.warehouse||s.post||s.lighthouse;
    const rows=side==='player'
      ? ships.filter(s=>!skip(s)&&!s.battery)
      : ships.filter(s=>{
          if(skip(s))return false;
          const hurt=(ledger[s.id]?.lost||0)>0||!s.alive||s.escaped||!!s.lossKind;
          return hurt;
        });
    if(!rows.length)return '<li>За бой повреждений не отмечено.</li>';
    return rows.map(s=>`<li>${shipDamageAccount(s, ledger)}</li>`).join('');
  }
  function formatStaffReportHtml(journal){
    if(!journal)return '<p>Рапорт ещё не составлен.</p>';
    const book=[...(journal.logbook||[])].sort((a,b)=>(a.turn-b.turn)||((a.minute||0)-(b.minute||0)));
    const start=book.find(e=>e.kind==='decision')?.text||book.find(e=>e.kind==='contact')?.text||'Отряд вышел в район пролива.';
    const middle=book.filter(e=>e.kind==='maneuver'||e.kind==='contact').slice(0,3).map(e=>e.text.replace(/\.$/,'')).join('. ');
    const shots=book.filter(e=>e.kind==='action').length;
    const hits=book.filter(e=>e.kind==='damage').length;
    const circumstances=`${middle}${middle?'. ':''}За операцию отмечено открытий огня — ${shots}, попаданий в журнале — ${hits}.`;
    const outcome={
      success:'Главная задача выполнена: конвой сорван, отряд выведен.',
      raid_report:'Конвой полностью не сорван. Отряд вышел из района с докладом об ущербе.',
      defeat_convoy:'Транспорты ушли под берег. Задача не выполнена.',
      defeat_fleet:'Отряд выведен из строя. Операция прекращена.'
    }[journal.outcome]||'Операция окончена.';
    const turns=Math.max(1, journal.turns||1);
    const minutes=turns*(D.turnMinutes||5);
    const endAbs=parseStartClock()+minutes;
    const endClock=`${String(Math.floor(endAbs/60)%24).padStart(2,'0')}:${String(endAbs%60).padStart(2,'0')}`;
    const startClock=D.scenario?.startClock||'10:00';
    return `<div class="staff-report">
      <h3>Начало</h3><p>${start}</p>
      <h3>Обстоятельства</h3><p>${circumstances}</p>
      <h3>Итог</h3><p>${outcome} Потоплено транспортов: ${journal.sunk||0} из ${D.objectiveTransports}.</p>
      <h3>Повреждения противника</h3><ul>${damageRoster(journal,'enemy')}</ul>
      <h3>Повреждения своих</h3><ul>${damageRoster(journal,'player')}</ul>
      <h3>Время</h3><p>С ${startClock} до ${endClock}. В море ${minutes} минут (${turns} ${plural(turns,['ход','хода','ходов'])}).</p>
    </div>`;
  }
  function repairReport(ship, message){
    ship.lastRepair='Ход '+state.turn+' · '+message;
    report(ship.name+' — '+message,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');
    battleJournal('repair', `${ship.name}: ${message}`, {shipId:ship.id});
    const helm=/рул|штуртрос/i.test(message);
    logEvent('repair', helm?`Штуртросы исправлены, руль слушается. ${journalName(ship)}.`:`${journalName(ship)}: ${message}`, {minute:5, shipId:ship.id, kind:'repair'});
  }
  function isHeavyShooter(ship){
    return !!(ship&&(ship.battery||ship.armor>=2||(ship.damage||0)>=3));
  }
  function speedFloor(ship){
    if(!ship||ship.deadInWater||ship.grounded||ship.surrendered)return 0;
    const designed=ship.designSpeed||ship.speedKnots||10;
    return Math.max(D.survivability.minSpeedKnots||7, Math.round(designed*0.3));
  }
  function clampShipSpeed(ship){
    if(!ship||ship.battery||ship.objective)return;
    if(ship.deadInWater||ship.grounded){ship.speedKnots=0;ship.speed=0;return;}
    if(ship.surrendered){
      ship.speedKnots=Math.min(ship.speedKnots, Math.max(2, Math.round(speedFloor(ship)*.5)));
      ship.speed=cellsForKnots(ship.speedKnots);return;
    }
    const floor=speedFloor(ship);
    if(ship.speedKnots<floor){ship.speedKnots=floor;ship.speed=cellsForKnots(ship.speedKnots);}
  }
  function markDeadInWater(ship, reason){
    if(!ship?.alive||ship.battery||ship.objective||ship.deadInWater)return false;
    ship.deadInWater=true;ship.crippled=true;ship.retreating=true;ship.autoWithdraw=true;
    ship.speedKnots=0;ship.speed=0;ship.immobileThisTurn=true;
    if(ship.side==='player'){const o=order(ship.id);if(o)o.damageControl='withdraw';}
    report(`${ship.name}: ${reason}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
    logEvent('state', `${journalName(ship)} остановился: ход потерян.`, {minute:4, shipId:ship.id});
    return true;
  }
  function canProvideGunCover(ship){
    // Транспорты и безоружные не ведут огонь прикрытия.
    if(!ship||ship.objective||ship.surrendered||ship.captured||ship.crippled||ship.deadInWater)return false;
    if((ship.damage||0)<=0&&!ship.battery)return false;
    if((ship.range||0)<=0&&(ship.rangeKm||0)<=0)return false;
    return ship.hp>ship.maxHp*.5;
  }
  function gunReach(ship){
    return ship.range>0?ship.range:cellsForKm(ship.rangeKm||0);
  }
  function underFriendlyCover(ship){
    const mates=fighting(ship.side).filter(ally=>ally!==ship&&canProvideGunCover(ally)&&distance(ally,ship)<=cellsForKm(D.survivability.coverRadiusKm||8));
    if(!mates.length)return null;
    const foes=fighting(ship.side==='player'?'enemy':'player').filter(e=>!e.objective&&!e.battery&&distance(e,ship)<=cellsForKm(7));
    if(!foes.length)return mates[0];
    return mates.find(ally=>foes.some(e=>distance(ally,e)<=gunReach(ally)))||null;
  }
  function mainBatteryOut(ship){
    if(!ship||ship.objective||ship.battery)return false;
    const bow=(ship.zoneHits?.['носовая башня']||0)+(ship.zoneHits?.['носовое орудие']||0);
    const stern=(ship.zoneHits?.['кормовая башня']||0)+(ship.zoneHits?.['кормовое орудие']||0);
    return (ship.towerTurns||0)>=4 || (bow+stern)>=4 || (ship.deadInWater&&(bow+stern)>=2);
  }
  function offerSurrender(ship, reason){
    if(!ship.alive||ship.surrendered||ship.captured||ship.objective||ship.battery)return false;
    ship.surrendered=true;ship.crippled=true;ship.retreating=true;ship.autoWithdraw=true;
    clampShipSpeed(ship);
    if(ship.side==='player'){const o=order(ship.id);if(o){o.duty='individual';o.route=[];o.next=0;}}
    report(`${ship.name}: ${reason||'главный калибр выведен — поднимает сигнал о сдаче.'}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
    logEvent('state', `${journalName(ship)} спустил флаг.`, {minute:4, shipId:ship.id});
    return true;
  }
  function considerSurrender(ship){
    if(!ship.alive||ship.surrendered||ship.captured||ship.objective||ship.battery)return;
    const foes=fighting().filter(s=>s.side!==ship.side&&!s.objective&&!isStructure(s)&&distance(s,ship)<=cellsForKm(7));
    if(!foes.length){ship.pressureTurns=Math.max(0,(ship.pressureTurns||0)-1);return;}
    const cover=underFriendlyCover(ship);
    if(cover){ship.pressureTurns=Math.max(0,(ship.pressureTurns||0)-1);return;}
    const gunsGone=mainBatteryOut(ship);
    const helpless=ship.deadInWater||(ship.crippled&&ship.speedKnots<=speedFloor(ship)+1&&ship.hp<=Math.ceil(ship.maxHp*.22));
    if(!(gunsGone&&helpless)&&!ship.deadInWater)return;
    ship.pressureTurns=(ship.pressureTurns||0)+1;
    let chance=D.survivability.surrenderBase||0.1;
    if(ship.deadInWater)chance+=0.22;
    if(gunsGone)chance+=0.08;
    if(foes.some(f=>distance(f,ship)<=cellsForKm(3.5)))chance+=0.1;
    chance+=Math.min(0.18,(ship.pressureTurns||0)*0.035);
    if(ship.vesselClass==='destroyer')chance+=0.08;
    // «Рулетка»: даже в плохом положении сдача не гарантирована.
    if(Math.random()<Math.min(0.45,chance))offerSurrender(ship,ship.deadInWater?'потеряв ход под огнём противника, поднимает сигнал о сдаче.':'после длительного обстрела при малом ходе поднимает сигнал о сдаче.');
  }
  function transportEscortCover(transport){
    const coverKm=D.combat.transportEscortCoverKm||3;
    return fighting('enemy').filter(e=>!e.objective&&!e.battery&&!e.surrendered&&!e.deadInWater&&distance(e,transport)<=cellsForKm(coverKm));
  }
  function adjacentObjectiveTransport(ship){
    const blank=D.combat.transportPointBlankCells??2;
    return alive('enemy').filter(t=>t.objective&&!t.captured&&!t.surrendered&&chebyshev(ship,t)<=blank)
      .sort((a,b)=>chebyshev(ship,a)-chebyshev(ship,b))[0]||null;
  }
  function shouldHoldOnTransport(ship){
    if(!ship||ship.side!=='player'||ship.surrendered||ship.grounded||ship.deadInWater||ship.autoWithdraw)return false;
    const o=order(ship.id);
    if(o?.damageControl==='withdraw')return false;
    return !!adjacentObjectiveTransport(ship);
  }
  function revealTransportProximity(){
    const blank=D.combat.transportPointBlankCells??2;
    for(const t of alive('enemy').filter(s=>s.objective)){
      const near=alive('player').filter(s=>!s.surrendered&&chebyshev(s,t)<=blank);
      if(!near.length)continue;
      const prev=t.contactLevel||0;
      t.contactLevel=3;
      if(prev<2)report(`С «${hullName(near[0])}»: ${t.name||'транспорт'} в упор — цель опознана, открываем огонь / готовим приз.`,'contact',reporterNames.lookout,'contacts');
    }
  }
  function tryTransportPrizes(){
    const prizeCells=D.combat.transportPrizeCells??1;
    for(const t of alive('enemy').filter(s=>s.objective&&!s.captured)){
      const boarders=alive('player').filter(s=>!s.surrendered&&!s.deadInWater&&!s.grounded&&chebyshev(s,t)<=prizeCells);
      if(!boarders.length)continue;
      t.contactLevel=3;
      const cover=transportEscortCover(t);
      if(cover.length){
        if(!t.boardDeniedReport){
          t.boardDeniedReport=true;
          report(`${t.name}: призовая партия не высажена — рядом ${cover[0].name}. Расстрелять транспорт в упор.`,'mate',reporterNames.xo,'enemy');
        }
        continue;
      }
      // Вплотную без прикрытия эскорта — транспорт берётся как приз в тот же ход.
      const captor=boarders.sort((a,b)=>chebyshev(a,t)-chebyshev(b,t))[0];
      const lost=t.hp;
      t.captured=true;t.alive=false;t.capturedBy='player';t.surrendered=true;t.lossKind='captured';
      t.hp=0;state.sunk++;
      recordHpDelta(t, -lost, `приз с «${hullName(captor)}»`);
      report(`${t.name} взят призовой партией с «${hullName(captor)}» — транспорт спущен флаг, команда сдалась.`,'mate',reporterNames.flag,'enemy');
      logEvent('action', `${journalName(t)} остановился; флаг спущен. Призовая партия с «${journalName(captor)}» у борта.`, {minute:3, shipId:t.id});
      battleJournal('decision', `${t.name}: захват призом у ${captor.name}`, {shipId:t.id, label:'transport-prize'});
    }
  }
  function tryWarshipPrize(captor, prize){
    if(!captor?.alive||!prize?.alive||prize.captured||isStructure(prize)||prize.objective)return false;
    if(captor.surrendered||captor.deadInWater||captor.grounded)return false;
    if(chebyshev(captor,prize)>2){
      report(`${captor.name}: призовая партия не дошла до ${prize.name} — нужно сближение в упор.`,'mate',reporterNames.xo,captor.side==='player'?'own':'enemy');
      return false;
    }
    const cover=prize.side==='enemy'?underFriendlyCover(prize):underFriendlyCover(prize);
    if(cover&&!prize.surrendered&&!prize.deadInWater){
      report(`${cover.name} не даёт снять команду с ${prize.name}.`,'mate',reporterNames.xo,prize.side==='player'?'own':'enemy');
      return false;
    }
    prize.captured=true;prize.alive=false;prize.capturedBy=captor.side;prize.surrendered=true;prize.lossKind='captured';
    report(`${prize.name} расстрелян в упор / взят призом с «${hullName(captor)}» — команда снята, флаг спущен.`,'mate',reporterNames.flag,prize.side==='enemy'?'enemy':'own');
    logEvent('action', `${journalName(prize)}: флаг спущен, призовая партия с «${journalName(captor)}».`, {minute:3, shipId:prize.id});
    battleJournal('decision', `${prize.name}: приз с ${captor.name}`, {shipId:prize.id, label:'warship-prize'});
    return true;
  }
  function tryBoardings(){
    tryTransportPrizes();
    for(const prize of state.ships.filter(s=>s.alive&&!s.captured&&(s.surrendered||s.deadInWater))){
      if(!prize.surrendered&&!mainBatteryOut(prize))continue;
      const cover=underFriendlyCover(prize);
      if(cover&&!prize.surrendered){
        if(!prize.coverBoardReport){prize.coverBoardReport=true;report(`${cover.name} держит противника на дистанции — абордаж ${prize.name} сорван.`,'mate',reporterNames.xo,prize.side==='player'?'own':'enemy');}
        continue;
      }
      const boarders=fighting().filter(s=>s.side!==prize.side&&!s.objective&&!isStructure(s)&&chebyshev(s,prize)<=2);
      if(!boarders.length)continue;
      const captor=boarders.sort((a,b)=>chebyshev(a,prize)-chebyshev(b,prize))[0];
      prize.captured=true;prize.alive=false;prize.capturedBy=captor.side;prize.surrendered=true;
      report(`${prize.name} взят как приз командой с ${captor.name} — без сопротивления.`,'mate',reporterNames.flag,prize.side==='enemy'?'enemy':'own');
    }
    for(const ship of alive('player').filter(s=>s.detached&&(s.deadInWater||s.crippled)&&!s.surrendered)){
      if(underFriendlyCover(ship))continue;
      const enemyNear=fighting('enemy').filter(e=>!e.objective&&!e.battery&&distance(e,ship)<=cellsForKm(3));
      if(!enemyNear.length)continue;
      if(ship.deadInWater&&Math.random()<.18){
        ship.alive=false;ship.scuttled=true;ship.hp=0;
        report(`${ship.name}: связи нет, хода нет — командир приказал взорвать корабль, чтобы не отдать приз.`,'mate',reporterNames.xo,'own');
      }else if(ship.deadInWater&&mainBatteryOut(ship)&&Math.random()<.2){
        offerSurrender(ship,'потеряв ход и связь с отрядом, поднимает сигнал о сдаче.');
      }
    }
  }
  function applySquadronCover(){
    for(const ship of fighting().filter(s=>!s.objective&&!isStructure(s)&&(s.crippled||s.deadInWater||s.speedKnots<=speedFloor(s)+2))){
      const cover=underFriendlyCover(ship);
      if(!cover)continue;
      const threats=fighting(ship.side==='player'?'enemy':'player').filter(e=>!e.objective&&!e.battery&&!e.retreating&&distance(e,ship)<=cellsForKm(6));
      for(const threat of threats){
        if(distance(cover,threat)>gunReach(cover)+2)continue;
        threat.retreating=true;
        ship.pressureTurns=Math.max(0,(ship.pressureTurns||0)-2);
        if(!ship.deadInWater){
          ship.speedKnots=Math.min(ship.designSpeed||ship.speedKnots, ship.speedKnots+2);
          clampShipSpeed(ship);
        }
        if(!threat.coverDrivenReport||threat.coverDrivenReport!==ship.id){
          threat.coverDrivenReport=ship.id;
          report(`${cover.name} залпами отгоняет ${threat.name} от повреждённого ${hullName(ship)} — товарищ получает передышку.`,'mate',reporterNames.xo,ship.side==='player'?'own':'enemy');
        }
      }
    }
  }
  function updateDetachment(){
    const leader=flagship();
    for(const ship of alive('player')){
      if(ship.id===state.flagshipId||ship.surrendered)continue;
      const far=!leader?.alive||distance(ship,leader)>D.formation.signalRangeCells;
      const radioBad=ship.crippled||ship.steeringLost>0||(ship.zoneHits?.['надстройки']||0)>=2;
      if(far&&(radioBad||ship.crippled)){
        if(!ship.detached){
          ship.detached=true;
          const o=order(ship.id);if(o){o.duty='individual';o.damageControl='withdraw';}
          report(`${ship.name}: флажные сигналы и связь с флагманом потеряны — корабль действует самостоятельно.`,'mate',reporterNames.lookout,'problems');
        }
      }else if(ship.detached&&leader?.alive&&!far&&!ship.crippled){
        ship.detached=false;
        report(`${ship.name}: связь с флагманом восстановлена.`,'nav',reporterNames.navigator,'own');
      }
    }
  }
  function markCrippled(ship, reason){
    if(!ship.alive||ship.battery||ship.objective||ship.surrendered)return false;
    const first=!ship.crippled;
    ship.crippled=true;ship.retreating=true;ship.autoWithdraw=true;
    // Выход из линии ≠ перебитые штуртросы: руль портит только зона «руль».
    // Выход из линии ≠ полный стоп: ход сбавляется, но корабль ползёт.
    const crawl=Math.max(speedFloor(ship), Math.round((ship.designSpeed||12)*0.4));
    ship.speedKnots=Math.min(ship.speedKnots, crawl);
    clampShipSpeed(ship);
    if(ship.side==='player'){const o=order(ship.id);if(o)o.damageControl='withdraw';}
    if(first){
      report(`${ship.name}: ${reason}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
      logEvent('state', `${journalName(ship)} вышел из линии, ход сбавлен.`, {minute:4, shipId:ship.id});
    }
    return first;
  }
  function hasSignalLink(ship){
    if(!ship||ship.side!=='player')return false;
    if(ship.id===state.flagshipId)return true;
    return !ship.detached&&canReceiveOrders(ship);
  }
  function beginSinking(ship, reason){
    if(!ship?.alive||ship.battery||ship.objective||ship.surrendered||ship.grounded||ship.sinkingTurns>0)return false;
    const turns=D.survivability.sinkCountdownTurns||3;
    ship.sinkingTurns=turns;
    ship.abandonPending=true;
    ship.floodWarned=true;
    ship.sinkingHold=true;
    ship.crippled=true;ship.retreating=true;ship.autoWithdraw=true;
    clampShipSpeed(ship);
    const fromFlag=ship.side==='player'&&hasSignalLink(ship);
    const speaker=fromFlag?reporterNames.lookout:reporterNames.engine;
    let planId=null;
    if(fromFlag)planId=issueAbandonAdvice(ship);
    report(`${ship.name}: ${reason||'вода прибывает'} — затопление через ~${turns} ${plural(turns,['ход','хода','ходов'])}. ${fromFlag?'Запрашиваем решение флагмана: сдача, самозатопление или выброс на мель.':'Связи нет — командир решит сам.'}`,'mate',speaker,ship.side==='player'?'own':'enemy',null,planId);
    logEvent('state', `${journalName(ship)} оседает, до затопления около ${turns} ходов.`, {minute:4, shipId:ship.id});
    return true;
  }
  function issueAbandonAdvice(ship){
    if(!ship||ship.side!=='player'||!ship.abandonPending||ship.abandonDecision)return null;
    const plan=registerAdvicePlan({
      id:`abandon-${ship.id}-${state.turn}`,
      shipId:ship.id,
      title:`Судьба «${hullName(ship)}»`,
      text:`Корабль тонет через ${ship.sinkingTurns} ${plural(ship.sinkingTurns,['ход','хода','ходов'])}. Выберите: сдача (меньше удар по престижу), самозатопление или выброс на мель.`,
      actions:[],
      abandonChoices:true
    });
    return plan.id;
  }
  function abandonButtonsHtml(ship){
    if(!ship||ship.side!=='player'||!ship.abandonPending||ship.abandonDecision||state.done||state.resolving)return '';
    if(!hasSignalLink(ship))return `<span class="abandon-note">Связи нет — командир решит сам</span>`;
    return `<div class="abandon-actions">
      <button type="button" class="abandon-btn" data-abandon="${ship.id}:surrender">Сдать</button>
      <button type="button" class="abandon-btn" data-abandon="${ship.id}:scuttle">Самозатопить</button>
      <button type="button" class="abandon-btn" data-abandon="${ship.id}:beach">На мель</button>
    </div>`;
  }
  function resolveAbandon(ship, choice){
    if(!ship?.alive||ship.abandonDecision||ship.surrendered||ship.grounded)return false;
    ship.abandonDecision=choice;
    ship.abandonPending=false;
    ship.sinkingTurns=0;
    if(choice==='surrender'){
      ship.lossKind='surrendered';
      offerSurrender(ship,'по разрешению флагмана / решению командира поднимает сигнал о сдаче — экипаж сохраняется.');
      return true;
    }
    if(choice==='beach'){
      const nearLand=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],[2,0],[-2,0],[0,2],[0,-2]].some(([dx,dy])=>isLand(ship.x+dx,ship.y+dy));
      if(nearLand||Math.random()<.55){
        ship.grounded=true;ship.speedKnots=0;ship.speed=0;ship.disabledTurns=99;ship.immobileThisTurn=true;
        ship.lossKind='beached';ship.flooding=Math.min(ship.flooding||0,2);
        report(`${ship.name}: выброшен на мель — корпус спасён от глубокого затопления, бой для него окончен.`,'nav',reporterNames.navigator,ship.side==='player'?'own':'enemy');
        return true;
      }
      report(`${ship.name}: берег далеко — выброс на мель не удался, командир приказывает самозатопление.`,'nav',reporterNames.navigator,ship.side==='player'?'own':'enemy');
      choice='scuttle';
    }
    if(choice==='scuttle'){
      ship.scuttled=true;ship.alive=false;ship.hp=0;ship.lossKind=ship.crewRescued?'rescued':'scuttled';
      report(`${ship.name}: кингстоны открыты — корабль самозатоплен.${ship.crewRescued?' Экипаж снят товарищами.':' Часть команды уходит на шлюпках.'}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
      return true;
    }
    return false;
  }
  function bindAbandonButtons(root=document){
    root.querySelectorAll('[data-abandon]').forEach(btn=>{
      btn.addEventListener('click',e=>{
        e.preventDefault();e.stopPropagation();
        const [id,choice]=String(btn.dataset.abandon||'').split(':');
        const ship=state.ships.find(s=>s.id===id);
        if(ship&&resolveAbandon(ship,choice)){renderShipPanels();renderReports();update();draw();}
      });
    });
  }
  function tryCrewRescue(){
    const range=D.survivability.rescueRangeCells||3;
    for(const sinking of alive('player').filter(s=>s.sinkingTurns>0&&!s.crewRescued&&!s.surrendered)){
      const rescuer=alive('player').filter(s=>s.id!==sinking.id&&!s.sinkingTurns&&!s.deadInWater&&!s.surrendered&&!s.grounded)
        .sort((a,b)=>distance(a,sinking)-distance(b,sinking))[0];
      if(!rescuer||distance(rescuer,sinking)>range)continue;
      sinking.crewRescued=true;
      report(`С «${hullName(rescuer)}»: шлюпки у борта «${hullName(sinking)}» — экипаж снимаем.`,'mate',reporterNames.xo,'own');
      logEvent('action', `С «${journalName(rescuer)}» шлюпки у борта «${journalName(sinking)}».`, {minute:5, shipId:sinking.id});
      const plan=registerAdvicePlan({
        id:`rescue-${sinking.id}-${state.turn}`,
        shipId:rescuer.id,
        title:`Спасение «${hullName(sinking)}»`,
        text:`Экипаж «${hullName(sinking)}» снят. Держать малый ход у борта до самозатопления или сдачи.`,
        actions:[{shipId:rescuer.id,patch:{duty:'individual',speed:'slow',range:'close'},select:true}]
      });
      report(`${rescuer.name}: ${plan.text}`,'mate',reporterNames.xo,'problems',null,plan.id);
    }
  }
  function processSinkingCountdowns(){
    for(const ship of [...state.ships]){
      if(!ship.alive||ship.surrendered||ship.grounded||!(ship.sinkingTurns>0))continue;
      // Ход объявления не съедает таймер.
      if(ship.sinkingHold){ship.sinkingHold=false;continue;}
      // Свой корабль без связи — рандомное решение на предпоследнем ходу.
      if(ship.side==='player'&&ship.abandonPending&&!ship.abandonDecision&&!hasSignalLink(ship)&&ship.sinkingTurns<=2){
        const roll=Math.random();
        const choice=roll<.4?'surrender':roll<.7?'scuttle':'beach';
        resolveAbandon(ship,choice);
        continue;
      }
      // Противник решает сам при первом предупреждении.
      if(ship.side==='enemy'&&ship.abandonPending&&!ship.abandonDecision&&ship.sinkingTurns<=(D.survivability.sinkCountdownTurns||3)){
        const roll=Math.random();
        resolveAbandon(ship,roll<.35?'surrender':roll<.55?'beach':'scuttle');
        continue;
      }
      ship.sinkingTurns--;
      if(ship.sinkingTurns>0){
        const fromFlag=ship.side==='player'&&hasSignalLink(ship);
        report(`${ship.name}: дифферент растёт — до затопления ~${ship.sinkingTurns} ${plural(ship.sinkingTurns,['ход','хода','ходов'])}.${fromFlag&&ship.abandonPending?' Ждём решения.':''}`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');
        if(fromFlag&&ship.abandonPending)issueAbandonAdvice(ship);
      }else{
        if(ship.abandonPending&&!ship.abandonDecision)resolveAbandon(ship,ship.crewRescued?'scuttle':'scuttle');
        if(ship.alive&&!ship.surrendered&&!ship.grounded){
          ship.alive=false;ship.hp=0;ship.lossKind=ship.crewRescued?'rescued':'sunk';
          report(`${ship.name} затонул.${ship.crewRescued?' Экипаж снят ранее.':' Люди уходят за борт.'}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
          if(ship.objective)state.sunk++;
        }
      }
    }
  }
  function checkGrounding(ship){
    if(!ship.alive||isStructure(ship)||ship.grounded)return;
    if(!(ship.crippled||ship.steeringLost>0||ship.sinkingTurns>0))return;
    const nearLand=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].some(([dx,dy])=>isLand(ship.x+dx,ship.y+dy));
    if(nearLand&&Math.random()<(ship.sinkingTurns>0?.55:ship.crippled?.35:.12)){
      ship.grounded=true;ship.speedKnots=0;ship.speed=0;ship.disabledTurns=99;ship.immobileThisTurn=true;
      ship.sinkingTurns=0;ship.abandonPending=false;ship.lossKind='beached';
      report(`${ship.name}: потеряв ход у берега, сел на мель и вышел из боя.`,'nav',reporterNames.navigator,ship.side==='player'?'own':'enemy');
      logEvent('state', `${journalName(ship)} сел на мель и вышел из боя.`, {minute:5, shipId:ship.id});
    }
  }
  function nearestHostileRange(ship){
    const foes=fighting(ship.side==='player'?'enemy':'player').filter(e=>!e.objective);
    if(!foes.length)return Infinity;
    return foes.reduce((best,e)=>Math.min(best,distance(ship,e)),Infinity);
  }
  function tryAbortSinking(ship){
    if(!ship?.sinkingTurns||ship.abandonDecision||ship.surrendered||ship.grounded)return false;
    const cancelAt=D.repair.cancelSinkFlooding??3;
    if((ship.flooding||0)>cancelAt||ship.hp<=Math.ceil(ship.maxHp*.12))return false;
    ship.sinkingTurns=0;ship.abandonPending=false;ship.floodWarned=false;
    report(`${ship.name}: аварийная партия справилась — дифферент уменьшен, угроза затопления снята.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');
    return true;
  }
  function applyDamageControl(ship){
    if(!ship.alive||isStructure(ship)||ship.objective||ship.surrendered||ship.grounded||ship.deadInWater)return;
    const o=ship.side==='player'?order(ship.id):null;
    const withdrawing=!!(ship.autoWithdraw||ship.retreating||ship.crippled||o?.damageControl==='withdraw');
    // Партия работает одинаково; под огнём прирост часто съедают новые попадания.
    if(withdrawing||ship.flooding>0||ship.fireTurns>0||ship.hp<ship.maxHp*.85)ship.repairing=true;
    const repairActive=!!(ship.repairing||withdrawing);
    const budgetLeft=(state.repairs[ship.id]||0)<(D.repair.limit||6);
    const works=[];
    let healed=0;
    if(ship.fireTurns>0&&repairActive){
      ship.fireTurns=Math.max(0,ship.fireTurns-(withdrawing?2:1));
      works.push(ship.fireTurns>0?'пожарный рукав в деле — огонь слабеет':'пожар потушен аварийной партией');
    }
    if(budgetLeft&&repairActive&&(ship.flooding>0||ship.hp<ship.maxHp)){
      state.repairs[ship.id]=(state.repairs[ship.id]||0)+1;
      if(ship.flooding>0&&Math.random()<(D.repair.combatPatchFloodChance??0.75)){
        ship.flooding=Math.max(0,ship.flooding-1);
        works.push('на пробоину заведён парусиновый пластырь');
      }
      const heal=D.repair.hpPerTurn||2;
      if(ship.hp<ship.maxHp){
        const before=ship.hp;
        ship.hp=Math.min(ship.maxHp,ship.hp+heal);
        healed=ship.hp-before;
        if(healed){
          const under=repairSafety(ship).underFire;
          works.push(`корпус +${healed}${under?' (партия работает, но под огнём прирост могут съесть попадания)':''}`);
        }
      }
      if(ship.crippled&&ship.hp>Math.ceil(ship.maxHp*D.survivability.crippleRatio)&&ship.flooding<(D.survivability.driftFlooding||3)){
        ship.crippled=false;
        works.push('корабль снова может держаться в линии');
      }
    }
    // Машины: при отходе прогресс каждый ход, иначе раз в два.
    if(repairActive&&(ship.flooding||ship.speedKnots<(ship.designSpeed||ship.speedKnots))){
      const every=withdrawing&&(D.repair.withdrawProgressEveryTurn!==false);
      ship.repairProgress=(ship.repairProgress||0)+1;
      if(ship.repairProgress>=(every?1:2)){
        ship.repairProgress=0;
        if(ship.flooding>0){ship.flooding--;works.push('трюмная партия травит воду');}
        if(!ship.grounded&&ship.speedKnots<(ship.designSpeed||0)){
          const gain=ship.crippled?2:4;
          ship.speedKnots=Math.min(ship.designSpeed,ship.speedKnots+gain);
          ship.speed=cellsForKnots(ship.speedKnots);
          works.push(`машины дают ход до ${ship.speedKnots} уз.`);
        }
      }
    }
    if(ship.repairing&&ship.hp>=ship.maxHp&&!ship.flooding&&!ship.fireTurns&&!ship.crippled)ship.repairing=false;
    if(works.length){
      report(`${ship.name}: ${works.join('; ')}.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');
      if(healed)recordHpDelta(ship, healed, 'аварийный ремонт');
      else battleJournal('repair', `${ship.name}: ${works.join('; ')}`, {shipId:ship.id});
    }
    tryAbortSinking(ship);
  }
  function applyEndOfTurnDamage(){
    for(const ship of alive()){
      ship.nearMissChipsThisTurn=0;
      const wasBurning=ship.fireTurns>0;
      if(isStructure(ship)){
        if(ship.fireTurns>0){ship.fireTurns--;ship.hp-=1;if(ship.battery)ship.suppressedTurns=Math.max(ship.suppressedTurns,1);report(`${ship.name}: пожар на позиции.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');if(ship.hp<=0){ship.hp=0;ship.alive=false;}}
      }else{
        // Пожар жжёт корпус только если партия не занята отходом (урон от огня снижается при withdraw).
        if(ship.fireTurns>0){
          const withdrawing=!!(ship.autoWithdraw||ship.retreating||(ship.side==='player'&&order(ship.id)?.damageControl==='withdraw'));
          if(!withdrawing){ship.hp-=1;recordHpDelta(ship,-1,'пожар');report(`${ship.name}: пожар продолжается; комендоры плохо видят цели, залп сбит.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');}
          else report(`${ship.name}: пожар ещё есть, но аварийная партия уже у рукавов.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');
          ship.fireTurns--;
          if(ship.fireTurns>0&&!ship.superstructureFire&&!withdrawing&&Math.random()<.08){const mag=Math.ceil(ship.maxHp*.25);ship.hp-=mag;recordHpDelta(ship,-mag,'пожар у погреба');ship.magazinePenalty=3;report(`${ship.name}: огонь добрался до крюйт-камеры — вспышка ослабила подачу снарядов.`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');}
        }
        if(ship.flooding>0){
          if(Math.random()<.22+ship.flooding*.08){ship.hp-=1;recordHpDelta(ship,-1,'затопление');report(`${ship.name}: вода прибывает в трюмах, корпус −1.`,'eng',reporterNames.engine,ship.side==='player'?'own':'enemy');}
          if(ship.flooding>=D.survivability.driftFlooding)markCrippled(ship,'Пробоины не заделаны — ход сбавлен, корабль вынужден выйти из линии.');
          const warnAt=D.survivability.sinkWarnFlooding||5;
          if(ship.flooding>=warnAt&&!ship.floodWarned&&!ship.sinkingTurns){
            beginSinking(ship,`пробоины не держат, дифферент опасный (затопление ${ship.flooding})`);
          }else if(ship.flooding>=D.survivability.sinkFlooding||(ship.flooding>=5&&ship.hp<=Math.ceil(ship.maxHp*.15))){
            if(!ship.sinkingTurns)beginSinking(ship,'трюмы не откачать');
            else ship.hp=Math.max(1,ship.hp);
          }
        }
        if(!ship.objective&&!ship.surrendered&&ship.hp>0&&ship.hp<=Math.ceil(ship.maxHp*D.survivability.crippleRatio))markCrippled(ship,'Критические повреждения: вынужден выйти из линии, но ход ещё есть.');
        clampShipSpeed(ship);
        considerSurrender(ship);
        if(ship.steeringLost>0&&!--ship.steeringLost&&ship.hp>0&&!ship.crippled&&!ship.grounded&&!ship.surrendered)repairReport(ship,'Штуртросы исправлены, руль слушается');
        if(ship.magazinePenalty>0&&!--ship.magazinePenalty&&ship.hp>0)repairReport(ship,'Подача из погребов восстановлена');
        applyDamageControl(ship);
      }
      if(ship.hp>0){
        if(wasBurning&&!ship.fireTurns)repairReport(ship,isStructure(ship)?'Пожар на позиции потушен':'Пожар потушен');
        if(ship.suppressedThisTurn&&!ship.suppressedTurns)repairReport(ship,'Комендоры снова у орудий');
        if(ship.towerTurns>0&&!--ship.towerTurns)repairReport(ship,'Плутонг повреждённой башни снова в строю');
        if(ship.rangefinderTurns>0&&!--ship.rangefinderTurns)repairReport(ship,'Дальномер снова в работе, пристрелка с нуля');
        if(ship.signalLostTurns>0&&!--ship.signalLostTurns)repairReport(ship,'Мостик и связь восстановлены');
        checkGrounding(ship);
      }
      if(ship.hp<=0){
        ship.hp=0;
        if(!ship.objective&&!isStructure(ship)&&!ship.surrendered&&(ship.flooding||0)<D.survivability.sinkFlooding&&D.survivability.gunsCannotSink){
          ship.hp=Math.max(1,Math.ceil(ship.maxHp*.08));
          markCrippled(ship,'Корабль обессилен, но ещё на плаву и сохраняет малый ход.');
        }else if(!ship.objective&&!isStructure(ship)&&!ship.surrendered&&(ship.flooding||0)>=(D.survivability.sinkWarnFlooding||4)){
          ship.hp=Math.max(1,Math.ceil(ship.maxHp*.08));
          if(!ship.sinkingTurns)beginSinking(ship,'корпус не держит воду');
        }else{
          ship.alive=false;ship.lossKind=ship.lossKind||'sunk';
          report(isStructure(ship)?`${ship.name}: позиция уничтожена.`:`${ship.name} ${ship.flooding>=D.survivability.sinkFlooding?'постепенно затонул от пробоин.':'выведен из строя после повреждений.'}`,'mate',reporterNames.flag,ship.side==='player'?'own':'enemy');
          if(ship.objective)state.sunk++;
        }
      }
    }
    tryCrewRescue();
    processSinkingCountdowns();
    applySquadronCover();
    tryBoardings();
    updateDetachment();
  }
  function selectTarget(candidates,shooter,mode='doctrine'){
    const doctrine=mode==='doctrine'?state.doctrine:mode;
    const priority=doctrine==='convoy'?{objective:0,battery:2,warehouse:3,cruiser:4,destroyer:5}:doctrine==='flank'||doctrine==='screen'||doctrine==='escort'?{destroyer:0,cruiser:1,battery:2,warehouse:3,objective:5}:doctrine==='battery'?{battery:0,warehouse:1,objective:2,destroyer:3,cruiser:4}:doctrine==='shore'?{warehouse:0,battery:4,objective:5,destroyer:3,cruiser:5}:doctrine==='transport'?{objective:0,destroyer:2,cruiser:3,battery:4,warehouse:3}:{objective:0,destroyer:1,cruiser:2,battery:3,warehouse:3};
    const kindOf=s=>s.objective?'objective':isStructure(s)&&!s.battery?'warehouse':s.battery?'battery':s.vesselClass||'destroyer';
    return candidates.sort((a,b)=>(priority[kindOf(a)]??5)-(priority[kindOf(b)]??5)||distance(a,shooter)-distance(b,shooter))[0];
  }
  function squadronFocusTarget(candidates){
    // Цель, на которую уже сосредоточен огонь нескольких кораблей / назначена флагом.
    const votes={};
    for(const ship of alive('player')){
      const o=order(ship.id);
      if(o.targetMode==='specific'&&o.targetId)votes[o.targetId]=(votes[o.targetId]||0)+1;
    }
    if(state.commandedTargetId)votes[state.commandedTargetId]=(votes[state.commandedTargetId]||0)+1;
    const ranked=Object.entries(votes).sort((a,b)=>b[1]-a[1]);
    for(const [id] of ranked){
      const t=candidates.find(c=>c.id===id);
      if(t)return t;
    }
    return null;
  }
  function chooseOrderedTarget(shooter,candidates,sharedFocus=null){
    const o=order(shooter.id);
    if(o.targetMode==='specific')return candidates.find(target=>target.id===o.targetId)||null;
    if(sharedFocus&&candidates.includes(sharedFocus))return sharedFocus;
    if(o.targetMode==='doctrine'){
      const focus=squadronFocusTarget(candidates);
      if(focus)return focus;
    }
    return selectTarget(candidates,shooter,o.targetMode||'doctrine');
  }
  function releaseDestroyedFocus(){
    for(const ship of alive('player')){const o=order(ship.id);if(o.targetMode==='specific'&&!state.ships.some(target=>target.id===o.targetId&&target.alive)){o.targetMode='doctrine';o.targetId=null;report(`${ship.name}: назначенная цель выведена из строя; огонь снова по доктрине совета.`,'nav',reporterNames.flag,'problems');}}
  }
  function tacticalTarget(ship){
    const candidates=alive('enemy').filter(target=>target.contactLevel>=2);
    return chooseOrderedTarget(ship,candidates);
  }
  function rangeSteeringPoint(ship,routeTarget,o){
    if(ship.surrendered)return null;
    const hasPlottedRoute=!!(routeTarget&&o.route?.length&&(o.next||0)<o.route.length);
    // В упор к транспорту без своего курса — не размыкать «дальней» дистанцией, пока цель не взята.
    if(!hasPlottedRoute&&shouldHoldOnTransport(ship))return null;
    const transportsLeft=alive('enemy').some(t=>t.objective);
    const pressConvoy=transportsLeft&&(state.doctrine==='convoy'||o.targetMode==='transport')&&!primaryObjectiveDone();
    const scoutLike=ship.vesselClass==='destroyer'&&(ship.missionBehavior==='scout'||ship.missionBehavior==='guard'||ship.missionBehavior==='divert'||ship.missionBehavior==='shore_shell');
    const torpedoThreat=fighting('enemy').filter(e=>e.vesselClass==='destroyer'&&e.torpedoes>0)
      .sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
    const threatKm=D.combat?.torpedoThreatKm||4;
    const duelMin=cellsForKm(D.combat?.duelMinKm||4.5);
    const target=tacticalTarget(ship);
    const distanceToTarget=target?distance(ship,target):Infinity,limit=rangeLimit(ship,o.range);
    let weight=0;
    // Проложенный курс всегда приоритетнее доктрины (иначе «не слушаются приказов»).
    if(hasPlottedRoute){
      if(!pressConvoy&&torpedoThreat&&ship.vesselClass==='cruiser'&&distance(ship,torpedoThreat)<=cellsForKm(threatKm)){
        const d=distance(ship,torpedoThreat)||1;
        const away={x:(ship.x-torpedoThreat.x)/d,y:(ship.y-torpedoThreat.y)/d};
        const routeX=routeTarget.x-ship.x,routeY=routeTarget.y-ship.y;
        let vx=routeX/Math.max(1,Math.hypot(routeX,routeY))+away.x*0.9;
        let vy=routeY/Math.max(1,Math.hypot(routeX,routeY))+away.y*0.9;
        const mag=Math.hypot(vx,vy)||1;
        return {x:ship.x+vx/mag*8,y:ship.y+vy/mag*8};
      }
      return routeTarget;
    }
    // Разведка/охранение: не подтягиваться к эскорту «по дальности» — только маршрут или отход.
    if(scoutLike)return routeTarget||null;
    // Прямой перехват: не отворачивать от торпедной угрозы ценой срыва сближения с конвоем.
    if(!pressConvoy&&torpedoThreat&&ship.vesselClass==='cruiser'&&distance(ship,torpedoThreat)<=cellsForKm(threatKm)){
      weight=1.8;
      const d=distance(ship,torpedoThreat)||1;
      const away={x:(ship.x-torpedoThreat.x)/d,y:(ship.y-torpedoThreat.y)/d};
      const routeX=routeTarget?routeTarget.x-ship.x:0,routeY=routeTarget?routeTarget.y-ship.y:0;
      let vx=(routeTarget?routeX/Math.max(1,Math.hypot(routeX,routeY)):0)+away.x*weight;
      let vy=(routeTarget?routeY/Math.max(1,Math.hypot(routeX,routeY)):0)+away.y*weight;
      const mag=Math.hypot(vx,vy)||1;
      return {x:ship.x+vx/mag*10,y:ship.y+vy/mag*10};
    }
    if(!target)return routeTarget||null;
    if(pressConvoy){
      // Идём в конвой: только доворот на цель/маршрут, без дуэльного разрыва дистанции.
      if(distanceToTarget>cellsForKm(2))weight=1.2;
      else return routeTarget||null;
      const routeX=routeTarget?routeTarget.x-ship.x:0,routeY=routeTarget?routeTarget.y-ship.y:0;
      let vx=routeTarget?routeX/Math.max(1,Math.hypot(routeX,routeY)):0,vy=routeTarget?routeY/Math.max(1,Math.hypot(routeX,routeY)):0;
      const toward=distanceToTarget===0?{x:1,y:0}:{x:(target.x-ship.x)/distanceToTarget,y:(target.y-ship.y)/distanceToTarget};
      vx+=toward.x*weight;vy+=toward.y*weight;
      const mag=Math.hypot(vx,vy)||1;
      return {x:ship.x+vx/mag*8,y:ship.y+vy/mag*8};
    }
    if(o.range==='far'){
      if(distanceToTarget<Math.max(limit*.65,duelMin))weight=1.35;
      else if(distanceToTarget>limit+4)weight=.65;
    }else if(o.range==='normal'){
      if(distanceToTarget>limit)weight=.8;
      else if(distanceToTarget<duelMin)weight=1.1;
      else if(distanceToTarget<cellsForKm(1.5))weight=.85;
    }else{
      if(distanceToTarget>cellsForKm(3))weight=1.15;
      else if(distanceToTarget<cellsForKm(1.2))weight=.9;
    }
    if(ship.vesselClass==='cruiser'&&distanceToTarget<duelMin)weight=Math.max(weight,1.4);
    if(!weight)return routeTarget||null;
    const routeX=routeTarget?routeTarget.x-ship.x:0,routeY=routeTarget?routeTarget.y-ship.y:0;
    let vx=routeTarget?routeX/Math.max(1,Math.hypot(routeX,routeY)):0,vy=routeTarget?routeY/Math.max(1,Math.hypot(routeX,routeY)):0;
    const dx=ship.x-target.x,dy=ship.y-target.y;
    const away=distanceToTarget===0?{x:1,y:0}:{x:dx/distanceToTarget,y:dy/distanceToTarget};
    const openRange=o.range==='far'||distanceToTarget<duelMin||(o.range==='normal'&&distanceToTarget<cellsForKm(1.5))||(o.range==='close'&&distanceToTarget<cellsForKm(1.2));
    const correction=openRange?away:{x:-away.x,y:-away.y};
    vx+=correction.x*weight;vy+=correction.y*weight;
    const mag=Math.hypot(vx,vy)||1;
    return {x:ship.x+vx/mag*8,y:ship.y+vy/mag*8};
  }
  function planControlsHtml(plan){
    if(!plan)return '';
    if(plan.abandonChoices){
      const ship=state.ships.find(s=>s.id===plan.shipId);
      return abandonButtonsHtml(ship);
    }
    return adviceButtonHtml(plan);
  }
  function reportLine(r){
    const face=r.portrait?`<img class="report-face" src="${r.portrait}" alt="" width="36" height="36">`:'';
    const tech=r.detail?`<details class="report-tech"><summary>Технические подробности</summary><p>${r.detail}</p></details>`:'';
    const plan=r.planId?state.advicePlans[r.planId]:null;
    const accept=planControlsHtml(plan);
    return `<p class="report ${r.kind}">${face}<span><b>${r.speaker}</b>${r.text}${tech}${accept}</span></p>`;
  }
  function reportCardHtml(r, isNew, index){
    const face=r.portrait?`<img class="report-card-face" src="${r.portrait}" alt="">`:`<div class="report-card-face placeholder"></div>`;
    const plan=r.planId?state.advicePlans[r.planId]:null;
    const accept=planControlsHtml(plan);
    const delay=isNew?Math.min(index*0.06,0.42):0;
    return `<article class="report-card ${r.kind||''}${isNew?' is-new':''}" data-uid="${r.uid||''}" style="--rail-delay:${delay}s"><div class="report-card-top">${face}<div><b>${r.speaker}</b><small>ход ${r.turn||state.reportTurn}</small></div></div><p>${r.text}</p>${accept}</article>`;
  }
  function renderReportRail(){
    const track=$('reportRailTrack'), rail=$('reportRail');
    if(!track)return;
    const items=state.liveReports||[];
    if(!items.length){
      track.innerHTML='<p class="report-rail-empty">Доклады появятся здесь по ходу боя — слева направо.</p>';
      return;
    }
    let newCount=0;
    track.innerHTML=items.map((r,i)=>{
      const isNew=!!(r.uid&&!state.seenRailIds[r.uid]);
      if(isNew){state.seenRailIds[r.uid]=true;newCount++;}
      return reportCardHtml(r,isNew,newCount?newCount-1:0);
    }).join('');
    bindAdviceButtons(rail||track);
    bindAbandonButtons(rail||track);
    requestAnimationFrame(()=>{
      if(!rail)return;
      const left=Math.max(0,(rail.scrollWidth||0)-(rail.clientWidth||0));
      if(typeof rail.scrollTo==='function')rail.scrollTo({left,behavior:newCount?'smooth':'auto'});
      else rail.scrollLeft=left;
    });
  }
  function renderReports(){
    const sections=[['contacts','Контакты'],['enemy','По противнику'],['own','По нашим кораблям'],['problems','Проблемные ситуации']];
    const content=state.reportHistory.slice().reverse().map(turn=>`<div class="report-turn"><b class="report-turn-title">Итог хода ${turn.number}</b>${sections.map(([key,title])=>turn.groups[key].length?`<div class="report-group"><strong>${title}</strong>${turn.groups[key].slice().reverse().map(reportLine).join('')}</div>`:'').join('')}</div>`).join('');
    const current=sections.map(([key,title])=>state.turnReports[key].length?`<div class="report-group"><strong>${title}</strong>${state.turnReports[key].slice().reverse().map(reportLine).join('')}</div>`:'').join('');
    if($('reports')){
      $('reports').innerHTML=(current?`<div class="report-turn current"><b class="report-turn-title">Доклады · ход ${state.reportTurn}</b>${current}</div>`:'')+content+(current||content?'':'<p>Живая лента — над картой.</p>');
      $('reports').scrollTop=0;
      bindAdviceButtons($('reports'));
      bindAbandonButtons($('reports'));
    }
    if($('reportTurn'))$('reportTurn').textContent=state.resolving?'приказы исполняются':`ход ${state.reportTurn}`;
    if($('reportArchiveLabel'))$('reportArchiveLabel').textContent=`ход ${state.reportTurn}`;
    renderReportRail();
  }
  function publishReports(){flushSightings();flushCombatLog();state.reportHistory.push({number:state.reportTurn,groups:state.turnReports});state.reportHistory=state.reportHistory.slice(-40);state.reportTurn=state.turn;state.turnReports=emptyReportGroups();renderReports();}
  function brigadeProgress(){
    const B=D.brigade.score;
    const destroyers=state.ships.filter(s=>s.side==='enemy'&&s.vesselClass==='destroyer');
    const cruisers=state.ships.filter(s=>s.side==='enemy'&&s.vesselClass==='cruiser');
    const battery=state.ships.find(s=>s.battery);
    const warehouses=state.ships.filter(s=>s.warehouse||s.post||s.lighthouse);
    const warehousesDown=warehouses.filter(s=>!s.alive).length;
    const destroyersDown=destroyers.filter(s=>!s.alive||s.crippled||s.grounded).length;
    const cruisersDown=cruisers.filter(s=>!s.alive||s.crippled||s.grounded).length;
    const batteryDown=battery&&(!battery.alive||battery.hp<=Math.ceil(battery.maxHp*.5));
    const primaryDone=state.sunk>=D.objectiveTransports;
    const escaped=cruiserExtracted();
    const living=operationalPlayerShips();
    const allExtracted=allLivingExtracted();
    return {
      primaryDone, escaped, allExtracted,
      extractedCount:living.filter(shipIsExtracted).length,
      livingCount:living.length,
      destroyersDown, destroyersTotal:destroyers.length,
      cruisersDown, cruisersTotal:cruisers.length,
      batteryDown:!!batteryDown, batteryDead:!!(battery&&!battery.alive),
      warehousesDown, warehousesTotal:warehouses.length,
      pointsPreview: state.sunk*B.transportSunk
        + destroyers.filter(s=>!s.alive).length*B.destroyerSunk
        + destroyers.filter(s=>s.alive&&(s.crippled||s.grounded)).length*B.destroyerCrippled
        + cruisers.filter(s=>!s.alive).length*B.cruiserSunk
        + cruisers.filter(s=>s.alive&&(s.crippled||s.grounded)).length*B.cruiserCrippled
        + (battery&&!battery.alive?B.batteryDestroyed:batteryDown?B.batterySuppressed:0)
    };
  }
  function renderBrigadeObjectives(){
    const box=$('brigadeObjectives'); if(!box)return;
    const p=brigadeProgress();
    const rank=careerRank(career.prestige);
    const next=D.brigade.ranks.find(r=>r.need>career.prestige);
    box.innerHTML=`
      <div class="objective-row"><span class="check ${p.primaryDone?'done':''}">${p.primaryDone?'✓':'○'}</span><div><strong>Главная · сорвать конвой</strong><small>Транспорты ${state.sunk}/${D.objectiveTransports} · +${D.brigade.score.transportSunk} престижа за каждый</small></div></div>
      <div class="objective-row"><span class="check ${p.allExtracted?'done':''}">${p.allExtracted?'✓':'○'}</span><div><strong>Обязательная · отход всего отряда</strong><small>Все живые корабли в зелёной зоне (${p.extractedCount}/${p.livingCount}) · +${D.brigade.score.extractCruiser}</small></div></div>
      <div class="objective-row secondary"><span class="check ${p.batteryDown?'done':''}">${p.batteryDown?'✓':'○'}</span><div><strong>Второстепенная · батарея 10″</strong><small>${p.batteryDead?'Уничтожена':p.batteryDown?'Подавлена':`Устаревшие 10-дм · зона ~${D.combat.batteryRangeKm||10} км`} · до +${D.brigade.score.batteryDestroyed}</small></div></div>
      <div class="objective-row secondary"><span class="check ${p.warehousesDown>0?'done':''}">${p.warehousesDown>0?'✓':'○'}</span><div><strong>Второстепенная · береговые цели</strong><small>Уничтожено ${p.warehousesDown}/${p.warehousesTotal} · склады, причал, пост, маяк</small></div></div>
      <div class="objective-row secondary"><span class="check ${p.destroyersDown>0?'done':''}">${p.destroyersDown>0?'✓':'○'}</span><div><strong>Второстепенная · эсминцы</strong><small>Выведено ${p.destroyersDown}/${p.destroyersTotal} · +${D.brigade.score.destroyerSunk}/потопл.</small></div></div>
      <div class="objective-row secondary"><span class="check ${p.cruisersDown>0?'done':''}">${p.cruisersDown>0?'✓':'○'}</span><div><strong>Бонус · бой с крейсерами</strong><small>Выведено ${p.cruisersDown}/${Math.max(1,p.cruisersTotal)} · риск ради престижа</small></div></div>
      <div class="career-strip"><span>Служба · ${rank.title}</span><b>престиж ${career.prestige}${next?` · до «${next.title}» ещё ${next.need-career.prestige}`:''}</b><small>Ожидаемый ущерб сейчас ≈ ${p.pointsPreview}</small></div>`;
  }
  function evaluateOperationScore(escaped){
    const B=D.brigade.score, lines=[];
    let total=0;
    const add=(label,pts)=>{if(!pts)return;total+=pts;lines.push({label,pts});};
    const capturedTransports=state.ships.filter(s=>s.objective&&s.captured&&s.capturedBy==='player');
    const sunkTransports=Math.max(0, state.sunk-capturedTransports.length);
    add(`Транспорты потоплены ×${sunkTransports}`, sunkTransports*B.transportSunk);
    for(const ship of capturedTransports)add(`${ship.name} взят призом`, B.transportCaptured||B.transportSunk);
    for(const ship of state.ships.filter(s=>s.side==='enemy'&&s.vesselClass==='destroyer')){
      if(ship.captured&&ship.capturedBy==='player')add(`${ship.name} захвачен`, B.destroyerCaptured||B.destroyerSunk);
      else if(!ship.alive)add(`${ship.name} потоплен`, B.destroyerSunk);
      else if(ship.surrendered||ship.crippled||ship.grounded)add(`${ship.name} выведен из строя`, B.destroyerCrippled);
    }
    for(const ship of state.ships.filter(s=>s.side==='enemy'&&s.vesselClass==='cruiser')){
      if(ship.captured&&ship.capturedBy==='player')add(`${ship.name} захвачен`, B.cruiserCaptured||B.cruiserSunk);
      else if(!ship.alive)add(`${ship.name} потоплен`, B.cruiserSunk);
      else if(ship.surrendered||ship.crippled||ship.grounded)add(`${ship.name} выведен из строя`, B.cruiserCrippled);
    }
    const battery=state.ships.find(s=>s.battery);
    if(battery&&!battery.alive)add('Батарея уничтожена', B.batteryDestroyed);
    else if(battery&&battery.hp<=Math.ceil(battery.maxHp*.5))add('Батарея подавлена', B.batterySuppressed);
    for(const w of state.ships.filter(s=>(s.warehouse||s.post||s.lighthouse)&&!s.alive)){
      const pts=s=>s.lighthouse?(B.lighthouseDestroyed||12):s.post?(B.postDestroyed||14):(B.warehouseDestroyed||18);
      add(`${w.name} уничтожен`, pts(w));
    }
    if(escaped||allLivingExtracted())add(allLivingExtracted()?'Отряд выведен в зону отхода':'Крейсер выведен из района', B.extractCruiser);
    let ownLost=0;
    for(const ship of state.ships.filter(s=>s.side==='player')){
      const base=ship.vesselClass==='destroyer'?B.lostOwnDestroyer:B.lostOwnCruiser;
      if(ship.captured&&ship.capturedBy==='enemy'){add(`${ship.name} захвачен врагом`, B.ownCaptured);ownLost++;}
      else if(ship.surrendered||ship.lossKind==='surrendered'){
        add(`${ship.name} сдался (экипаж сохранён)`, Math.round(base*(B.lostOwnSurrenderedMult??0.45)));
        ownLost++;
      }else if(ship.grounded||ship.lossKind==='beached'){
        add(`${ship.name} выброшен на мель`, Math.round(base*(B.lostOwnBeachedMult??0.55)));
        ownLost++;
      }else if(ship.scuttled||ship.lossKind==='scuttled'||ship.lossKind==='rescued'||!ship.alive){
        const mult=ship.crewRescued||ship.lossKind==='rescued'?(B.lostOwnRescuedMult??0.35):ship.scuttled||ship.lossKind==='scuttled'?(B.lostOwnScuttledMult??0.7):1;
        add(ship.crewRescued||ship.lossKind==='rescued'?`Потерян ${ship.name} (экипаж снят)`:`Потерян ${ship.name}`, Math.round(base*mult));
        if(ship.crewRescued||ship.lossKind==='rescued')add(`Экипаж «${hullName(ship)}» спасён`, B.crewRescued||8);
        ownLost++;
      }
    }
    if(ownLost<=0)add('Свои корабли сохранены', B.noShipLost);
    const extractedCruisers=state.extractedIds.filter(id=>state.ships.find(s=>s.id===id)?.vesselClass==='cruiser').length;
    if(allLivingExtracted())add('Весь отряд в зоне отхода', B.allExtract);
    else if(extractedCruisers>=2)add('Оба крейсера на отходе', B.allExtract);
    return {total, lines, primary: state.sunk>=D.objectiveTransports, escaped:escaped||allLivingExtracted(), secondaries:
      (battery&&(!battery.alive||battery.hp<=Math.ceil(battery.maxHp*.5))?1:0)
      +(state.ships.some(s=>s.side==='enemy'&&s.vesselClass==='destroyer'&&(!s.alive||s.crippled||s.surrendered||s.captured))?1:0)
      +(state.ships.some(s=>s.side==='enemy'&&s.vesselClass==='cruiser'&&(!s.alive||s.crippled||s.surrendered||s.captured))?1:0)
    };
  }
  function convoyEtaText(){
    const aliveTransports = state.ships.filter(s => s.objective && s.alive);
    if(!aliveTransports.length){
      const escaped = state.ships.some(s => s.objective && s.escaped);
      if(escaped) return 'Часть транспортов вышла из района';
      return state.sunk >= D.objectiveTransports ? 'Конвой уничтожен' : 'Транспорты уничтожены';
    }
    const etas = [];
    for(const t of aliveTransports){
      const perTurn = Math.max(1, Math.round(t.speed));
      let px = t.x, py = t.y, remaining = 0;
      for(let i = t.routeIndex||0; i < (t.convoyPath||[]).length; i++){
        const point = t.convoyPath[i], tx = point.x*D.gridScale, ty = point.y*D.gridScale;
        remaining += Math.max(Math.abs(tx-px), Math.abs(ty-py));
        px = tx; py = ty;
      }
      const exitPath=D.convoyExitPath||[];
      let ex=px, ey=py;
      for(const point of exitPath){
        const tx=point.x*D.gridScale, ty=point.y*D.gridScale;
        remaining += Math.max(Math.abs(tx-ex), Math.abs(ty-ey));
        ex=tx; ey=ty;
      }
      remaining += Math.max(0, D.convoyExitX - ex);
      let wait = 0;
      if(t.unloadUntil === undefined) wait = D.convoy.unloadTurns;
      else if(state.turn < t.unloadUntil) wait = t.unloadUntil - state.turn;
      etas.push(Math.max(1, Math.ceil(remaining/perTurn) + wait));
    }
    const lo = Math.min(...etas), hi = Math.max(...etas) + 2;
    if(aliveTransports.length === 1) return `Последний транспорт выйдет из района примерно через ${lo}–${hi} ${plural(hi,['ход','хода','ходов'])}`;
    return `Транспорты уходят из района в течение ${lo}–${hi} ${plural(hi,['ход','хода','ходов'])}`;
  }
  function update() {
    refreshCommandStatus();
    $('turnValue').textContent = state.turn;
    $('phaseLabel').textContent = state.resolving ? `${D.turnMinutes} МИН · ИДЁТ ХОД` : `ПРИКАЗЫ · ${D.turnMinutes} МИН`;
    $('executeBtn').disabled = state.done || state.resolving || !state.started;
    if($('withdrawMissionBtn'))$('withdrawMissionBtn').disabled = state.done || state.resolving || !state.started || !!state.postMissionWithdrawn;
    if($('emergencyWithdrawBtn'))$('emergencyWithdrawBtn').disabled = state.done || state.resolving || !state.started;
    $('mapHint').textContent = state.done ? 'Операция завершена' : !state.started ? 'Утвердите диспозицию на военном совете' : state.resolving ? 'Корабли выполняют приказы' : commandDisrupted() ? 'Флагман повреждён или потерян · отряд действует самостоятельно до конца хода' : state.selected&&!canReceiveOrders(state.ships.find(s=>s.id===state.selected)) ? 'Связь с кораблём потеряна · он следует прежним приказам' : state.selected&&isFormationFollower(state.ships.find(s=>s.id===state.selected)) ? 'Корабль следует в строю · курс задаётся флагману' : 'Выберите корабль · клик по маркеру удалит эту и следующие точки';
    const playerShips=alive('player'),leader=flagship();
    const outOfSignal=state.formation==='loose'&&leader?.alive?playerShips.filter(ship=>ship.id!==leader.id&&distance(ship,leader)>D.formation.signalRangeCells):[];
    const allInSignal=outOfSignal.length===0;
    const flagshipOptions=playerShips.map(ship=>`<option value="${ship.id}">${ship.name}${ship.id===state.flagshipId?' · флагман':''}</option>`);
    if(leader&&!leader.alive)flagshipOptions.push(`<option value="${leader.id}">${leader.name} · потерян</option>`);
    $('flagshipOrder').innerHTML=flagshipOptions.join('')||'<option value="">нет кораблей</option>';
    $('flagshipOrder').value=state.flagshipId||playerShips[0]?.id||'';
    $('flagshipOrder').disabled=state.done||state.resolving||commandDisrupted()||!playerShips.length||!allInSignal;
    $('formationOrder').value=state.formation;
    $('formationOrder').disabled=state.done||state.resolving||commandDisrupted()||!allInSignal;
    const formationNames={column:'кильватерная колонна',abreast:'строй фронта (пеленг)', 'echelon-port':'пеленг влево','echelon-starboard':'пеленг вправо',loose:'разрозненное построение'};
    const selectedShip=state.ships.find(s=>s.id===state.selected&&s.alive);
    const signalText=leader&&state.formation==='loose'?` Радиус связи — ${D.formation.signalRangeCells*D.cellMeters/1000} км.${outOfSignal.length?` Нет связи: ${outOfSignal.map(ship=>ship.name).join(', ')}.`:''}`:'';
    $('formationStatus').textContent=commandDisrupted()?'Командование временно потеряно: отряд самостоятельно исполняет последние приказы.':!allInSignal?`Флагман: ${leader?.name||'не назначен'} · ${formationNames[state.formation]}. Нельзя передать общий приказ кораблям вне радиуса связи.${signalText}`:`Флагман: ${leader?.name||'не назначен'} · ${formationNames[state.formation]||state.formation}.${signalText}`;
    const selected = state.ships.find(s => s.id === state.selected && s.alive);
    $('selectionInfo').textContent = selected ? `${selected.name} · корпус ${selected.hp}/${selected.maxHp} · ${selected.disabledTurns ? 'машины повреждены' : `до ${selected.speed.toFixed(1)} кл./ход`}` : 'Выберите свой корабль, чтобы отдать приказ';
    if(state.postMissionWithdrawn&&!state.done){
      const ships=operationalPlayerShips();
      const progress=`Отход отряда: в зоне ${ships.filter(shipIsExtracted).length} из ${ships.length}. ${state.resolving?'Корабли на переходе.':'Для следующего хода нажмите «Исполнить приказы».'}`;
      $('selectionInfo').textContent=selected?`${$('selectionInfo').textContent} · ${progress}`:progress;
    }
    $('orderShipName').textContent = selected ? selected.name : 'не выбран';
    const mayCommand=selected&&canReceiveOrders(selected),followsFormation=selected&&isFormationFollower(selected);
    $('dutyOrder').disabled=!mayCommand||state.done||state.resolving||selected?.id===state.flagshipId;
    $('dutyOrder').options[1].disabled=!selected||selected.vesselClass!=='destroyer'||state.formation==='loose';
    $('dutyOrder').value=selected?(selected.id===state.flagshipId?'formation':selected.vesselClass==='destroyer'&&order(selected.id).duty==='escort'&&state.formation!=='loose'?'escort':followsFormation?'formation':'individual'):'formation';
    for (const [id, field] of [['speedOrder','speed'],['rangeOrder','range'],['weaponOrder','weapon'],['shellOrder','shell'],['fireModeOrder','fireMode'],['damageOrder','damageControl']]) {
      if(!$(id))continue;
      $(id).disabled = !mayCommand || state.done || state.resolving || (id==='speedOrder'&&followsFormation);
      if (selected) $(id).value = order(selected.id)[field]||(field==='fireMode'?'salvo':undefined);
    }
    if(!selected){
      const preset=order(state.flagshipId);
      if(preset){
        if($('rangeOrder'))$('rangeOrder').value=preset.range||'normal';
        if($('shellOrder'))$('shellOrder').value=preset.shell||'he';
        if($('speedOrder'))$('speedOrder').value=preset.speed||'cruise';
        if($('damageOrder'))$('damageOrder').value=preset.damageControl||'manual';
      }
    }
    $('targetOrder').disabled=!mayCommand||state.done||state.resolving;
    if(selected){
      const o=order(selected.id);
      const specific=o.targetMode==='specific'&&!!state.ships.find(s=>s.id===o.targetId&&s.alive);
      if($('targetOrder').options[4])$('targetOrder').options[4].disabled=!specific;
      $('targetOrder').value=specific?'specific':(o.targetMode==='specific'?'doctrine':(o.targetMode||'doctrine'));
    }
    $('weaponOrder').options[1].disabled = !selected?.torpedo;
    if (selected && !selected.torpedo && order(selected.id).weapon === 'torpedo') { order(selected.id).weapon = 'guns'; $('weaponOrder').value = 'guns'; }
    $('clearRouteBtn').disabled = !mayCommand || followsFormation || !order(selected?.id)?.route.length || state.done || state.resolving;
    $('undoRouteBtn').disabled = !mayCommand || followsFormation || !order(selected?.id)?.route.length || state.done || state.resolving;
    const selectedTarget=selected&&state.ships.find(s=>s.id===order(selected.id).targetId&&s.alive);
    $('groupFocusBtn').disabled=!mayCommand||!selectedTarget||state.done||state.resolving;
    $('clearFocusBtn').disabled=!mayCommand||(!selectedTarget&&order(selected?.id)?.targetMode==='doctrine')||state.done||state.resolving;
    const missionNote=selected?.vesselClass==='destroyer'&&selected.missionBehavior?` · задание: ${destroyerMissionSpec(selected.missionBehavior).title}`:'';
    const fireLabel=D.fireModes?.[order(selected?.id)?.fireMode||'salvo']?.short||'ЗАЛП';
    const focusCount=selectedTarget?alive('player').filter(s=>order(s.id).targetMode==='specific'&&order(s.id).targetId===selectedTarget.id).length:0;
    $('orderSummary').textContent = selected ? `${followsFormation?`Следует в строю за ${leader?.name||'флагманом'} · `:`${Math.max(0,order(selected.id).route.length-(order(selected.id).next||0))} точек курса · `}${selected.speedKnots} уз. · ${order(selected.id).range==='far'?'дальняя':order(selected.id).range==='close'?'ближняя':'средняя'} · ${selectedTarget?`цель: ${selectedTarget.name}${focusCount>1?` · огонь ${focusCount} кор.`:''}`:order(selected.id).targetMode==='doctrine'?'цель по совету':`цель: ${order(selected.id).targetMode}`} · ${fireLabel} · ${D.shellTypes[order(selected.id).shell]?.short||'ФУГ'}${missionNote}${!mayCommand?' · связь недоступна':''}` : 'Выберите корабль; курс флагмана задаёт направление отряда.';
    const paceSelect = $('paceSelect');
    if (paceSelect) { paceSelect.disabled = state.done || state.resolving; paceSelect.value = String(state.pace); }
    if ($('skipBtn')) $('skipBtn').disabled = state.done || !state.resolving;
    $('fleetList').innerHTML = state.ships.filter(s=>s.side==='player'||s.contactLevel>0).map(s => {
      const enemy=s.side==='enemy',known=s.contactLevel>=3,identified=s.contactLevel>=2;
      const title=enemy&&!identified?`Дымовой контакт · ${s.bearing||'пеленг уточняется'}`:enemy&&!known?`${isStructure(s)?landTargetTitle(s):s.objective?'Транспорт':s.vesselClass==='cruiser'?'Крейсер':'Эсминец'} · силуэт`:s.id===state.flagshipId?`⚑ ${s.name}`:s.name;
      const stats=enemy&&!known?`ОПОЗНАНИЕ НЕПОЛНО · СКОР ? · ДАЛЬН ? · БРН ?`:s.battery?`СТАЦИОНАРНАЯ ПОЗИЦИЯ · ДАЛЬН ${s.rangeKm} км · УКРЕПЛЕНИЯ ${s.armor}`:isStructure(s)?`БЕРЕГОВАЯ ЦЕЛЬ · УКРЕПЛЕНИЯ ${s.armor}`:`${s.className?`${s.className} · `:''}СКОР ${s.speedKnots} уз. · ДАЛЬН ${s.rangeKm} км · БРН ${s.armor}`;
      return `<div class="ship-row ${enemy?'enemy':''} ${s.id===state.selected?'selected':''}" data-id="${s.id}"><span class="ship-symbol">${enemy&&!identified?'?':s.type==='triangle'?'▲':'■'}</span><div><strong>${title}</strong><small>${s.alive?`${stats}${s.retreating?' · ОТХОДИТ':''}`:s.escaped?'УШЁЛ ЗА ГРАНИЦУ':'ПОТЕРЯН'}</small></div><span class="hp">${s.alive?(enemy&&!known?'?':`${s.hp}/${s.maxHp}`):'—'}</span></div>`;
    }).join('');
    document.querySelectorAll('.ship-row:not(.enemy)').forEach(el => el.addEventListener('click', () => select(el.dataset.id)));
    $('fleetCount').textContent = `${alive('player').length} своих · ${state.ships.filter(s=>s.side==='enemy'&&s.contactLevel>0&&s.alive).length} контактов`;
    $('sinkProgress').textContent = `Потоплено транспортов: ${state.sunk} / ${D.objectiveTransports}`;
    $('sinkCheck').textContent = state.sunk >= D.objectiveTransports ? '✓' : '○'; $('sinkCheck').classList.toggle('done', state.sunk >= D.objectiveTransports);
    renderBrigadeObjectives();
    const allOut = allLivingExtracted();
    $('escapeCheck').textContent = allOut ? '✓' : '○'; $('escapeCheck').classList.toggle('done', allOut);
    $('alarmValue').textContent = state.turn < 4 ? 'НИЗКАЯ' : state.turn < 7 ? 'СРЕДНЯЯ' : 'КРИТИЧЕСКАЯ';
    $('alarmBar').style.width = `${Math.min(100, state.turn/8*100)}%`;
    const waves=Array.isArray(D.reinforcementWaves)?D.reinforcementWaves:[];
    const upcoming=waves.find(w=>(w.turn??w)>state.turn);
    $('reinforcementText').textContent = upcoming
      ? `Подкрепление «${upcoming.name||'крейсер'}» через ${(upcoming.turn??upcoming)-state.turn} ходов`
      : (state.turn < (D.reinforcementTurn||4) ? `Подкрепление через ${(D.reinforcementTurn||4)-state.turn} ходов` : 'Тяжёлые крейсера уже в районе');
    if ($('convoyEta')) $('convoyEta').textContent = convoyEtaText();
    if($('routeEndOrder')){
      $('routeEndOrder').disabled=!mayCommand||!!followsFormation||state.done||state.resolving;
      if(selected)$('routeEndOrder').value=onRouteEndMode(order(selected.id));
    }
    if($('previewToggle'))$('previewToggle').checked=state.previewOn!==false;
    refreshPreview();
    if(state.started&&!state.resolving&&$('tacticalAdvice')&&!$('tacticalAdvice').textContent)issueTacticalAdvice();
    renderShipPanels();
  }
  function shipIllustration(s,exact,identified){
    const kind=!identified?'unknown':isStructure(s)?'battery':s.objective?'transport':s.vesselClass==='destroyer'?'destroyer':'cruiser';
    const clipId=`hull-${String(s.id).replace(/[^a-zA-Z0-9_-]/g,'')}`;
    const hull=kind==='battery'?'M40 68 Q54 53 92 56 L274 56 Q319 57 335 68 L315 78 H52 Q38 76 40 68Z':'M22 48 L328 48 Q317 68 296 73 L58 73 Q34 67 22 48Z';
    let deck='';
    if(kind==='cruiser')deck='<path d="M58 31h74v17H58zM142 25h68v23h-68zM220 33h51v15h-51z"/><rect x="152" y="17" width="11" height="13" rx="2"/><rect x="181" y="15" width="11" height="15" rx="2"/><path d="M68 31v-7h35v7M235 33v-8h22v8"/><g class="turrets"><circle cx="49" cy="46" r="6"/><path d="M47 45 34 40M49 46l-14 0M300 46l14-5M300 46l15 1"/><circle cx="286" cy="46" r="6"/><path d="M284 45 273 40M286 46l-12 0"/></g>';
    else if(kind==='destroyer')deck='<path d="M77 35h56v13H77zM151 30h57v18h-57zM222 36h37v12h-37z"/><rect x="159" y="22" width="9" height="10" rx="2"/><rect x="187" y="23" width="9" height="9" rx="2"/><path d="M87 35v-7h20v7M232 36v-7h15v7"/><g class="turrets"><circle cx="60" cy="45" r="4"/><path d="M59 44 48 39M60 45l-12 0M281 45l11-5"/><circle cx="298" cy="45" r="4"/></g>';
    else if(kind==='transport')deck='<path d="M73 29h66v19H73zM148 27h65v21h-65zM222 31h53v17h-53z"/><path d="M83 34h46M83 40h46M158 33h45M158 40h45M231 36h34"/><path d="M276 34h22v14h-22z"/><rect x="281" y="25" width="8" height="10" rx="2"/>';
    else if(kind==='battery')deck='<path d="M83 29h194v28H83z"/><path d="M112 35v-8h45v8M205 35v-8h45v8"/><g class="battery-guns"><circle cx="132" cy="43" r="8"/><path d="M132 42 108 31M225 42 249 31"/><circle cx="225" cy="43" r="8"/></g>';
    else deck='<path d="M82 34h68v14H82zM163 29h54v19h-54zM231 35h40v13h-40z"/><rect x="174" y="21" width="9" height="10" rx="2"/><path d="M91 34v-7h22v7"/>';
    const flooding=exact&&!isStructure(s)?Math.max((s.alive||s.escaped)?0:4,s.flooding||0):0;
    const waterY=Math.max(55,70-Math.min(5,flooding)*2.6);
    const fires=exact&&s.fireTurns>0?Math.min(3,s.fireTurns):0;
    const machinery=(s.zoneHits?.['машинное отделение']||0)+(s.zoneHits?.['кочегарка']||0);
    const chimney=s.zoneHits?.['дымовая труба']||0;
    const damagedBow=(s.zoneHits?.['носовая башня']||0)+(s.zoneHits?.['носовое орудие']||0);
    const damagedStern=(s.zoneHits?.['кормовая башня']||0)+(s.zoneHits?.['кормовое орудие']||0);
    const fireX=kind==='battery'?260:kind==='transport'?197:180;
    const fire= fires?`<g transform="translate(${fireX} ${kind==='battery'?28:20})"><g class="art-fire fire-${fires}"><path d="M0 22C-11 13-3 7-1 0 7 7 11 12 7 21Z"/><path class="inner-flame" d="M2 21C-3 15 2 12 4 8 10 14 9 18 7 22Z"/></g></g>`:'';
    const smoke=(fires||machinery||chimney)?`<g transform="translate(${fireX} 22)"><g class="art-smoke ${fires>=2?'heavy-smoke':''}"><circle cx="0" cy="0" r="8"/><circle cx="10" cy="-8" r="6"/><circle cx="-9" cy="-11" r="5"/><circle cx="4" cy="-18" r="4"/></g></g>`:'';
    const floodingLayer=flooding?`<path d="M0 ${waterY} Q45 ${waterY-3} 90 ${waterY} T180 ${waterY} T270 ${waterY} T360 ${waterY} V86 H0Z" fill="#4bc5bd" opacity=".45" clip-path="url(#${clipId})"/><path d="M24 ${waterY} Q55 ${waterY-2} 86 ${waterY} T148 ${waterY} T210 ${waterY} T272 ${waterY} T332 ${waterY}" class="art-high-water"/>`:'';
    const damageMarks=`${damagedBow?'<path d="m43 43 9 7m-7-9-5 8" class="art-damage"/>':''}${damagedStern?'<path d="m285 42 9 8m-7-9-5 8" class="art-damage"/>':''}${machinery?'<path d="m193 44 9 7m-6-9-5 8" class="art-damage"/>':''}`;
    return `<div class="status-art-wrap ${kind} ${fires?'on-fire':''} ${flooding?'flooded':''} ${!s.alive&&!s.escaped?'sunken':''}" aria-hidden="true"><svg class="status-vessel-art" viewBox="0 0 360 92" focusable="false"><defs><clipPath id="${clipId}"><path d="${hull}"/></clipPath></defs><path class="art-water" d="M8 69 Q44 66 80 69 T152 69 T224 69 T296 69 T368 69"/><path class="art-hull" d="${hull}"/><path class="art-deck" d="M34 47h286l-21 9H55z"/><g class="art-superstructure">${deck}</g>${kind!=='battery'?'<path class="art-keel" d="M55 65 Q175 70 302 64"/>':''}${damageMarks}${floodingLayer}${fire}${smoke}<path class="art-wake" d="M26 77h-16m47 6H27m283-7h34m-24 7h22"/></svg>${flooding?`<span class="art-condition">${s.alive?'ЗАТОПЛЕНИЕ':'ПОТЕРЯН'} · ${flooding}</span>`:''}${fires?`<span class="art-condition fire-label">ПОЖАР · ${fires}</span>`:''}</div>`;
  }
  function renderShipPanels(){
    const zoneNames={'носовая башня':'носовая башня ГК','кормовая башня':'кормовая башня ГК','носовое орудие':'носовое орудие','кормовое орудие':'кормовое орудие','кочегарка':'кочегарка','дымовая труба':'дымовая труба','руль':'штуртросы','борт выше ватерлинии':'надводный борт','борт ниже ватерлинии':'подводная пробоина','погреб боезапаса':'крюйт-камера','машинное отделение':'машинное','дальномер':'дальномер','мостик':'мостик / связь'};
    const visible=state.ships.filter(s=>s.side==='player'||s.contactLevel>0);
    $('shipStatusPanels').innerHTML=visible.map(s=>{
      const enemy=s.side==='enemy',exact=!enemy||s.contactLevel>=3,identified=!enemy||s.contactLevel>=2;
      const visibleName=enemy&&!identified?(s.contactLevel===1?`Контакт: ${s.bearing||'пеленг уточняется'}`:`${isStructure(s)?landTargetTitle(s):s.objective?'Транспорт':s.vesselClass==='cruiser'?'Крейсер':'Эсминец'} · силуэт`):s.name;
      const orderData=!enemy?order(s.id):null;
      const issues=[];
      if(exact&&s.lastRepair)issues.push(s.lastRepair);
      if(exact&&s.towerTurns)issues.push(s.vesselClass==='destroyer'?'Орудие повреждено, залп ослаблен':'Плутонг башни повреждён, залп ослаблен');
      if(!exact){issues.push('Опознание уточняется');}
      else {
        if(s.battery&&(s.suppressedThisTurn||s.suppressedTurns>0)){const turns=Math.max(1,s.suppressedTurns);issues.push(`Орудия подавлены ещё ${turns} ${plural(turns,['ход','хода','ходов'])}.`);}
        if(!isStructure(s)&&s.disabledTurns>0)issues.push(`Боевые системы ограничены ещё ${s.disabledTurns} ${plural(s.disabledTurns,['ход','хода','ходов'])}.`);
        if(s.captured)issues.push('Захвачен как приз');
        if(s.surrendered)issues.push('Сдался / дрейфует без боя');
        if(s.deadInWater)issues.push('Ход потерян (котлы / тяжёлая пробоина)');
        if(s.sinkingTurns>0)issues.push(`Затопление через ${s.sinkingTurns} ${plural(s.sinkingTurns,['ход','хода','ходов'])}`);
        if(s.crewRescued)issues.push('Экипаж снят товарищами');
        if(s.detached)issues.push('Потеряна связь с флагманом — действует сам');
        if(s.grounded)issues.push('Сел на мель — вне боя');
        if(s.crippled&&!s.surrendered&&!s.deadInWater&&!s.sinkingTurns)issues.push('Выход из линии: ход сбавлен, отход / ремонт');
        if(s.retreating&&!s.surrendered&&!s.sinkingTurns)issues.push('Отходит для временного ремонта');
        if(s.fireTurns>0)issues.push(isStructure(s)?`Пожар на позиции: ещё ${s.fireTurns} ${plural(s.fireTurns,['ход','хода','ходов'])}`:`Пожар: ещё ${s.fireTurns} ${plural(s.fireTurns,['ход','хода','ходов'])}; залп и скорострельность ослаблены`);
        if(!isStructure(s)&&s.steeringLost>0)issues.push('Перебиты штуртросы');
        if(!isStructure(s)&&s.magazinePenalty>0)issues.push('Подача из погребов ослаблена');
        if(!isStructure(s)&&s.rangefinderTurns>0)issues.push(`Дальномер выведен ещё ${s.rangefinderTurns} ${plural(s.rangefinderTurns,['ход','хода','ходов'])}`);
        if(!isStructure(s)&&s.signalLostTurns>0)issues.push(`Связь/мостик повреждены ещё ${s.signalLostTurns} ${plural(s.signalLostTurns,['ход','хода','ходов'])}`);
        if(!isStructure(s)&&s.flooding)issues.push(`Вода в трюмах: ${s.flooding}`);
        if(!isStructure(s))for(const [zone,count] of Object.entries(s.zoneHits||{}))if(count>0)issues.push(`${zoneNames[zone]||zone}: ${count} попад.`);
        if(isStructure(s)&&s.hp<s.maxHp)issues.push(s.battery?'Укрепления и орудийные позиции повреждены':'Постройки повреждены');
        if(!issues.length)issues.push('Критических повреждений нет');
      }
      const routeLeft=orderData?Math.max(0,orderData.route.length-(orderData.next||0)):0;
      const dutyLabel=enemy?'':s.id===state.flagshipId?'Флагман':state.formation!=='loose'&&orderData?.duty==='escort'?'Охраняет флагмана':state.formation!=='loose'&&orderData?.duty!=='individual'?'Следует строем':'Индивидуальный курс';
      const fireShort=D.fireModes?.[orderData?.fireMode||'salvo']?.short||'ЗАЛП';
      const mode=enemy?(s.retreating?'Отход':s.objective?'Следует к берегу':s.battery?'Орудия береговой позиции':isStructure(s)?'Береговая цель':'Прикрывает конвой'):`${dutyLabel} · ${orderData.speed==='slow'?'Экономный ход':orderData.speed==='fast'?'Полный ход':'Крейсерский ход'} · ${orderData.range==='far'?'дальняя':orderData.range==='close'?'ближняя':'средняя'} · ${orderData.weapon==='torpedo'?'торпеды':'арт.'} · ${fireShort} · ${orderData.shell==='ap'?'ББ':'ФУГ'} · ${orderData.damageControl==='withdraw'?'автоотход':'по приказу'} · курс: ${routeLeft} точ.`;
      const weapons=exact?(s.battery?`Орудия позиции · ${s.rangeKm} км`:isStructure(s)?'Нет орудий — цель бомбардировки':s.torpedo?`Торпеды: ${s.torpedoes}/${s.torpedo.uses} · артиллерия: ${s.rangeKm} км`:`Артиллерия: ${s.rangeKm} км`):'Вооружение не опознано';
      const speed=exact?(isStructure(s)?'Стационарная позиция':`${s.speedKnots} уз. · ${s.speed.toFixed(1)} кл./ход`):'Скорость не установлена';
      const hullLabel=isStructure(s)?'Боеспособность позиции':'Корпус';
      const hull=exact?`<div class="status-hp"><span>${hullLabel}</span><b>${s.hp}/${s.maxHp}</b></div><div class="status-track"><i style="width:${Math.max(0,s.hp/s.maxHp*100)}%"></i></div>`:`<div class="status-hp"><span>${hullLabel}</span><b>не оценена</b></div>`;
      const armor=exact?(isStructure(s)?`Укрытия ${s.armor} ед.`:`${s.armor} ед.`):'не установлена';
      const armorLabel=isStructure(s)?'УКРЫТИЯ':'БРОНЯ';
      const advicePlan=enemy?null:recommendationPlanFor(s),adviceSpeaker=enemy?'':recommendationSpeaker(s),illustration=shipIllustration(s,exact,identified);
      const abandonBlock=!enemy&&s.abandonPending&&!s.abandonDecision?`<div class="recommendation abandon"><b>Судьба корабля · затопление</b><br>Через ${s.sinkingTurns} ${plural(s.sinkingTurns||0,['ход','хода','ходов'])}. Сдача дешевле по престижу, чем гибель с экипажем.${abandonButtonsHtml(s)}</div>`:'';
      const showPortrait=s.portrait&&(!enemy||identified);
      const portrait=showPortrait?`<div class="ship-portrait-wrap"><img class="ship-portrait" src="${s.portrait}" alt=""><span class="nation-flag ${enemy?'hinomaru':'andreev'}" title="${enemy?'Флаг Японии':'Андреевский флаг'}"></span></div>`:'';
      return `<article class="ship-status-card ${enemy?'enemy':''} ${s.id===state.selected?'selected':''} ${s.sinkingTurns?'sinking':''}" ${!enemy?`data-ship="${s.id}"`:''}><div class="status-card-top"><span class="status-ship-icon">${s.id===state.flagshipId&&!enemy?'⚑':enemy?'◆':'▲'}</span><div><strong>${visibleName}</strong><small>${s.id===state.flagshipId&&!enemy?'ФЛАГМАН · ':''}${exact?(s.className|| (s.battery?'Береговая батарея':'В составе отряда')):'Контакт противника'}</small></div><span class="status-hp-value">${exact&&s.alive?`${Math.round(s.hp/s.maxHp*100)}%`:enemy?'?':'ПОТЕРЯН'}</span></div>${portrait}${illustration}${hull}<div class="status-detail"><span>ПРИКАЗ / РЕЖИМ</span><b>${mode}</b></div><div class="status-detail"><span>СКОРОСТЬ</span><b>${speed}</b></div><div class="status-detail"><span>ОРУЖИЕ</span><b>${weapons}</b></div><div class="status-detail"><span>${armorLabel}</span><b>${armor}</b></div><div class="status-issues ${issues.some(x=>x==='Критических повреждений нет')?'clear':''}"><span>СОСТОЯНИЕ</span><ul>${issues.map(x=>`<li>${x}</li>`).join('')}</ul></div>${abandonBlock}${advicePlan?`<div class="recommendation"><b>Рекомендация · ${adviceSpeaker}</b><br>${advicePlan.text}${adviceButtonHtml(advicePlan)}</div>`:''}</article>`;
    }).join('');
    document.querySelectorAll('.ship-status-card[data-ship]').forEach(card=>card.addEventListener('click',()=>select(card.dataset.ship)));
    bindAdviceButtons($('shipStatusPanels'));
    bindAbandonButtons($('shipStatusPanels'));
  }
  function select(id) { const ship = state.ships.find(s => s.id === id); if (!ship?.alive || ship.surrendered || ship.side !== 'player' || state.done) return; state.selected = id; update(); draw(); }
  let staticLayer = null, staticCell = 0, mapBg = null, mapBgState = 'idle', mosaicKit = null;
  function ensureMapBackground(){
    if(!D.mapBackground)return null;
    if(typeof Image==='undefined'){ mapBgState='error'; return null; }
    if(mapBg)return mapBg;
    mapBg = new Image();
    mapBgState = 'loading';
    mapBg.onload = ()=>{
      mosaicKit = buildMosaicKit(mapBg);
      runtimeLandMask = mosaicKit.mask;
      chartLegs.clear();
      snapUnitsToTerrain();
      alive('player').filter(s=>s.vesselClass==='destroyer').forEach(chartDestroyerOrders);
      refreshPreview();
      mapBgState='ready';
      staticLayer=null;
      draw();
    };
    mapBg.onerror = ()=>{ mapBgState='error'; mosaicKit=null; runtimeLandMask=null; staticLayer=null; draw(); };
    mapBg.src = `${D.mapBackground}${D.mapBackground.includes('?')?'&':'?'}v=0.8.2`;
    return mapBg;
  }
  function logicalLand(lx,ly){
    if(lx<0||ly<0||lx>=D.mapSize||ly>=D.mapSize)return true;
    if(runtimeLandMask)return !!runtimeLandMask[ly][lx];
    return D.coast.some(c=>lx>=c.x&&lx<c.x+c.w&&ly>=c.y&&ly<c.y+c.h);
  }
  function cloneMask(mask){return mask.map(row=>row.slice());}
  function isLandPixel(r,g,b){
    // Глубокая вода и бирюзовая отмель — навигабельны.
    if(b>g+8 && b>r+12 && b>55)return false;
    if(b>95 && g>75 && b>=g-10 && (b-r)>18)return false;
    const luma=(r+g+b)/3;
    if(luma<28)return false;
    // Зелень, скала, песок, грунт — суша.
    return g>40 || r>40 || luma>55;
  }
  function sealScenarioLand(mask){
    const setLand=(x,y,v)=>{if(y>=0&&x>=0&&y<D.mapSize&&x<D.mapSize)mask[y][x]=v;};
    for(const c of D.coast){
      for(let y=c.y;y<c.y+c.h;y++)for(let x=c.x;x<c.x+c.w;x++)setLand(x,y,true);
    }
    const battery=D.startingFleet.find(s=>s.kind==='battery');
    if(battery){
      for(let dy=-2;dy<=3;dy++)for(let dx=-2;dx<=2;dx++){
        if(Math.abs(dx)+Math.abs(dy)<=3)setLand(battery.x+dx,battery.y+dy,true);
      }
    }
    for(const item of D.startingFleet){
      const spec=D.ships[item.kind];
      if(!(spec?.battery||spec?.warehouse||spec?.post||spec?.lighthouse))continue;
      setLand(item.x, item.y, true);
      const rad=spec.spanCells>=2||item.kind==='warehouseS'?2:1;
      for(let dy=-rad;dy<=rad;dy++)for(let dx=-rad;dx<=rad;dx++){
        if(Math.abs(dx)+Math.abs(dy)>rad+1)continue;
        const xx=item.x+dx, yy=item.y+dy;
        // Южный фарватер конвоя (16,18) оставляем водой.
        if(xx===16&&yy===18)continue;
        setLand(xx,yy,true);
      }
    }
  }
  function applyTerrainConstraints(mask, artMask){
    const setLand=(x,y,v)=>{if(y>=0&&x>=0&&y<D.mapSize&&x<D.mapSize)mask[y][x]=v;};
    sealScenarioLand(mask);
    // Сглаживание мелкого шума.
    const src=cloneMask(mask);
    for(let y=1;y<D.mapSize-1;y++)for(let x=1;x<D.mapSize-1;x++){
      let landN=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)landN+=src[y+dy][x+dx]?1:0;
      if(src[y][x]&&landN<=1)mask[y][x]=false;
      if(!src[y][x]&&landN>=6)mask[y][x]=true;
    }
    // Вода у старта/отхода — только там, где арт уже показал воду (сушу не прорезаем).
    const clearWater=(x,y,rad)=>{
      for(let dy=-rad;dy<=rad;dy++)for(let dx=-rad;dx<=rad;dx++){
        const xx=x+dx, yy=y+dy;
        if(yy<0||xx<0||yy>=D.mapSize||xx>=D.mapSize)continue;
        if(artMask?.[yy]?.[xx])continue;
        setLand(xx,yy,false);
      }
    };
    for(const item of D.startingFleet){
      const player=String(item.id||'').startsWith('p')||item.kind==='cruiser'||item.kind==='cruiser2'||item.kind==='destroyer';
      if(!player)continue;
      clearWater(item.x,item.y,1);
    }
    const ex=D.extraction;
    for(let y=ex.y;y<ex.y+ex.height;y++)clearWater(ex.x,y,0);
    // Берега сценария снова поверх — суша побеждает фарватер.
    sealScenarioLand(mask);
    return mask;
  }
  function buildMosaicKit(img){
    // Высокое разрешение → majority vote; порог 0.32 — береговые клетки чаще суша.
    const hi=Math.max(160, D.mapSize*8);
    const probe=document.createElement('canvas');
    probe.width=hi; probe.height=hi;
    const pctx=probe.getContext('2d');
    pctx.drawImage(img,0,0,hi,hi);
    const pdata=pctx.getImageData(0,0,hi,hi).data;
    const step=hi/D.mapSize;
    const artMask=Array.from({length:D.mapSize},(_,y)=>Array.from({length:D.mapSize},(_,x)=>{
      let land=0, n=0;
      const x0=Math.floor(x*step), y0=Math.floor(y*step);
      const x1=Math.floor((x+1)*step), y1=Math.floor((y+1)*step);
      for(let py=y0;py<y1;py++)for(let px=x0;px<x1;px++){
        const i=(py*hi+px)*4;
        if(isLandPixel(pdata[i],pdata[i+1],pdata[i+2]))land++;
        n++;
      }
      return n ? land/n>=0.32 : false;
    }));
    const mask=cloneMask(artMask);
    applyTerrainConstraints(mask, artMask);
    return {mask, artMask};
  }
  function snapUnitsToTerrain(){
    if(!runtimeLandMask||!state.ships.length)return;
    const gs=D.gridScale;
    const findSpot=(wantLand, fromX, fromY)=>{
      let best=null, bestD=Infinity;
      for(let ly=0;ly<D.mapSize;ly++)for(let lx=0;lx<D.mapSize;lx++){
        if(!!runtimeLandMask[ly][lx]!==wantLand)continue;
        const d=Math.hypot(lx-fromX,ly-fromY);
        if(d<bestD){bestD=d;best={x:lx,y:ly};}
      }
      return best;
    };
    for(const ship of state.ships){
      const lx=Math.floor(ship.x/gs), ly=Math.floor(ship.y/gs);
      const wantLand=isStructure(ship);
      if(logicalLand(lx,ly)===wantLand)continue;
      const spot=findSpot(wantLand, lx, ly);
      if(!spot)continue;
      ship.x=spot.x*gs; ship.y=spot.y*gs;
    }
  }
  function resize() {
    const size = Math.max(10, Math.floor(canvas.parentElement.clientWidth / boardSize));
    cell = size;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * boardSize * dpr);
    canvas.height = Math.round(size * boardSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    staticLayer = null;
    draw();
  }
  // Мозаика по зонам арта: каждая клетка берёт свой кусок рисунка; тип поверхности = runtime-маска.
  function buildStaticLayer() {
    const w = cell * boardSize, dpr = Math.min(2, window.devicePixelRatio || 1);
    const layer = document.createElement('canvas');
    layer.width = Math.round(w * dpr); layer.height = Math.round(w * dpr);
    const g = layer.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    ensureMapBackground();
    const gs = D.gridScale;
    const hasArt = mapBgState==='ready'&&mapBg?.complete&&mosaicKit;
    if(hasArt){
      // Карта подгоняется под рисунок: фон цельный, коллизии — из маски арта (+ якоря).
      g.drawImage(mapBg, 0, 0, w, w);
      g.fillStyle='rgba(6,16,22,.1)';
      g.fillRect(0,0,w,w);
    }else{
      const sea = g.createLinearGradient(0, 0, w * .75, w);
      sea.addColorStop(0, '#1d3f4a'); sea.addColorStop(.42, '#17333d'); sea.addColorStop(1, '#0e242d');
      g.fillStyle = sea; g.fillRect(0, 0, w, w);
      for (const c of D.coast) {
        const x = c.x * gs * cell, y = c.y * gs * cell, cw = c.w * gs * cell, ch = c.h * gs * cell;
        g.fillStyle = '#31423a'; g.fillRect(x, y, cw, ch);
        g.strokeStyle = 'rgba(210,230,210,.45)'; g.strokeRect(x + 1.5, y + 1.5, Math.max(0, cw - 3), Math.max(0, ch - 3));
      }
    }
    for (let i = 0; i <= boardSize; i++) {
      const strong = i % 5 === 0;
      g.strokeStyle = strong ? 'rgba(160,205,205,.13)' : 'rgba(150,190,190,.055)';
      g.beginPath(); g.moveTo(i * cell + .5, 0); g.lineTo(i * cell + .5, w); g.stroke();
      g.beginPath(); g.moveTo(0, i * cell + .5); g.lineTo(w, i * cell + .5); g.stroke();
    }
    const ex = D.extraction;
    g.fillStyle = 'rgba(83,216,189,.12)'; g.fillRect(0, ex.y * gs * cell, (ex.x+1)*gs * cell, ex.height * gs * cell);
    g.strokeStyle = 'rgba(83,216,189,.85)'; g.lineWidth = 2; g.setLineDash([6, 5]);
    g.strokeRect(1, ex.y * gs * cell, (ex.x+1)*gs * cell - 2, ex.height * gs * cell); g.setLineDash([]);
    g.setLineDash([5, 5]); g.strokeStyle = 'rgba(227,185,111,.85)'; g.lineWidth = 2; g.beginPath();
    D.convoyRoute.forEach((p, i) => { const x = (p.x * gs + .5) * cell, y = (p.y * gs + .5) * cell; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(227,185,111,.9)'; g.font = `bold ${Math.max(9, cell * .5)}px sans-serif`;
    g.fillText('КОНВОЙ →', 9 * gs * cell, 3.2 * gs * cell);
    g.fillStyle = 'rgba(224,180,120,.9)'; g.fillText('МЫС · БАТАРЕЯ 8″', 15.6 * gs * cell, 3.4 * gs * cell);
    g.fillStyle = 'rgba(240,140,90,.85)'; g.font = `${Math.max(8, cell * .36)}px 'DM Mono', monospace`;
    g.fillText(`опасная зона ~${D.combat.batteryRangeKm||7} км`, 15.6 * gs * cell, 4.05 * gs * cell);
    g.font = `bold ${Math.max(9, cell * .5)}px sans-serif`;
    g.fillStyle = 'rgba(201,164,90,.95)'; g.fillText('СКЛАДЫ', 15.4 * gs * cell, 5.6 * gs * cell);
    g.fillStyle = 'rgba(201,164,90,.95)'; g.fillText('ПРИЧАЛ', 13.6 * gs * cell, 10.15 * gs * cell);
    g.fillStyle = 'rgba(201,164,90,.95)'; g.fillText('ПОСТ', 15.55 * gs * cell, 12.55 * gs * cell);
    g.fillStyle = 'rgba(201,164,90,.95)'; g.fillText('МАЯК', 17.15 * gs * cell, 18.55 * gs * cell);
    g.fillStyle = 'rgba(83,216,189,.95)'; g.fillText('ОТХОД', ex.x * gs * cell + 4, ex.y * gs * cell - 6);
    const battery=D.startingFleet.find(s=>s.kind==='battery');
    if(battery){
      const bx=(battery.x*gs+.5)*cell, by=(battery.y*gs+.5)*cell;
      const br=cellsForKm(D.combat.batteryRangeKm||7)*cell;
      g.beginPath(); g.arc(bx, by, br, 0, Math.PI*2);
      g.fillStyle='rgba(240,120,80,.07)'; g.fill();
      g.setLineDash([7,5]); g.strokeStyle='rgba(240,120,80,.55)'; g.lineWidth=1.5; g.stroke(); g.setLineDash([]);
    }
    const barLen = 4 * cell, bx = w - barLen - 14, by = w - 12;
    g.strokeStyle = 'rgba(200,225,225,.55)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(bx, by - 4); g.lineTo(bx, by); g.lineTo(bx + barLen, by); g.lineTo(bx + barLen, by - 4); g.stroke();
    g.fillStyle = 'rgba(200,225,225,.7)'; g.font = `${Math.max(8, cell * .36)}px 'DM Mono', monospace`; g.fillText('2 км', bx + barLen / 2 - cell * .5, by - 6);
    staticLayer = layer; staticCell = cell;
  }
  function draw() {
    if (!canvas.width) return;
    const w = cell * boardSize;
    if (!staticLayer || staticCell !== cell) buildStaticLayer();
    ctx.clearRect(0, 0, w, w);
    ctx.drawImage(staticLayer, 0, 0, w, w);
    ctx.textBaseline = 'alphabetic';
    drawSelectionOverlay();
    drawEffects();
    drawShips();
    drawHoverRuler();
  }
  function drawSelectionOverlay() {
    // Пунктирные окружности показывают фактический радиус огня обнаруженного противника.
    for (const enemy of alive('enemy')) if (enemy.range > 0 && enemy.contactLevel >= 2) {
      ctx.beginPath(); ctx.arc((enemy.x + .5) * cell, (enemy.y + .5) * cell, enemy.range * cell, 0, Math.PI * 2);
      ctx.setLineDash([5, 5]); ctx.strokeStyle = enemy.battery ? 'rgba(238,174,91,.45)' : 'rgba(240,120,120,.32)';
      ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    }
    const selected = state.ships.find(s => s.id === state.selected && s.alive);
    if (!selected) return;
    const o = order(selected.id);
    const selectedPos=visualPosition(selected),cx = (selectedPos.x + .5) * cell, cy = (selectedPos.y + .5) * cell;
    // Явный маркер выбранного корабля поверх силуэта рисуется позже, здесь — только кольцо выбора.
    ctx.beginPath(); ctx.arc(cx, cy, cell * .72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(83,216,189,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    // Максимальная дальность, дистанция боя и выбранная дистанция приказа.
    ctx.beginPath(); ctx.arc(cx, cy, selected.range * cell, 0, Math.PI * 2);
    ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(83,216,189,.35)'; ctx.lineWidth = 1; ctx.stroke();
    const combatR=cellsForKm(shipCombatKm(selected))*cell;
    ctx.beginPath(); ctx.arc(cx, cy, combatR, 0, Math.PI * 2);
    ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(240,180,90,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, rangeLimit(selected, o.range) * cell, 0, Math.PI * 2);
    ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(83,216,189,.75)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    if(isFormationFollower(selected)){
      const leader=flagship();
      if(leader?.alive){const slot=formationPoint(selected,leader),sx=(slot.x+.5)*cell,sy=(slot.y+.5)*cell;ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(227,185,111,.8)';ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(sx,sy);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='rgba(227,185,111,.85)';ctx.beginPath();ctx.arc(sx,sy,Math.max(3,cell*.18),0,Math.PI*2);ctx.fill();}
      return;
    }
    // Проложенный курс.
    let prev = selected;
    ctx.setLineDash([3, 4]); ctx.strokeStyle = '#53d8bd'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo((prev.x + .5) * cell, (prev.y + .5) * cell);
    for (const p of o.route.slice(o.next || 0)) {
      if(selected.vesselClass==='destroyer'&&!o.withdrawToZone){
        const active=prev===selected&&activePassages.get(selected);
        const points=active&&active.mask===runtimeLandMask&&active.x===prev.x&&active.y===prev.y&&active.gx===p.x&&active.gy===p.y
          ?active.path?.slice(active.i):chartLeg(prev,p);
        if(!points)break;
        for(const v of points)ctx.lineTo((v.x+.5)*cell,(v.y+.5)*cell);
        prev=points.at(-1)||prev;
      }else{ctx.lineTo((p.x+.5)*cell,(p.y+.5)*cell);prev=p;}
    }
    ctx.stroke(); ctx.setLineDash([]);
    o.route.forEach((p, i) => {
      if (i < (o.next || 0)) return;
      const x = (p.x + .5) * cell, y = (p.y + .5) * cell;
      ctx.fillStyle = '#53d8bd'; ctx.beginPath(); ctx.arc(x, y, Math.max(6, cell * .24), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0d2025'; ctx.font = `bold ${Math.max(9, cell * .5)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), x, y); ctx.textBaseline = 'alphabetic';
      const eta=state.preview?.eta?.[i-(o.next||0)];
      if(eta){
        ctx.fillStyle='#e7c27a'; ctx.font=`${Math.max(8,cell*.28)}px 'DM Mono',monospace`; ctx.textAlign='left';
        ctx.fillText(`${eta.approx?'≈':''}${eta.turn} ход.`, x+cell*.28, y-cell*.2);
      }
    });
    drawCoursePreview(selected, o);
    // Маркер сосредоточения огня.
    const focusId=o.targetMode==='specific'?o.targetId:state.commandedTargetId;
    const focus=focusId&&state.ships.find(s=>s.id===focusId&&s.alive&&s.contactLevel>=2);
    if(focus){
      const fp=visualPosition(focus),fx=(fp.x+.5)*cell,fy=(fp.y+.5)*cell;
      const voters=alive('player').filter(s=>order(s.id).targetMode==='specific'&&order(s.id).targetId===focus.id).length;
      ctx.setLineDash([4,3]); ctx.strokeStyle='rgba(240,180,90,.95)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(fx,fy,cell*.78,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle='rgba(240,180,90,.7)'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(fx-cell*.55,fy); ctx.lineTo(fx+cell*.55,fy); ctx.moveTo(fx,fy-cell*.55); ctx.lineTo(fx,fy+cell*.55); ctx.stroke();
      ctx.fillStyle='rgba(16,24,32,.85)'; ctx.fillRect(fx-cell*.55,fy-cell*1.05,cell*1.1,cell*.34);
      ctx.fillStyle='#f0c45a'; ctx.font=`bold ${Math.max(8,cell*.28)}px 'DM Mono',monospace`; ctx.textAlign='center';
      ctx.fillText(voters>1?`ОГОНЬ ×${voters}`:'ЦЕЛЬ ОГНЯ',fx,fy-cell*.82);
    }
  }
  function drawCoursePreview(ship, o){
    const preview=state.previewOn===false?null:state.preview;
    if(!preview?.frames?.length)return;
    const pos=preview.frames.filter(f=>f.kind==='pos');
    if(pos.length){
      ctx.setLineDash([2,5]); ctx.strokeStyle='rgba(180,210,220,.85)'; ctx.lineWidth=1.5; ctx.beginPath();
      ctx.moveTo((ship.x+.5)*cell,(ship.y+.5)*cell);
      for(const f of preview.frames)if(f.kind==='step'||f.kind==='pos')ctx.lineTo((f.x+.5)*cell,(f.y+.5)*cell);
      ctx.stroke(); ctx.setLineDash([]);
      const end=pos[0];
      ctx.strokeStyle='rgba(210,230,235,.9)'; ctx.strokeRect((end.x+.15)*cell,(end.y+.15)*cell,cell*.7,cell*.7);
      ctx.fillStyle='#d5e6ea'; ctx.font=`${Math.max(8,cell*.26)}px 'DM Mono',monospace`; ctx.textAlign='left';
      ctx.fillText(`конец хода ${state.turn+1}`, (end.x+.5)*cell+6, (end.y+.2)*cell);
      pos.slice(1).forEach(f=>{
        ctx.fillStyle='rgba(180,210,220,.9)'; ctx.beginPath(); ctx.arc((f.x+.5)*cell,(f.y+.5)*cell,Math.max(4,cell*.16),0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#102027'; ctx.font=`bold ${Math.max(8,cell*.28)}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText(String(f.turn), (f.x+.5)*cell, (f.y+.5)*cell);
      });
      ctx.textBaseline='alphabetic';
    }
    for(const f of preview.frames){
      if(f.kind!=='evade'&&f.kind!=='blocked')continue;
      ctx.fillStyle=f.kind==='blocked'?'#e07070':'#e3b96f';
      ctx.beginPath(); ctx.arc((f.x+.5)*cell,(f.y+.15)*cell,Math.max(3,cell*.12),0,Math.PI*2); ctx.fill();
    }
    if(preview.exhaustedTurn&&o.route?.length){
      const last=o.route[o.route.length-1];
      const label=`курс исчерпан: ход ${preview.exhaustedTurn} → ${onRouteEndMode(o)==='circulate'?'циркуляция':onRouteEndMode(o)}`;
      ctx.fillStyle='rgba(16,24,32,.88)'; ctx.fillRect((last.x+.5)*cell-cell*1.6,(last.y+1.05)*cell,cell*3.3,cell*.4);
      ctx.fillStyle='#e7c27a'; ctx.font=`${Math.max(8,cell*.26)}px 'DM Mono',monospace`; ctx.textAlign='center';
      ctx.fillText(label,(last.x+.5)*cell,(last.y+1.32)*cell);
    }
  }
  function drawHoverRuler() {
    const hover = state.hover, selected = state.ships.find(s => s.id === state.selected && s.alive);
    if (!hover || !selected || state.resolving || state.done) return;
    // Превью следующей точки тянется от последней точки курса, а не от корпуса.
    const o = order(selected.id);
    const remaining = o?.route?.slice(o.next || 0) || [];
    const from = remaining.length ? remaining[remaining.length - 1] : selected;
    const x1 = (from.x + .5) * cell, y1 = (from.y + .5) * cell, x2 = (hover.x + .5) * cell, y2 = (hover.y + .5) * cell;
    const course=selected.vesselClass==='destroyer'&&!isFormationFollower(selected)&&!isLand(hover.x,hover.y)&&!at(hover.x,hover.y);
    const legs=course?chartLeg(from,hover):null;
    let length=0, previous=from;
    ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(231,239,241,.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    for(const p of (course?(legs||[]):[hover])){
      ctx.lineTo((p.x+.5)*cell,(p.y+.5)*cell);length+=distance(previous,p);previous=p;
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(231,239,241,.9)'; ctx.beginPath(); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fill();
    const km=length*D.cellMeters/1000;
    const label=course&&!legs?'Нет прохода по воде':`${km.toFixed(1)} км · ${(km*10/1.852).toFixed(0)} каб.`;
    ctx.font = `${Math.max(9, cell * .4)}px 'DM Mono', monospace`;
    const tw = ctx.measureText ? ctx.measureText(label).width : label.length * 6;
    const bx = Math.max(6, Math.min(x2 + 9, cell * boardSize - tw - 12)), by = Math.max(16, y2 - 10);
    ctx.fillStyle = 'rgba(16,24,32,.85)'; ctx.fillRect(bx - 5, by - 11, tw + 10, 15);
    ctx.fillStyle = '#cfe3e5'; ctx.textAlign = 'left'; ctx.fillText(label, bx, by);
  }
  function drawEffects() {
    const now = Date.now();
    for (const fx of state.effects) {
      if (fx.expires < now) continue;
      if (fx.type === 'shot') {
        const p = Math.min(1, (now - fx.started) / fx.duration);
        const x = (fx.x0 + (fx.x1 - fx.x0) * p + .5) * cell, y = (fx.y0 + (fx.y1 - fx.y0) * p + .5) * cell;
        const tailP=Math.max(0,p-.13),tx=(fx.x0+(fx.x1-fx.x0)*tailP+.5)*cell,ty=(fx.y0+(fx.y1-fx.y0)*tailP+.5)*cell;
        ctx.save();ctx.strokeStyle=fx.color||'#ffe28a';ctx.globalAlpha=.45;ctx.lineWidth=Math.max(1,cell*(fx.size||.08));ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);ctx.stroke();
        ctx.globalAlpha=1;ctx.fillStyle=fx.color||'#ffe28a';ctx.shadowColor=fx.color||'#ffb347';ctx.shadowBlur=12;
        ctx.beginPath();ctx.arc(x,y,Math.max(2,cell*(fx.size||.16)),0,Math.PI*2);ctx.fill();
        if(p<.1){ctx.fillStyle=`rgba(255,220,150,${.7*(1-p/.1)})`;ctx.beginPath();ctx.arc((fx.x0+.5)*cell,(fx.y0+.5)*cell,cell*(.45-p*2),0,Math.PI*2);ctx.fill();}ctx.restore();
      } else if (fx.type === 'hit') {
        const ship = state.ships.find(s => s.id === fx.shipId);
        if (!ship) continue;
        const p = 1 - (fx.expires - now) / D.animation.hitMs;
        const impact=Number.isFinite(fx.x)&&Number.isFinite(fx.y)?{x:fx.x,y:fx.y}:visualPosition(ship);
        const x = (impact.x + .5) * cell, y = (impact.y + .5) * cell;
        ctx.fillStyle = `rgba(255,120,70,${Math.max(0, .5 - p * .45)})`;
        ctx.beginPath(); ctx.arc(x, y, cell * (.4 + p * .7), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,196,130,.85)'; ctx.lineWidth = 1.5;
        const rays=fx.shrapnel?16:4;
        for (let i = 0; i < rays; i++) {
          const a = i / rays * Math.PI * 2 + p;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * cell * .3, y + Math.sin(a) * cell * .3);
          ctx.lineTo(x + Math.cos(a) * cell * (.55 + p * (fx.shrapnel?1.8:.5)), y + Math.sin(a) * cell * (.55 + p * (fx.shrapnel?1.8:.5))); ctx.stroke();
        }
        ctx.fillStyle = `rgba(58,58,58,${Math.max(0, .32 - p * .3)})`;
        ctx.beginPath(); ctx.arc(x, y - cell * p * .8, cell * (.35 + p * .5), 0, Math.PI * 2); ctx.fill();
      } else if (fx.type === 'splash') {
        const p = 1 - (fx.expires - now) / D.animation.splashMs;
        const x = (fx.x + .5) * cell, y = (fx.y + .5) * cell;
        ctx.strokeStyle = `rgba(200,238,240,${Math.max(0, .85 - p * .8)})`; ctx.lineWidth = Math.max(1, 2 - p);
        ctx.beginPath(); ctx.arc(x, y, cell * (.16 + p * .78), 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(240,252,252,${Math.max(0, .9 - p)})`; ctx.lineWidth = Math.max(1, 2.4 - p * 2);
        ctx.beginPath(); ctx.moveTo(x, y + cell * .12); ctx.lineTo(x, y - cell * (.25 + p * .95)); ctx.stroke();
        ctx.strokeStyle = 'rgba(90,120,125,.5)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (fx.dx || 0) * cell * p, y + (fx.dy || 0) * cell * p); ctx.stroke();
      }
    }
    for (const mark of state.marks) {
      const x = (mark.x + .5) * cell, y = (mark.y + .5) * cell;
      ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(227,185,111,.75)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, cell * .6, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(227,185,111,.9)'; ctx.font = `bold ${Math.max(8, cell * .36)}px 'DM Mono', monospace`;
      ctx.textAlign = 'center'; ctx.fillText('УШЁЛ', x, y - cell * .75);
    }
  }
  // Один цикл отрисовки обслуживает все параллельные снаряды и всплески.
  function animateEffects(){
    if(state.effectFrameScheduled)return;
    state.effectFrameScheduled=true;
    const frame=()=>{draw();if(state.effects.some(fx=>fx.expires>Date.now()))requestAnimationFrame(frame);else state.effectFrameScheduled=false;};
    requestAnimationFrame(frame);
  }
  const topdownSprites={};
  function topdownPath(s){
    const T=D.topdown||{};
    if(s.battery)return T.battery;
    if(s.lighthouse)return T.lighthouse;
    if(s.post)return T.post;
    if(s.kind==='warehouseS')return T.warehouseS;
    if(s.warehouse)return T.warehouseN;
    if(s.objective)return T.transport;
    if(s.vesselClass==='destroyer')return s.side==='enemy'?T.destroyerJp:T.destroyerRu;
    return s.side==='enemy'?T.cruiserJp:T.cruiserRu;
  }
  function spriteBgPixel(d, i){
    const r=d[i], g=d[i+1], b=d[i+2], a=d[i+3];
    if(a<8)return true;
    if(g>90 && g>r+30 && g>b+30)return true;
    if(r>220 && g>220 && b>220)return true;
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    const luma=0.3*r+0.59*g+0.11*b;
    return mx-mn<30 && luma>185;
  }
  function keySpriteBackground(img){
    const srcW=img.naturalWidth||img.width, srcH=img.naturalHeight||img.height;
    if(!srcW||!srcH)return img;
    const c=document.createElement('canvas');
    c.width=srcW; c.height=srcH;
    const g=c.getContext('2d');
    g.drawImage(img,0,0);
    const id=g.getImageData(0,0,srcW,srcH);
    const d=id.data;
    const seen=new Uint8Array(srcW*srcH);
    const stack=[];
    const push=(x,y)=>{
      if(x<0||y<0||x>=srcW||y>=srcH)return;
      const p=y*srcW+x;
      if(seen[p])return;
      if(!spriteBgPixel(d, p*4))return;
      seen[p]=1; stack.push(p);
    };
    for(let x=0;x<srcW;x++){push(x,0);push(x,srcH-1);}
    for(let y=0;y<srcH;y++){push(0,y);push(srcW-1,y);}
    while(stack.length){
      const p=stack.pop();
      d[p*4+3]=0;
      const x=p%srcW, y=(p/srcW)|0;
      push(x-1,y);push(x+1,y);push(x,y-1);push(x,y+1);
      push(x-1,y-1);push(x+1,y-1);push(x-1,y+1);push(x+1,y+1);
    }
    for(let grow=0;grow<2;grow++){
      const extra=[];
      for(let y=1;y<srcH-1;y++)for(let x=1;x<srcW-1;x++){
        const p=y*srcW+x, i=p*4;
        if(d[i+3]<8)continue;
        if(!spriteBgPixel(d,i))continue;
        let near=false;
        for(let dy=-1;dy<=1&&!near;dy++)for(let dx=-1;dx<=1;dx++){
          if(d[((y+dy)*srcW+(x+dx))*4+3]<8)near=true;
        }
        if(near)extra.push(i);
      }
      for(const i of extra)d[i+3]=0;
    }
    g.putImageData(id,0,0);
    let minX=srcW, minY=srcH, maxX=0, maxY=0;
    for(let y=0;y<srcH;y++)for(let x=0;x<srcW;x++){
      if(d[(y*srcW+x)*4+3]<12)continue;
      if(x<minX)minX=x; if(y<minY)minY=y; if(x>maxX)maxX=x; if(y>maxY)maxY=y;
    }
    if(maxX<=minX||maxY<=minY)return c;
    const pad=6;
    minX=Math.max(0,minX-pad); minY=Math.max(0,minY-pad);
    maxX=Math.min(srcW-1,maxX+pad); maxY=Math.min(srcH-1,maxY+pad);
    const cw=maxX-minX+1, ch=maxY-minY+1;
    const cropped=document.createElement('canvas');
    cropped.width=cw; cropped.height=ch;
    cropped.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
    return cropped;
  }
  function getTopdownSprite(path){
    if(!path||typeof Image==='undefined')return null;
    let slot=topdownSprites[path];
    if(!slot){
      slot=topdownSprites[path]={img:new Image(),ready:false,failed:false,canvas:null};
      slot.img.onload=()=>{
        const land=/warehouse|post|lighthouse|battery/.test(path);
        slot.canvas=land?keySpriteBackground(slot.img):null;
        slot.ready=true;draw();
      };
      slot.img.onerror=()=>{slot.failed=true;};
      slot.img.src=`${path}${path.includes('?')?'&':'?'}v=0.9.11`;
    }
    return slot.ready&&!slot.failed?(slot.canvas||slot.img):null;
  }
  function tokenSpan(s){
    if(s.kind==='warehouseS'||s.spanCells>=2)return 2.15;
    if(s.warehouse)return 1.9;
    if(s.post)return 2.05;
    if(s.lighthouse)return 1.85;
    if(s.battery)return 1.12;
    if(s.vesselClass==='destroyer')return 1.26;
    if(s.objective)return 1.32;
    return 1.44;
  }
  function shipSilhouette(s) {
    // Нос смотрит по оси +x, поэтому силуэт поворачивается по курсу.
    const kind = isStructure(s) ? 'battery' : s.objective ? 'transport' : s.vesselClass === 'destroyer' ? 'destroyer' : 'cruiser';
    const half = kind === 'destroyer' ? .16 : kind === 'transport' ? .26 : .22;
    const bow = kind === 'destroyer' ? .5 : .54;
    if (kind === 'battery') {
      ctx.lineWidth = Math.max(1.5, cell * .06);
      ctx.strokeStyle = 'rgba(8,16,20,.9)';
      ctx.fillRect(-cell * .32, -cell * .26, cell * .64, cell * .52);
      ctx.strokeRect(-cell * .32, -cell * .26, cell * .64, cell * .52);
      ctx.fillStyle = 'rgba(10,22,26,.65)';
      ctx.fillRect(-cell * .04, -cell * .12, cell * .32, cell * .08);
      ctx.fillRect(-cell * .04, cell * .05, cell * .32, cell * .08);
      ctx.strokeStyle = 'rgba(230,240,242,.55)';
      ctx.strokeRect(-cell * .04, -cell * .12, cell * .32, cell * .08);
      return;
    }
    const k = 1.28;
    ctx.lineWidth = Math.max(1.6, cell * .07);
    ctx.strokeStyle = 'rgba(8,16,20,.92)';
    ctx.beginPath();
    ctx.moveTo(bow * cell * k, 0);
    ctx.quadraticCurveTo(bow * cell * k * .45, -half * cell * k, -cell * .18 * k, -half * cell * k * .9);
    ctx.lineTo(-cell * .5 * k, -half * cell * k * .62);
    ctx.lineTo(-cell * .5 * k, half * cell * k * .62);
    ctx.lineTo(-cell * .18 * k, half * cell * k * .9);
    ctx.quadraticCurveTo(bow * cell * k * .45, half * cell * k, bow * cell * k, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Внешний светлый контур + палубная ось и надстройки.
    ctx.strokeStyle = 'rgba(236,246,248,.72)';
    ctx.lineWidth = Math.max(1, cell * .045);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.42)';
    ctx.lineWidth = Math.max(1, cell * .05);
    ctx.beginPath(); ctx.moveTo(-cell * .34 * k, 0); ctx.lineTo(cell * .32 * k, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(18,30,36,.62)';
    ctx.fillRect(-cell * .12 * k, -half * cell * k * .42, cell * .28 * k, half * cell * k * .84);
    ctx.strokeStyle = 'rgba(230,240,242,.4)';
    ctx.strokeRect(-cell * .12 * k, -half * cell * k * .42, cell * .28 * k, half * cell * k * .84);
    if (kind === 'transport') {
      ctx.fillStyle = 'rgba(20,32,38,.55)';
      ctx.fillRect(-cell * .2 * k, -half * cell * k * .58, cell * .3 * k, half * cell * k * 1.16);
    } else if (kind === 'cruiser') {
      ctx.beginPath(); ctx.arc(-cell * .02 * k, 0, cell * .07, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cell * .18 * k, 0, cell * .06, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.arc(bow * cell * k * .82, 0, Math.max(1.4, cell * .05), 0, Math.PI * 2); ctx.fill();
  }
  function drawShipToken(s, flash){
    const spr=getTopdownSprite(topdownPath(s));
    if(!spr){ shipSilhouette(s); return false; }
    const span=cell*tokenSpan(s);
    const iw=spr.naturalWidth||spr.width, ih=spr.naturalHeight||spr.height;
    const scale=span/Math.max(iw,ih);
    const dw=iw*scale, dh=ih*scale;
    if(s.id===state.selected){
      ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=1.5;
      ctx.beginPath();
      if(isStructure(s))ctx.strokeRect(-dw*.48,-dh*.48,dw*.96,dh*.96);
      else ctx.ellipse(0,0,dw*.52,dh*.52,0,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.drawImage(spr,-dw/2,-dh/2,dw,dh);
    if(!isStructure(s)){
      ctx.strokeStyle='rgba(10,18,22,.75)';
      ctx.lineWidth=Math.max(1.2,cell*.05);
      ctx.beginPath();
      if(typeof ctx.ellipse==='function')ctx.ellipse(0,0,dw*.48,dh*.36,0,0,Math.PI*2);
      else ctx.arc(0,0,Math.max(dw,dh)*.42,0,Math.PI*2);
      ctx.stroke();
      ctx.strokeStyle='rgba(236,246,248,.35)';
      ctx.lineWidth=Math.max(1,cell*.035);
      ctx.stroke();
    }
    if(flash){
      ctx.globalCompositeOperation='source-atop';
      ctx.fillStyle='rgba(255,180,140,.45)';
      ctx.fillRect(-dw/2,-dh/2,dw,dh);
      ctx.globalCompositeOperation='source-over';
    }
    return true;
  }
  function drawContactSmoke(now, dense, sooty){
    const puffs=dense?(sooty?10:7):3;
    const rgb=sooty?'52,46,40':'120,138,142';
    const rise=dense?(sooty?0.78:0.55):0.32;
    for(let i=0;i<puffs;i++){
      const t=((now/1100+i/puffs)%1);
      const drift=Math.sin(now/700+i)*cell*(dense?.16:.06);
      const alpha=dense?(sooty?0.52:0.42)*(1-t*0.85):(0.16*(1-t));
      const r=cell*(dense?(0.24+t*(sooty?0.52:0.38)):(0.09+t*0.14));
      ctx.fillStyle=`rgba(${rgb},${alpha})`;
      ctx.beginPath();
      ctx.arc(-cell*(.05+t*(dense?0.55:0.45))+drift, -cell*(.12+t*rise), r, 0, Math.PI*2);
      ctx.fill();
    }
    if(dense){
      ctx.fillStyle=sooty?'rgba(40,36,32,.42)':'rgba(95,112,118,.35)';
      ctx.beginPath();
      if(typeof ctx.ellipse==='function')ctx.ellipse(cell*.05,-cell*(sooty?.18:.08),cell*(sooty?.55:.42),cell*(sooty?.38:.28),0,0,Math.PI*2);
      else ctx.arc(cell*.05,-cell*(sooty?.18:.08),cell*(sooty?.44:.34),0,Math.PI*2);
      ctx.fill();
    }
  }
  function drawShips() {
    const now = performance.now(), wallNow = Date.now();
    for (const s of state.ships) {
      if (!s.alive || (s.side === 'enemy' && s.contactLevel <= 0)) continue;
      // Батарея на берегу — не дымовой контакт.
      const smoke = s.side === 'enemy' && s.contactLevel === 1 && !isStructure(s);
      if (!s.wake) s.wake = [];
      const pos=visualPosition(s,now);
      if (!isStructure(s)) {
        if (!s.wakeLast || Math.hypot(s.wakeLast.x-pos.x,s.wakeLast.y-pos.y)>.16) {
          s.wake.push({ x: pos.x + .5, y: pos.y + .5 }); s.wakeLast = { x: pos.x, y: pos.y };
          if (s.wake.length > 7) s.wake.shift();
        }
        for (let i = 1; i < s.wake.length; i++) {
          const from = s.wake[i - 1], to = s.wake[i], t = i / s.wake.length;
          ctx.strokeStyle = `rgba(200,238,238,${(.02 + t * .1) * (smoke ? .3 : 1)})`;
          ctx.lineWidth = cell * (.07 + t * .16);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(from.x * cell, from.y * cell); ctx.lineTo(to.x * cell, to.y * cell); ctx.stroke();
        }
        if (s.wake.length) {
          const tail = s.wake[s.wake.length - 1];
          ctx.fillStyle = `rgba(222,246,246,${smoke ? .1 : .2})`;
          ctx.beginPath(); ctx.arc(tail.x * cell, tail.y * cell, cell * .15, 0, Math.PI * 2); ctx.fill();
        }
      }
      const x = (pos.x + .5) * cell, y = (pos.y + .5) * cell, health = s.hp / s.maxHp;
      ctx.save();
      ctx.translate(x, y);
      if (!isStructure(s)) ctx.rotate(headingAngle(s) + (health < .5 ? (1 - health) * .12 : 0) + (s.steeringLost > 0 ? Math.sin(now / 220) * .1 : 0));
      const flash=s.flashUntil > wallNow;
      ctx.fillStyle = flash ? '#ffd2c2' : s.color;
      ctx.strokeStyle = s.id === state.selected ? '#ffffff' : 'rgba(255,255,255,.55)';
      ctx.lineWidth = s.id === state.selected ? 2 : 1;
      ctx.shadowColor = flash ? '#ff6a4a' : s.color;
      ctx.shadowBlur = s.id === state.selected ? 10 : (smoke ? 14 : 4);
      let usedSprite=false;
      if (smoke) {
        // Только плотные дымы — корпуса ещё не видно.
        drawContactSmoke(now, true, s.fireTurns>0);
      } else {
        usedSprite=drawShipToken(s, flash);
        if (!isStructure(s) && s.fireTurns<=0) drawContactSmoke(now, false);
      }
      ctx.shadowBlur = 0;
      if (!smoke && s.fireTurns > 0) {
        drawContactSmoke(now, true, true);
        const flicker = .55 + Math.sin(now / 90 + s.x) * .28;
        ctx.fillStyle = `rgba(255,150,60,${flicker})`;
        ctx.beginPath(); ctx.arc(-cell * .22, Math.sin(now / 130) * cell * .06, cell * .13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,228,150,${flicker * .9})`;
        ctx.beginPath(); ctx.arc(-cell * .22, 0, cell * .055, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      if(!smoke&&s.side==='player'&&s.id===state.flagshipId){
        ctx.strokeStyle='#e3b96f';ctx.fillStyle='#f2d185';ctx.lineWidth=Math.max(1,cell*.045);
        ctx.beginPath();ctx.moveTo(x-cell*.24,y-cell*.18);ctx.lineTo(x-cell*.24,y-cell*.58);ctx.stroke();
        ctx.beginPath();ctx.moveTo(x-cell*.22,y-cell*.56);ctx.lineTo(x+cell*.18,y-cell*.46);ctx.lineTo(x-cell*.22,y-cell*.34);ctx.closePath();ctx.fill();
      }
      if(!smoke&&(s.side==='player'||s.contactLevel>=2))drawNationFlag(x+cell*.34,y-cell*.18,s.side==='enemy');
      if(s.surrendered){
        ctx.fillStyle='#f4f7f5';ctx.strokeStyle='rgba(20,30,36,.7)';ctx.lineWidth=1;
        ctx.fillRect(x-cell*.12,y-cell*.72,cell*.28,cell*.18);ctx.strokeRect(x-cell*.12,y-cell*.72,cell*.28,cell*.18);
        ctx.fillStyle='#c43c3c';ctx.font=`bold ${Math.max(7,cell*.32)}px sans-serif`;ctx.textAlign='center';
        ctx.fillText('СД',x+cell*.02,y-cell*.58);
      }
      if(s.sinkingTurns>0){
        ctx.fillStyle='rgba(80,160,200,.9)'; ctx.font=`bold ${Math.max(7,cell*.26)}px 'DM Mono', monospace`;
        ctx.textAlign='center';
        ctx.fillText(`ТОНЕТ ${s.sinkingTurns}`, x, y - cell * .72);
      }
      ctx.textAlign = 'center';
      if (smoke) {
        ctx.fillStyle = 'rgba(205,220,224,.95)'; ctx.font = `bold ${Math.max(8, cell * .36)}px 'DM Mono', monospace`;
        ctx.fillText('ДЫМЫ', x, y + cell * .38);
      } else if (!usedSprite) {
        ctx.fillStyle = s.surrendered?'#6a7a80':'#102027'; ctx.font = `bold ${Math.max(7, cell * .4)}px sans-serif`; ctx.textBaseline = 'middle';
        ctx.fillText(s.short, x, y); ctx.textBaseline = 'alphabetic';
      } else {
        // Подпись у фигурки — сбоку снизу, чтобы не перекрывать модель.
        ctx.fillStyle = 'rgba(230,240,242,.92)'; ctx.font = `bold ${Math.max(7, cell * .28)}px 'DM Mono', monospace`;
        ctx.textBaseline = 'top';
        ctx.fillText(s.short, x, y + cell * .34); ctx.textBaseline = 'alphabetic';
      }
      // Полоса корпуса: у неопознанного противника состояние не показывается.
      if (s.side === 'player' || s.contactLevel >= 3) {
        const barW = cell - 2, barY = pos.y * cell + cell - 3;
        ctx.fillStyle = 'rgba(23,35,44,.85)'; ctx.fillRect(pos.x * cell + 1, barY, barW, 2.5);
        ctx.fillStyle = s.side === 'enemy' ? '#f07878' : (health > .45 ? '#53d8bd' : '#f07878');
        ctx.fillRect(pos.x * cell + 1, barY, Math.max(0, barW * health), 2.5);
      }
    }
  }
  function shipCombatKm(ship){
    if(ship?.vesselClass==='destroyer')return D.combat.ddEffectiveGunKm||4.5;
    if(ship?.battery)return D.combat.batteryCombatKm||7;
    return D.combat.effectiveCombatKm||5.5;
  }
  function rangeLimit(ship, setting){
    const combat=shipCombatKm(ship);
    const close=D.combat.closeKm||3;
    const extreme=D.combat.extremeKm||9;
    const want=setting==='far'?Math.max(combat+2,Math.min(ship.rangeKm||extreme,extreme)):setting==='close'?close:combat;
    return Math.min(ship.range, cellsForKm(want));
  }
  function gunneryBandFor(km, shooter){
    const close=D.combat.closeKm||3;
    const combat=shipCombatKm(shooter);
    const extreme=D.combat.extremeKm||9;
    if(km<=close)return 'close';
    if(km<=combat)return 'combat';
    if(km<=extreme)return 'long';
    return 'extreme';
  }
  function rangingFacesUnlocked(score){
    const gates=D.combat.rangingUnlockFaceAt||[2.5,5,8];
    let n=0;
    for(const g of gates)if(score>=g)n++;
    return n;
  }
  function advanceRanging(ship, target, km){
    ship.rangingScore=ship.rangingScore||{};
    const combat=shipCombatKm(ship);
    const base=km<=combat?(D.combat.rangingGainInCombat??0.85):(D.combat.rangingGainLong??0.4);
    const ref=D.combat.rangingRefSpeedKnots||12;
    const spd=Math.max(4, target.speedKnots||8);
    // Обратно скорости: транспорт ~8 уз. набирает пристрелку быстро, эсминец 32 уз. — медленно.
    const speedFactor=Math.min(1.35, ref/spd);
    const moved=target.movedCellsThisTurn||0;
    const moveFactor=moved>=10?0.3:moved>=6?0.45:moved>=3?0.7:1;
    const gain=base*speedFactor*moveFactor;
    ship.rangingScore[target.id]=(ship.rangingScore[target.id]||0)+gain;
    return ship.rangingScore[target.id];
  }
  function firingDelay(ship){
    if(state.skip)return 0;
    const profile=ship.battery?D.gunnery.battery:ship.vesselClass==='destroyer'?D.gunnery.destroyer:D.gunnery.cruiser;
    if(ship.fireQueueMs===undefined)ship.fireQueueMs=Math.random()*profile.firstShotMs;
    const delay=ship.fireQueueMs;
    // Укладываем очередь выстрелов в окно движения, чтобы к стопу залп уже отгремел.
    const windowMs=pace(D.animation.turnMs)/D.salvosPerTurn;
    ship.fireQueueMs=Math.min(windowMs*0.55, ship.fireQueueMs+profile.intervalMinMs+Math.random()*(profile.intervalMaxMs-profile.intervalMinMs));
    return Math.min(delay, windowMs*0.45);
  }
  function drawNationFlag(x,y,enemy){
    const w=Math.max(8,cell*.42), h=Math.max(5,cell*.28);
    const fx=x-w/2, fy=y-cell*.72;
    ctx.fillStyle='#f4f7f5'; ctx.fillRect(fx,fy,w,h);
    ctx.strokeStyle='rgba(20,30,36,.55)'; ctx.lineWidth=1; ctx.strokeRect(fx+.5,fy+.5,w-1,h-1);
    if(enemy){
      ctx.fillStyle='#d63a3a';
      ctx.beginPath(); ctx.arc(fx+w/2, fy+h/2, Math.min(w,h)*.28, 0, Math.PI*2); ctx.fill();
    }else{
      ctx.strokeStyle='#1c4f9c'; ctx.lineWidth=Math.max(1.2,cell*.06);
      ctx.beginPath(); ctx.moveTo(fx+1,fy+1); ctx.lineTo(fx+w-1,fy+h-1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx+w-1,fy+1); ctx.lineTo(fx+1,fy+h-1); ctx.stroke();
    }
  }
  async function shoot(ship, target, weapon, ammo='he', startDelay=0) {
    if(startDelay>0)await pause(pace(startDelay));
    if(!ship.alive||!target.alive)return;
    if(ship.objective||((ship.damage||0)<=0&&!ship.torpedo&&!ship.battery))return;
    const torpedo=weapon==='torpedo'&&ship.torpedoes>0;
    if(weapon==='torpedo'&&!torpedo)return;
    // Полный стоп / сдача — молчит; повреждённый ещё может вести ослабленный огонь.
    if(weapon==='guns'&&(ship.grounded||ship.deadInWater||ship.surrendered||(ship.range||0)<=0))return;
    if(ship.disabledTurns>0&&!ship.crippled)return;
    if(target.surrendered||target.captured)return;
    if(ship.battery&&ship.suppressedThisTurn)return;
    const bucket=ship.side==='player'?'enemy':'own';
    if(torpedo&&!inTorpedoArc(ship,target)){report(`С «${hullName(ship)}»: торпедные аппараты не наводятся — цель вне носового сектора по курсу.`,'guns',ship.side==='player'?reporterNames.flag:reporterNames.lookout,bucket,'Нужен носовой сектор в пределах одного румба от курса.');return;}
    const sourcePos=visualPosition(ship),targetPos=visualPosition(target),d=Math.hypot(sourcePos.x-targetPos.x,sourcePos.y-targetPos.y);
    const windowMs=pace(D.animation.turnMs)/D.salvosPerTurn;
    const shotDuration=state.skip?0:Math.max(160,Math.min(windowMs*0.5,Math.min(900,d*45)));const projectileColor=torpedo?'#7ee4c5':ammo==='ap'?'#d5e8ff':'#ffd27a';
    const projectileSize=torpedo ? 0.11 : ship.battery ? 0.24 : ship.vesselClass==='destroyer' ? 0.105 : 0.19;
    const projectile={type:'shot',x0:sourcePos.x,y0:sourcePos.y,x1:targetPos.x,y1:targetPos.y,started:Date.now(),duration:shotDuration,expires:Date.now()+shotDuration,color:projectileColor,size:projectileSize};
    state.effects.push(projectile);animateEffects();
    await pause(pace(shotDuration));state.effects=state.effects.filter(fx=>fx!==projectile);
    // Пока снаряд летел, цель могла быть потоплена другим залпом: повторно её не считаем.
    if(!target.alive)return;
    const roll=1+Math.floor(Math.random()*6);
    const km=d*D.cellMeters/1000;
    const band=gunneryBandFor(km,ship);
    const combatKm=shipCombatKm(ship);
    const rouletteKm=D.combat.cruiserRouletteKm??3.5;
    const atRoulette=!torpedo&&ship.vesselClass==='cruiser'&&target.vesselClass==='destroyer'&&km<=rouletteKm;
    const ownOrder=ship.side==='player'?order(ship.id):null;
    const fireModeKey=torpedo?'salvo':(ownOrder?.fireMode||(ship.vesselClass==='destroyer'?'rapid':'salvo'));
    const fireMode=D.fireModes?.[fireModeKey]||D.fireModes?.salvo||{};
    ship.shotsAt=ship.shotsAt||{};
    const priorShots=torpedo?99:(ship.shotsAt[target.id]||0);
    const rangeScore=torpedo?99:advanceRanging(ship,target,km);
    const unlocked=torpedo?3:rangingFacesUnlocked(rangeScore);
    // Торпеда / артиллерия по полосам дистанции боя.
    let hitNumbers, needDouble=false;
    if(torpedo){
      hitNumbers=ship.survivedRoulette?[2,3,4,5,6]:[2,3,4,5];
    }else if(band==='extreme'){
      // Дальше ~9 км: две шестёрки.
      hitNumbers=[6]; needDouble=true;
    }else if(band==='long'){
      // Вне дистанции боя: сначала только 6; пристрелка медленно открывает 5, затем 4.
      hitNumbers=unlocked>=2?[4,5,6]:unlocked>=1?[5,6]:[6];
    }else if(band==='combat'){
      hitNumbers=unlocked>=2?[3,4,5,6]:unlocked>=1?[4,5,6]:[5,6];
    }else{
      // close / в упор: широкий набор граней; по транспорту почти наверняка.
      hitNumbers=unlocked>=1?[2,3,4,5,6]:[2,3,4,5,6];
    }
    const pointBlankCells=D.combat.transportPointBlankCells??2;
    const pointBlank=!torpedo&&(km<=1.5||chebyshev(ship,target)<=pointBlankCells);
    if(pointBlank&&target.objective){
      target.contactLevel=Math.max(target.contactLevel||0,3);
      hitNumbers=[2,3,4,5,6]; needDouble=false;
    }
    const movement=target.movedCellsThisTurn||0;
    // Быстрый манёвр режет грани сильнее на дальней дистанции.
    let penalty=(movement>=10?2:movement>=4?1:0)+(target.maneuvering&&movement>=4?1:0);
    if(!torpedo&&band!=='close'&&(target.speedKnots||0)>=28&&movement>=3)penalty+=1;
    if(!torpedo&&band==='long'&&(target.speedKnots||0)>=24)penalty=Math.max(penalty,1);
    // 10-дм батарея: уверенный огонь лишь от середины зоны; снаружи первые залпы и быстрые цели — редко.
    if(!torpedo&&ship.battery){
      const spd=target.speedKnots||0;
      const slow=spd<=10||movement<=1;
      const fast=spd>=18||movement>=4;
      const outerNeed=D.combat.batteryOuterNeedDoubleKm??8.5;
      if(km>combatKm){
        if(unlocked<1){hitNumbers=[6]; if(km>=outerNeed)needDouble=true;}
        else if(unlocked<2)hitNumbers=[5,6];
        else hitNumbers=[4,5,6];
        if(fast)penalty+=2;
        else if(!slow)penalty+=1;
      }else if(km>(D.combat.closeKm||3)){
        if(unlocked<1)hitNumbers=slow?[4,5,6]:[5,6];
        if(fast)penalty+=1;
      }
      if(slow&&unlocked>=1)penalty=Math.max(0,penalty-1);
    }
    const firePenalty=(ship.fireTurns>0?1:0)+(ship.fireTurns>=2?1:0)+(ship.magazinePenalty>0?1:0)+(ship.rangefinderTurns>0?1:0)+(ship.crippled&&!ship.deadInWater?1:0);
    const arc=arcPenalty(ship,target);
    let silhouette=0;
    if(!torpedo&&ship.vesselClass==='cruiser'&&target.vesselClass==='destroyer'&&!atRoulette){
      silhouette=band==='long'||band==='extreme'?(D.combat.cruiserVsDdSilhouetteFar??2):band==='combat'?(D.combat.cruiserVsDdSilhouetteMid??1):0;
    }
    const rangingActive=!torpedo&&unlocked<1&&band!=='close';
    const modePenalty=torpedo?0:(fireMode.hitPenaltyFaces||0);
    const totalPenalty=Math.min(penalty+firePenalty+arc+silhouette+modePenalty,Math.max(0,hitNumbers.length-1));
    const validNumbers=hitNumbers.slice(Math.min(totalPenalty,hitNumbers.length));
    let hits=validNumbers.includes(roll);
    let roll2=null;
    if(hits&&needDouble){
      roll2=1+Math.floor(Math.random()*6);
      hits=roll2===6;
    }
    if(!torpedo)ship.shotsAt[target.id]=priorShots+1;
    const modeNote=!torpedo?`, ${fireMode.short||fireModeKey}`:'';
    const bandNote=band==='combat'?'дист. боя':band==='long'?'вне дист. боя':band==='extreme'?'предельная':band;
    const odds=`шанс ${needDouble?'1/36 (две 6)':`${validNumbers.length}/6`} · ${bandNote}${penalty?`, манёвр/ход −${penalty}`:''}${firePenalty?', пожар −1':''}${arc?', нос/корма −1':''}${silhouette?`, силуэт −${silhouette}`:''}${unlocked?`, пристрелка +${unlocked}`:''}${modePenalty?', залп −1':''}${atRoulette?', рулетка':''}${modeNote}`;
    let outcome=hits?'накрытие':torpedo?'торпеда прошла мимо':band==='close'?(roll===1?'недолёт':'перелёт'):(roll<=3?'недолёт':'перелёт');
    const speaker=ship.side==='player'?gunnerySpeaker(ship):`Комендоры «${hullName(target)}», ${artilleryNames[target.id]||'артиллерийский офицер'}`;
    if(torpedo){ship.torpedoes--;renderShipPanels();}
    const techBase=`«${hullName(ship)}» → ${target.name || 'цель'} · ${km.toFixed(1)} км · d6=${roll}${roll2!=null?`/${roll2}`:''} · ${odds}`;
    if(!hits){
      // Залп: промах = ноль. Беглый + ФУГ: осколки чаще — в пределах дистанции боя.
      const modeChip=fireMode.nearMissChipChance;
      const baseChip=modeChip!=null?modeChip:(D.combat.nearMissChipChance??0.42);
      const heBonus=(!torpedo&&ammo==='he'&&fireModeKey==='rapid')?(fireMode.heNearMissBonus||0):0;
      const nearMiss=!torpedo&&!rangingActive&&ammo==='he'&&km<=combatKm&&Math.abs(roll-hitNumbers[0])<=1&&(fireModeKey==='rapid'||target.objective||target.maxHp<=14);
      const vec=RUMBES[headingToward(ship,target)],offset=outcome==='перелёт'?1:-1;
      const splash={type:'splash',x:targetPos.x,y:targetPos.y,dx:vec[0]*offset,dy:vec[1]*offset,expires:Date.now()+D.animation.splashMs};state.effects.push(splash);animateEffects();
      draw();
        if(nearMiss){
          const chipChance=Math.min(0.95,baseChip+heBonus);
          const chipsCap=D.combat.nearMissChipsPerTurnCap??2;
          target.nearMissChipsThisTurn=target.nearMissChipsThisTurn||0;
          // Залп по боевому кораблю не «осколяет»; транспорт копит близкие разрывы ФУГ и при залпе.
          const allowChip=fireModeKey!=='salvo'||!!target.objective;
          const chips=allowChip&&target.nearMissChipsThisTurn<chipsCap&&Math.random()<chipChance;
          if(chips){
            if(!target.objective){target.hp=Math.max(0,target.hp-1);}
            target.nearMissChipsThisTurn++;
            if(target.objective){
              target.heFragHits=(target.heFragHits||0)+1;
              const need=D.combat.transportFragToKill||3;
              if(target.heFragHits>=need){target.hp=0;}
            }
          }
          if(Math.random()<(chips?.14:.08))target.fireTurns=Math.max(target.fireTurns,1);
          const fireNote=target.fireTurns>0?' Дымок у борта — возможное возгорание на палубе.':'';
          const fragNote=target.objective&&chips?` Близких разрывов: ${target.heFragHits}/${D.combat.transportFragToKill||3}.`:'';
          // Шимоза — японский состав; русские офицеры так говорят только о чужих снарядах.
          const nearHe=ship.side==='enemy'?'шимозы':'фугаса';
          report(chips
            ?`Близкий разрыв ${nearHe} у ${targetCallsign(target)} — осколки по корпусу.${fireNote}${fragNote}`
            :`Близкий разрыв у ${targetCallsign(target)} — вода и дым, корпус цел.${fireNote}`,'guns',speaker,bucket,`${techBase} · близкий разрыв`);
          if(chips&&target.hp===0){
            if(!target.objective&&!target.battery&&D.survivability.gunsCannotSink){
              target.hp=Math.max(1,Math.ceil(target.maxHp*.1));
              markCrippled(target,`${target.name} тяжело повреждён осколками, но ещё на плаву.`);
            }else{target.alive=false;if(target.objective)state.sunk++;report(`${target.name} выведен из строя осколками.`,'mate',reporterNames.flag,bucket);}
          }
        } else {
          const missSpeech=torpedo
            ? `Торпедный залп прошёл мимо ${targetCallsign(target)}.`
            : outcome==='перелёт'
              ? `Перелёт залпа ${gunLabel(ship)} по ${targetCallsign(target)}; дальномерщик правит прицел.`
              : `Недолёт залпа ${gunLabel(ship)} по ${targetCallsign(target)}; дальномерщик правит прицел.`;
          report(missSpeech,'guns',speaker,bucket,techBase);
        }
      // Промах крейсера на торпедной дистанции — миноносец получает окно для торпед.
      if(atRoulette&&target.vesselClass==='destroyer')target.survivedRoulette=true;
      await pause(pace(D.animation.splashMs));state.effects=state.effects.filter(fx=>fx!==splash);draw();renderShipPanels();return;
    }
    if(target.battery){
      const positionZones=['орудийный двор','наблюдательный пост','каземат','склад боеприпасов'];
      const positionZone=positionZones[Math.floor(Math.random()*positionZones.length)];
      const penetratesPosition=ammo==='ap'&&(Math.random()<(km<=4?.75:km<=7?.5:.25));
      const positionDamage=Math.max(1,(torpedo?ship.torpedo.damage:ammo==='he'?ship.damage+1:penetratesPosition?ship.damage+2:1)-target.armor);
      target.hp-=positionDamage;target.zoneHits[positionZone]=(target.zoneHits[positionZone]||0)+1;
      const suppression=1+Math.floor(Math.random()*2);target.suppressedThisTurn=true;target.suppressedTurns=Math.max(target.suppressedTurns,suppression);
      const catchesFire=!torpedo&&Math.random()<(ammo==='he'?.48:.12);
      if(catchesFire){target.fireTurns=Math.max(target.fireTurns,1+Math.floor(Math.random()*2));target.suppressedTurns=Math.max(target.suppressedTurns,1);}
      target.flashUntil=Date.now()+D.animation.hitMs;const impact={type:'hit',shrapnel:!torpedo&&ammo==='he',shipId:target.id,x:target.x,y:target.y,expires:Date.now()+D.animation.hitMs};state.effects.push(impact);animateEffects();
      const gunsLeft=Math.max(1,5-Math.ceil((1-target.hp/target.maxHp)*4));
      const gunsDown=Math.max(1,5-gunsLeft);
      const fireBit=catchesFire?(positionZone==='каземат'||positionZone==='орудийный двор'?' Пожар в капонирах — комендоры сходят с орудий.':' На позиции дым и пожар.'):'';
      report(`Накрытие береговой батареи: ${gunsDown} ${plural(gunsDown,['орудие подавлено','орудия подавлено','орудий подавлено'])} из пяти, удар по ${zoneSpeech(positionZone)}.${fireBit}`,'guns',speaker,bucket,`${techBase} · ${ammo==='ap'?'ББ':'ФУГ'} · ${positionZone} · −${positionDamage} · подавление ${suppression} ${plural(suppression,['ход','хода','ходов'])}`);
      if(target.hp<=0){target.hp=0;target.alive=false;report(`Батарея замолчала — позиция разрушена, плутонг береговых орудий выведен.`,'mate',reporterNames.flag,bucket);}
      renderShipPanels();await pause(pace(D.animation.hitMs));state.effects=state.effects.filter(fx=>fx!==impact);draw();return;
    }
    if(isStructure(target)&&!target.battery){
      const whDamage=Math.max(2,ammo==='he'?(ship.damage||1)+2:(ship.damage||1));
      target.hp-=whDamage;
      target.flashUntil=Date.now()+D.animation.hitMs;
      const impact={type:'hit',shrapnel:ammo==='he',shipId:target.id,x:target.x,y:target.y,expires:Date.now()+D.animation.hitMs};state.effects.push(impact);animateEffects();
      if(ammo==='he'&&Math.random()<.62)target.fireTurns=Math.max(target.fireTurns,2);
      report(`Накрытие ${target.name}: ${landHitPhrase(target)} горят.`,'guns',speaker,bucket,`${techBase} · −${whDamage}`);
      if(target.hp<=0){target.hp=0;target.alive=false;report(`${target.name} уничтожен — пожар по ${landHitPhrase(target)}.`,'mate',reporterNames.flag,bucket);}
      renderShipPanels();await pause(pace(D.animation.hitMs));state.effects=state.effects.filter(fx=>fx!==impact);draw();return;
    }
    const ddTarget=target.vesselClass==='destroyer';
    if(ship.loggedFireTurn!==state.turn){
      ship.loggedFireTurn=state.turn;
      const cables=Math.max(1, Math.round(km*1000/185.2));
      const how=torpedo?'пущена торпеда':(ammo==='ap'?'открыт огонь бронебойным':'открыт огонь фугасным');
      logEvent('action', `С «${journalName(ship)}» ${how} по ${journalName(target)}, ${cables} каб.`, {minute:1, shipId:ship.id});
    }
    const lightArmorHit=!torpedo&&lightGunVsArmor(ship, target);
    const zone=lightArmorHit
      ? (D.lightGunnery.superstructureZones||['надстройки','дымовая труба','дальномер','мостик','борт выше ватерлинии'])[Math.floor(Math.random()*(D.lightGunnery.superstructureZones||['надстройки']).length)]
      : pickHitZone(ship, target, torpedo?'torpedo':ammo, km);
    const penetrates=ammo==='ap'&&(target.armor===0||Math.random()<(km<=4?.8:km<=7?.6:.35));
    let damage;
    let torpedoFatal=false;
    if(torpedo){
      target.torpedoHits=(target.torpedoHits||0)+1;
      const hitsN=target.torpedoHits;
      // Одна торпеда: пробоина + ход, не мгновенная гибель.
      damage=Math.max(2,Math.ceil(target.maxHp*(D.combat.torpedoSingleHpFrac??0.28)));
      if(hitsN>=3&&Math.random()<(D.combat.torpedoThirdFatalChance??0.85))torpedoFatal=true;
      else if(hitsN>=2&&Math.random()<(D.combat.torpedoSecondFatalChance??0.55))torpedoFatal=true;
    }else{
      damage=ammo==='ap'?(target.armor===0?Math.max(1,ship.damage-1):penetrates?ship.damage+2:1):Math.max(1,ship.damage+(target.armor===0&&km<=7?1:0)-(km>7?1:0));
    }
    // Крейсер по миноносцу на средней: скромно. На торпедной — «рулетка».
    let cruiserCrit=false, rouletteHit=false;
    if(!torpedo&&ship.vesselClass==='cruiser'&&ddTarget&&km<=7){
      if(atRoulette){
        if(Math.random()<(D.combat.cruiserRouletteSeriousChance??0.55)){
          damage+=Math.ceil(target.maxHp*(D.combat.cruiserRouletteHpFrac??0.38));
          rouletteHit=true;cruiserCrit=true;
        }else damage+=(D.combat.cruiserVsDdBonusClose??1);
      }else{
        damage+=km<=3?(D.combat.cruiserVsDdBonusClose??1):(D.combat.cruiserVsDdBonusMid??0);
        if(km<=3&&Math.random()<(D.combat.cruiserVsDdCritChance??0.12)){
          damage+=Math.ceil(target.maxHp*(D.combat.cruiserVsDdCritHpFrac??0.22));
          cruiserCrit=true;
        }
      }
    }
    // Лёгкая артиллерия почти не пробивает броневой крейсер — максимум скол / надстройки.
    const lightVsArmor=!torpedo&&target.armor>=1&&(ship.vesselClass==='destroyer'||(ship.damage<=1&&!ship.battery));
    if(lightVsArmor)damage=Math.min(damage,D.survivability.lightGunMaxVsArmor);
    if((ship.magazinePenalty>0||ship.towerTurns>0)&&!torpedo)damage=Math.max(1,Math.floor(damage*.6));
    damage=Math.max(lightVsArmor?0:1,damage-(torpedo?0:ammo==='ap'&&penetrates?Math.max(0,target.armor-1):target.armor));
    if(lightVsArmor)damage=Math.min(Math.max(1,damage),D.survivability.lightGunMaxVsArmor);
    // Пристрелка: царапает боевые корабли; транспорт уязвим с первого накрытия.
    if(rangingActive&&!target.objective)damage=Math.min(damage,D.combat.rangingDamageCap??1);
    // Режим огня: залп усиливает накрытие; беглый режет урон, но бьёт чаще мелким.
    if(!torpedo&&!rangingActive&&!target.objective){
      if(fireModeKey==='salvo'){
        damage=Math.max(1,Math.round(damage*(fireMode.damageMult||1.7))+(fireMode.damageBonus||0));
      }else if(fireModeKey==='rapid'){
        damage=Math.max(1,Math.round(damage*(fireMode.damageMult||0.55)));
        if(fireMode.damageCap!=null)damage=Math.min(damage,fireMode.damageCap);
      }
    }
    // Потолок орудийного накрытия по эсминцу (торпеда/батарея/рулетка — шире).
    if(!torpedo&&!ship.battery&&ddTarget){
      const cap=D.combat.gunDamageCapVsDestroyer??3;
      const modeCap=fireModeKey==='salvo'?cap+2:fireModeKey==='rapid'?Math.min(cap,fireMode.damageCap||2):cap;
      damage=Math.min(damage,rouletteHit?cap+3:cruiserCrit?cap+2:modeCap);
    }
    // Крейсер по крейсеру: долгая дуэль — скол, не «снять HP».
    if(!torpedo&&!ship.battery&&!ddTarget&&target.vesselClass==='cruiser'){
      const cap=D.combat.gunDamageCapVsCruiser??2;
      damage=Math.min(damage, fireModeKey==='rapid'?Math.min(cap,1):cap);
    }
    let focusNote='';
    // Сосредоточение: несколько своих кораблей бьют одну цель — залп ещё тяжелее.
    if(!torpedo&&ship.side==='player'&&fireModeKey==='salvo'&&!target.objective){
      const focusN=alive('player').filter(s=>order(s.id).targetMode==='specific'&&order(s.id).targetId===target.id).length;
      if(focusN>=2){damage+=1;focusNote=` сосредоточение (${focusN})`;}
    }
    // Транспорт: одно прямое попадание (тем более в упор) выводит из строя.
    if(target.objective&&!torpedo){
      damage=Math.max(damage,target.hp);
      focusNote+=pointBlank?' транспорт расстрелян в упор':' транспорт выведен прямым попаданием';
    }
    if(lightArmorHit){
      const LG=D.lightGunnery;
      const heavy=(target.armor||0)>=2;
      damage=heavy?Math.round(damage*(LG.vsHeavyArmorHullMult??0)):Math.min(Math.round(damage*(LG.vsArmorHullMult??1)), LG.vsArmorHullCap??1);
    }
    target.hp-=damage;
    recordHpDelta(target, -damage, `${torpedo?'торпеда':(D.shellTypes[ammo]?.short||'арт.')} с «${hullName(ship)}» · ${zone}`, {ammo:torpedo?'torpedo':ammo, shooterSide:ship.side, shooterId:ship.id, shooterName:ship.name, zone, km});
    target.flashUntil=Date.now()+D.animation.hitMs;const impact={type:'hit',shrapnel:!torpedo&&ammo==='he',shipId:target.id,x:target.x,y:target.y,expires:Date.now()+D.animation.hitMs};state.effects.push(impact);animateEffects();renderShipPanels();
    target.zoneHits[zone]=(target.zoneHits[zone]||0)+1;
    let extra=(rouletteHit?' рулетка в упор — тяжёлое накрытие':cruiserCrit?' тяжёлое накрытие лёгкого корпуса':'')+focusNote;
    if(!torpedo&&fireModeKey==='salvo'&&!rangingActive)extra+=' залповое накрытие';
    if(!torpedo&&fireModeKey==='rapid')extra+=ammo==='he'?(ship.side==='enemy'?' беглый огонь шимозой':' беглый огонь фугасом'):' беглый огонь';
    if(rouletteHit){
      target.flooding=(target.flooding||0)+(D.combat.cruiserRouletteFlood??1);
      target.speedKnots=Math.max(speedFloor(target),target.speedKnots-4);
      target.speed=cellsForKnots(target.speedKnots);
      extra+=' пробоина и ход сбит';
    }else if(atRoulette&&ddTarget){
      // Миноносец проскочил рулетку — торпедный залп точнее.
      target.survivedRoulette=true;
      extra+=' миноносец проскочил залп — аппараты ещё в деле';
    }
    if(torpedo){
      const floodAdd=D.combat.torpedoSingleFlood??2;
      const drop=D.combat.torpedoSingleSpeedDrop??5;
      target.flooding=(target.flooding||0)+floodAdd+(target.torpedoHits>=2?2:0);
      target.speedKnots=Math.max(speedFloor(target),target.speedKnots-drop);
      target.speed=cellsForKnots(target.speedKnots);
      extra+=(target.torpedoHits===1?' торпедная пробоина, ход резко падает':' повторное торпедное попадание — трюмы не держат');
      if(torpedoFatal){
        beginSinking(target,`получено ${target.torpedoHits} торпедных попадания`);
        extra+=' корабль начинает тонуть';
      }else if((target.flooding||0)>=(D.survivability.sinkWarnFlooding||4)&&!target.sinkingTurns){
        beginSinking(target,'торпедные пробоины');
      }
    }
    if(zone==='носовая башня'||zone==='кормовая башня'||zone==='носовое орудие'||zone==='кормовое орудие'){target.towerTurns=Math.max(target.towerTurns||0,target.zoneHits[zone]>=2?3:2);extra+=(target.zoneHits[zone]>=2?(ddTarget?' орудие подавлено на несколько ходов':' плутонг башни подавлен на несколько ходов'):(ddTarget?' расчёт орудия сбит':' башня временно подавлена, комендоры сбиты'));}
    if(zone==='дальномер'){target.rangefinderTurns=Math.max(target.rangefinderTurns||0,3);if(target.rangingScore)target.rangingScore={};extra+=' дальномер сбит — пристрелка сброшена, залп ослаблен';}
    if(zone==='мостик'){target.signalLostTurns=Math.max(target.signalLostTurns||0,3);if(target.side==='player'&&target.id===state.flagshipId){state.commandDisruptedThrough=Math.max(state.commandDisruptedThrough||0,state.turn+1);state.disruptedFlagshipId=target.id;}extra+=' мостик повреждён, связь и управление огнём сбиты';}
    if(zone==='машинное отделение'||zone==='кочегарка'){
      const heavy=isHeavyShooter(ship)&&(ammo==='ap'||ship.battery);
      const ddDuel=ship.vesselClass==='destroyer'&&ddTarget;
      const cruiserOnDd=ship.vesselClass==='cruiser'&&ddTarget;
      let drop=heavy?5:(ammo==='he'?2:3);
      if(ddDuel&&Math.random()<(D.combat.ddBoilerCritChance??0.2)){drop=Math.max(drop,4);extra+=' снаряд в угольную яму/котлы — ход резко падает';}
      else if(cruiserOnDd&&Math.random()<.3){drop=Math.max(drop,4);extra+=' осколки по котельному отделению';}
      else extra+=heavy?' тяжёлое попадание в машины, ход сбавлен':' осколки/фугас по машинам — ход сбавлен';
      target.speedKnots=Math.max(speedFloor(target), target.speedKnots-drop);
      target.speed=cellsForKnots(target.speedKnots);
      if(heavy||ddDuel||cruiserOnDd)target.heavyEngineHits=(target.heavyEngineHits||0)+1;
      const need=ddTarget?(D.survivability.ddBoilerKillHits||2):(D.survivability.boilerKillHeavyHits||3);
      const chance=ddTarget?(D.survivability.ddBoilerKillChance||0.28):(D.survivability.boilerKillChance||0.22);
      if(!target.deadInWater&&(target.heavyEngineHits||0)>=need&&(heavy||ddDuel||cruiserOnDd)&&Math.random()<chance){
        markDeadInWater(target,ddTarget?'попадание в котлы — пар и вода в кочегарке, ход потерян.':'несколько тяжёлых попаданий в машинное — взрыв котлов, ход потерян.');
        extra+=' котлы выбиты';
      }
    }
    if(zone==='дымовая труба'&&!target.battery&&target.zoneHits[zone]>=2){target.speedKnots=Math.max(speedFloor(target),target.speedKnots-2);target.speed=cellsForKnots(target.speedKnots);extra+=' тяга падает, ход снижен';}
    if(zone==='руль'){target.steeringLost=Math.max(target.steeringLost,2);extra+=' перебиты штуртросы — курс рыскает, но машины ещё дают ход';}
    if(zone==='погреб боезапаса'&&!lightArmorHit){target.magazinePenalty=Math.max(target.magazinePenalty,3);extra+=' повреждена подача в крюйт-камеру, скорострельность и залп ослаблены';const burst=D.survivability.magazineBurstChance??0.03;if(ammo==='he'&&Math.random()<burst){target.hp-=Math.ceil(target.maxHp*.45);extra+=' вспышка в погребе — детонация';}}
    if(zone==='борт ниже ватерлинии'&&!(ammo==='he'&&!torpedo)){
      if(!lightVsArmor)target.hp-=1;
      const heavyHole=ship.battery&&ammo==='ap'&&penetrates;
      const lightGun=!torpedo&&!ship.battery&&(ship.damage||0)<=1;
      let floodAdd=0;
      if(torpedo)floodAdd=2;
      else if(heavyHole)floodAdd=3;
      else if(ammo==='ap'&&penetrates)floodAdd=2;
      else if(lightGun)floodAdd=Math.random()<(D.combat.lightGunFloodChance??0.32)?1:0;
      else floodAdd=1;
      if(floodAdd)target.flooding=(target.flooding||0)+floodAdd;
      if(ammo==='ap'&&penetrates){target.speedKnots=Math.max(speedFloor(target),target.speedKnots-(heavyHole?4:2));target.speed=cellsForKnots(target.speedKnots);}
      if(floodAdd)extra+=heavyHole?' пробоина от тяжёлого бронебойного (береговая батарея), вода в трюмах':lightGun?' близкий разрыв у ватерлинии — вода прибывает':' подводная пробоина, вода в трюмах';
      else if(lightGun)extra+=' удар у ватерлинии без серьёзной пробоины';
      if(!target.deadInWater&&heavyHole&&Math.random()<(D.survivability.heavyBatteryKillChance||0.16)){
        markDeadInWater(target,'гигантская пробоина от бронебойного береговой батареи — ход потерян.');
        extra+=' корабль лишился хода';
      }
    }
    clampShipSpeed(target);
    const fireBase=lightVsArmor?.25:(ddTarget?.4:.55);
    const fireChance=Math.min(0.9,fireBase*(fireMode.fireChanceMult||1)*(ammo==='he'&&fireModeKey==='rapid'?1.15:1));
    const startedFire=ammo==='he'&&!torpedo&&Math.random()<fireChance;
    if(startedFire){target.fireTurns=Math.max(target.fireTurns,Math.random()<(fireModeKey==='rapid'?.7:.55)?2:1);target.superstructureFire=!!lightArmorHit;extra+=lightVsArmor?' лёгкий пожар на надстройках':'; пожар грозит погребам и сбивает прицел комендоров';const noted=(state.hitNotes||[]).filter(n=>n.id===target.id).pop();if(noted){noted.fire=true;noted.fireStarted=true;}}
    if(lightArmorHit){
      const LG=D.lightGunnery;
      const heavyBelt=(target.armor||0)>=2;
      if(Math.random()<(LG.superstructureFireChance??0)){
        target.fireTurns=Math.max(target.fireTurns||0,2);
        target.superstructureFire=true;
        extra+=' пожар в надстройках';
        report('Пожар в надстройках! Расчёты открытых постов укрыты, огонь временно подавлен.','guns',speaker,bucket);
      }
      if(Math.random()<(LG.rangefinderKillChance??0)){
        target.rangefinderTurns=Math.max(target.rangefinderTurns||0,2);
        if(target.rangingScore)target.rangingScore={};
        extra+=' дальномерный пост разбит';
        report('Дальномерный пост разбит — пристрелка сбита, первые залпы хуже.','guns',speaker,bucket);
      }
      if(Math.random()<(LG.suppressionChance??0))target.magazinePenalty=Math.max(target.magazinePenalty||0,1);
      if(heavyBelt&&damage<=0)report('Снаряды миноносца рвутся по борту — осколки на палубе, пояс не пробит.','guns',speaker,bucket);
    }
    if(lightVsArmor)extra+=' · средний калибр слабо берёт броневой пояс';
    const ammoLabel=torpedo?'торпеда':(D.shellTypes[ammo]?.reportName||'артиллерийский снаряд');
    let speech;
    if(torpedo)speech=`Попадание торпедой в ${targetCallsign(target)} — ${zoneSpeech(zone)}.`;
    else if(zone==='носовая башня'||zone==='кормовая башня'||zone==='носовое орудие'||zone==='кормовое орудие')speech=`Попадание в ${targetCallsign(target)} — ${zoneSpeech(zone)}. ${target.zoneHits[zone]>=2?'Орудие/плутонг выведен.':'Комендоры временно сбиты.'}`;
    else if(startedFire&&(zone==='надстройки'||zone==='дымовая труба'))speech=`Накрытие ${gunLabel(ship)}: пожар в районе ${zoneSpeech(zone)}.`;
    else if(lightVsArmor&&damage<=1)speech=`Накрытие по ${targetCallsign(target)} — снаряды рикошетируют от пояса, серьёзных повреждений не вижу.`;
    else if(zone==='машинное отделение'||zone==='кочегарка'||zone==='руль')speech=`Попадание в ${targetCallsign(target)} — ${zoneSpeech(zone)}. Ход и управление пострадали.`;
    else speech=`Попадание в ${targetCallsign(target)} — ${zoneSpeech(zone)}.`;
    report(speech,'guns',speaker,bucket,`${techBase} · ${ammoLabel} · ${zone} · корпус −${damage}${extra}`);
    const magazineKill=zone==='погреб боезапаса'&&extra.includes('детонация');
    const lethalCause=torpedo?'torpedo':magazineKill?'magazine':'guns';
    if(target.hp<=0){
      // Одна торпеда / орудия не топят сразу: оставляем на плаву и запускаем таймер затопления.
      if(!target.objective&&!target.battery&&(lethalCause==='guns'||lethalCause==='torpedo'||(D.survivability.gunsCannotSink&&lethalCause!=='magazine'))){
        target.hp=Math.max(1,Math.ceil(target.maxHp*.1));
        markCrippled(target,`${target.name} выведен из линии: дрейфует, но ещё на плаву.`);
        if(lethalCause==='torpedo'&&!target.sinkingTurns)beginSinking(target,'торпедная пробоина');
        if(mainBatteryOut(target)||lethalCause==='guns')considerSurrender(target);
      }else if(magazineKill){
        target.hp=0;target.alive=false;target.lossKind='sunk';
        report(`${target.name} взорвался от детонации погреба.`,'mate',reporterNames.flag,target.side==='enemy'?'enemy':'own');
        if(target.objective)state.sunk++;
      }else{
        target.hp=0;target.alive=false;target.lossKind='sunk';
        report(`${target.name} потоплен.`,'mate',reporterNames.flag,target.side==='enemy'?'enemy':'own');
        if(target.objective)state.sunk++;
      }
    }else if(!target.objective&&!target.battery&&target.hp<=Math.ceil(target.maxHp*D.survivability.crippleRatio)){
      markCrippled(target,`${target.name}: тяжёлые повреждения — вынужден выйти из линии, ход сбавлен.`);
    }else if(target.hp<=Math.ceil(target.maxHp*.4)&&!target.objective&&!target.battery&&!target.retreating){target.retreating=true;report(`${target.name} повреждён и отходит для исправления повреждений.`,'mate',reporterNames.flag,'enemy');}
    renderShipPanels();await pause(pace(D.animation.hitMs));state.effects=state.effects.filter(fx=>fx!==impact);draw();
  }
  const pace = ms => state.skip ? 0 : Math.max(8, ms / (state.pace || 1));
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  // Румбы русского флота: ост/вест, не «осток/запад».
  function compassBearing(from,to){const degrees=(Math.atan2(to.x-from.x,-(to.y-from.y))*180/Math.PI+360)%360;const points=['норд','норд-ост','ост','зюйд-ост','зюйд','зюйд-вест','вест','норд-вест'];return points[Math.round(degrees/45)%8];}
  function seedOpeningContacts(announce=true){
    // До выхода: корабли — плотные дымы; батарея на мысу — не дым, а береговая позиция.
    const lookouts=alive('player');
    if(!lookouts.length)return;
    const smokes=[];
    let batterySeen=null;
    for(const enemy of alive('enemy')){
      const observer=lookouts.map(ship=>({ship,d:distance(ship,enemy)})).sort((a,b)=>a.d-b.d)[0];
      enemy.bearing=compassBearing(observer.ship,enemy);
      const km=observer.d*D.cellMeters/1000;
      if(km>D.spottingKm)continue;
      if(isStructure(enemy)){
        enemy.contactLevel=Math.max(enemy.contactLevel||0, 2);
        enemy.smokeLockUntil=null;
        if(enemy.battery)batterySeen={enemy,km};
        continue;
      }
      if((enemy.contactLevel||0)<1)smokes.push({enemy,km});
      enemy.contactLevel=1;
      // Дым только до начала боя / хода — без жёсткой блокировки на весь ход.
      enemy.smokeLockUntil=null;
    }
    if(!announce)return;
    if(smokes.length){
      const nearest=smokes.slice().sort((a,b)=>a.km-b.km)[0];
      report(`Сигнальщики: плотные дымы на ${nearest.enemy.bearing}, около ${nearest.km.toFixed(0)} км — не менее ${smokes.length} ${plural(smokes.length,['контакт','контакта','контактов'])}. Силуэты пока не читаются.`,'contact',reporterNames.lookout,'contacts');
    }
    if(batterySeen){
      report(`Штурман: на восточном мысу видна береговая батарея (~${batterySeen.km.toFixed(0)} км) — позиция на берегу, не дымовой контакт.`,'contact',reporterNames.navigator,'contacts');
    }
  }
  function refreshContacts(announce=true){
    for(const enemy of alive('enemy')){
      const lookouts=alive('player');if(!lookouts.length)continue;
      const observer=lookouts.map(ship=>({ship,d:distance(ship,enemy)})).sort((a,b)=>a.d-b.d)[0];
      enemy.bearing=compassBearing(observer.ship,enemy);const km=observer.d*D.cellMeters/1000;
      const prevContact=enemy.contactLevel||0;
      const fromScout=observer.ship.vesselClass==='destroyer'&&(observer.ship.missionBehavior==='scout'||observer.ship.missionBehavior==='guard');
      const spotBoost=fromScout?2.5:0;
      const prefix=announce&&fromScout?`С «${hullName(observer.ship)}»: `:(announce?'':'');
      const smokeLocked=!isStructure(enemy)&&enemy.smokeLockUntil!=null&&state.turn<=enemy.smokeLockUntil;
      // Батарея / склады — береговые позиции, не дым.
      if(isStructure(enemy)){
        if(enemy.contactLevel<2&&km<=D.spottingKm+spotBoost){
          enemy.contactLevel=2;
          if(announce)report(`${prefix}${structureSpotPhrase(enemy)}, пеленг ${enemy.bearing}.`,'contact',reporterNames.navigator,'contacts');
        }
        if(enemy.contactLevel<3&&km<=D.confirmKm+(fromScout?1:0)){
          enemy.contactLevel=3;
          if(announce)report(`${prefix}подтверждена ${enemy.name}${enemy.battery?`; дальность орудий ${enemy.rangeKm} км`:''}.`,'contact',reporterNames.flag,'contacts');
        }
        continue;
      }
      // Каскад: дымы → силуэт → подтверждение. Дымы снимаются при сближении (или после старта хода).
      if(enemy.contactLevel<1&&km<=D.spottingKm+spotBoost){
        enemy.contactLevel=1;
        if(announce)report(`${prefix}дымы на ${enemy.bearing}, примерно ${km.toFixed(0)} км.`,'contact',reporterNames.lookout,'contacts');
      }
      if(!smokeLocked&&enemy.contactLevel<2&&km<=D.identifyKm+spotBoost*.5){
        enemy.contactLevel=2;
        const type=enemy.objective?'транспорт':enemy.vesselClass==='cruiser'?'крейсер':'эсминец';
        if(announce)report(`${prefix}силуэт опознан как ${type}; название пока не подтверждено.`,'contact',reporterNames.navigator,'contacts');
      }
      if(!smokeLocked&&enemy.contactLevel<3&&km<=D.confirmKm+(fromScout?1:0)){
        enemy.contactLevel=3;
        if(announce)report(`${prefix}подтверждён ${enemy.name}, ${enemy.className||'класс не установлен'}; ход ${enemy.speedKnots} уз., дальность орудий ${enemy.rangeKm} км.`,'contact',reporterNames.flag,'contacts');
      }
      if(!isStructure(enemy)&&prevContact<enemy.contactLevel){
        const type=enemy.objective?'транспорт':enemy.vesselClass==='cruiser'?'крейсер':'эсминец';
        const flag=flagship();
        const rel=flag?relativePoint(flag,enemy):`по пеленгу ${enemy.bearing||'ост'}`;
        if(enemy.contactLevel>=3&&prevContact<3)state.sightings.names.push({name:enemy.name,rel});
        else if(enemy.contactLevel>=2&&prevContact<2)state.sightings.silhouettes.push({type,rel,bearing:enemy.bearing});
      }
    }
  }
  async function updateContacts(){
    refreshContacts(true);
    update();draw();
  }
  function clearOpeningSmokeLocks(){
    // С начала боя/хода дымы больше не держатся искусственно — дальше только дистанция.
    for(const enemy of alive('enemy')){
      if(isStructure(enemy)){enemy.smokeLockUntil=null;if(enemy.contactLevel<2)enemy.contactLevel=2;continue;}
      if(enemy.smokeLockUntil!=null&&enemy.smokeLockUntil<=state.turn)enemy.smokeLockUntil=null;
    }
  }
  function withdrawStep(ship, escape, nearest){
    // Аварийный отход: выбираем клетку по цели (вест), а не «плыть прежним курсом пока разворачиваемся».
    const here=Math.hypot(ship.x-escape.x, ship.y-escape.y);
    const candidates=[];
    for(let h=0;h<8;h++){
      const [sx,sy]=RUMBES[h];
      const nx=ship.x+sx, ny=ship.y+sy;
      if(!canMoveTo(nx,ny,ship))continue;
      let score=Math.hypot(nx-escape.x, ny-escape.y)-here;
      if(escape.x<ship.x){
        if(nx<ship.x)score-=1.6;
        if(nx>ship.x)score+=4.5; // жёсткий штраф за ост при отходе на вест
      }
      if(nearest){
        const closer=distance({x:nx,y:ny},nearest)-distance(ship,nearest);
        if(closer<0)score+=2.2; // не сближаться с угрозой
      }
      const raw=((h-(ship.heading||0)+8)%8);
      const turn=Math.min(raw,8-raw);
      score+=turn*0.15;
      candidates.push({h,nx,ny,score});
    }
    if(!candidates.length)return false;
    candidates.sort((a,b)=>a.score-b.score);
    let pick=candidates[0];
    if(escape.x<ship.x){
      const westish=candidates.filter(c=>c.nx<=ship.x);
      if(westish.length)pick=westish[0];
    }
    ship.heading=pick.h;
    ship.turnCooldown=0;
    ship.x=pick.nx; ship.y=pick.ny;
    return true;
  }
  function autoWithdrawalStep(ship,o){
    const threats=gunneryThreats(ship);
    const nearest=threats.slice().sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
    const safety=repairSafety(ship);
    const critical=ship.hp<=Math.ceil(ship.maxHp*.4)||ship.fireTurns>=2||ship.flooding>=2||ship.disabledTurns>=2||ship.crippled;
    if(o.damageControl==='manual')ship.autoWithdraw=false;
    // Включать автоотход только если ещё под огнём — иначе мигание «снят/снова» в одном ходу.
    if(o.damageControl==='withdraw'&&critical&&!ship.autoWithdraw&&!safety.safeFull){
      ship.autoWithdraw=true;
      plotEscapeRoute(ship);
      ship.heading=headingToward(ship, extractionPointFor(ship));
      ship.turnCooldown=0;
      report(`${ship.name}: критические повреждения. ${reporterNames.flag} приказывает выйти из зоны обстрела к зоне отхода — ремонт идёт, но под огнём прирост съедают попадания.`,'mate',reporterNames.flag,'problems');
      logEvent('maneuver', `${journalName(ship)}: автоотход к зоне на весте.`, {minute:1, shipId:ship.id});
      battleJournal('withdraw', `${ship.name}: автоотход к зоне на весте (критично)`, {shipId:ship.id});
    }
    if(!ship.autoWithdraw)return null;
    if(shouldHoldInExtract(ship,o)){if(ship.autoWithdraw){o.route=[];o.next=0;}ship.autoWithdraw=false;return false;}
    // Безопасно только вне досягаемости ВСЕХ орудий (включая батарею).
    if(safety.safeFull){
      ship.autoWithdraw=false;
      report(`${ship.name}: вышел из зоны поражения; можно возобновить исполнение курса.`,'nav',reporterNames.navigator,'own');
      logEvent('maneuver', `${journalName(ship)}: автоотход снят, вне огня.`, {minute:1, shipId:ship.id});
      battleJournal('withdraw', `${ship.name}: автоотход снят — вне огня`, {shipId:ship.id});
      return null;
    }
    const escape=extractionPointFor(ship);
    const before={x:ship.x,y:ship.y};
    let point={x:escape.x,y:escape.y};
    if(nearest){
      const nextX=ship.x+Math.sign(escape.x-ship.x|| -1);
      const nextY=ship.y+Math.sign(escape.y-ship.y);
      if(distance({x:nextX,y:nextY},nearest)+0.05<distance(ship,nearest)){
        const awayY=ship.y+(ship.y-nearest.y>=0?5:-5);
        point={x:Math.min(ship.x-4, escape.x), y:awayY};
      }
    }
    if(escape.x<ship.x&&point.x>ship.x)point={x:ship.x-6,y:point.y};
    const moved=withdrawStep(ship, point, nearest);
    const dx=ship.x-before.x, dy=ship.y-before.y;
    const towardEnemy=nearest&&distance(ship,nearest)<distance(before,nearest)-0.05;
    if(dx||dy){
      battleJournal('withdraw-step', `${ship.name}: отход Δ${dx},${dy} → ${ship.x},${ship.y}${towardEnemy?' · сближение с угрозой!':''}`, {
        shipId:ship.id, shipName:ship.name, dx, dy, towardEnemy, escapeWest:escape.x<before.x
      });
      if(escape.x<before.x&&dx>0){
        battleJournal('anomaly', `${ship.name}: при отходе ушёл на ост вместо зоны отхода`, {shipId:ship.id, towardEnemy:true});
      }
    }
    return moved;
  }
  function formationMovementPlan(ship,o){
    const leader=flagship();
    // Миноносец в строю не режется до хода крейсера — формула в stepsForTurn.
    const steps=stepsForTurn(ship, o);
    return {steps,travelled:0,move:()=>{
      if(ship.surrendered)return false;
      if(shouldHoldInExtract(ship,o)){ship.autoWithdraw=false;return false;}
      const withdrawal=autoWithdrawalStep(ship,o);if(withdrawal!==null)return withdrawal;
      const hasOwnRoute=!!(o.route?.length&&(o.next||0)<o.route.length);
      if(!hasOwnRoute&&shouldHoldOnTransport(ship))return false;
      if(!leader?.alive){const waypoint=o.route[o.next||0],target=rangeSteeringPoint(ship,waypoint,o);if(target)return headingStep(ship,target);const [dx,dy]=RUMBES[ship.heading||0];return headingStep(ship,{x:ship.x+dx*8,y:ship.y+dy*8});}
      return headingStep(ship,formationPoint(ship,leader));
    }};
  }
  function autonomousDetachedPlan(ship){
    return {steps:Math.max(1,Math.round(ship.speed*.6)),travelled:0,move:()=>{
      if(ship.surrendered)return false;
      if(shouldHoldInExtract(ship,order(ship.id))){ship.autoWithdraw=false;return false;}
      // Без связи при задании «обстрел юга»: добить берег или вернуться к флагману.
      if(ship.vesselClass==='destroyer'&&(ship.missionBehavior||state.destroyerMission)==='shore_shell'){
        refreshShoreShellOrders(ship);
        const o=order(ship.id);
        if(o.route[o.next||0])return followDestroyerCourse(ship,o);
        return approachShoreOrGroup(ship);
      }
      const foe=fighting('enemy').filter(e=>!e.objective&&!e.battery).sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
      if(mainBatteryOut(ship)&&foe&&distance(ship,foe)<=cellsForKm(5)&&Math.random()<.3){
        offerSurrender(ship,'действуя без связи с отрядом, поднимает сигнал о сдаче.');
        return false;
      }
      if(foe&&distance(ship,foe)<cellsForKm(6))return moveToward(ship,{x:ship.x+(ship.x-foe.x),y:ship.y+(ship.y-foe.y)});
      return moveToward(ship,{x:0,y:ship.y});
    }};
  }
  function movementPlan(ship) {
    if(ship.side==='player'){
      const o=order(ship.id);
      if(ship.surrendered)return {steps:0,travelled:0,move:()=>false};
      if(!o.withdrawToZone&&!isFormationFollower(ship)&&onRouteEndMode(o)==='withdraw'
        &&routeIsExhausted(o)&&o.exhaustedOnTurn!==state.turn){
        // Индивидуальный приказ «по исчерпании курса» сохраняет заданный ход.
        o.withdrawToZone=true; o.route=fleetExitRoute(ship,snapshotWorld()); o.next=0;
        report(`${ship.name}: курс исчерпан — следую в зону отхода.`,'nav',reporterNames.navigator,'own');
      }
      if(o.withdrawToZone)return {steps:stepsForTurn(ship,o),travelled:0,move:()=>moveOnExitOrder(ship,o)};
      if(ship.detached)return autonomousDetachedPlan(ship);
      if(isFormationFollower(ship))return formationMovementPlan(ship,o);
      return {steps:stepsForTurn(ship, o),travelled:0,move:()=>{
        if(shouldHoldInExtract(ship,o)){ship.autoWithdraw=false;return false;}
        const withdrawal=autoWithdrawalStep(ship,o);if(withdrawal!==null)return withdrawal;
        // Стоим у транспорта только без проложенного курса: огонь в упор / приз.
        const hasOwnRoute=!!(o.route?.length&&(o.next||0)<o.route.length);
        if(!hasOwnRoute&&shouldHoldOnTransport(ship))return false;
        // Разведка / отвлечение: не лезть под крейсерский огонь — к флагману / зоне отхода, не «в сторону наугад».
        if(ship.vesselClass==='destroyer'&&(ship.missionBehavior==='scout'||ship.missionBehavior==='divert')){
          const threat=fighting('enemy').filter(e=>!e.objective&&!e.battery&&(e.vesselClass==='cruiser'||(ship.missionBehavior==='scout'&&e.armor>=1)))
            .sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
          const limit=cellsForKm(ship.missionBehavior==='scout'?7:5);
          if(threat&&distance(ship,threat)<=limit){
            if(!ship.scoutFleeReported||ship.scoutFleeReported!==threat.id){
              ship.scoutFleeReported=threat.id;
              report(`${ship.name}: ${threat.name} слишком близко — ${ship.missionBehavior==='scout'?'прерываю сближение, доношу пеленг':'ложный заход выполнен, отхожу'}.`,'nav',reporterNames.navigator,'contacts');
              battleJournal('anomaly', `${ship.name}: вынужден прервать задание из‑за ${threat.name} — отход к своим`, {shipId:ship.id});
            }
            const leader=flagship();
            const safe=leader&&leader.alive&&distance(leader,threat)>distance(ship,threat)
              ?{x:leader.x,y:leader.y}
              :extractionPointFor(ship);
            o.route=[safe]; o.next=0;
            return !!sailToWaypoint(ship,safe,snapshotWorld()).moved;
          }
        }
        if(ship.vesselClass==='destroyer'){
          if(hasOwnRoute)return followDestroyerCourse(ship,o);
          if(ship.missionBehavior==='shore_shell'&&onRouteEndMode(o)==='circulate')return approachShoreOrGroup(ship);
          if(o.exhaustedOnTurn===state.turn)return false;
        }
        if(D.movement.headingMode){
          let waypoint=o.route[o.next||0];
          if(!isFormationFollower(ship)&&routeIsExhausted(o)&&o.exhaustedOnTurn!==state.turn){
            const mode=onRouteEndMode(o);
            if(ship.routeEndReported!==state.turn){
              ship.routeEndReported=state.turn;
              const text={circulate:'Курс исчерпан — держу циркуляцию у точки, ход не теряю.',hold:'Курс исчерпан — держу последний румб.',station:'Курс исчерпан — ложусь в дрейф у последней точки.',withdraw:'Курс исчерпан — ухожу в зону отхода.'}[mode]||'Курс исчерпан.';
              report(`${ship.name}: ${text}`,'nav',reporterNames.navigator,'own');
            }
            if(mode==='station')return false;
            else if(mode==='hold')return headingStep(ship, holdPoint(ship));
            else if(mode==='circulate')return headingStep(ship, steerLoiter(ship, o.route[o.route.length-1]));
          }
          const transports=alive('enemy').filter(t=>t.objective);
          // Автодобор цели только если игрок не задал курс.
          if(!waypoint){
            if(transports.length&&(state.doctrine==='convoy'||o.targetMode==='transport')&&!primaryObjectiveDone()){
              const focus=transports.sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
              waypoint={x:focus.x,y:focus.y};
            }else if(primaryObjectiveDone()||ship.autoWithdraw||o.damageControl==='withdraw'){
              waypoint=extractionPointFor(ship);
            }else if(ship.vesselClass==='destroyer'&&(ship.missionBehavior==='scout'||ship.missionBehavior==='divert'||ship.missionBehavior==='guard'||ship.missionBehavior==='shore_shell')){
              if(ship.missionBehavior==='shore_shell'){
                refreshShoreShellOrders(ship);
                const shore=southernShoreTargets().sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
                if(shore&&ship.shoreShellPhase!=='return')waypoint={x:Math.max(2,shore.x-6),y:shore.y};
                else waypoint=shoreShellReturnPoint(ship);
              }else{
                const leader=flagship();
                waypoint=leader&&leader.alive?{x:leader.x,y:leader.y}:extractionPointFor(ship);
              }
            }
          }
          let target=rangeSteeringPoint(ship,waypoint,o);
          if(!target&&state.formation==='loose'&&!canReceiveOrders(ship)){const [dx,dy]=RUMBES[ship.heading||0];target={x:ship.x+dx*8,y:ship.y+dy*8};}
          if(!target)return false;
          if(!headingStep(ship,target))return false;
          if(o.route[o.next||0]){
            const before=o.next||0;
            reachWaypoint(ship,o,o.route[o.next||0]);
            if(before<o.route.length&&(o.next||0)>=o.route.length)o.exhaustedOnTurn=state.turn;
          }
          return true;
        }
        if(ship.steeringLost>0){ship.circleDir=ship.circleDir||1;const nx=ship.x,ny=ship.y+ship.circleDir;if(canMoveTo(nx,ny,ship)){ship.y=ny;ship.circleDir*=-1;return true;}ship.circleDir*=-1;}
        if(!o.route.length)return false;
        let target=o.route[o.next||0];if(!target)return false;
        if(ship.x===target.x&&ship.y===target.y){o.next=(o.next||0)+1;target=o.route[o.next];if(!target)return false;}
        const nx=ship.x+Math.sign(target.x-ship.x),ny=ship.y+Math.sign(target.y-ship.y);
        if(!canMoveTo(nx,ny,ship)){const alt=[[nx,ship.y],[ship.x,ny]].find(([x,y])=>canMoveTo(x,y,ship));if(!alt)return false;ship.x=alt[0];ship.y=alt[1];return true;}
        ship.x=nx;ship.y=ny;if(ship.x===target.x&&ship.y===target.y)o.next=(o.next||0)+1;return true;
      }};
    }
    return {steps:stepsForTurn(ship, null),travelled:0,move:()=>{
      if(ship.surrendered)return false;
      if(!D.movement.headingMode&&ship.steeringLost>0){ship.circleDir=ship.circleDir||1;const cy=ship.y+ship.circleDir;if(canMoveTo(ship.x,cy,ship)){ship.y=cy;ship.circleDir*=-1;return true;}ship.circleDir*=-1;}
      if(ship.retreating){
        if(ship.x>=boardSize-2){
          ship.alive=false;ship.escaped=true;
          report(`${ship.name} вышел из района на ост — из боя выбыл.`,'nav',reporterNames.lookout,'enemy');
          return false;
        }
        return moveToward(ship,{x:boardSize-1,y:Math.max(1,Math.min(boardSize-2,ship.y))});
      }
      if(ship.objective){
        const path=ship.convoyPath||[];
        const reach=D.movement.headingMode?D.movement.waypointReach:0;
        while(path[ship.routeIndex||0]){
          const current=path[ship.routeIndex||0],target={x:current.x*D.gridScale,y:current.y*D.gridScale};
          if(Math.max(Math.abs(ship.x-target.x),Math.abs(ship.y-target.y))<=reach)ship.routeIndex++;
          else return moveToward(ship,target);
        }
        // Разгрузка у береговой батареи: короткое окно, когда транспорт неподвижен и уязвим.
        if(ship.unloadUntil===undefined&&D.convoy.unloadTurns>0){
          ship.unloadUntil=state.turn+D.convoy.unloadTurns;
          if(!ship.unloadReported){ship.unloadReported=true;report(`${ship.name}: транспорт встал на разгрузку у береговой батареи — удобный момент для удара.`,'nav',reporterNames.navigator,'enemy');}
        }
        if(ship.unloadUntil!==undefined&&state.turn<ship.unloadUntil)return false;
        const exitPath=D.convoyExitPath||[];
        ship.exitIndex=ship.exitIndex||0;
        while(exitPath[ship.exitIndex]){
          const point=exitPath[ship.exitIndex],target={x:point.x*D.gridScale,y:point.y*D.gridScale};
          const reach=D.movement.headingMode?D.movement.waypointReach:0;
          if(Math.max(Math.abs(ship.x-target.x),Math.abs(ship.y-target.y))<=reach){ship.exitIndex++;continue;}
          return moveToward(ship,target);
        }
        if(ship.x>=D.convoyExitX){ship.alive=false;ship.escaped=true;state.marks.push({x:ship.x,y:ship.y});report(`${ship.name}: транспорт ушёл за восточную границу района под прикрытие берега.`,'nav',reporterNames.navigator,'enemy');return false;}
        return moveToward(ship,{x:D.convoyExitX,y:ship.y});
      }
      if(isStructure(ship))return false;
      const player=fighting('player').sort((a,b)=>distance(ship,a)-distance(ship,b))[0],transport=nearestTransport(ship);if(!player)return false;
      if(ship.deadInWater||ship.grounded)return false;
      if(ship.crippled||ship.hp<=Math.ceil(ship.maxHp*D.survivability.crippleRatio)){ship.retreating=true;return moveToward(ship,{x:boardSize-1,y:Math.max(2,Math.min(boardSize-3,ship.y))});}
      const threatKm=cellsForKm(D.combat?.torpedoThreatKm||4);
      const duelMin=cellsForKm(D.combat?.duelMinKm||4.5);
      const duelPrefer=cellsForKm(D.combat?.duelPreferKm||7);
      // Крейсер: не наползать — дуэль на дистанции; отход от торпедной угрозы миноносца.
      if(ship.vesselClass==='cruiser'){
        const southRaid=fighting('player').some(p=>p.y>=28);
        if(southRaid&&fighting('enemy').filter(e=>e.vesselClass==='cruiser'&&e.alive).length>=2){
          if(!ship.cutoffReported){ship.cutoffReported=true;report(`${ship.name}: русские у южного причала — отрезаю путь к зоне отхода.`,'mate',reporterNames.lookout,'enemy');}
          return moveToward(ship,{x:8,y:Math.max(14,Math.min(22,player.y))});
        }
        const threatDD=fighting('player').filter(p=>p.vesselClass==='destroyer'&&p.torpedoes>0).sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
        if(threatDD&&distance(ship,threatDD)<=threatKm){
          if(!ship.torpedoFearReported){ship.torpedoFearReported=true;report(`${ship.name}: миноносец на торпедной дистанции — отхожу, чтобы не принять торпеду.`,'mate',reporterNames.lookout,'enemy');}
          const escape={x:Math.round(ship.x+(ship.x-threatDD.x)*2),y:Math.round(ship.y+(ship.y-threatDD.y)*2)};
          return moveToward(ship,{x:Math.max(0,Math.min(boardSize-1,escape.x)),y:Math.max(1,Math.min(boardSize-2,escape.y))});
        }
        const foe=fighting('player').sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
        const d=distance(ship,foe);
        if(d<duelMin){
          const open={x:Math.round(ship.x+(ship.x-foe.x)*1.5),y:Math.round(ship.y+(ship.y-foe.y)*1.5)};
          return moveToward(ship,{x:Math.max(0,Math.min(boardSize-1,open.x)),y:Math.max(1,Math.min(boardSize-2,open.y))});
        }
        if(d>ship.range)return moveToward(ship,foe);
        if(d>duelPrefer)return moveToward(ship,{x:Math.round((ship.x+foe.x)/2),y:Math.round((ship.y+foe.y)/2)});
        const side=ship.maneuverDir||1;ship.maneuverDir=-side;
        return moveToward(ship,{x:Math.min(boardSize-2,ship.x+1),y:Math.max(1,Math.min(boardSize-2,ship.y+side*2))});
      }
      // Конвой уничтожен: охранение больше не связано строем и атакует отряд.
      if(!transport){
        if(ship.vesselClass==='destroyer'){
          const DD=D.ddDoctrine;
          const cruiser=fighting('player').filter(p=>p.vesselClass==='cruiser').sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
          if(ship.torpedoes>0&&player){
            if(!ship.huntReported){ship.huntReported=true;report('Охранение больше не связано конвоем — эсминцы идут в торпедную атаку на отряд.','mate',reporterNames.lookout,'enemy');}
            return moveToward(ship,player);
          }
          if(cruiser&&distance(ship,cruiser)<cellsForKm(DD.standoffFromCruisersKm)){
            const escape={x:Math.min(boardSize-1,Math.max(0,Math.round(ship.x+(ship.x-cruiser.x)*1.4))),y:Math.min(boardSize-1,Math.max(0,Math.round(ship.y+(ship.y-cruiser.y)*1.4)))};
            return moveToward(ship,escape);
          }
          if(player.vesselClass==='destroyer')return moveToward(ship,player);
          return moveToward(ship,{x:boardSize-1,y:ship.y});
        }
        return moveToward(ship,player);
      }
      const playerD=distance(ship,player);
      // Эсминец держится у конвоя и не лезет под крейсерский огонь без нужды в торпедной атаке.
      if(ship.vesselClass==='destroyer'&&transport){
        const bait=fighting('player').find(p=>p.vesselClass==='destroyer'&&p.missionBehavior==='divert'&&p.torpedoes>=0&&distance(ship,p)<=cellsForKm(9));
        if(bait&&distance(bait,transport)>cellsForKm(4)){
          if(!ship.baitChaseReported){ship.baitChaseReported=true;report(`${ship.name}: русский миноносец уводит охранение с конвоя — преследую.`,'mate',reporterNames.lookout,'enemy');}
          return moveToward(ship,bait);
        }
        const threatened=distance(player,transport)<=cellsForKm(3);
        const cruiser=fighting('player').filter(p=>p.vesselClass==='cruiser').sort((a,b)=>distance(ship,a)-distance(ship,b))[0];
        const cruiserD=cruiser?distance(ship,cruiser):Infinity;
        const dangerClose=cruiser&&cruiserD<=cellsForKm(D.ddDoctrine.standoffFromCruisersKm);
        const insideCruiserRange=cruiser&&cruiserD<=cruiser.range;
        if((dangerClose||insideCruiserRange)&&!(threatened&&ship.torpedoes>0)){
          const escape={x:Math.min(boardSize-1,Math.max(0,Math.round(ship.x+(ship.x-cruiser.x)*1.4))),y:Math.min(boardSize-1,Math.max(0,Math.round(ship.y+(ship.y-cruiser.y)*1.4)))};
          return moveToward(ship,escape);
        }
        if(!threatened){const escortPoint={x:Math.max(0,transport.x-4),y:Math.max(1,Math.min(boardSize-2,transport.y+(ship.id==='e1'?-3:3)))};return moveToward(ship,escortPoint);}
      }
      const desperate=!!transport&&distance(player,transport)<=cellsForKm(3);
      if(ship.torpedoes>0&&desperate&&playerD>ship.torpedo.range){return moveToward(ship,player);}
      if(playerD<=ship.range+4){
        // Короткий ложный заход, затем отход; цель — вынудить русский отряд отвернуть от транспортов.
        const side=ship.maneuverDir||1;ship.maneuverDir=-side;
        if(desperate&&ship.torpedo&&playerD>ship.torpedo.range)return moveToward(ship,player);
        const feint={x:Math.min(boardSize-2,ship.x+1),y:Math.max(1,Math.min(boardSize-2,ship.y+side*3))};
        return moveToward(ship,feint);
      }
      // На свободном пространстве сближения нет: охранение сохраняет строй у конвоя.
      return moveToward(ship,{x:Math.max(0,transport.x-4),y:transport.y});
    }};
  }
  function prepareMovement() {
    const leader=flagship();
    if(state.formation==='loose'&&leader?.alive)for(const ship of alive('player'))if(ship.id!==leader.id){
      const lost=distance(ship,leader)>D.formation.signalRangeCells;
      if(lost&&!ship.signalLost)report(`${ship.name}: флажный сигнал вне видимости — корабль продолжает прежний курс и действует самостоятельно.`,'mate',reporterNames.lookout,'problems');
      if(!lost&&ship.signalLost)report(`${ship.name}: флагман снова в пределах видимости, управление восстановлено.`,'nav',reporterNames.navigator,'own');
      ship.signalLost=lost;
    }
    const movers=alive().sort((a,b)=>(a.id===state.flagshipId?-1:b.id===state.flagshipId?1:0)).map(ship=>{
      ship.movedCellsThisTurn=0;ship.immobileThisTurn=false;ship.fireQueueMs=undefined;
      if(ship.battery){ship.suppressedThisTurn=ship.suppressedTurns>0;if(ship.suppressedTurns>0)ship.suppressedTurns--;}
      const movingOrder=ship.side==='player'?order(ship.id):null;
      const endMode=movingOrder&&onRouteEndMode(movingOrder);
      const loitering=!!(movingOrder&&routeIsExhausted(movingOrder)&&!isFormationFollower(ship)&&(endMode==='circulate'||endMode==='hold'));
      ship.maneuvering=ship.side==='player'?(movingOrder.route.slice(movingOrder.next||0).length>1||loitering):!ship.objective&&!ship.battery;
      if(ship.grounded||ship.deadInWater){ship.immobileThisTurn=true;ship.speedKnots=0;ship.speed=0;return {ship,steps:0,travelled:0,move:()=>false};}
      // Поломка больше не сажает «намертво»: лишь краткое ограничение хода.
      if(ship.disabledTurns>0){ship.disabledTurns--;ship.speedKnots=Math.max(speedFloor(ship), Math.round(ship.speedKnots*0.7));ship.speed=cellsForKnots(ship.speedKnots);}
      clampShipSpeed(ship);
      const planned=movementPlan(ship);
      // Отделившийся корабль идёт на 0.6 хода; остальные шаги — stepsForTurn, та же формула, что у прогноза.
      if(!ship.detached&&!ship.surrendered)planned.steps=stepsForTurn(ship, ship.side==='player'?order(ship.id):null);
      return {ship,...planned,travelled:0};
    });
    state.turnMovers=movers;return movers;
  }
  function beginMovementTimeline(movers){
    const duration=pace(D.animation.turnMs);
    state.movementTimeline={duration,elapsed:0};
    for(const mover of movers){mover.timelineSteps=mover.steps;mover.nextStep=0;mover.stepInterval=mover.steps?duration/mover.steps:0;mover.nextStepAt=0;}
  }
  function advanceMovementTo(movers,elapsed){
    const duration=state.movementTimeline.duration;
    for(const mover of movers)while(mover.nextStep<mover.timelineSteps&&mover.nextStepAt<=elapsed+.5){
      const ship=mover.ship,from=visualPosition(ship);
      if(mover.move()){
        mover.travelled++;ship.movedCellsThisTurn=mover.travelled;
        startVisualMotion(ship,from,mover.stepInterval);
      }
      mover.nextStep++;
      mover.nextStepAt=mover.timelineSteps?duration*mover.nextStep/mover.timelineSteps:Infinity;
    }
  }
  function finishSkippedMovement(movers){
    for(const mover of movers)while(mover.nextStep<mover.timelineSteps){
      if(mover.move()){mover.travelled++;mover.ship.movedCellsThisTurn=mover.travelled;}
      mover.nextStep++;
    }
    for(const mover of movers)mover.ship.visualMotion=null;
    state.movementTimeline.elapsed=state.movementTimeline.duration;draw();
  }
  async function animateMovementSlice(movers,slice){
    const timeline=state.movementTimeline,duration=timeline.duration;
    const start=duration*slice/D.salvosPerTurn,end=duration*(slice+1)/D.salvosPerTurn;
    if(state.skip){finishSkippedMovement(movers);return;}
    if(end<=start){advanceMovementTo(movers,end);draw();return;}
    const wallStart=performance.now();
    await new Promise(resolve=>{
      const frame=()=>{
        if(state.skip){finishSkippedMovement(movers);resolve();return;}
        const elapsed=Math.min(end,start+performance.now()-wallStart);
        advanceMovementTo(movers,elapsed);timeline.elapsed=elapsed;draw();
        if(elapsed>=end){resolve();return;}
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    renderShipPanels();
  }
  function reportMovement(movers) {
    for(const mover of movers.filter(m=>m.ship.side==='player')){
      const s=mover.ship,o=order(s.id);
      if(s.immobileThisTurn){report(`${s.name}: ${s.deadInWater?'ход потерян — машины молчат.':'сел на мель, с места не снимается.'}`,'eng');continue;}
      if(isFormationFollower(s)){report(`${s.name}: удерживает место в строю, пройдено ${mover.travelled} клеток за ${D.turnMinutes} минут.`,'nav',reporterNames.navigator,'own');continue;}
      if(o.speed==='fast'&&mover.travelled>0){report(`${s.name}: полный ход — повышенный расход угля и нагрузка на машины.`,'eng');if(Math.random()<.14){s.speedKnots=Math.max(speedFloor(s), Math.round(s.speedKnots*0.6));s.speed=cellsForKnots(s.speedKnots);s.disabledTurns=Math.max(s.disabledTurns||0,1);report(`${s.name}: нагрев подшипников — ход временно сбавлен до ${s.speedKnots} уз.`,'eng');}}
      else {
        const blocked=mover.travelled===0&&o.route.slice(o.next||0).length>0;
        report(`${s.name}: пройдено ${mover.travelled} клеток за ${D.turnMinutes} минут. ${blocked?'Курс перекрыт — корабль обходит препятствие. ':''}${o.speed==='slow'?'Экономный ход снижает расход угля.':''}`,'nav');
      }
    }
  }
  function noteOrderChanges(){
    state.lastExecutedOrders=state.lastExecutedOrders||{};
    const speedW={slow:'экономный',cruise:'крейсерский',fast:'полный'};
    const rangeW={far:'дальняя',normal:'боя',close:'ближняя'};
    for(const s of alive('player')){
      const o=order(s.id); if(!o)continue;
      const prev=state.lastExecutedOrders[s.id];
      const bits=[];
      if(!prev||prev.heading!==s.heading)bits.push(`лёг на ${['ост','зюйд-ост','зюйд','зюйд-вест','вест','норд-вест','норд','норд-ост'][(s.heading||0)%8]}`);
      if(!prev||prev.speed!==o.speed)bits.push(`ход ${speedW[o.speed]||o.speed}`);
      if(!prev||prev.range!==o.range)bits.push(`дистанция ${rangeW[o.range]||o.range}`);
      if(!prev||prev.shell!==o.shell)bits.push(`снаряд ${o.shell==='ap'?'бронебойный':'фугасный'}`);
      if(bits.length)logEvent(!prev||prev.heading!==s.heading?'maneuver':'decision', `${journalName(s)}: ${bits.join(', ')}.`, {minute:0, shipId:s.id});
      state.lastExecutedOrders[s.id]={heading:s.heading,speed:o.speed,range:o.range,shell:o.shell};
    }
  }
  async function resolveOrders(){if(state.done||state.resolving||!state.started)return;state.resolving=true;state.skip=!!window.__CRUISERS_DEBUG__;state.flights=[];const previousSelection=state.selected;state.selected=null;update();noteOrderChanges();const playerShips=alive('player');
    // Начало хода: дымы больше не держатся — силуэт по дистанции / сближению.
    clearOpeningSmokeLocks();
    refreshContacts(true);
    warnBatteryEnvelope();
    snapshotOrders('приказ');
    // Уже вплотную без эскорта — приз до движения (иначе «дальняя» дистанция уводит с клетки).
    revealTransportProximity();
    tryTransportPrizes();
    const movers=prepareMovement(),players=playerShips;beginMovementTimeline(movers);
    // Окна огня совпадают с отрезками движения: к полной остановке залпы уже закончены.
    for(let salvo=0;salvo<D.salvosPerTurn;salvo++){
      releaseDestroyedFocus();
      const sliceFlights=[];
      const eligibleForFocus=alive('enemy').filter(t=>t.contactLevel>=2&&players.some(s=>distance(s,t)<=rangeLimit(s,order(s.id).range)));
      const sharedFocus=squadronFocusTarget(eligibleForFocus)||(state.doctrine==='screen'?selectTarget(eligibleForFocus,players[0]):null);
      revealTransportProximity();
      for(const s of players){if(!s.alive||s.grounded||s.deadInWater||s.surrendered)continue;const o=order(s.id);
        // В упор к транспорту — всегда бьём/берём его, даже если приоритет был «эскорт».
        const pointBlankTransport=adjacentObjectiveTransport(s);
        if(pointBlankTransport){
          pointBlankTransport.contactLevel=3;
          const covered=transportEscortCover(pointBlankTransport).length>0;
          // Без прикрытия эскорта предпочитаем приз; с прикрытием — расстрел в упор.
          if(!covered){
            tryTransportPrizes();
            if(!pointBlankTransport.alive)continue;
          }
          if(o.weapon==='torpedo'&&salvo===0&&s.torpedoes>0&&inTorpedoArc(s,pointBlankTransport)&&distance(s,pointBlankTransport)<=(s.torpedo?.range||0)){
            sliceFlights.push(shoot(s,pointBlankTransport,'torpedo','he',firingDelay(s)));
          }else{
            const mode=o.fireMode||'salvo';
            if(!(mode==='salvo'&&salvo===1))sliceFlights.push(shoot(s,pointBlankTransport,'guns',o.shell||'he',firingDelay(s)));
          }
          continue;
        }
        // Разведка и охранение почти не стреляют — их дело доклады, не дуэль. Обстрел юга — стреляет по берегу.
        const quietMission=s.missionBehavior==='scout'||s.missionBehavior==='guard';
        if(quietMission){
          const cruiserThreat=fighting('enemy').some(t=>t.vesselClass==='cruiser'&&distance(s,t)<=cellsForKm(8));
          if(cruiserThreat||s.missionBehavior==='guard'){if(salvo===0&&s.missionBehavior==='scout'){/* молчит, маневрирует */}continue;}
        }
        if(s.missionBehavior==='shore_shell')refreshShoreShellOrders(s);
        if(o.weapon==='torpedo'&&salvo===0&&s.torpedoes>0){const torpedoTarget=chooseOrderedTarget(s,fighting('enemy').filter(t=>!t.battery&&!t.surrendered&&t.contactLevel>=2&&inTorpedoArc(s,t)&&distance(s,t)<=Math.min(s.torpedo.range,rangeLimit(s,o.range))));if(torpedoTarget)sliceFlights.push(shoot(s,torpedoTarget,'torpedo','he',firingDelay(s)));}
        // Залповый — одно–два тяжёлых окна; беглый — все окна хода.
        const mode=o.fireMode||'salvo';
        if(mode==='salvo'&&salvo===1)continue;
        const max=rangeLimit(s,o.range),candidates=fighting('enemy').filter(t=>!t.surrendered&&t.contactLevel>=2&&distance(s,t)<=max),target=chooseOrderedTarget(s,candidates,sharedFocus);
        if(target)sliceFlights.push(shoot(s,target,'guns',o.shell,firingDelay(s)));else if(salvo===0)report(`${s.name}: нет опознанной цели в пределах приказа (~${(rangeLimit(s,o.range)*D.cellMeters/1000).toFixed(0)} км; дистанция боя ~${shipCombatKm(s)} км) — плутонг молчит.`,'guns',gunnerySpeaker(s),'enemy');
      }
      for(const enemy of fighting('enemy')){if(enemy.objective||(isStructure(enemy)&&!enemy.battery)||enemy.retreating||enemy.deadInWater||enemy.grounded||enemy.surrendered)continue;const target=nearestPlayer(enemy);if(!target||target.grounded||target.surrendered)continue;
        if(enemy.battery&&enemy.suppressedThisTurn){if(salvo===0)report(`${enemy.name}: батарея подавлена, орудия молчат в этом ходу.`,'guns',reporterNames.lookout,'own');continue;}
        if(enemy.battery&&salvo>=(D.combat.batterySalvosPerTurn??1))continue;
        const transport=nearestTransport(enemy);
        const DD=D.ddDoctrine;
        const dd=enemy.vesselClass==='destroyer';
        const convoyDead=!alive('enemy').some(s=>s.objective);
        const convoyThreatened=!!transport&&alive('player').some(p=>distance(p,transport)<=10);
        const inSelfDefense=distance(enemy,target)<=cellsForKm(DD.selfDefenseKm);
        const torpedoIntent=enemy.torpedoes>0&&(convoyThreatened||convoyDead||distance(enemy,target)<=cellsForKm(DD.torpedoCommitKm));
        if(torpedoIntent&&distance(enemy,target)<=enemy.torpedo.range&&salvo===0)sliceFlights.push(shoot(enemy,target,'torpedo','he',firingDelay(enemy)));
        const openFire=!dd
          ||target.vesselClass==='destroyer'
          ||target.objective
          ||(convoyThreatened&&distance(enemy,target)<=cellsForKm(DD.gunDuelMaxKm))
          ||inSelfDefense;
        // Лёгкий QF миноносцев: практическая точность ~4–4.5 км (12-pdr/6-pdr, 75+47 мм).
        const ddReach=cellsForKm(D.combat.ddEffectiveGunKm||4.5);
        const gunReach=enemy.vesselClass==='destroyer'?Math.min(enemy.range,ddReach):enemy.range;
        // Японские эсминцы — чаще беглый; крейсера — залпы (пропуск среднего окна).
        const enemyMode=enemy.vesselClass==='destroyer'?'rapid':'salvo';
        if(enemyMode==='salvo'&&salvo===1)continue;
        if(openFire&&distance(enemy,target)<=gunReach){
          const enemyAmmo=target.armor>=2||target.battery?'ap':'he';
          sliceFlights.push(shoot(enemy,target,'guns',enemyAmmo,firingDelay(enemy)));
        }
      }
      state.flights=sliceFlights;
      await Promise.all([animateMovementSlice(movers,salvo), Promise.all(sliceFlights)]);
      await updateContacts();
    }
    for(const mover of movers)mover.ship.visualMotion=null;
    draw();
    reportMovement(movers);applyEndOfTurnDamage();issueRecommendations();
    for(const enemy of alive('enemy'))if(enemy.retreating&&!enemy.crippled&&!enemy.grounded&&!enemy.surrendered&&Math.random()<.08){
      enemy.retreating=false;
      const before=enemy.hp;
      enemy.hp=Math.min(enemy.maxHp,enemy.hp+2);
      recordHpDelta(enemy, enemy.hp-before, 'временный ремонт (ИИ)');
      report(`${enemy.name} вернулся в линию после короткого ремонта.`,'mate',reporterNames.flag,'enemy');
    }
    snapshotOrders('итог хода');
    publishReports();
    state.turn++;
    state.reportTurn=state.turn;
    const waves=Array.isArray(D.reinforcementWaves)?D.reinforcementWaves:[];
    const nextWave=waves.find(w=>(w.turn??w)===state.turn+1);
    if(nextWave)report(`Радиоперехват: с норда подходит ${nextWave.name?`«${nextWave.name}»`:'крейсер'}. Ожидаем через ход.`,'contact',reporterNames.lookout,'contacts');
    const wave=waves.find(w=>(w.turn??w)===state.turn);
    if(wave){
      const used=new Set(state.ships.filter(s=>s.side==='enemy').map(s=>s.name));
      const spec=wave.name
        ?{...structuredClone(D.ships.izumi),...wave.stats,name:`Крейсер «${wave.name}»`,className:wave.className,vesselClass:'cruiser',short:wave.name[0],portrait:D.portraits.enemyCruiser}
        :randomEnemyProfile('cruiser', used);
      const waveIndex=waves.indexOf(wave);
      const spawnX=22-waveIndex*2, spawnY=0;
      state.ships.push({...spec,id:'reinforce-'+waveIndex,designSpeed:spec.speedKnots,kind:'reinforcement',x:spawnX,y:spawnY,speed:cellsForKnots(spec.speedKnots),range:cellsForKm(spec.rangeKm),maxHp:spec.hp,alive:true,torpedoes:0,disabledTurns:0,retreating:false,contactLevel:1,smokeLockUntil:state.turn,zoneHits:{},routeIndex:0,fireTurns:0,steeringLost:0,magazinePenalty:0,rangefinderTurns:0,signalLostTurns:0,heading:2,turnCooldown:0,wake:[],movedCellsThisTurn:0,immobileThisTurn:false,crippled:false,grounded:false});
      snapUnitsToTerrain();
      report(`Сигнальщики с норда: дымы «${wave.name||spec.name}» (${wave.note||wave.className||'крейсер'}) — чем дольше бой, тем тяжелее калибр.`,'contact',reporterNames.lookout,'contacts');
      logEvent('contact', `С норда дымы «${wave.name||journalName(spec)}».`, {minute:0});
    }
    state.resolving=false;state.skip=false;state.flights=[];
    if(previousSelection&&alive('player').some(s=>s.id===previousSelection))state.selected=previousSelection;
    renderReports();update();draw();checkVictory();
  }
  function hideEndMissionModal(){
    state.endConfirmVisible=false;
    const modal=$('endMissionModal'); if(modal)modal.classList.add('hidden');
  }
  function showEndMissionModal(mode){
    const modal=$('endMissionModal'); if(!modal)return;
    const title=$('endMissionTitle'), text=$('endMissionText'), finishBtn=$('endMissionFinishBtn'), stayBtn=$('endMissionStayBtn'), withdrawBtn=$('endMissionWithdrawBtn');
    const living=operationalPlayerShips();
    const inZone=living.filter(shipIsExtracted).length;
    const flag=flagship();
    const stragglers=living.filter(s=>flag&&s.id!==flag.id&&!shipIsExtracted(s));
    state.endConfirmVisible=true;
    modal.classList.remove('hidden');
    modal.dataset.mode=mode;
    if(mode==='ready'){
      if(title)title.textContent=primaryObjectiveDone()?'Отряд в зоне отхода':'Рапорт из зоны отхода';
      if(text)text.textContent=primaryObjectiveDone()
        ?`Главная задача выполнена. Все живые корабли (${inZone}/${living.length}) в зелёной зоне. Завершить операцию — или остаться и снова выйти ради батареи, эсминцев и престижа?`
        :`Конвой сорвать не удалось, но отряд (${inZone}/${living.length}) собран в зоне отхода. Можно свернуть операцию с докладом или остаться и искать иной ущерб.`;
      if(finishBtn){finishBtn.classList.remove('hidden');finishBtn.textContent='Завершить операцию';}
      if(stayBtn){stayBtn.classList.remove('hidden');stayBtn.textContent='Остаться в районе';}
      if(withdrawBtn)withdrawBtn.classList.add('hidden');
    }else if(mode==='flagship'){
      const names=stragglers.map(s=>s.name).join(', ')||'остальные корабли';
      if(title)title.textContent='Флагман в зоне отхода';
      if(text)text.textContent=`«${flag?.name||'Флагман'}» уже в зелёной зоне, но вне её ещё: ${names}. Если завершить сейчас — эти корабли останутся под огнём и риском гибели. Можно дать всему отряду курс на отход или остаться в районе.`;
      if(finishBtn){finishBtn.classList.remove('hidden');finishBtn.textContent='Завершить, бросив остальных';}
      if(stayBtn){stayBtn.classList.remove('hidden');stayBtn.textContent='Остаться в районе';}
      if(withdrawBtn){withdrawBtn.classList.remove('hidden');withdrawBtn.textContent='Всему отряду — уходить';}
    }else{
      if(title)title.textContent='Конвой сорван';
      if(text)text.textContent='Главная задача выполнена. Выберите: полный отход в зелёную зону; остаться ради второстепенных (батарея, склады, пост, маяк); или вести дальнюю дуэль с крейсерами противника.';
      if(finishBtn)finishBtn.classList.add('hidden');
      if(stayBtn){stayBtn.classList.remove('hidden');stayBtn.textContent='Остаться ради второстепенных';}
      if(withdrawBtn){withdrawBtn.classList.remove('hidden');withdrawBtn.textContent='Завершить задачу и уходить';}
      const duelBtn=$('endMissionDuelBtn');
      if(duelBtn){duelBtn.classList.remove('hidden');duelBtn.textContent='Вести бой с крейсерами противника';}
    }
    if(mode!=='offer'){
      const duelBtn=$('endMissionDuelBtn');
      if(duelBtn)duelBtn.classList.add('hidden');
    }
  }
  function orderCruiserDuel(){
    state.endOfferDeferred=true;
    state.secondaryStay=true;
    state.cruiserDuel=true;
    state.postMissionWithdrawn=false;
    state.flagshipEndOffered=true;
    hideEndMissionModal();
    const foes=fighting('enemy').filter(e=>e.vesselClass==='cruiser'||(!e.objective&&!isStructure(e)&&e.armor>=1));
    const focus=averagePoint(foes)||averagePoint(fighting('enemy').filter(e=>!e.objective&&!isStructure(e)))||{x:20,y:16};
    const leader=flagship();
    const standoff={
      x:Math.max((leader?.x||4)+4, Math.min(focus.x-cellsForKm(D.combat.duelPreferKm||6.5), boardSize-6)),
      y:Math.max(2, Math.min(boardSize-3, focus.y))
    };
    for(const ship of operationalPlayerShips()){
      const o=order(ship.id); if(!o)continue;
      o.withdrawToZone=false; ship.autoWithdraw=false;
      if(ship.vesselClass==='destroyer'){
        o.duty='escort'; o.speed='fast'; o.range='far'; o.weapon='guns'; o.targetMode='escort';
        o.damageControl='withdraw'; o.shell='he'; o.route=[]; o.next=0;
        continue;
      }
      o.duty=ship.id===state.flagshipId?'individual':'formation';
      o.speed='cruise'; o.range='far'; o.shell='ap'; o.weapon='guns';
      o.targetMode='escort'; o.damageControl='manual'; o.fireMode='salvo';
      if(ship.id===state.flagshipId){
        o.route=[standoff, {x:Math.max(standoff.x, focus.x-cellsForKm((D.combat.duelPreferKm||6.5)+1)), y:standoff.y}];
        o.next=0;
      }else{o.route=[]; o.next=0;}
    }
    state.doctrine='flank';
    report('Флагман: конвой сорван — переходим к дальней дуэли с крейсерами. Держать дистанцию, бронебойный, не наползать.','mate',reporterNames.flag,'problems');
    logEvent('decision', 'Принято решение: дальняя дуэль с крейсерами противника.', {minute:0, shipId:state.flagshipId});
    update();draw();
  }
  function orderEmergencyWithdraw(){
    if(state.done||state.resolving||!state.started)return;
    orderSquadronWithdraw(true);
  }
  function confirmEndMission(){
    if(state.done||state.resolving)return;
    const mode=$('endMissionModal')?.dataset?.mode||'';
    if(mode==='flagship'){
      hideEndMissionModal();
      report('Флагман: завершаю операцию с флагманом в зоне отхода. Корабли вне зоны остаются на свой страх.','mate',reporterNames.flag,'problems');
      finish(missionEndOutcome());
      return;
    }
    if(!allHealthyExtracted()&&!allLivingExtracted()){
      report('Флагман: завершать рано — не все здоровые корабли в зоне отхода.','mate',reporterNames.flag,'problems');
      hideEndMissionModal();
      return;
    }
    hideEndMissionModal();
    finish(missionEndOutcome());
  }
  function deferEndMission(){
    state.endOfferDeferred=true;
    state.secondaryStay=true;
    state.cruiserDuel=false;
    state.flagshipEndOffered=true;
    hideEndMissionModal();
    report('Флагман: остаёмся в районе — ищем второстепенные цели. Автозавершение отключено, пока снова не прикажете уходить.','mate',reporterNames.flag,'problems');
    logEvent('decision', 'Флагман: остаёмся в районе.', {minute:0, shipId:state.flagshipId});
    update();
  }
  function orderSquadronWithdraw(emergency=false){
    state.endOfferDeferred=true;
    state.secondaryStay=false;
    state.cruiserDuel=false;
    // Командир уже распорядился ждать отряд: прибытие флагмана не повод
    // повторно перекрывать карту вопросом «бросить остальных?».
    state.flagshipEndOffered=true;
    hideEndMissionModal();
    for(const ship of operationalPlayerShips())assignFleetExit(ship);
    state.postMissionWithdrawn=true;
    logEvent('decision', emergency?'Аварийный отход: всему отряду — вест, ход полный.':'Отряду — вест, ход полный.', {minute:0, shipId:state.flagshipId});
    if(allHealthyExtracted()){
      report('Флагман: здоровые корабли уже в зоне отхода — операция закрывается.','mate',reporterNames.flag,'problems');
      finish(missionEndOutcome());
      return;
    }
    report('Флагман: всему отряду — полный ход в зону отхода («уходим»). Задание закроется, когда все здоровые корабли войдут в зелёную зону.','mate',reporterNames.flag,'problems');
    update();draw();
  }
  function checkVictory(){
    noteExtractProgress();
    const fightingShips=alive('player').filter(s=>!s.grounded&&!s.surrendered&&!s.captured&&!s.deadInWater);
    const transportsRemaining=state.ships.filter(s=>s.objective&&s.alive).length;
    const primaryFailed=state.sunk+transportsRemaining<D.objectiveTransports;
    if(!fightingShips.length){hideEndMissionModal();finish('defeat_fleet');return;}
    const convoyShips=state.ships.filter(s=>s.objective);
    const convoyLeft=convoyShips.filter(s=>s.escaped||(!s.alive&&s.x>=D.convoyExitX));
    if(!convoyShips.some(s=>s.alive)&&state.sunk<D.objectiveTransports&&convoyLeft.length){
      hideEndMissionModal();
      finish('defeat_convoy');
      return;
    }
    // Все здоровые в зоне отхода — автозавершение (не держать отряд под обстрелом в зелёной полосе).
    if(allHealthyExtracted()&&!state.secondaryStay){
      hideEndMissionModal();
      if($('missionStatus')){$('missionStatus').textContent=primaryObjectiveDone()?'ВЫПОЛНЕНА':'ЧАСТИЧНО';$('missionStatus').style.color='var(--mint)';}
      finish(missionEndOutcome());
      return;
    }
    if(allLivingExtracted()&&state.secondaryStay){
      if(!state.endConfirmVisible&&!state.resolving)showEndMissionModal('ready');
      if($('missionStatus')){$('missionStatus').textContent=primaryObjectiveDone()?'К ЗАВЕРШЕНИЮ':'ДОЛОЖИТЬ';$('missionStatus').style.color='var(--mint)';}
      return;
    }
    if(state.endConfirmVisible&&($('endMissionModal')?.dataset?.mode==='ready'||$('endMissionModal')?.dataset?.mode==='flagship')&&!flagshipExtractedWithStragglers()&&!allLivingExtracted()){
      hideEndMissionModal();
    }
    if(flagshipExtractedWithStragglers()&&!state.secondaryStay&&!state.flagshipEndOffered&&!state.endConfirmVisible&&!state.resolving){
      state.flagshipEndOffered=true;
      showEndMissionModal('flagship');
      if($('missionStatus')){$('missionStatus').textContent='ФЛАГМАН НА ОТХОДЕ';$('missionStatus').style.color='var(--gold)';}
      return;
    }
    if(primaryObjectiveDone()&&!state.endOfferDeferred&&!state.secondaryStay&&!state.convoyChoiceOffered&&!state.endConfirmVisible&&!state.resolving){
      state.convoyChoiceOffered=true;
      showEndMissionModal('offer');
      if($('missionStatus')){$('missionStatus').textContent='КОНВОЙ СОРВАН · ВЫБОР';$('missionStatus').style.color='var(--gold)';}
      return;
    }
    if(primaryFailed&&$('missionStatus')&&!state.done){$('missionStatus').textContent='ДОЛОЖИТЬ';$('missionStatus').style.color='var(--gold)';}
    else if(primaryObjectiveDone()&&$('missionStatus')&&!state.done){$('missionStatus').textContent='КОНВОЙ СОРВАН';$('missionStatus').style.color='var(--gold)';}
  }
  function hideMetaScreens(){
    ['cabinScreen','patrolScreen','baseScreen','resultModal'].forEach(id=>{const el=$(id);if(el)el.classList.add('hidden');});
  }
  function showMetaScreen(id){
    hideMetaScreens();
    document.querySelector('.app')?.classList.add('hidden');
    const el=$(id); if(el)el.classList.remove('hidden');
  }
  function outcomeCopy(outcome, score){
    if(outcome==='success'){
      const grand=score.secondaries>=2;
      return {
        title: grand?'Блестящий рейд':'Приказ выполнен',
        summary: grand?'Конвой сорван, весь отряд вышел в зону отхода, нанесён заметный побочный ущерб.':'Конвой сорван, весь живой отряд собрался в зоне отхода.',
        status:'ВЫПОЛНЕНА', color:'var(--mint)'
      };
    }
    if(outcome==='raid_report')return {title:'Доклад об ущербе',summary:'Конвой ушёл, отряд вернулся в зону отхода. Полной победы нет — в рапорте остаётся частичный ущерб и повод рискнуть ради престижа.',status:'ЧАСТИЧНО',color:'var(--gold)'};
    if(outcome==='defeat_convoy')return {title:'Конвой ушёл',summary:'Уцелевшие транспорты вышли из района. Рапорт будет скудным.',status:'ПРОВАЛЕНА',color:'var(--red)'};
    return {title:'Отряд выведен из строя',summary:'Корабли потоплены или сидят на мели и не могут продолжать операцию.',status:'ПРОВАЛЕНА',color:'var(--red)'};
  }
  function finish(outcome){
    hideEndMissionModal();
    const closing={success:'Конвой сорван. Отряд в зоне отхода. Вахта сдана.',raid_report:'Конвой полностью не сорван. Отряд вышел из района. Рапорт штабу.',defeat_convoy:'Транспорты ушли из района под берег. Задача не выполнена.',defeat_fleet:'Отряд выведен из строя. Вахта закрыта.'}[outcome]||'Операция окончена.';
    appendLog(closing);
    const escaped=outcome==='success'||outcome==='raid_report'||allLivingExtracted()||state.extractedIds.length>0;
    const score=evaluateOperationScore(escaped||outcome==='success');
    const copy=outcomeCopy(outcome, score);
    state.done=true;
    state.lastOutcome=outcome;
    state.pendingScore={...score, outcome, title:copy.title, summary:copy.summary};
    const journal=persistBattleJournal(outcome);
    state.pendingScore.journal=journal;
    $('missionStatus').textContent=copy.status;$('missionStatus').style.color=copy.color;
    if($('resultTitle'))$('resultTitle').textContent=copy.title;
    if($('resultText'))$('resultText').textContent=copy.summary;
    openCabin();
    update();draw();
  }
  function openCabin(){
    const pending=state.pendingScore; if(!pending)return;
    const rank=careerRank(career.prestige);
    const next=D.brigade.ranks.find(r=>r.need>career.prestige);
    const fmt=pts=>`${pts>0?'+':''}${pts}`;
    const lines=pending.lines.map(l=>`• ${l.label}: ${fmt(l.pts)}`).join('<br>')||'• Засчитанных трофеев нет';
    const journal=pending.journal||state.lastBattleJournal||loadLastBattleJournal();
    $('cabinTitle').textContent=pending.title;
    $('cabinLead').textContent=pending.summary||'';
    $('cabinReport').innerHTML=`${formatStaffReportHtml(journal)}<p class="staff-note"><b>К начислению на базе:</b> ${fmt(pending.total)} престижа<br>Сейчас по службе: ${rank.title} · ${career.prestige}${next?` · до «${next.title}» ещё ${Math.max(0,next.need-career.prestige-pending.total)} после базы`:''}<br>${lines}</p><button type="button" class="secondary" id="showJournalBtn">Посмотреть журнал</button><div id="watchJournal" class="hidden">${formatBattleJournalHtml(journal)}</div>`;
    const journalBtn=$('showJournalBtn');
    if(journalBtn)journalBtn.addEventListener('click',()=>{
      const box=$('watchJournal'); if(!box)return;
      box.classList.toggle('hidden');
      journalBtn.textContent=box.classList.contains('hidden')?'Посмотреть журнал':'Скрыть журнал';
    });
    showMetaScreen('cabinScreen');
  }
  function openPatrol(){
    showMetaScreen('patrolScreen');
  }
  function applyPendingAtBase(){
    const pending=state.pendingScore;
    const prevRank=careerRank(career.prestige);
    if(pending){
      career.prestige+=pending.total;
      career.operations+=1;
      career.rankId=careerRank(career.prestige).id;
      saveCareer(career);
    }
    const newRank=careerRank(career.prestige);
    const promoted=newRank.id!==prevRank.id;
    const fmt=pts=>`${pts>0?'+':''}${pts}`;
    const lines=pending?.lines?.map(l=>`• ${l.label}: ${fmt(l.pts)}`).join('<br>')||'• Засчитанных трофеев нет';
    $('baseTitle').textContent=promoted?'Производство на рейде':'Возвращение на базу';
    $('baseLead').textContent=promoted
      ? `Штаб рассмотрел рапорт. ${prevRank.title} произведён в звание «${newRank.title}».`
      : 'Рейд закрыт. Престиж зачтён, состав отряда пока прежний — расширение полномочий придёт с новыми званиями.';
    $('baseReport').innerHTML=`<b>Итог рейда</b><br>${lines}<br><br><b>Начислено:</b> ${fmt(pending?.total||0)}<br><b>Престиж:</b> ${career.prestige}<br><b>Звание:</b> ${newRank.title}`;
    state.pendingScore=null;
    showMetaScreen('baseScreen');
  }
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*boardSize,y:(e.clientY-r.top)/r.height*boardSize};}
  function canvasCell(e){const p=canvasPoint(e);return {x:Math.floor(p.x),y:Math.floor(p.y)};}
  function shipAtPoint(px,py){
    let best=null,bestD=Infinity;
    for(const s of state.ships){
      if(!s.alive)continue;
      if(s.side==='enemy'&&(s.contactLevel||0)<2)continue;
      const pos=visualPosition(s);
      const d=Math.hypot((pos.x+.5)-px,(pos.y+.5)-py);
      const reach=Math.max(0.62, tokenSpan(s)*0.62);
      if(d<=reach&&d<bestD){best=s;bestD=d;}
    }
    return best;
  }
  function mapClick(e){if(state.done||state.resolving||!state.started)return;const point=canvasPoint(e);const x=Math.floor(point.x),y=Math.floor(point.y);if(x<0||y<0||x>=boardSize||y>=boardSize)return;
    const ship=shipAtPoint(point.x,point.y);if(ship?.side==='player'){select(ship.id);return;}
    const selected=state.ships.find(s=>s.id===state.selected&&s.alive);
    if(selected&&ship?.side==='enemy'&&ship.contactLevel>=2&&canReceiveOrders(selected)){
      state.commandedTargetId=ship.id;
      if(e.shiftKey){
        const recipients=alive('player').filter(canReceiveOrders);
        for(const s of recipients){order(s.id).targetMode='specific';order(s.id).targetId=ship.id;}
        report(`Сосредоточить огонь отряда на ${ship.name}! Сигнал приняли ${recipients.length} ${plural(recipients.length,['корабль','корабля','кораблей'])}.`,'nav',reporterNames.flag,'problems');
      }else{
        const o=order(selected.id);o.targetMode='specific';o.targetId=ship.id;
        report(`${selected.name}: цель огня — ${ship.name}. Shift+клик или «Сосредоточить огонь отряда» — весь отряд.`,'nav',reporterNames.flag,'problems');
        logEvent('decision', `${journalName(selected)}: цель — ${journalName(ship)}.`, {minute:0, shipId:selected.id});
      }
      update();draw();return;
    }
    if(!selected||!canReceiveOrders(selected)||isFormationFollower(selected)||ship||isLand(x,y))return;
    const o=order(selected.id),route=o.route,next=o.next||0,last=route.length>next?route.at(-1):selected;
    const waypoint=route.findIndex((p,i)=>i>=next&&p.x===x&&p.y===y);
    if(waypoint<0&&selected.vesselClass==='destroyer'&&!chartLeg(last,{x,y})){
      report(`${selected.name}: к этой точке нет прохода по воде. Курс не изменён.`,'nav',reporterNames.navigator,'own');return;
    }
    releaseFleetExit(selected);
    if(waypoint>=0){route.splice(waypoint);order(selected.id).next=Math.min(order(selected.id).next,route.length);update();draw();return;}
    if(distance(last,{x,y})>0)route.push({x,y});update();draw();}
  $('speedOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).speed=e.target.value;update();draw();}});
  if($('routeEndOrder'))$('routeEndOrder').addEventListener('change',e=>{if(state.selected){releaseFleetExit(state.ships.find(s=>s.id===state.selected));order(state.selected).onRouteEnd=e.target.value;update();draw();}});
  if($('previewToggle'))$('previewToggle').addEventListener('change',e=>{state.previewOn=!!e.target.checked;update();draw();});
  $('rangeOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).range=e.target.value;update();draw();}});
  $('weaponOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).weapon=e.target.value;update();draw();}});
  $('shellOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).shell=e.target.value;update();draw();}});
  if($('fireModeOrder'))$('fireModeOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).fireMode=e.target.value;update();draw();}});
  $('targetOrder').addEventListener('change',e=>{if(state.selected){const o=order(state.selected);o.targetMode=e.target.value;if(e.target.value!=='specific'){o.targetId=null;if(state.commandedTargetId&&!alive('player').some(s=>order(s.id).targetId===state.commandedTargetId))state.commandedTargetId=null;}update();draw();}});
  $('flagshipOrder').addEventListener('change',e=>{const next=state.ships.find(s=>s.id===e.target.value&&s.alive&&s.side==='player');if(!next||commandDisrupted())return;const previous=flagship();if(previous&&previous.id!==next.id)order(previous.id).duty='formation';state.flagshipId=next.id;state.selected=next.id;state.disruptedFlagshipId=null;state.commandDisruptedThrough=0;report(`Флагманом назначен ${next.name}; его курс становится общим курсом отряда.`,'nav',reporterNames.flag,'problems');logEvent('decision', `Флаг перенесён на ${journalName(next)}.`, {minute:0, shipId:next.id});update();draw();});
  $('formationOrder').addEventListener('change',e=>{if(commandDisrupted())return;state.formation=e.target.value;report(`Флаг-офицер: отряду приказано перестроиться — ${$('formationOrder').selectedOptions[0].text.toLowerCase()}.`,'nav',reporterNames.flag,'problems');logEvent('maneuver', `Отряду сигнал: ${$('formationOrder').selectedOptions[0].text.toLowerCase()}.`, {minute:0, shipId:state.flagshipId});update();draw();});
  $('dutyOrder').addEventListener('change',e=>{const ship=state.ships.find(s=>s.id===state.selected);if(!ship||!canReceiveOrders(ship))return;releaseFleetExit(ship);order(ship.id).duty=e.target.value;report(e.target.value==='escort'?`${ship.name}: назначено сопровождение флагмана на охранном пеленге.`:e.target.value==='individual'?`${ship.name}: корабль отделён для самостоятельного задания.`:`${ship.name}: возвращается в общий строй.`,'nav',reporterNames.flag,'problems');logEvent('maneuver', `${journalName(ship)}: ${e.target.value==='individual'?'отдельный курс':'место в строю'}.`, {minute:0, shipId:ship.id});update();draw();});
  $('damageOrder').addEventListener('change',e=>{if(state.selected){order(state.selected).damageControl=e.target.value;if(e.target.value==='manual')state.ships.find(s=>s.id===state.selected).autoWithdraw=false;update();draw();}});
  $('groupFocusBtn').addEventListener('click',()=>{if(!state.selected)return;const target=state.ships.find(s=>s.id===order(state.selected).targetId&&s.alive);if(!target)return;const recipients=alive('player').filter(canReceiveOrders);for(const ship of recipients){order(ship.id).targetMode='specific';order(ship.id).targetId=target.id;}report(`Флагом передано приказание сосредоточить огонь на ${target.name}; сигнал приняли ${recipients.length} корабля.`,'nav',reporterNames.flag,'problems');logEvent('decision', `Отряду сигнал: сосредоточить огонь на ${journalName(target)}.`, {minute:0, shipId:state.flagshipId});update();draw();});
  $('clearFocusBtn').addEventListener('click',()=>{if(!state.selected)return;const current=order(state.selected),oldTarget=current.targetId;for(const ship of alive('player'))if(canReceiveOrders(ship)&&(oldTarget?order(ship.id).targetId===oldTarget:ship.id===state.selected)){order(ship.id).targetMode='doctrine';order(ship.id).targetId=null;}report('Особый приоритет отменён на кораблях, принявших сигнал; приказ возвращён к доктрине совета.','nav',reporterNames.flag,'problems');update();draw();});
  document.querySelectorAll('input[name="doctrine"]').forEach(input=>input.addEventListener('change',updateCouncilAdvice));
  document.querySelectorAll('input[name="ddMission"]').forEach(input=>input.addEventListener('change',updateCouncilAdvice));
  $('beginBattleBtn').addEventListener('click',beginBattle);
  if($('endMissionFinishBtn'))$('endMissionFinishBtn').addEventListener('click',confirmEndMission);
  if($('endMissionStayBtn'))$('endMissionStayBtn').addEventListener('click',deferEndMission);
  if($('endMissionWithdrawBtn'))$('endMissionWithdrawBtn').addEventListener('click',()=>orderSquadronWithdraw());
  if($('endMissionDuelBtn'))$('endMissionDuelBtn').addEventListener('click',orderCruiserDuel);
  if($('withdrawMissionBtn'))$('withdrawMissionBtn').addEventListener('click',()=>{if(state.done||state.resolving||!state.started)return;orderSquadronWithdraw();});
  if($('emergencyWithdrawBtn'))$('emergencyWithdrawBtn').addEventListener('click',orderEmergencyWithdraw);
  $('clearRouteBtn').addEventListener('click',()=>{if(state.selected){releaseFleetExit(state.ships.find(s=>s.id===state.selected));order(state.selected).route=[];order(state.selected).next=0;update();draw();}});
  $('undoRouteBtn').addEventListener('click',()=>{if(state.selected){releaseFleetExit(state.ships.find(s=>s.id===state.selected));const o=order(state.selected);o.route.pop();o.next=Math.min(o.next,o.route.length);update();draw();}});
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();const ship=state.ships.find(s=>s.id===state.selected&&s.alive);if(ship&&canReceiveOrders(ship)&&!isFormationFollower(ship)){releaseFleetExit(ship);const o=order(ship.id);o.route.pop();o.next=Math.min(o.next,o.route.length);update();draw();}});
  $('executeBtn').addEventListener('click',resolveOrders);
  if($('restartBtn'))$('restartBtn').addEventListener('click',reset);
  if($('cabinToPatrolBtn'))$('cabinToPatrolBtn').addEventListener('click',openPatrol);
  if($('cabinToBaseBtn'))$('cabinToBaseBtn').addEventListener('click',applyPendingAtBase);
  if($('cabinReplayBtn'))$('cabinReplayBtn').addEventListener('click',reset);
  if($('patrolBackCabinBtn'))$('patrolBackCabinBtn').addEventListener('click',()=>{if(state.pendingScore)openCabin();else reset();});
  if($('patrolToBaseBtn'))$('patrolToBaseBtn').addEventListener('click',applyPendingAtBase);
  if($('patrolStubContactBtn'))$('patrolStubContactBtn').addEventListener('click',()=>{
    const note=$('patrolScreen')?.querySelector('.meta-lead');
    if(note)note.textContent='Северный фарватер пока закрыт туманом штабных карт. Следующий тактический сценарий подключим сюда отдельным фрагментом.';
  });
  if($('baseNewRaidBtn'))$('baseNewRaidBtn').addEventListener('click',reset);
  if($('baseReplayBtn'))$('baseReplayBtn').addEventListener('click',reset);
  canvas.addEventListener('click',mapClick);window.addEventListener('resize',resize);
  canvas.addEventListener('mousemove',e=>{if(state.done||state.resolving)return;const c=canvasCell(e);if(c.x<0||c.y<0||c.x>=boardSize||c.y>=boardSize)return;state.hover=c;draw();});
  canvas.addEventListener('mouseleave',()=>{state.hover=null;draw();});
  if($('paceSelect'))$('paceSelect').addEventListener('change',e=>{state.pace=Number(e.target.value)||1;update();});
  if($('skipBtn'))$('skipBtn').addEventListener('click',()=>{if(state.resolving){state.skip=true;update();}});
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){state.selected=null;update();draw();return;}
    if(e.code==='Space'&&!(e.target&&e.target.closest&&e.target.closest('input,select,button,textarea'))){e.preventDefault();if(state.resolving)state.skip=true;else resolveOrders();}
  });
  resize();reset();
  // Точка доступа для автотестов: активируется только при установленном до загрузки флаге window.__CRUISERS_DEBUG__.
  if(window.__CRUISERS_DEBUG__)window.__CRUISERS_DEBUG__={state,resolveOrders,select,order,beginBattle,reset,ships:()=>state.ships,loadLastBattleJournal,persistBattleJournal,analyzeBattleAnomalies,formatBattleJournalHtml,formatStaffReportHtml,checkVictory,confirmEndMission,orderSquadronWithdraw,allLivingExtracted,allHealthyExtracted,operationalPlayerShips,shipIsExtracted,flagshipExtractedWithStragglers,lightGunVsArmor,applyGunDamageForTest,projectCourse,headingStepOn,isLand};
})();
