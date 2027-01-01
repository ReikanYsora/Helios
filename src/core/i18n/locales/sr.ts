import type { Translations } from "../index";

//Serbian (Cyrillic) locale.
export const sr: Translations = {
  cardName: "Helios",
  cardDescription:
    "☀️ 2.5D приказ твог дома у реалном времену са сунцем, временом, соларном производњом, батеријом и мрежом, плус бачене сенке и интерактивна временска трака",

  period: {
    rangeLabel: "Временски опсег",
    forecast: "D - D+2",
    yesterday: "Јуче",
    today: "Данас",
    week: "Недеља",
    month: "Месец",
  },

  compass: "С,СИ,И,ЈИ,Ј,ЈЗ,З,СЗ",

  cloudCover: {
    cloudLow: "Ниска облачност",
    cloudMid: "Средња облачност",
    cloudHigh: "Висока облачност",
  },

  mapConfig: {
    section: "Подешавање карте",
    intro:
      "Основна карта се исцртава из OpenStreetMap векторских плочица. Аутоматски прати твоју тему, Тамно / Светло је намеће, а Прилагођено ти омогућава да подесиш сваку боју и сакријеш било који слој.",
    modeAuto: "Аутоматски",
    modeDark: "Тамно",
    modeLight: "Светло",
    modeCustom: "Прилагођено",
    land: "Позадина",
    water: "Вода",
    wood: "Шума",
    grass: "Зеленило",
    sand: "Песак",
    wetland: "Мочвара",
    ice: "Лед и снег",
    landuse: "Изграђено земљиште",
    roadMajor: "Главни путеви",
    roadMinor: "Споредни путеви",
    roadCasing: "Обрис пута",
    path: "Стазе и путеви",
    rail: "Пруге",
    building: "Зграде",
    boundary: "Границе",
  },

  editor: {
    weatherEnabled: "Vremenski efekti",
    weatherEnabledHint:
      "Iscrtajte pravo nebo preko scene: sunce, oblake, kišu, sneg i grmljavinu na osnovu vašeg lokalnog vremena, prateći vremensku osu dok je pomerate. Isključeno zadržava vedru scenu.",
    temperatureEntity: "Senzor temperature",
    temperatureEntityHelp:
      "Opciono. Koristite lokalni senzor spoljne temperature (°C) umesto Open-Meteo vrednosti za čip temperature. Njegovo trenutno stanje i istorija iz Recorder-a koriste se za trenutno + prošlost; sati prognoze ostaju na modelu.",
    humidityEntity: "Senzor vlažnosti",
    humidityEntityHelp:
      "Opciono. Koristite lokalni senzor relativne vlažnosti (%) umesto Open-Meteo vrednosti, za trenutno + prošlost.",
    cloudCoverEntity: "Senzor oblačnosti",
    cloudCoverEntityHelp:
      "Opciono. Koristite lokalni senzor oblačnosti (%) za određivanje izgleda neba (sunce, sivilo) umesto Open-Meteo vrednosti, za trenutno + prošlost.",
    precipitationEntity: "Senzor padavina",
    precipitationEntityHelp:
      "Opciono. Koristite lokalni senzor padavina (mm) za sloj kiše umesto Open-Meteo vrednosti, za trenutno + prošlost.",
    snowfallEntity: "Senzor snežnih padavina",
    snowfallEntityHelp:
      "Opciono. Koristite lokalni senzor snežnih padavina (cm) za sloj snega umesto Open-Meteo vrednosti, za trenutno + prošlost.",
    weatherEntity: "Vremenski entitet",
    weatherEntityHelp:
      "Opciono. Koristite Home Assistant vremenski entitet za određivanje uslova (kiša / sneg / grmljavina) umesto Open-Meteo vrednosti, za trenutno + prošlost. Sati prognoze ostaju na modelu.",
    chipTemperature: "Prikaz temperature",
    chipHumidity: "Prikaz vlažnosti",
    chipCost: "Приказ трошка",
    locationSection: "Локација дома",
    homeLatitude: "Географска ширина дома",
    homeLongitude: "Географска дужина дома",
    locationHint:
      "Замењује адресу дома која се користи као центар картице. Остави оба поља празна да би се користио дом подешен у Home Assistant. Замена се примењује само када су ОБА поља постављена на исправне координате.",
    uiAndMapSection: "UI",
    autoRotate: "Аутоматска ротација камере",
    autoRotateHint:
      "После неколико секунди мировања камера полако кружи око дома (око 4°/s, супротно привидном кретању сунца). Превлачење једним прстом је одмах зауставља, а наставља се чим пустиш. Избегавај на веома старим уређајима: аутоматска ротација сваке секунде приморава исцртавање.",
    autoRotateOn: "Укључено",
    autoRotateOff: "Искључено",
    degradedRender: "Приказ у режиму компатибилности",
    degradedRenderHint:
      "Исцртава мапу једноставнијом и компатибилнијом методом. Укључите ако сцена трепери или се кида док је окрећете или померате. Исправља грешку на неким телефонима и таблетима, уз нешто мање глатко кретање.",
    dataDisplaySection: "Приказ података",
    maxExpectedPower: "Максимална очекивана снага",
    maxExpectedPowerHelp:
      "Снага при којој се ток анимира пуном брзином. Сваки ток је мерен према овој једној референци, тако да већи ток увек делује брже од мањег, без обзира на смер. Повећај је за велику инсталацију, смањи за малу. Подразумевано 5000 W.",
    sunChipMode: "Приказ чипа сунца",
    sunChipModeHelp:
      "Шта чип сунца приказује: соларно озрачење уживо (подразумевано) или положај сунца (азимут и висину). Положај не захтева сензор, долази из сопствених сунчевих прорачуна картице.",
      batteryChipMode: "Приказ чипа батерије",
      batteryChipModeHelp: "Шта приказује чип батерије: тренутну снагу (подразумевано) или ниво напуњености (%). Враћа се на вредност коју батерија заиста пружа.",
      batteryChipModePower: "Снага",
      batteryChipModeSoc: "Ниво напуњености",
    sunChipModeIrradiance: "Озрачење",
    sunChipModePosition: "Положај сунца",
    alwaysDaylight: "Увек дневно светло",
    alwaysDaylightHint:
      "Сцена остаје осветљена као усред дана, и ноћу. Сунце, његова времена и све вредности остају стварни.",
    sunChipModeForecast: "Соларна прогноза",
    pickBuildings: "Изабери зграде куће",
    pickBuildingsDone: "Готово",
    pickBuildingsHint: "Затим у прегледу додирните зграду да је додате кући или уклоните.",
    displayUpdateFrequency: "Детаљи графика",
    displayUpdateFrequencyHelp:
      "Колико тачака по сату графици исцртавају. Сами подаци су увек 5-минутне статистике Home Assistant; ово контролише само колико густо се црта крива: 1 = једна тачка по сату (најглађе, најлакше за исцртавање), 6 = једна тачка сваких 10 минута (пуни детаљ, најтеже). Подразумевано 4 = тачка сваких 15 минута. Смањи на старијим или споријим уређајима да смањиш трошак исцртавања. Крива прогнозе прати исти ритам, па финије подешавање разлучује и кратке падове због сенке (дрво које на пола сата заклања производњу) које сатна крива прескочи.",
    valueDecimals: "Децимална места",
    valueDecimalsHelp:
      "Број децималних места приказаних уз сваку вредност, да чипови изгледају уједначено. Односи се на вредности у kW (цели вати остају целобројни) и на kWh. 0 до 3, подразумевано 1.",
    powerUnit: "Јединица снаге",
    powerUnitHelp:
      "Јединица за свако очитавање снаге на картици (чипови, савети графика). Енергија је прати, па картица остаје доследна: kW иде уз kWh, W уз Wh. Прилагодљива бира јединицу за сваку вредност: вати испод киловата, киловати изнад.",
    energyUnit: "Јединица енергије",
    energyUnitHelp:
      "Јединица за све укупне вредности енергије (дневна крива, панел са детаљима, дневни збирови на временској линији). Аутоматски прати јединицу снаге изнад; изаберите Wh или kWh да бисте је поставили засебно.",
    energyUnitAuto: "Аутоматски",
    unitAdaptive: "Прилагодљива",
    irradianceUnit: "Јединица соларне константе",
    irradianceUnitHelp:
      "Јединица за очитавање соларне константе (озрачења) изнад сунца.",
    batterySign: "Знак батерије",
    batterySignHelp:
      "Знак приказан на чипу батерије. Подразумевано је минус при пуњењу и плус при пражњењу. Обрнуто га мења. Сакривено приказује вредност без знака.",
    batterySignDefault: "Подразумевано",
    batterySignInverted: "Обрнуто",
    batterySignHidden: "Сакривено",
    noUiMode: "Режим без интерфејса",
    noUiModeHint:
      "Затамни временску траку и контроле на картици након неколико секунди неактивности. Било који додир или померање их враћа. Одлично за зидни приказ.",
    noUiDelay: "Кашњење мировања пре скривања",
    noUiDelayHint:
      "Секунде неактивности пре него што временска трака и контроле нестану у режиму без интерфејса. 0 трајно задржава интерфејс сакривеним. Користи се само када је режим без интерфејса укључен.",
    showTimeline: "Прикажи временску траку",
    showTimelineHint:
      "Прикажи временску траку и бирач периода испод сцене. Искључено оставља само сцену.",
    showDetailPanel: "Прикажи додатне информације",
    showDetailPanelHint:
      "Дозволи да се мини-панел појединачног чипа (збирне метрике) отвори горе десно када се чип додирне. Искључено га никада не приказује.",
    showSunTimes: "Прикажи времена изласка / заласка сунца",
    showSunTimesHint:
      "Прикажи времена изласка и заласка сунца и њихове ознаке у подножју сунчевог лука.",
    showHorizonLine: "Прикажи хоризонт терена",
    showHorizonLineHint: "Црта линију хоризонта рељефа око дома, израчунату из локалног терена. Хоризонт увек реалистично пригушује сунце иза брда; ово само приказује или сакрива нацртану линију.",
    horizonLineColor: "Боја хоризонта терена",
    horizonLineColorHint: "Боја линије хоризонта терена.",
    moonDisplay: "Režim prikaza meseca",
    moonDisplayHint: "Crta mesec na sopstvenom luku sa srpom vernim fazi, uvek ispred sunca. Samo dekorativno: bez oznake, bez vrednosti.",
    moonDisplayAlways: "Uvek",
    moonDisplayNight: "Noć",
    moonDisplayHidden: "Isključeno",
    sceneZoom: "Zum scene",
    sceneZoomHint: "Uvećava mapu, zgrade i senke oko vašeg doma: 1x je podrazumevani prikaz, 1,5x i 2x ih prikazuju veće. Sunce, lukovi i pločice zadržavaju svoju veličinu.",
    lockRotation: "Закључај ротацију",
    lockRotationHint:
      "Превуците преглед да бисте ротирали и нагнули сцену до жељеног приказа, а затим укључите ово. Закључавање замрзава тај приказ (ротација превлачењем и аутоматска ротација у мировању се искључују) и чува угао у картици, тако да се потпуно исти приказ појављује на сваком уређају и прегледачу. Искључите га да бисте поново слободно ротирали.",
    chipsSection: "Приказ ентитета",
    chipsIntro:
      "Прикажи или сакриј сваки ентитет и одабери његову икону и боју. Дом прати изабрани чип, или подразумевано твоју примарну боју.",
    chipIrradiance: "Приказ озрачења",
    chipProduction: "Приказ производње",
    chipGrid: "Приказ мреже",
    chipGenerator: "Приказ генератора",
    generatorSource: "Генератор",
    generatorSourceHint:
      "Home Assistant нема извор за генератор, па се на таблу Енергија додаје као извор мреже. Изаберите га овде: добија сопствени чип и више се не рачуна као мрежа.",
    generatorNone: "Ниједан",
    chipBattery: "Приказ батерије",
    chipHome: "Приказ потрошње дома",
    chipSize: "Величина чипова",
    chipSizeHint: "Повећава или смањује чипове и размак између њих. Згодно на зидном таблету.",
    chipBorder: "Оквир чипова",
    chipShadow: "Сенка чипова",
    chipLayout: "Распоред чипова",
    chipLayoutHint: "Пресликава чипове око куће, према страни са које је гледате.",
    chipLayoutDefault: "Уобичајен",
    chipLayoutVertical: "Замењени горе и доле",
    chipLayoutHorizontal: "Замењени лево и десно",
    chipLayoutBoth: "Замењено обоје",
    chipOffset: "Померај у пикселима: десно, доле",
    costChipMode: "Приказ чипа трошка",
    costChipRate: "Трошак по сату, управо сада",
    costChipDay: "Дан до сада",
    chipSelfSufficiency: "Самодовољност",
    batteryChipModeBoth: "Обоје",
    customChips: "Ваши сопствени чипови",
    customChipsHint: "Додајте било који ентитет: резервоар за воду, ауто, спољни сензор. Додирните чип да га отворите.",
    customChipAdd: "Додај чип",
    customChipRemove: "Уклони",
    customChipName: "Назив (необавезно)",
    dcCoupled: "Соларна енергија иде кроз батерију",
    dcCoupledHint: "За системе спојене на DC страни: панели напајају батерију, а кућа се напаја из ње. Мења се само цртеж.",
    autoGroups: "Аутоматски попуни слободне групе",
    autoGroupsHint: "Уређаји који су за последњи дан потрошили највише енергије заузимају групе које нисте доделили.",
    groupMinPower: "Сакриј групу испод",
    houseModel: "Ваша сопствена кућа у 3D (датотека OBJ)",
    houseModelHint: "Једноставан модел без текстура у фасцикли www Home Assistant-а. Замењује зграду вашег дома.",
    houseModelSize: "Величина на тлу",
    houseModelRotation: "Ротација",
    houseModelUpAxis: "Оса ка горе",
    houseModelEast: "Померај ка истоку",
    houseModelNorth: "Померај ка северу",
    groupsConfigTitle: "Подешавање групе",
    optionalSensors: "Опциони сензори",
    solarIrradianceEntity: "Ентитет сунчевог озрачења",
    solarIrradianceEntityHelp:
      "Одабери сензор који јавља глобално краткоталасно озрачење у W/m² (типично Ecowitt / Davis / лична метеоролошка станица). Када је постављен, његово тренутно стање и историја из снимача замењују Open-Meteo за уживо и прошло озрачење свуда где се појављује (број на чипу сунца, оса Y графика PV, бојење сунчевог лука). Сати прогнозе остају на Open-Meteo јер сензор не може носити будуће вредности.",
    liveDataTitle: "Статус подешавања",
    liveDataIntro:
      "Чипови уживо приказују само измерене сензоре. Свакој породици је потребан опциони сензор снаге уживо из њеног извора енергетске контролне табле; криве и укупни износи увек долазе са твојих мерача.",
    liveSolarOk: "Соларно: сензор снаге уживо детектован.",
    liveSolarMissing:
      "Соларно: нема сензора снаге уживо, чип производње остаје сакривен. Додај га под Подешавања > Контролне табле > Енергија > Соларни панели.",
    liveSolarAbsent:
      "Соларно: није подешено на твојој енергетској контролној табли. Додај соларне панеле тамо да добијеш чип производње.",
    liveGridOk: "Мрежа: сензор снаге уживо детектован.",
    liveGridMissing:
      "Мрежа: нема сензора снаге уживо, чипови увоза/извоза остају сакривени. Додај га под Подешавања > Контролне табле > Енергија > Мрежа.",
    liveGeneratorOk: "Генератор: сензор снаге уживо детектован.",
    liveGeneratorMissing:
      "Генератор: нема сензора снаге уживо, његов чип и чип куће остају скривени. Додајте га том извору у Подешавања > Контролне табле > Енергија.",
    liveGridMiswired:
      "Мрежа: сензор снаге уживо противречи твојим мерачима (изгледа да мери само један смер). Чипови остају сакривени; подеси означени сензор или режим Два сензора.",
    liveGridAbsent:
      "Мрежа: није подешена на твојој енергетској контролној табли. Додај мрежу тамо да добијеш чипове увоза и извоза.",
    liveBatteryOk: "Батерија: сензори снаге уживо покривају сваку батерију.",
    liveBatteryMissing:
      "Батерија: снага уживо недостаје бар на једној батерији, чип снаге остаје сакривен. Додај сензор(е) снаге под Подешавања > Контролне табле > Енергија > Батерија.",
    liveBatteryAbsent:
      "Батерија: није подешена на твојој енергетској контролној табли. Додај батерију тамо да добијеш чип пуњења и пражњења.",
    liveHomeOk:
      "Потрошња дома: приказана, изведена из горе наведених породица уживо.",
    liveHomeNote:
      "Потрошња дома: појављује се када свака подешена породица изнад има сензор уживо.",
    liveForecastOk:
      "Прогноза: сваком соларном извору додељен је добављач.",
    liveForecastPartial:
      "Прогноза: код {n} ваших соларних извора недостаје добављач па крива најављује мање него што ћете произвести. Тамо додајте Helios Forecast у Подешавања > Контролне табле > Енергија > Соларни панели.",
    liveForecastMissing:
      "Прогноза: соларни извор нема добављача па крива стаје на сада. Инсталирајте Helios Forecast и доделите га у Подешавања > Контролне табле > Енергија > Соларни панели.",
    liveHouseOk:
      "Кућа: њен обрис је на мапи, а сцена је центрирана на њега.",
    liveHouseMissing:
      "Кућа: на вашим координатама на мапи нема зграде, па је замењује општа кућа. Додајте своју кућу у OpenStreetMap или исправите тачку у одељку Локација куће.",
    openEnergyConfig: "Отвори подешавање енергије",
    buildingsSection: "Дом и зграде",
    buildingsHint:
      'Да би картица остала глатка у густо изграђеним урбаним подручјима, у 3D се исцртавају само зграде унутар постављеног радијуса око дома. Сам дом остаје у пуној непрозирности; оближње зграде исцртавају се са постављеном прозирношћу, тако да дају урбани контекст без такмичења са слојевима података. Радијус груписања окупља прислоњене помоћне зграде (веранде, гараже, шупе) у групу "дома".',
    displayRadius: "Радијус приказа",
    displayRadiusHelp:
      "Радијус око дома у којем се зграде преузимају и цртају, све до ивице избледелог диска карте. Смањи га да олакшаш исцртавање на спором уређају; 0 приказује само дом.",
    buildingCount: "Број зграда",
    buildingCountHelp:
      "Највећи број оближњих зграда за исцртавање. Смањи га да олакшаш исцртавање на спором уређају.",
    buildingRealSize: "Стварне висине зграда",
    buildingRealSizeOn: "Укључено",
    buildingRealSizeOff: "Искључено",
    buildingRealSizeHint:
      "Укључено: користи стварне висине из OpenStreetMap (ограничене да кадар остане читљив). Искључено: дај свакој згради исту фиксну висину испод.",
    buildingHeight: "Висина зграде",
    hiddenDevicesEmpty:
      "Још нема појединачних уређаја праћених на твојој енергетској контролној табли. Додај потрошњу уређаја тамо да их овде контролишеш.",
    deviceVisibilityLabel: "Прикажи уређај",
    group: "Група",
    noGroup: "Без групе",
    groupAssignHint:
      "Превуците своје уређаје у групу. Оно што остане испод не припада ниједној групи.",
    groupDropHere: "Овде отпустите уређај",
    backToLive: "Назад на уживо",
    buildingClusterRadius: "Радијус груписања дома",
    buildingClusterRadiusHelp:
      "Радијус око дома у оквиру ког се прислоњене помоћне зграде (веранде, гараже, шупе) третирају као део дома: исцртавају се у пуној непрозирности и боји дома уместо као избледели суседи. 0 задржава само главну зграду.",
    buildingOpacity: "Прозирност околине",
    buildingColor: "Боја зграда",
    buildingColorHelp: "Основни тон примењен на околне зграде у сцени.",
    shadowsSection: "Сенке",
    moonSection: "Podešavanja meseca",
    shadowsEnabled: "Прикажи сенке",
    shadowsEnabledOn: "Приказано",
    shadowsEnabledOff: "Сакривено",
    shadowsEnabledHint:
      "Укључује или искључује сенке које зграде бацају на тло док се сунце креће.",
    shadowOpacity: "Прозирност сенки",
    shadowOpacityHint: "Прозирност бачених сенки на тлу.",
    resetSection: "Ресетовање",
    resetSectionHint:
      "Алати за одржавање: поново преузми кеширане податке картице, или ресетуј све опције на подразумеване вредности.",
    resetCacheButton: "Ресетуј кеш података",
    resetCacheWarning:
      "Упозорење: ово поново преузима све што је картица кеширала: Open-Meteo време, сваку енергетску серију у меморији (производња, мрежа, батерија, уређаји, озрачење), калибрацију прочишћене прогнозе и OpenFreeMap отиске зграда, за сваку отворену Helios картицу на овој страници. Користи ово да очистиш заглављену калибрацију или застареле податке о времену/карти; потпуно поновно преузимање траје неколико минута зависно од твог HA сервера. Твоји подаци унутар Home Assistant никада се не дирају.",
    resetCacheDone: "Кеш обрисан ✓",
    resetOptionsButton: "Ресетуј опције на подразумевано",
    resetOptionsConfirm: "Кликни поново да потврдиш",
    resetOptionsWarning:
      "Упозорење: ово ресетује СВЕ опције ове картице на подразумеване вредности: видљивост чипова, боје и иконе, имена/боје/иконе група, зграде, сенке, јединице и сва остала подешавања. Твоји Home Assistant подаци и енергетска контролна табла остају нетакнути, али твоја прилагођавања се бришу и то се не може поништити.",
    resetOptionsDone: "Опције ресетоване ✓",
    aboutSection: "О картици",
    aboutVersionLabel: "Верзија",
    aboutRepoCard: "Helios",
    aboutCoffeeMessage:
      "Helios гради један страствени програмер, са пуно енергије и врло мало сна. Ако ти се свиђа мој рад, мала звездица на GitHub ми већ много помаже, а ако можеш, мала кафа одржава пројекат у животу.",
    aboutDeveloperLabel: "Програмер",
    aboutDeveloperLinkedIn: "LinkedIn",
    aboutCoffeeLink: "Части ме кафом",
  },
};
