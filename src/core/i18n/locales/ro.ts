import type { Translations } from "../index";

//Romanian locale.
export const ro: Translations = {
  cardName: "Helios",
  cardDescription:
    "☀️ O vedere 2.5D in timp real a casei tale cu soarele, vremea, productia solara, bateria si reteaua, plus umbre proiectate si o cronologie interactiva",

  period: {
    rangeLabel: "Interval de timp",
    forecast: "Z - Z+2",
    yesterday: "Ieri",
    today: "Astazi",
    week: "Saptamana",
    month: "Luna",
  },

  compass: "N,NE,E,SE,S,SV,V,NV",

  cloudCover: {
    cloudLow: "Nori josi",
    cloudMid: "Nori medii",
    cloudHigh: "Nori inalti",
  },

  mapConfig: {
    section: "Configurare harta",
    intro:
      "Harta de fundal este desenata din tile-uri vectoriale OpenStreetMap. Auto urmeaza tema ta, Intunecat / Luminos forteaza una anume, iar Personalizat iti permite sa setezi fiecare culoare si sa ascunzi orice strat.",
    modeAuto: "Auto",
    modeDark: "Intunecat",
    modeLight: "Luminos",
    modeCustom: "Personalizat",
    land: "Fundal",
    water: "Apa",
    wood: "Padure",
    grass: "Vegetatie",
    sand: "Nisip",
    wetland: "Zona umeda",
    ice: "Gheata si zapada",
    landuse: "Zona construita",
    roadMajor: "Drumuri principale",
    roadMinor: "Drumuri secundare",
    roadCasing: "Contur drum",
    path: "Poteci si drumuri de tara",
    rail: "Cai ferate",
    building: "Cladiri",
    boundary: "Granite",
  },

  editor: {
    weatherEnabled: "Efecte meteo",
    weatherEnabledHint:
      "Pictează cerul real peste scenă: soare, nori, ploaie, ninsoare și furtuni pe baza vremii tale locale, urmărind cronologia pe măsură ce o parcurgi. Dezactivat, scena rămâne senină.",
    temperatureEntity: "Senzor de temperatură",
    temperatureEntityHelp:
      "Opțional. Folosește un senzor local de temperatură exterioară (°C) în locul valorii Open-Meteo pentru indicatorul de temperatură. Starea sa în timp real și istoricul din recorder sunt folosite pentru prezent + trecut; orele de prognoză rămân pe model.",
    humidityEntity: "Senzor de umiditate",
    humidityEntityHelp:
      "Opțional. Folosește un senzor local de umiditate relativă (%) în locul valorii Open-Meteo, pentru prezent + trecut.",
    cloudCoverEntity: "Senzor de nebulozitate",
    cloudCoverEntityHelp:
      "Opțional. Folosește un senzor local de nebulozitate (%) pentru a controla nuanța cerului (soare, înnorare) în locul valorii Open-Meteo, pentru prezent + trecut.",
    precipitationEntity: "Senzor de precipitații",
    precipitationEntityHelp:
      "Opțional. Folosește un senzor local de precipitații (mm) pentru a controla stratul de ploaie în locul valorii Open-Meteo, pentru prezent + trecut.",
    snowfallEntity: "Senzor de ninsoare",
    snowfallEntityHelp:
      "Opțional. Folosește un senzor local de ninsoare (cm) pentru a controla stratul de zăpadă în locul valorii Open-Meteo, pentru prezent + trecut.",
    weatherEntity: "Entitate meteo",
    weatherEntityHelp:
      "Opțional. Folosește o entitate meteo Home Assistant pentru a controla condiția (ploaie / ninsoare / furtună) în locul valorii Open-Meteo, pentru prezent + trecut. Orele de prognoză rămân pe model.",
    chipTemperature: "Afișare temperatură",
    chipHumidity: "Afișare umiditate",
    chipCost: "Afișare cost",
    locationSection: "Locatie",
    homeLatitude: "Latitudinea casei",
    homeLongitude: "Longitudinea casei",
    locationHint:
      "Inlocuieste adresa casei folosita drept centru al cardului. Lasa ambele campuri goale pentru a folosi casa configurata in Home Assistant. Inlocuirea se aplica doar atunci cand AMBELE campuri sunt setate la coordonate valide.",
    uiAndMapSection: "UI",
    autoRotate: "Rotire automata a camerei",
    autoRotateHint:
      "Dupa cateva secunde de inactivitate, camera se roteste lent in jurul casei (aproximativ 4°/s, in sens opus miscarii aparente a soarelui). O glisare cu un deget o opreste instantaneu, iar rotirea reia indata ce ridici degetul. Evit-o pe dispozitive foarte vechi: rotirea automata forteaza o redare in fiecare secunda.",
    autoRotateOn: "Pornit",
    autoRotateOff: "Oprit",
    degradedRender: "Randare de compatibilitate",
    degradedRenderHint:
      "Desenează harta cu o metodă mai simplă și mai compatibilă. Activați dacă scena pâlpâie sau se rupe când o rotiți sau o deplasați. Remediază problema pe unele telefoane și tablete, cu prețul unei mișcări puțin mai puțin fluide.",
    dataDisplaySection: "Afisarea datelor",
    maxExpectedPower: "Putere maxima asteptata",
    maxExpectedPowerHelp:
      "Puterea la care un flux se animeaza la viteza maxima. Fiecare flux este masurat fata de aceasta referinta unica, asa ca un flux mai mare pare mereu mai rapid decat unul mai mic, indiferent de directia in care curge. Ridic-o pentru o instalatie mare, coboar-o pentru una mica. Implicit 5000 W.",
    sunChipMode: "Citirea cipului soarelui",
    sunChipModeHelp:
      "Ce afiseaza cipul soarelui: iradianta solara live (implicit) sau pozitia soarelui (azimut si altitudine). Pozitia nu are nevoie de senzor, provine din propriile calcule solare ale cardului.",
      batteryChipMode: "Afișajul cipului de baterie",
      batteryChipModeHelp: "Ce afișează cipul bateriei: puterea în timp real (implicit) sau starea de încărcare (%). Revine la valoarea pe care bateria o oferă efectiv.",
      batteryChipModePower: "Putere",
      batteryChipModeSoc: "Stare de încărcare",
    sunChipModeIrradiance: "Iradianta",
    sunChipModePosition: "Pozitia soarelui",
    alwaysDaylight: "Mereu lumina zilei",
    alwaysDaylightHint:
      "Pastreaza scena luminata ca in plina zi, si noaptea. Soarele, orele lui si toate valorile raman reale.",
    sunChipModeForecast: "Prognoza solara",
    pickBuildings: "Alege cladirile casei",
    pickBuildingsDone: "Gata",
    pickBuildingsHint:
      "Apoi atinge o cladire in previzualizare pentru a o adauga la casa sau a o scoate.",
    displayUpdateFrequency: "Detaliul graficului",
    displayUpdateFrequencyHelp:
      "Cate puncte pe ora deseneaza graficele. Datele in sine sunt intotdeauna statisticile de 5 minute ale Home Assistant; aceasta controleaza doar cat de dens este trasata curba: 1 = un punct pe ora (cel mai neted, cel mai usor de redat), 6 = un punct la fiecare 10 minute (detaliu complet, cel mai greu). Implicit 4 = un punct la fiecare 15 minute. Coboara-l pe dispozitive mai vechi sau mai lente pentru a reduce costul redarii. Curba de prognoza urmeaza aceeasi cadenta, asa ca o setare mai fina rezolva si scaderile scurte de umbra (un copac care taie productia o jumatate de ora) pe care o curba orara le sare.",
    valueDecimals: "Zecimale",
    valueDecimalsHelp:
      "Numarul de zecimale afisate la fiecare valoare, astfel incat cipurile sa arate uniform. Se aplica valorilor in kW (watii intregi raman intregi) si celor in kWh. De la 0 la 3, implicit 1.",
    powerUnit: "Unitate de putere",
    powerUnitHelp:
      "Unitatea pentru fiecare citire a puterii de pe card (cipuri, indicii graficului). Energia o urmeaza si ea, astfel incat cardul ramane consecvent: kW se imperecheaza cu kWh, W cu Wh. Adaptivă alege unitatea pentru fiecare valoare: wați sub un kilowatt, kilowați peste.",
    energyUnit: "Unitate de energie",
    energyUnitHelp:
      "Unitate pentru fiecare total de energie (curba zilei, panoul de detalii, totalurile zilnice din cronologie). Automat urmează unitatea de putere de mai sus; alegeți Wh sau kWh pentru a o seta separat.",
    energyUnitAuto: "Automat",
    unitAdaptive: "Adaptivă",
    irradianceUnit: "Unitatea constantei solare",
    irradianceUnitHelp:
      "Unitatea pentru citirea constantei solare (iradiere) de deasupra soarelui.",
    batterySign: "Semnul bateriei",
    batterySignHelp:
      "Semnul afisat pe cipul bateriei. Implicit este minus la incarcare si plus la descarcare. Inversat le schimba intre ele. Ascuns afiseaza valoarea fara semn.",
    batterySignDefault: "Implicit",
    batterySignInverted: "Inversat",
    batterySignHidden: "Ascuns",
    noUiMode: "Mod fara interfata",
    noUiModeHint:
      "Estompeaza timeline-ul si controalele de pe card dupa cateva secunde de inactivitate. Orice atingere sau miscare le readuce. Ideal pentru un afisaj de perete.",
    noUiDelay: "Intarziere de inactivitate inainte de ascundere",
    noUiDelayHint:
      "Secunde de inactivitate inainte ca timeline-ul si controalele sa se estompeze in modul fara interfata. 0 pastreaza interfata ascunsa permanent. Folosit doar cand modul fara interfata este pornit.",
    showTimeline: "Arata cronologia",
    showTimelineHint:
      "Arata cronologia si selectorul de perioada sub scena. Oprit pastreaza doar scena.",
    showDetailPanel: "Arata informatii suplimentare",
    showDetailPanelHint:
      "Permite deschiderea mini-panoului per cip (metrici agregate) in coltul din dreapta sus atunci cand este atins un cip. Oprit nu il arata niciodata.",
    showSunTimes: "Arata orele de rasarit / apus",
    showSunTimesHint:
      "Arata orele de rasarit si apus si marcajele lor la baza arcului solar.",
    showHorizonLine: "Afișează orizontul terenului",
    showHorizonLineHint: "Desenează linia orizontului reliefului în jurul casei, calculată din terenul local. Orizontul estompează întotdeauna soarele în mod realist în spatele dealurilor; aceasta doar afișează sau ascunde linia desenată.",
    horizonLineColor: "Culoarea orizontului terenului",
    horizonLineColorHint: "Culoarea liniei orizontului terenului.",
    moonDisplay: "Modul de afișare a lunii",
    moonDisplayHint: "Desenează luna pe propriul arc cu o seceră fidelă fazei, mereu în fața soarelui. Pur estetic: fără etichetă, fără valoare.",
    moonDisplayAlways: "Întotdeauna",
    moonDisplayNight: "Noapte",
    moonDisplayHidden: "Dezactivat",
    sceneZoom: "Zoom scenă",
    sceneZoomHint: "Mărește harta, clădirile și umbrele din jurul casei: 1x este redarea implicită, 1,5x și 2x le afișează mai mari. Soarele, arcele și etichetele își păstrează dimensiunea.",
    lockRotation: "Blocheaza rotirea",
    lockRotationHint:
      "Trageți de previzualizare pentru a roti și înclina scena la vederea dorită, apoi activați această opțiune. Blocarea îngheață acea vedere (rotirea prin tragere și rotația automată în repaus sunt dezactivate) și salvează unghiul în card, astfel încât exact aceeași vedere apare pe fiecare dispozitiv și browser. Dezactivați-o pentru a roti din nou liber.",
    chipsSection: "Afisarea entitatilor",
    chipsIntro:
      "Arata sau ascunde fiecare entitate si alege-i pictograma si culoarea. Casa urmeaza cipul selectat sau, implicit, culoarea ta principala.",
    chipIrradiance: "Afisare iradianta",
    chipProduction: "Afisare productie",
    chipGrid: "Afisare retea",
    chipGenerator: "Afisare generator",
    generatorSource: "Generator",
    generatorSourceHint:
      "Home Assistant nu are o sursa pentru generatoare, asa ca generatorul se adauga in panoul Energie ca sursa de retea. Alege-o aici: primeste propriul cip si nu mai este socotita la retea.",
    generatorNone: "Niciunul",
    chipBattery: "Afisare baterie",
    chipHome: "Afisare consum casa",
    chipSize: "Dimensiunea cipurilor",
    chipSizeHint: "Mărește sau micșorează cipurile și spațiul dintre ele. Util pe o tabletă de perete.",
    chipBorder: "Chenarul cipurilor",
    chipShadow: "Umbra cipurilor",
    chipLayout: "Dispunerea cipurilor",
    chipLayoutHint: "Oglindește cipurile în jurul casei, după partea din care o privești.",
    chipLayoutDefault: "Normală",
    chipLayoutVertical: "Sus și jos inversate",
    chipLayoutHorizontal: "Stânga și dreapta inversate",
    chipLayoutBoth: "Ambele inversate",
    chipOffset: "Deplasare în pixeli: dreapta, jos",
    costChipMode: "Afișajul cipului de cost",
    costChipRate: "Cost pe oră, chiar acum",
    costChipDay: "Ziua până acum",
    chipSelfSufficiency: "Autosuficiență",
    batteryChipModeBoth: "Ambele",
    customChips: "Cipurile tale",
    customChipsHint: "Adaugă orice entitate: un rezervor de apă, mașina, un senzor exterior. Atinge cipul ca să o deschizi.",
    customChipAdd: "Adaugă un cip",
    customChipRemove: "Elimină",
    customChipName: "Nume (opțional)",
    dcCoupled: "Energia solară trece prin baterie",
    dcCoupledHint: "Pentru sistemele cuplate în curent continuu: panourile alimentează bateria, iar casa este alimentată din ea. Se schimbă doar desenul.",
    autoGroups: "Completează automat grupurile libere",
    autoGroupsHint: "Dispozitivele care au folosit cea mai multă energie în ultima zi ocupă grupurile pe care nu le-ai atribuit.",
    groupMinPower: "Ascunde un grup sub",
    houseModel: "Casa ta în 3D (fișier OBJ)",
    houseModelHint: "Un model simplu, fără texturi, în dosarul www al Home Assistant. Ia locul clădirii casei tale.",
    houseModelSize: "Dimensiune la sol",
    houseModelRotation: "Rotație",
    houseModelUpAxis: "Axa îndreptată în sus",
    houseModelEast: "Deplasare spre est",
    houseModelNorth: "Deplasare spre nord",
    groupsConfigTitle: "Configurare grupuri",
    optionalSensors: "Senzori optionali",
    solarIrradianceEntity: "Entitatea de iradianta solara",
    solarIrradianceEntityHelp:
      "Alege un senzor care raporteaza iradianta globala in unde scurte in W/m² (de regula o statie meteo Ecowitt / Davis / personala). Cand este setat, starea sa actuala si istoricul din recorder inlocuiesc Open-Meteo pentru iradianta live si trecuta peste tot unde apare (numarul de pe cipul soarelui, axa Y a graficului PV, colorarea arcului solar). Orele de prognoza raman pe Open-Meteo, deoarece un senzor nu poate purta valori viitoare.",
    liveDataTitle: "Stare configuratie",
    liveDataIntro:
      "Cipurile live arata doar senzori masurati. Fiecare familie are nevoie de senzorul optional de putere live al sursei sale din tabloul de bord Energie; curbele si totalurile provin intotdeauna din contoarele tale.",
    liveSolarOk: "Solar: senzor de putere live detectat.",
    liveSolarMissing:
      "Solar: niciun senzor de putere live, cipul de productie ramane ascuns. Adauga unul in Setari > Tablouri de bord > Energie > Panouri solare.",
    liveSolarAbsent:
      "Solar: nu este configurat in tabloul tau de bord Energie. Adauga acolo panouri solare pentru a obtine cipul de productie.",
    liveGridOk: "Retea: senzor de putere live detectat.",
    liveGridMissing:
      "Retea: niciun senzor de putere live, cipurile de import/export raman ascunse. Adauga unul in Setari > Tablouri de bord > Energie > Retea.",
    liveGeneratorOk: "Generator: senzor de putere live detectat.",
    liveGeneratorMissing:
      "Generator: niciun senzor de putere live, cipul lui si cel al casei raman ascunse. Adauga unul la acea sursa in Setari > Tablouri de bord > Energie.",
    liveGridMiswired:
      "Retea: senzorul de putere live contrazice contoarele tale (pare sa masoare o singura directie). Cipurile raman ascunse; configureaza un senzor cu semn sau modul Doi senzori.",
    liveGridAbsent:
      "Retea: nu este configurata in tabloul tau de bord Energie. Adauga acolo reteaua pentru a obtine cipurile de import si export.",
    liveBatteryOk: "Baterie: senzorii de putere live acopera fiecare baterie.",
    liveBatteryMissing:
      "Baterie: lipseste puterea live pentru cel putin o baterie, cipul de putere ramane ascuns. Adauga senzorul (senzorii) de putere in Setari > Tablouri de bord > Energie > Baterie.",
    liveBatteryAbsent:
      "Baterie: nu este configurata in tabloul tau de bord Energie. Adauga acolo o baterie pentru a obtine cipul de incarcare si descarcare.",
    liveHomeOk: "Consum casa: afisat, derivat din familiile live de mai sus.",
    liveHomeNote:
      "Consum casa: apare de indata ce fiecare familie configurata mai sus are senzorul sau live.",
    liveForecastOk:
      "Prognoză: fiecărei surse solare îi este atașat un furnizor.",
    liveForecastPartial:
      "Prognoză: lipsește un furnizor la {n} dintre sursele dumneavoastră solare, deci curba anunță mai puțin decât veți produce. Adăugați acolo Helios Forecast în Setări > Tablouri de bord > Energie > Panouri solare.",
    liveForecastMissing:
      "Prognoză: niciun furnizor pe sursa solară, deci curba se oprește la prezent. Instalați Helios Forecast și atașați-l în Setări > Tablouri de bord > Energie > Panouri solare.",
    liveHouseOk:
      "Casa: conturul ei este pe hartă, iar scena este centrată pe el.",
    liveHouseMissing:
      "Casa: nu există nicio clădire pe hartă la coordonatele dumneavoastră, așa că o casă generică îi ține locul. Adăugați-vă casa în OpenStreetMap sau corectați punctul în secțiunea Amplasarea casei.",
    openEnergyConfig: "Deschide configuratia Energie",
    buildingsSection: "Casa si cladiri",
    buildingsHint:
      'Pentru a pastra cardul fluid in zone urbane dense, doar cladirile aflate in raza configurata in jurul casei sunt redate in 3D. Casa in sine ramane la opacitate completa; cladirile din apropiere sunt redate cu opacitatea configurata, astfel incat ofera context urban fara a concura cu suprapunerile de date. Raza de grupare aduna anexele atasate (verande, garaje, soproane) in setul "casei".',
    displayRadius: "Raza de afisare",
    displayRadiusHelp:
      "Raza din jurul casei in care cladirile sunt preluate si desenate, pana la marginea discului hartii estompat. Coboara-o pentru a usura redarea pe un dispozitiv lent; 0 arata doar casa.",
    buildingCount: "Numarul de cladiri",
    buildingCountHelp:
      "Numarul maxim de cladiri din apropiere de desenat. Coboara-l pentru a usura redarea pe un dispozitiv lent.",
    buildingRealSize: "Inaltimi reale ale cladirilor",
    buildingRealSizeOn: "Pornit",
    buildingRealSizeOff: "Oprit",
    buildingRealSizeHint:
      "Pornit: foloseste inaltimile reale OpenStreetMap (plafonate pentru a pastra incadrarea lizibila). Oprit: da fiecarei cladiri aceeasi inaltime fixa de mai jos.",
    buildingHeight: "Inaltimea cladirii",
    hiddenDevicesEmpty:
      "Niciun dispozitiv individual nu este inca urmarit in tabloul tau de bord Energie. Adauga acolo consumul dispozitivelor pentru a le controla aici.",
    deviceVisibilityLabel: "Arata dispozitivul",
    group: "Grup",
    noGroup: "Fara grup",
    groupAssignHint:
      "Trageți dispozitivele într-un grup. Ce rămâne mai jos nu aparține niciunui grup.",
    groupDropHere: "Trageți un dispozitiv aici",
    backToLive: "Înapoi la live",
    buildingClusterRadius: "Raza de grupare a casei",
    buildingClusterRadiusHelp:
      "Raza din jurul casei in care anexele atasate (verande, garaje, soproane) sunt tratate ca parte a casei: sunt redate la opacitatea si culoarea completa a casei, in loc de vecini estompati. 0 pastreaza doar cladirea principala.",
    buildingOpacity: "Opacitatea cladirilor din jur",
    buildingColor: "Culoarea cladirilor",
    buildingColorHelp: "Nuanta de baza aplicata cladirilor din jur in scena.",
    shadowsSection: "Umbre",
    moonSection: "Configurarea lunii",
    shadowsEnabled: "Arata umbrele",
    shadowsEnabledOn: "Afisate",
    shadowsEnabledOff: "Ascunse",
    shadowsEnabledHint:
      "Comuta umbrele proiectate pe sol de cladiri pe masura ce soarele se misca.",
    shadowOpacity: "Opacitatea umbrelor",
    shadowOpacityHint: "Opacitatea umbrelor proiectate pe sol.",
    resetSection: "Resetare",
    resetSectionHint:
      "Instrumente de intretinere: repreia datele stocate in cache ale cardului sau reseteaza toate optiunile la valorile implicite.",
    resetCacheButton: "Reseteaza cache-ul de date",
    resetCacheWarning:
      "Atentie: aceasta repreia tot ce a stocat cardul in cache: vremea Open-Meteo, fiecare serie de energie din memorie (productie, retea, baterie, dispozitive, iradianta), calibrarea prognozei rafinate si amprentele cladirilor OpenFreeMap, pentru fiecare card Helios deschis pe aceasta pagina. Foloseste-o pentru a curata o calibrare blocata sau date de vreme/harta invechite; o repreluare completa dureaza cateva minute, in functie de serverul tau HA. Datele tale din interiorul Home Assistant nu sunt niciodata atinse.",
    resetCacheDone: "Cache golit ✓",
    resetOptionsButton: "Reseteaza optiunile la valorile implicite",
    resetOptionsConfirm: "Apasa din nou pentru a confirma",
    resetOptionsWarning:
      "Atentie: aceasta reseteaza TOATE optiunile acestui card la valorile implicite: vizibilitatea cipurilor, culorile si pictogramele, numele/culorile/pictogramele grupurilor, cladirile, umbrele, unitatile si orice alta setare. Datele tale din Home Assistant si tabloul de bord Energie raman neatinse, dar personalizarea ta este stearsa si nu poate fi anulata.",
    resetOptionsDone: "Optiuni resetate ✓",
    aboutSection: "Despre",
    aboutVersionLabel: "Versiune",
    aboutRepoCard: "Helios",
    aboutCoffeeMessage:
      "Helios este construit de un singur dezvoltator pasionat, cu multa energie si foarte putin somn. Daca iti place munca mea, o mica stea pe GitHub ma ajuta deja enorm, iar daca poti, o mica cafea tine proiectul in viata.",
    aboutDeveloperLabel: "Dezvoltator",
    aboutDeveloperLinkedIn: "LinkedIn",
    aboutCoffeeLink: "Cumpara-mi o cafea",
  },
};
