import { GUNS, GOODS, SEA, UPGRADES } from './config.js';
import { clamp, distance, mulberry32, TAU } from './random.js';
import { boundShip, createWorld, nearbyPort, nearbySalvage, setWaypoint, squallsAt } from './world.js';
import { windAt } from './wind.js';
import { launchBrig, launchFleet, sailBrig, sailFleet } from './ships.js';
import { advanceOrdnance, boardableShip, beginBoarding, enemyBroadside, fireBroadside,
  nearestBroadside, resolveBoarding, sideInArc, SIDES } from './cannons.js';
import { createStores, feedCrew, fitUpgrade, hireCrew, issueRum, recoverLoot, repairHull, tradeCargo } from './cargo.js';
import { createAudio } from './audio.js';
import { bindInput } from './input.js';
import { createUI } from './ui.js';
import { chartProjection, renderChart, renderGame } from './render.js';
import { stageShot } from './shots.js';

const sea = document.getElementById('sea');
const chart = document.getElementById('chart');
const seaContext = sea.getContext('2d', { alpha: false });
const chartContext = chart.getContext('2d', { alpha: false });
const sound = createAudio();
const ui = createUI();
const params = new URLSearchParams(location.search);
const requestedSeed = params.get('seed');
const initialSeed = requestedSeed !== null && Number.isFinite(Number(requestedSeed)) ? Number(requestedSeed) >>> 0 : freshSeed();
const requestedShot = params.get('shot');
const shot = ['title', 'broadside', 'port', 'storm'].includes(requestedShot) ? { name: requestedShot } : null;

function freshSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

function createGame(seed, staged = null) {
  const world = createWorld(seed);
  const player = launchBrig(world);
  const random = mulberry32(seed);
  const phase = random() * TAU;
  const game = {
    seed, world, player, random, phase, sound, ui, shot: staged,
    fleet: launchFleet(), stores: createStores(), day: 1, time: 0, visualTime: 0,
    state: 'title', paused: false, resumeState: 'sailing', wanted: 0, balls: [], particles: [],
    squalls: squallsAt(0, phase), wind: {}, lightning: 0, lightningCycle: -1,
    toast: null, prompt: null, encounter: null, dock: null, chartExpanded: false,
    safeHarbour: false, hazard: '', victory: '', defeat: '', hoverSide: null,
    camera: null,
    notify(message) { this.toast = { message, until: this.visualTime + 4 }; },
  };
  updateWeather(game);
  return game;
}

let game = createGame(initialSeed, shot);
stageShot(shot?.name ?? 'title', game);
updateWeather(game);
if (game.state === 'sailing') updatePrompt(game);
let waterPointer = null;

function updateWeather(game) {
  const clock = game.state === 'title' ? game.visualTime * 0.45 : game.time;
  game.squalls = squallsAt(clock, game.phase);
  game.wind = windAt(game.player.x, game.player.y, clock, game.squalls, game.phase);
}

function updatePrompt(game) {
  const port = nearbyPort(game.world, game.player);
  const salvage = nearbySalvage(game.world, game.player);
  const prize = boardableShip(game);
  game.safeHarbour = !!port;
  game.prompt = port ? { label: `Dock at ${port.port} [F]` }
    : salvage ? { label: `Salvage ${salvage.name} [F]` }
    : prize ? { label: `Board ${prize.name} [F]` } : null;
}

function updateEncounter(game, dt) {
  const encounter = game.encounter;
  if (!encounter) return;
  encounter.remaining = Math.max(0, encounter.remaining - dt);
  if (encounter.remaining > 0) return;
  game.encounter = null;
  const target = encounter.target;
  if (encounter.kind === 'Boarding') {
    resolveBoarding(game, target);
    return;
  }
  const { stores, world } = game;
  target.claimed = true;
  const loaded = recoverLoot(stores, target.gold, target.loot ?? {});
  const foundMap = target !== world.treasure && !target.flotsam && !world.treasure.known;
  if (foundMap) world.treasure.known = true;
  game.sound.coin();
  game.notify(`Recovered ${target.gold} gold${loaded ? ` and ${loaded} cargo` : ''}${foundMap ? ' · a buried cache is marked on the chart' : ''}.`);
}

function checkVoyage(game) {
  if (game.victory || game.stores.gold >= SEA.goal) {
    game.victory ||= 'Ten thousand gold in the strongbox — the Reach is yours, Captain Voss.';
    game.state = 'victory';
  } else if (game.player.hull <= 0 || (game.stores.morale <= 0 && game.stores.gold <= 0)) {
    game.defeat = game.player.hull <= 0 ? 'sunk' : 'mutiny';
    game.state = 'gameover';
  }
  if (game.state === 'victory' || game.state === 'gameover') {
    game.prompt = null;
    game.encounter = null;
  }
}

function sail(game, dt) {
  game.time += dt;
  game.day = 1 + Math.floor(game.time / SEA.day);
  updateWeather(game);
  if (game.encounter) {
    for (const side of SIDES) game.player.reload[side] = Math.max(0, game.player.reload[side] - dt);
    game.player.roll = Math.sin(game.visualTime * 1.8) * (0.02 + game.wind.storm * 0.10);
  } else sailBrig(game, helm(), dt);
  game.safeHarbour = !!nearbyPort(game.world, game.player);
  sailFleet(game, dt, enemyBroadside);
  advanceOrdnance(game, dt);
  if (game.player.hull > 0) updateEncounter(game, dt);
  feedCrew(game.stores, dt, (message) => game.notify(message));
  updatePrompt(game);
  checkVoyage(game);
}

function updateLightning(game) {
  const pulse = game.visualTime + 7.1;
  const cycle = Math.floor(pulse / 8.6);
  const age = pulse % 8.6;
  game.lightning = game.wind.storm * Math.max(0, 1 - age * 3.3);
  if (game.lightning > 0.5 && cycle !== game.lightningCycle) {
    game.lightningCycle = cycle;
    game.sound.thunder();
  }
}

function moor(port) {
  game.dock = port;
  game.player.sails = 0;
  for (const key of ['speedNow', 'vx', 'vy', 'recoilX', 'recoilY', 'shake']) game.player[key] = 0;
  game.paused = false;
  game.safeHarbour = true;
  game.prompt = null;
  game.encounter = null;
  game.balls = [];
  game.particles = [];
  game.state = 'docked';
  ui.selectTab('market');
}

function castOff() {
  game.dock = null;
  game.player.sails = 2;
  game.state = 'sailing';
  updateWeather(game);
  updatePrompt(game);
}

function interact() {
  if (game.state === 'docked') { castOff(); return; }
  if (game.state !== 'sailing' || game.encounter) return;
  const port = nearbyPort(game.world, game.player);
  if (port) { moor(port); return; }
  const salvage = nearbySalvage(game.world, game.player);
  if (salvage) {
    Object.assign(game.player, { sails: 0, speedNow: 0, vx: 0, vy: 0 });
    game.encounter = { kind: 'Salvaging', target: salvage, remaining: 3, total: 3 };
    return;
  }
  const target = boardableShip(game);
  if (target) beginBoarding(game, target);
}

function togglePause() {
  if (game.paused) {
    game.state = game.resumeState;
    game.paused = false;
  } else if (game.state === 'sailing' || game.state === 'docked') {
    game.resumeState = game.state;
    game.state = 'paused';
    game.paused = true;
  }
}

function portService(command) {
  const { dock, stores, player, day } = game;
  const [verb, name, amount] = command.split('-');
  let message;
  if (verb === 'tab' && ['market', 'crew', 'yard'].includes(name)) ui.selectTab(name);
  if (verb === 'fit' && Object.hasOwn(UPGRADES, name)) message = fitUpgrade(stores, name);
  if (command === 'hire') message = hireCrew(stores, dock);
  if (command === 'repair') message = repairHull(stores, dock, player);
  if (command === 'rum') message = issueRum(stores);
  if (['buy', 'sell'].includes(verb) && Object.hasOwn(GOODS, name) && ['1', '5'].includes(amount)) {
    const result = tradeCargo(stores, dock, day, name, verb === 'buy', Number(amount));
    if (result.success) game.sound.coin();
    message = result.message;
  }
  if (message) game.notify(message);
  checkVoyage(game);
}

function tryFire(side) {
  if (game.state !== 'sailing' || !SIDES.includes(side)) return false;
  game.safeHarbour = !!nearbyPort(game.world, game.player);
  return fireBroadside(game, game.player, side);
}

function action(command) {
  if (command === 'mute') { ui.mute(sound.toggle()); return; }
  if (command === 'chart') { game.chartExpanded = !game.chartExpanded; return; }
  if (command === 'pause') { togglePause(); return; }
  if (command === 'confirm' || command === 'start') {
    if (game.paused) togglePause();
    else if (['title', 'victory', 'gameover'].includes(game.state)) {
      const seed = game.state === 'title' ? game.seed : freshSeed();
      game = createGame(seed);
      game.state = 'sailing';
      ui.selectTab('market');
      updateWeather(game);
      updatePrompt(game);
    }
    return;
  }
  if (command === 'interact' || (command === 'undock' && game.state === 'docked')) { interact(); return; }
  if (game.state === 'docked') { portService(command); return; }
  if (game.state !== 'sailing' || game.encounter) return;
  if (command === 'port') tryFire('port');
  if (command === 'starboard' || command === 'starboard-key') tryFire('starboard');
  if (command === 'nearest') tryFire(hoveredSide() || nearestBroadside(game) || 'port');
  if (command === 'raise') game.player.sails = clamp(game.player.sails + 1, 0, 3);
  if (command === 'lower') game.player.sails = clamp(game.player.sails - 1, 0, 3);
  if (command === 'reef') game.player.sails = game.player.sails === 1 ? 3 : 1;
}

function waterPoint(x, y) {
  return { x: game.camera.x + x / game.camera.zoom, y: game.camera.y + y / game.camera.zoom };
}

function hoveredSide() {
  return waterPointer && game.camera ? sideInArc(game.player, waterPoint(...waterPointer)) : null;
}

function onWater(x, y, clicked) {
  waterPointer = x === null ? null : [x, y];
  if (!clicked || !game.camera) return;
  const point = waterPoint(x, y);
  const target = game.fleet.filter((ship) => !ship.sunk && distance(ship, point) < 52 * ship.scale)
    .sort((a, b) => distance(a, point) - distance(b, point))[0];
  if (target) tryFire(sideInArc(game.player, target));
}

function onChart(x, y) {
  const projection = chartProjection(chart.clientWidth, chart.clientHeight);
  const point = { x: (x - projection.x) / projection.scale, y: (y - projection.y) / projection.scale };
  const { world } = game;
  const sites = [...world.islands, ...world.wrecks.filter((wreck) => !wreck.claimed)];
  if (world.treasure.known && !world.treasure.claimed) sites.push(world.treasure);
  const target = sites.sort((a, b) => distance(a, point) - distance(b, point))[0];
  if (distance(target, point) * projection.scale > 13) return;
  setWaypoint(world, target);
  game.notify(world.waypoint ? `Course set for ${target.name}` : 'Course cleared.');
}

function updateCamera() {
  const width = sea.clientWidth;
  const height = sea.clientHeight;
  const title = game.state === 'title';
  const docked = !!game.dock;
  const zoom = clamp(Math.min(width / 1180, height / 650), 0.56, 1.15);
  const xAnchor = title ? (width > 650 ? 0.61 : 0.60) : docked && width > 650 ? 0.55 : 0.46;
  const yAnchor = title && width <= 460 ? 0.67 : docked ? 0.48 : 0.49;
  const pan = title ? Math.sin(game.visualTime / 6.2) * 46 : 0;
  game.camera = {
    x: clamp(game.player.x - width * xAnchor / zoom + pan, 0, Math.max(0, SEA.width - width / zoom)),
    y: clamp(game.player.y - height * yAnchor / zoom + pan * 0.29, 0, Math.max(0, SEA.height - height / zoom)),
    zoom, width, height,
  };
}

const helm = bindInput(ui.root, sea, chart, action, onWater, onChart);
window.addEventListener('pointerdown', sound.unlock, { once: true });
window.addEventListener('keydown', sound.unlock, { once: true });

window.__ns = {
  get state() {
    const { state, day, stores, player, fleet, world, wanted, prompt, dock, victory, defeat } = game;
    const { x, y, heading, speedNow, sails, hull } = player;
    const { gold, crew, morale } = stores;
    return { screen: state, day, gold, hull, crew, morale, wanted, player: { x, y, heading, speedNow, sails },
      fleet: fleet.map(({ id, name, x, y, hull, sunk, mode }) => ({ id, name, x, y, hull, sunk, mode })),
      islands: world.islands.map(({ id, name, x, y }) => ({ id, name, x, y })),
      prompt: prompt?.label ?? null, dock: dock?.id ?? null, victory, defeat };
  },
  get balls() { return game.balls.length; },
  teleport(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    Object.assign(game.player, { x, y, speedNow: 0, vx: 0, vy: 0 });
    boundShip(game.player);
    updateWeather(game);
    if (game.state === 'sailing') updatePrompt(game);
  },
  fire(side) { return tryFire(side); },
  dockAt(islandId) {
    const island = game.world.islands.find(({ id }) => id === islandId);
    if (!island) return false;
    this.teleport(island.harbour.x, island.harbour.y);
    moor(island);
    return true;
  },
  setGold(n) { if (Number.isFinite(n)) game.stores.gold = Math.max(0, Math.floor(n)); },
  setHull(n) { if (Number.isFinite(n)) game.player.hull = clamp(n, 0, game.player.maxHull); },
};

let lastFrame;
function frame(now) {
  const elapsed = lastFrame === undefined ? 0 : (now - lastFrame) / 1000;
  lastFrame = now;
  game.visualTime += elapsed;
  if (game.state === 'sailing') sail(game, Math.min(0.05, elapsed));
  else if (game.state === 'title') updateWeather(game);
  else if (game.state === 'docked') checkVoyage(game);
  updateLightning(game);
  updateCamera();
  game.hoverSide = hoveredSide();
  game.sound.update(game);
  ui.update(game);
  renderGame(seaContext, game, game.camera);
  renderChart(chartContext, game);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
