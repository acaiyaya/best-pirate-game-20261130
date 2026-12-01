export const SEA = { width: 6900, height: 5200, day: 92, goal: 10_000 };

export const HELM = {
  topSpeed: 160, turnRate: 1.92, safeDockSpeed: 76, boardSpeed: 64,
  harbour: 145, reefSpeed: 0.62, shallowSpeed: 0.67, acceleration: 2.25,
};

export const GUNS = {
  halfArc: Math.PI * 0.245, range: 490, shotSpeed: 360, broadside: 4,
  baseReload: 6.8, damage: 9.2, grapple: 121, boardingTime: 3.8,
};

export const WEATHER = {
  baseSpeed: 15, squallRadius: 590, reefDamage: 5.1, stormDamage: 1.6,
  whirlpool: { x: 5440, y: 1110, radius: 315 },
};

export const GOODS = {
  rum: { name: 'Rum', weight: 2, mark: 'RU' },
  spice: { name: 'Spice', weight: 1, mark: 'SP' },
  silk: { name: 'Silk', weight: 1, mark: 'SI' },
  salt: { name: 'Salt', weight: 2, mark: 'SA' },
  powder: { name: 'Powder', weight: 1, mark: 'PW' },
  rations: { name: 'Rations', weight: 1, mark: 'RA' },
};

export const STORES = {
  gold: 720, capacity: 104, crew: 18, maxCrew: 44, wage: 3, rationPeriod: 24,
  cargo: { rum: 6, spice: 0, silk: 0, salt: 0, powder: 24, rations: 24 },
};

export const UPGRADES = {
  guns: { name: 'Extra gunports', cost: 640, detail: '+1 gun per broadside · adds weight', max: 3 },
  copper: { name: 'Copper sheathing', cost: 820, detail: '+18% speed · less drag in shoals', max: 1 },
  hold: { name: 'Expanded hold', cost: 580, detail: '+36 hold capacity', max: 2 },
  sails: { name: 'Fine canvas', cost: 490, detail: '+13% drive · better upwind', max: 2 },
};

// Base buy prices follow the GOODS order. Each outpost exports something different.
export const ISLANDS = [
  { id: 'gullgrave', name: 'Port Gullgrave', port: 'Port Gullgrave', short: 'Gullgrave', x: 1140, y: 3010, radius: 330, bay: -0.87, color: '#465f50', prices: [32, 92, 81, 23, 11, 9], hire: 31, repair: 4, note: 'Home harbour · shipyard' },
  { id: 'saltspire', name: 'Saltspire Rock', port: 'Brinehook', short: 'Saltspire', x: 2260, y: 1770, radius: 232, bay: 0.22, color: '#778173', prices: [43, 98, 84, 9, 7, 12], hire: 38, repair: 5, note: 'Salt pans · powder magazine' },
  { id: 'lantern', name: 'Deadman’s Lantern', port: 'Cutthroat Quay', short: 'Lantern', x: 1400, y: 4200, radius: 285, bay: -1.27, color: '#636345', prices: [15, 91, 72, 28, 15, 11], hire: 16, repair: 7, note: 'Rum distillery · crew for hire' },
  { id: 'crown', name: 'Broken Crown Cay', port: 'Crownmarket', short: 'Crown', x: 4100, y: 3100, radius: 310, bay: 2.22, color: '#80644f', prices: [69, 142, 41, 51, 22, 18], hire: 48, repair: 7, note: 'Silk exchange · pays well for spice' },
  { id: 'teeth', name: 'The Widow’s Teeth', port: 'Needlehaven', short: 'Teeth', x: 3120, y: 1120, radius: 200, bay: 1.42, color: '#725e57', prices: [47, 104, 89, 19, 16, 15], hire: 25, repair: 6, note: 'Reef maze · wreck salvage' },
  { id: 'serpiente', name: 'Isla Serpiente', port: 'Viper’s Landing', short: 'Serpiente', x: 5560, y: 4090, radius: 375, bay: -2.23, color: '#4b6746', prices: [45, 28, 118, 41, 19, 8], hire: 34, repair: 8, note: 'Spice groves · snake-infested shore' },
  { id: 'chapel', name: 'The Drowned Chapel', port: 'Bellkeeper’s Rest', short: 'Chapel', x: 5930, y: 1310, radius: 260, bay: 1.46, color: '#5d6273', prices: [64, 107, 98, 39, 20, 21], hire: 42, repair: 9, note: 'Sunken gold · squall belt' },
];

export const FLEET = [
  { id: 'kestrel', name: 'HMS Kestrel', model: 'cutter', navy: true, scale: 0.78, hull: 79, crew: 13, speed: 124, turn: 1.37, guns: 3, range: 480, chest: 215, loot: { salt: 13, powder: 13 }, route: [[1950, 2540], [2040, 2120], [2780, 1730], [2870, 2390]] },
  { id: 'goose', name: 'The Fat Goose', model: 'galleon', scale: 1.18, hull: 139, crew: 21, speed: 73, turn: 0.78, guns: 3, range: 0, chest: 645, loot: { silk: 17, spice: 23, rum: 7 }, route: [[4200, 3610], [4820, 4160], [5270, 3650], [4730, 3290]], layover: 9 },
  { id: 'escort', name: 'HMS Tern', model: 'cutter', navy: true, screen: 'goose', scale: 0.69, hull: 57, crew: 10, speed: 134, turn: 1.52, guns: 2, range: 385, chest: 145, loot: { powder: 11, rations: 8 }, route: [[4060, 3810], [4890, 4200], [5420, 3530], [4730, 3130]] },
  { id: 'ironclad', name: 'HMS Ironclad', model: 'flagship', navy: true, scale: 1.47, hull: 275, crew: 41, speed: 86, turn: 0.72, guns: 5, range: 570, chest: 1720, loot: { silk: 26, powder: 24 }, route: [[5560, 1840], [6390, 1840], [6570, 980], [6120, 760]], layover: 3 },
  { id: 'eel', name: 'The Grinning Eel', model: 'sloop', scale: 0.88, hull: 88, crew: 15, speed: 111, turn: 1.46, guns: 3, range: 440, chest: 405, loot: { rum: 16, powder: 10 }, route: [[3390, 1450], [3690, 965], [3230, 710], [2810, 1030]] },
];

export const WRECKS = [
  { id: 'magpie', name: 'Wreck of the Magpie', x: 2620, y: 1250, gold: 720, loot: { rum: 10, powder: 8 } },
  { id: 'heir', name: 'Wreck of the Heir Apparent', x: 3640, y: 890, gold: 1180, loot: { silk: 13, salt: 12 } },
  { id: 'saint', name: 'Wreck of the Saint Orla', x: 5750, y: 755, gold: 1870, loot: { spice: 15, powder: 9 } },
  { id: 'vigil', name: 'Wreck of the Vigil', x: 3740, y: 4260, gold: 510, loot: { rations: 14, rum: 10 } },
];
