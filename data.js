// Баланс и состав миссии вынесены сюда для быстрой настройки.
window.GAME_DATA = {
  mapSize: 20,
  gridScale: 2, // каждая логическая клетка делится на две малые клетки по 500 м
  cellMeters: 500,
  turnMinutes: 5,
  // ~6 миль ≈ 11 км: дымы и силуэты уже читаются; имена — ближе.
  spottingKm: 18,
  identifyKm: 11,
  confirmKm: 6,
  salvosPerTurn: 3,
  reinforcementTurn: 4,
  // Сначала слабые/старые, затем броненосные с дальним калибром — русским нельзя тянуть.
  reinforcementWaves: [
    { turn: 4, name: 'Касаги', className: 'тип «Касаги» · бронепалубный', stats: { hp: 20, armor: 1, speedKnots: 22, rangeKm: 9, damage: 2 }, note: 'раннее подкрепление — лёгкий крейсер' },
    { turn: 6, name: 'Ниссин', className: 'тип «Касуга» · броненосный', stats: { hp: 26, armor: 2, speedKnots: 20, rangeKm: 10, damage: 2 }, note: 'средний эшелон — 8-дм, но не самый дальний' },
    { turn: 9, name: 'Асама', className: 'тип «Асама» · броненосный', stats: { hp: 32, armor: 2, speedKnots: 21, rangeKm: 12, damage: 3 }, note: 'тяжёлое подкрепление — бьёт дальше и тяжелее' }
  ],
  objectiveTransports: 2,
  convoyExitX: 39,
  // Разгрузка конвоя у береговой батареи: транспорт на это время неподвижен и уязвим.
  convoy: { unloadTurns: 3 },
  shellTypes: {
    ap: { name: 'Бронебойный', reportName: 'бронебойный снаряд', short: 'ББ' },
    he: { name: 'Фугасный', reportName: 'фугасный снаряд', short: 'ФУГ' }
  },
  // Режим артиллерийского огня: залп = пан или пропал; беглый = частые мелкие повреждения.
  fireModes: {
    salvo: {
      name: 'Залповый',
      short: 'ЗАЛП',
      hitPenaltyFaces: 1,
      damageMult: 1.7,
      damageBonus: 1,
      nearMissChipChance: 0,
      fireChanceMult: 0.75,
      rangingExtra: 0
    },
    rapid: {
      name: 'Беглый',
      short: 'БЕГЛ',
      hitPenaltyFaces: 0,
      damageMult: 0.55,
      damageCap: 2,
      // Осколки копятся, но не должны топить миноносец за 2–3 хода одними близкими разрывами.
      nearMissChipChance: 0.48,
      heNearMissBonus: 0.1,
      fireChanceMult: 1.25,
      rangingExtra: 0
    }
  },
  // Темп анимации исполнения приказов. Множитель задаётся игроком в интерфейсе.
  animation: { turnMs: 24000, reportMs: 700, shotMs: 620, splashMs: 800, hitMs: 720, speeds: [1, 2, 4] },
  // Интервалы между видимыми выстрелами: эсминцы перезаряжаются чаще,
  // крейсера и береговая батарея делают более редкие тяжёлые залпы.
  gunnery: {
    cruiser: { firstShotMs: 650, intervalMinMs: 700, intervalMaxMs: 1250 },
    destroyer: { firstShotMs: 320, intervalMinMs: 330, intervalMaxMs: 680 },
    battery: { firstShotMs: 1800, intervalMinMs: 2400, intervalMaxMs: 3400 }
  },
  // Курс и циркуляция: шаг строго по восьми румбам, поэтому диагональ не даёт прибавки хода.
  // turnCost — сколько клеток нужно пройти на смену румба; waypointReach — радиус достижения точки курса.
  // separationCells — минимальная дистанция между чужими боевыми кораблями (не «наползать»).
  movement: { headingMode: true, turnCost: { warship: 1, transport: 2 }, waypointReach: 1, separationCells: 2 },
  // Интервалы строя и радиус связи при самостоятельном движении.
  formation: { spacingCells: 2, signalRangeCells: 16 },
  course: {
    previewHorizonTurns: 6,
    onRouteEndDefault: 'circulate',
    loiter: { radiusCells: 2, turnEverySteps: 2 }
  },
  avoidance: {
    friendlySeparationCells: 1,
    preferStarboard: true,
    passAstern: true,
    reportEvade: true
  },
  scenario: { startClock: '10:00', area: 'Жёлтое море, район пролива', journalSpanMinutes: 10 },
  // Веса зон. Фугас не бьёт под воду. Руль редок; кормовой сектор в упор умножает кормовые зоны.
  hitZones: {
    sternAspectKm: 3,
    sternAspectRhumbs: 1,
    sternAspectMult: 3,
    cruiser: {
      he: [['надстройки',23],['борт выше ватерлинии',20],['дымовая труба',14],['носовая башня',8],['кормовая башня',8],['машинное отделение',7],['мостик',6],['дальномер',4],['погреб боезапаса',3],['руль',2],['борт ниже ватерлинии',0]],
      ap: [['носовая башня',16],['кормовая башня',16],['машинное отделение',18],['погреб боезапаса',12],['надстройки',10],['борт выше ватерлинии',8],['мостик',6],['дымовая труба',5],['борт ниже ватерлинии',5],['дальномер',2],['руль',2]],
      torpedo: [['борт ниже ватерлинии',50],['машинное отделение',25],['руль',15],['погреб боезапаса',10]]
    },
    destroyer: {
      he: [['надстройки',18],['дымовая труба',16],['кочегарка',18],['носовое орудие',14],['борт выше ватерлинии',14],['кормовое орудие',12],['мостик',5],['погреб боезапаса',3],['руль',3],['борт ниже ватерлинии',0]],
      ap: [['кочегарка',22],['носовое орудие',14],['кормовое орудие',12],['борт выше ватерлинии',12],['надстройки',10],['погреб боезапаса',10],['борт ниже ватерлинии',8],['дымовая труба',6],['мостик',3],['руль',3]],
      torpedo: [['борт ниже ватерлинии',55],['кочегарка',25],['руль',12],['погреб боезапаса',8]]
    },
    transport: {
      he: [['надстройки',30],['борт выше ватерлинии',24],['дымовая труба',22],['машинное отделение',16],['мостик',8],['руль',2],['борт ниже ватерлинии',0]],
      ap: [['машинное отделение',28],['надстройки',20],['борт выше ватерлинии',18],['дымовая труба',12],['борт ниже ватерлинии',12],['мостик',8],['руль',2]],
      torpedo: [['борт ниже ватерлинии',60],['машинное отделение',28],['руль',12]]
    }
  },
  // Шпангоуты только своих: носовой перпендикуляр — большее число, корма — меньшее, машины постоянны.
  frameCharts: {
    cruiser: {
      'носовая башня':[88,90],'носовое орудие':[84,86],'мостик':[72,76],'дальномер':[74,74],
      'надстройки':[64,70],'погреб боезапаса':[78,82],'дымовая труба':[52,58],
      'машинное отделение':[40,48],'кочегарка':[36,42],'борт выше ватерлинии':[44,50],
      'борт ниже ватерлинии':[38,44],'кормовая башня':[12,16],'кормовое орудие':[8,12],'руль':[2,6]
    },
    destroyer: {
      'носовое орудие':[44,48],'мостик':[36,40],'дальномер':[38,38],'надстройки':[30,34],
      'погреб боезапаса':[40,42],'дымовая труба':[26,30],'кочегарка':[20,24],
      'машинное отделение':[18,22],'борт выше ватерлинии':[22,28],'борт ниже ватерлинии':[16,20],
      'кормовое орудие':[8,12],'руль':[2,4]
    }
  },
  // Секторы обстрела: огонь на нос или корму лишается успешных граней; торпеды требуют сектора по носу.
  arcs: { endOnPenaltyFaces: 1, torpedoRumbes: 1 },
  // Аварийный ремонт: эффект партии одинаков; под огнём прирост съедают новые попадания.
  repair: {
    limit: 6,
    hpPerTurn: 2,
    // Оценка «вне зоны» для советов/автоотхода (не режет сам ремонт).
    safeDistanceCells: 12,
    combatPatchDistanceCells: 8,
    combatPatchFloodChance: 0.75,
    withdrawProgressEveryTurn: true,
    // Если затопление снижено пластырем — отменить таймер гибели.
    cancelSinkFlooding: 3
  },
  // Дистанция боя ближе 10 км: вне неё попадания редки (шестёрка / две шестёрки).
  combat: {
    // Эффективная дистанция боя сценария (уверенный огонь).
    effectiveCombatKm: 6,
    closeKm: 3,
    // Дальше extreme — почти лотерея (две шестёрки).
    extremeKm: 9,
    duelMinKm: 4,
    duelPreferKm: 6.5,
    torpedoThreatKm: 4,
    // Практическая дистанция точного огня миноносцев (12-pdr / 6-pdr / 75+47 мм).
    ddEffectiveGunKm: 4.5,
    // 8-дм старого образца: тяжело, но недалеко и редко.
    // 10-дм устаревшие: зона дальше, уверенный огонь лишь от середины; залпы реже корабельных.
    batteryCombatKm: 5.5,
    batteryRangeKm: 10,
    batterySalvosPerTurn: 1,
    batteryOuterNeedDoubleKm: 8.5,
    // Пристрелка: очки за залп; быстрая цель замедляет набор (обратно скорости).
    rangingGainInCombat: 0.85,
    rangingGainLong: 0.4,
    rangingRefSpeedKnots: 12,
    rangingUnlockFaceAt: [2.5, 5, 8],
    // Транспорт: 1 прямое попадание или 3 близких разрыва ФУГ — выход из строя.
    transportFragToKill: 3,
    // В упор / абордаж: клетки Чебышёва и км.
    transportPointBlankCells: 2,
    transportPrizeCells: 1,
    transportEscortCoverKm: 3,
    // Крейсер по узкому силуэту миноносца на средней/дальней — труднее накрыть.
    cruiserVsDdSilhouetteMid: 1,
    cruiserVsDdSilhouetteFar: 2,
    // Средний бой: скромный бонус. «Русская рулетка» — только на торпедной дистанции.
    cruiserVsDdBonusClose: 1,
    cruiserVsDdBonusMid: 0,
    cruiserVsDdCritChance: 0.12,
    cruiserVsDdCritHpFrac: 0.22,
    // Сближение миноносца на торпедный выстрел: высокий шанс тяжёлого накрытия (не 100%).
    cruiserRouletteKm: 3.5,
    cruiserRouletteSeriousChance: 0.55,
    cruiserRouletteHpFrac: 0.38,
    cruiserRouletteFlood: 1,
    // После выживания под рулеткой торпедный залп чуть точнее.
    torpedoRouletteBonusFaces: 1,
    // Одна торпеда — серьёзно, но не фатально; 2+ — резко растёт шанс гибели.
    torpedoSingleHpFrac: 0.28,
    torpedoSingleFlood: 2,
    torpedoSingleSpeedDrop: 5,
    torpedoSecondFatalChance: 0.55,
    torpedoThirdFatalChance: 0.85,
    // Потолок урона одного орудийного накрытия по эсминцу (кроме торпеды и батареи).
    gunDamageCapVsDestroyer: 3,
    // Крейсер↔крейсер: настольная дуэль — скол систем, не «снять HP до нуля».
    gunDamageCapVsCruiser: 2,
    cruiserSystemHitChance: 0.72,
    // Близкий разрыв фугаса не всегда снимает корпус.
    nearMissChipChance: 0.42,
    // Лёгкий QF редко даёт подводную пробоину (иначе DD↔DD топит за 2–3 хода).
    lightGunFloodChance: 0.32,
    nearMissChipsPerTurnCap: 2,
    // Попадание эсминца в кочегарку эсминца — исторически чаще решало бой, чем «снять HP».
    ddBoilerCritChance: 0.16,
    // Пристрелка: первые залпы по цели хуже, особенно на предельной дистанции.
    rangingSalvos: 2,
    rangingPenaltyFaces: 1,
    rangingFarExtraFaces: 1,
    rangingDamageCap: 1,
    // Эсминцы на mid+ почти не бьют насмерть до пристрелки.
    ddOpeningFarKm: 3.2
  },
  // Лёгкие пушки миноносцев (75/57/47 мм) по броне крейсера — только надстройки.
  // Пояс 150–178 мм непробиваем. Торпеды этим блоком не регулируются.
  lightGunnery: {
    vsHeavyArmorHullMult: 0,
    vsArmorHullMult: 0.35,
    vsArmorHullCap: 1,
    vsArmorFloodChance: 0,
    superstructureFireChance: 0.18,
    rangefinderKillChance: 0.12,
    suppressionChance: 0.25,
    superstructureZones: ['надстройки', 'дымовая труба', 'дальномер', 'мостик', 'борт выше ватерлинии', 'орудийный двор']
  },
  // Эсминец — торпедный охотник, не артиллерийский дуэлянт крейсера.
  ddDoctrine: {
    standoffFromCruisersKm: 5,
    gunDuelMaxKm: 3,
    selfDefenseKm: 3.5,
    torpedoCommitKm: 4
  },
  // Порог вынужденного выхода / сдачи; потопление — редкость (погреб или сильное затопление).
  survivability: {
    crippleRatio: 0.42,
    driftFlooding: 3,
    sinkFlooding: 6,
    lightGunMaxVsArmor: 1,
    magazineBurstChance: 0.015,
    gunsCannotSink: true,
    // Полный стоп — редкость; иначе крейсер от фугаса лишь сбавляет ход.
    minSpeedKnots: 7,
    boilerKillHeavyHits: 3,
    boilerKillChance: 0.22,
    // Котлы миноносца: решают бой, но не с первого лёгкого попадания.
    ddBoilerKillHits: 3,
    ddBoilerKillChance: 0.18,
    heavyBatteryKillChance: 0.16,
    surrenderBase: 0.1,
    coverRadiusKm: 8,
    // Предупреждение о затоплении: лёгкая артиллерия не должна сразу давать «тонем».
    sinkWarnFlooding: 5,
    sinkCountdownTurns: 3,
    rescueRangeCells: 3,
    rescueWindowTurns: 3
  },
  // Дистанции и дальности заданы в клетках карты (1 клетка = 500 м).
  ships: {
    cruiser: { name: 'Крейсер «Витязь»', short: 'В', side: 'player', vesselClass: 'cruiser', hp: 28, armor: 1, speedKnots: 20, rangeKm: 10, damage: 2, color: '#53d8bd', type: 'triangle', portrait: 'assets/ships/vityaz.jpg' },
    cruiser2: { name: 'Крейсер «Рюрик»', short: 'Р', side: 'player', vesselClass: 'cruiser', hp: 30, armor: 2, speedKnots: 19, rangeKm: 10, damage: 2, color: '#53d8bd', type: 'triangle', portrait: 'assets/ships/ryurik.jpg' },
    // 26 уз — ближе к «Соколу» (исторически 25–27), всё ещё быстрее крейсеров. Клетки хода считает cellsForKnots.
    destroyer: { name: 'Миноносец «Сокол»', short: 'С', side: 'player', vesselClass: 'destroyer', hp: 12, armor: 0, speedKnots: 26, rangeKm: 6, damage: 1, color: '#79b8ff', type: 'triangle', torpedo: { rangeKm: 3.5, damage: 5, uses: 2 }, portrait: 'assets/ships/sokol.jpg' },
    transport: { name: 'Транспорт', short: 'Т', side: 'enemy', hp: 6, armor: 0, speedKnots: 8, rangeKm: 0, damage: 0, color: '#e3b96f', type: 'square', objective: true, fragile: true, portrait: 'assets/ships/jp-transport.jpg' },
    akebono: { name: 'Эсминец', short: 'Э', side: 'enemy', hp: 12, armor: 0, speedKnots: 28, rangeKm: 6, damage: 1, color: '#f07878', type: 'triangle', torpedo: { rangeKm: 3.5, damage: 5, uses: 1 }, portrait: 'assets/ships/jp-destroyer.jpg' },
    // 14 уз — старый «Идзуми»; охранение конвоя (8 уз) он ещё держит. Ход в клетках — cellsForKnots.
    izumi: { name: 'Крейсер «Идзуми»', short: 'И', side: 'enemy', hp: 22, armor: 1, speedKnots: 14, rangeKm: 9, damage: 2, color: '#f07878', type: 'triangle', portrait: 'assets/ships/jp-cruiser.jpg' },
    battery: { name: 'Береговая батарея «Мыс»', short: 'Б', caliberInch: 10, side: 'enemy', hp: 30, armor: 2, speedKnots: 0, rangeKm: 10, damage: 3, color: '#f07878', type: 'square', battery: true, portrait: 'assets/ships/jp-battery.jpg' },
    warehouseN: { name: 'Склады северного мыса', short: 'Ск', side: 'enemy', hp: 12, armor: 0, speedKnots: 0, rangeKm: 0, damage: 0, color: '#c9a45a', type: 'square', warehouse: true, portrait: 'assets/ships/jp-warehouse-n.jpg' },
    warehouseS: { name: 'Причал южного мыса', short: 'Пр', side: 'enemy', hp: 16, armor: 0, speedKnots: 0, rangeKm: 0, damage: 0, color: '#c9a45a', type: 'square', warehouse: true, spanCells: 2, portrait: 'assets/ships/jp-pier.jpg' },
    post: { name: 'Сигнальный пост южного мыса', short: 'Пост', side: 'enemy', hp: 10, armor: 0, speedKnots: 0, rangeKm: 0, damage: 0, color: '#c9a45a', type: 'square', post: true, portrait: 'assets/ships/jp-post.jpg' },
    lighthouse: { name: 'Маяк южной скалы', short: 'Мк', side: 'enemy', hp: 8, armor: 0, speedKnots: 0, rangeKm: 0, damage: 0, color: '#c9a45a', type: 'square', lighthouse: true, portrait: 'assets/ships/jp-lighthouse.jpg' }
  },
  portraits: {
    enemyDestroyer: 'assets/ships/jp-destroyer.jpg',
    enemyCruiser: 'assets/ships/jp-cruiser.jpg',
    enemyTransport: 'assets/ships/jp-transport.jpg',
    enemyBattery: 'assets/ships/jp-battery.jpg'
  },
  // Реалистичные фигурки вид сверху (нос вправо); на карте масштабируются до клетки.
  topdown: {
    cruiserRu: 'assets/ships/topdown/topdown-cruiser-ru.png',
    cruiserJp: 'assets/ships/topdown/topdown-cruiser-jp.png',
    destroyerRu: 'assets/ships/topdown/topdown-destroyer-ru.png',
    destroyerJp: 'assets/ships/topdown/topdown-destroyer-jp.png',
    transport: 'assets/ships/topdown/topdown-transport.png',
    battery: 'assets/ships/topdown/topdown-battery.png',
    warehouseN: 'assets/ships/topdown/topdown-warehouse-n.png',
    warehouseS: 'assets/ships/topdown/topdown-warehouse-s.png',
    post: 'assets/ships/topdown/topdown-post.png',
    lighthouse: 'assets/ships/topdown/topdown-lighthouse.png'
  },
  reinforcementKind: 'izumi',
  // Задачи бригады и вес награды (престиж службы). Главное — конвой; остальное — риск ради доклада.
  brigade: {
    primaryNeed: 2,
    score: {
      transportSunk: 50,
      transportCaptured: 55,
      destroyerSunk: 25,
      destroyerCrippled: 10,
      cruiserSunk: 40,
      cruiserCrippled: 15,
      cruiserCaptured: 30,
      destroyerCaptured: 18,
      batteryDestroyed: 45,
      batterySuppressed: 20,
      warehouseDestroyed: 18,
      postDestroyed: 14,
      lighthouseDestroyed: 12,
      extractCruiser: 35,
      noShipLost: 30,
      allExtract: 20,
      lostOwnCruiser: -45,
      lostOwnDestroyer: -25,
      // Сдача / мель / эвакуация экипажа дешевле гибели с людьми.
      lostOwnSurrenderedMult: 0.45,
      lostOwnBeachedMult: 0.55,
      lostOwnScuttledMult: 0.7,
      lostOwnRescuedMult: 0.35,
      crewRescued: 8,
      ownCaptured: -60
    },
    ranks: [
      { id: 'destroyer', title: 'Командир миноносца', need: 0 },
      { id: 'division', title: 'Командир дивизиона', need: 120 },
      { id: 'cruiser', title: 'Командир крейсера', need: 260 },
      { id: 'brigade', title: 'Начальник бригады крейсеров', need: 450 }
    ]
  },
  officers: {
    flag: { name: 'Флаг-офицер, капитан 2-го ранга Ветлицкий', portrait: 'assets/officers/vetlitsky.jpg' },
    navigator: { name: 'Штурман, лейтенант Середин', portrait: 'assets/officers/seredin.jpg' },
    xo: { name: 'Старший помощник, капитан-лейтенант Орлов', portrait: 'assets/officers/vetlitsky.jpg' },
    engine: { name: 'Механик, мичман Кузьмин', portrait: 'assets/officers/kuzmin.jpg' },
    lookout: { name: 'Наблюдатель, мичман Козлов', portrait: 'assets/officers/kozlov.jpg' }
  },
  // Отдельное задание миноносца на военном совете (не смешивается с диспозицией крейсеров).
  destroyerMissions: {
    scout: {
      title: 'Разведка',
      short: 'уходит вперёд, докладывает, избегает боя',
      advice: '«Сокол» полным ходом вперёд на разведку дымов. При сближении с крейсером — отвернуть и донести пеленг; в артиллерийскую свалку не лезть.'
    },
    divert: {
      title: 'Отвлечение',
      short: 'ложный заход, тянет охранение в сторону',
      advice: 'Миноносец делает заметный заход с зюйда, стреляет с дальней и уводит эсминцы охранения от конвоя, пока крейсера работают по своей диспозиции.'
    },
    hunt_dd: {
      title: 'Охота на эсминцы',
      short: 'связать японские миноносцы боем',
      advice: '«Сокол» ищет японские эсминцы: лёгкий калибр и манёвр. К транспортам не ходить, пока охранение не отвлечено или не подавлено.'
    },
    flank: {
      title: 'Транспорты с фланга',
      short: 'южный обход на торпедную позицию',
      advice: 'Классический удар: полный ход южным обходом, торпеды по транспортам с носового сектора. Риск — батарея и ответный огонь.'
    },
    guard: {
      title: 'Охранение отряда',
      short: 'впереди / на пеленге, раннее предупреждение',
      advice: '«Сокол» держится у флагмана на охранном пеленге чуть впереди: наблюдает дымы, предупреждает раньше крейсеров, в атаку сам не лезет.'
    },
    shore_shell: {
      title: 'Обстрел юга',
      short: 'обстрел маяка, поста и складов, затем к отряду',
      advice: '«Сокол» полным ходом на юг: фугасом по маяку, сигнальному посту и пакгаузам. Батарею в упор не лезть. По выполнении или без связи — вернуться к флагману.'
    }
  },
  // Игровые профили основаны на исторических классах, но значения баланса условные.
  enemyRoster: {
    destroyer: [
      { className: 'тип «Акацуки»', names: ['Акацуки', 'Касуми'], stats: { hp: 12, armor: 0, speedKnots: 28, rangeKm: 6, damage: 1 } },
      { className: 'тип «Харусамэ»', names: ['Хаятори', 'Харусамэ', 'Мурасамэ', 'Асагири'], stats: { hp: 11, armor: 0, speedKnots: 28, rangeKm: 6, damage: 1 } },
      { className: 'тип «Икадзути»', names: ['Сазанами', 'Инадзума', 'Икадзути'], stats: { hp: 12, armor: 0, speedKnots: 28, rangeKm: 6, damage: 1 } }
    ],
    cruiser: [
      { className: 'тип «Касаги» · бронепалубный', names: ['Касаги', 'Титосэ'], stats: { hp: 20, armor: 1, speedKnots: 22, rangeKm: 9, damage: 2 } },
      { className: 'тип «Ниитака» · бронепалубный', names: ['Ниитака', 'Цусима'], stats: { hp: 20, armor: 0, speedKnots: 20, rangeKm: 9, damage: 2 } },
      // Тип «Идзумо» — броненосный крейсер, пояс 178 мм, около 21 уз. (Wikipedia; Мельников). В игре ход 20 уз. — округление баланса, класс и броня 2 не меняются.
      { className: 'тип «Идзумо» · броненосный', names: ['Иватэ'], stats: { hp: 32, armor: 2, speedKnots: 20, rangeKm: 12, damage: 3 } },
      { className: 'тип «Асама» · броненосный', names: ['Асама'], stats: { hp: 32, armor: 2, speedKnots: 21, rangeKm: 12, damage: 3 } },
      { className: 'тип «Адзума» · броненосный', names: ['Адзума'], stats: { hp: 30, armor: 2, speedKnots: 20, rangeKm: 12, damage: 3 } },
      { className: 'тип «Касуга» · броненосный', names: ['Касуга', 'Ниссин'], stats: { hp: 29, armor: 2, speedKnots: 20, rangeKm: 10, damage: 3 } },
      { className: 'защищённый крейсер', names: ['Идзуми'], stats: { hp: 18, armor: 1, speedKnots: 14, rangeKm: 9, damage: 2 } }
    ]
  },
  // Конвой начинает западнее и дальше от края: до выхода остаётся длинный путь к мысу и затем на юг.
  startingFleet: [
    // Русские начинают в зелёной зоне отхода (extraction.x).
    { id: 'p1', kind: 'cruiser', x: 1, y: 7 }, { id: 'p2', kind: 'cruiser2', x: 1, y: 10 }, { id: 'p3', kind: 'destroyer', x: 1, y: 8 },
    // Разгрузка у кромки мыса (вода), не на скалах арта.
    { id: 't1', kind: 'transport', x: 8, y: 4, convoyPath: [{x:10,y:4},{x:12,y:4},{x:13,y:5},{x:13,y:6}] },
    { id: 't2', kind: 'transport', x: 9, y: 8, convoyPath: [{x:11,y:8},{x:12,y:7},{x:13,y:6}] },
    { id: 't3', kind: 'transport', x: 8, y: 12, convoyPath: [{x:10,y:12},{x:12,y:11},{x:13,y:9},{x:13,y:7},{x:13,y:6}] },
    { id: 'e1', kind: 'akebono', x: 7, y: 6 }, { id: 'e2', kind: 'akebono', x: 7, y: 10 },
    { id: 'b1', kind: 'battery', x: 18, y: 4 },
    { id: 'wn', kind: 'warehouseN', x: 17, y: 6 },
    { id: 'ws', kind: 'warehouseS', x: 17, y: 10 },
    { id: 'sp', kind: 'post', x: 18, y: 12 },
    { id: 'lh', kind: 'lighthouse', x: 19, y: 18 }
  ],
  // Фон поля боя: вид сверху. Коллизии = арт (hi-res) ∪ coast; coast — якорь берегов сценария.
  mapBackground: 'assets/scenes/battlefield-sea-land.jpg',
  // Восточный мыс шире: совпадает с силуэтом арта (скала с ~x=14).
  coast: [
    // СЗ-полуостров арта (сюда раньше прорезали фарватер — «Сокол» заезжал на скалы).
    {x:0,y:0,w:6,h:5},
    {x:0,y:15,w:6,h:5},
    {x:14,y:3,w:6,h:10},
    {x:16,y:13,w:4,h:4},
    {x:17,y:17,w:3,h:3}
  ],
  convoyRoute: [{x:8,y:4},{x:10,y:4},{x:12,y:4},{x:13,y:5},{x:13,y:6}],
  // Обход мыса по воде: юг вдоль кромки, затем выход на восток по южному фарватеру.
  convoyExitPath: [{x:13,y:9},{x:12,y:12},{x:12,y:16},{x:16,y:18},{x:19,y:18}],
  // Отход чуть восточнее кромки СЗ-берега, чтобы зона не наезжала на сушу арта.
  extraction: { x: 1, y: 5, height: 10 }
};
