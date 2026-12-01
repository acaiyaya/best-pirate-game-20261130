import { FLEET, GUNS, HELM, WEATHER } from './config.js';
import { cargoWeight, holdCapacity } from './cargo.js';
import { angleDelta, bearing, clamp, distance, lerp } from './random.js';
import { pointOfSail } from './wind.js';
import { boundShip, waterAt } from './world.js';

function newShip(spec, position, heading) {
  return {
    ...spec, ...position, heading, speedNow: 0, vx: 0, vy: 0, maxHull: spec.hull,
    rig: 100, sails: 3, roll: 0, shake: 0, recoilX: 0, recoilY: 0,
    reload: { port: 0, starboard: 0 }, reloadTotal: { port: 1, starboard: 1 }, mode: 'Patrol',
    routeIndex: 1, wait: 0, alerted: 0, sunk: false,
  };
}

export function launchBrig(world) {
  const home = world.islands[0].harbour;
  return newShip({ id: 'wake', name: 'Widow’s Wake', model: 'brig', scale: 1.10, hull: 120 }, { x: home.x + 75, y: home.y - 54 }, -0.59);
}

export function launchFleet() {
  return FLEET.map((spec) => {
    const [[x, y], [nextX, nextY]] = spec.route;
    const heading = Math.atan2(nextY - y, nextX - x);
    const ship = newShip(spec, { x, y }, heading);
    if (spec.id === 'eel') ship.mode = 'Lying in wait';
    if (spec.layover) ship.wait = spec.layover;
    return ship;
  });
}

export const crippled = (ship) => ship.rig <= 30 || ship.hull < ship.maxHull * 0.30;

function decayMotion(ship, dt) {
  ship.shake *= Math.exp(-dt * 5.4);
  ship.recoilX *= Math.exp(-dt * 5.8);
  ship.recoilY *= Math.exp(-dt * 5.8);
  for (const side of ['port', 'starboard']) ship.reload[side] = Math.max(0, ship.reload[side] - dt);
}

export function sailBrig(game, helm, dt) {
  const { player: ship, stores, world, wind } = game;
  const water = waterAt(world, ship);
  const point = pointOfSail(ship.heading, wind, stores.upgrades.sails);
  const mass = 1 - 0.27 * (cargoWeight(stores) / holdCapacity(stores)) - stores.upgrades.guns * 0.052;
  const copper = stores.upgrades.copper;
  const trim = [0, 0.42, 0.71, 1][ship.sails];
  const gust = clamp(wind.speed / 17, 0.5, 1.46);
  const target = HELM.topSpeed * trim * point.drive * mass * (1 + copper * 0.18 + stores.upgrades.sails * 0.13)
    * gust * (1 - water.shallow * (1 - HELM.shallowSpeed - copper * 0.13))
    * (water.reef ? HELM.reefSpeed : 1) * (0.61 + ship.rig * 0.0039);
  const steering = (0.57 + 0.43 * Math.min(1, ship.speedNow / 50)) * (0.85 + mass * 0.15);
  ship.heading += helm * HELM.turnRate * point.turn * steering * dt;
  ship.speedNow = lerp(ship.speedNow, target, 1 - Math.exp(-dt * (ship.sails ? HELM.acceleration : 3.8)));
  const swell = Math.sin(game.time * 1.8 + ship.x / 170);
  const weatherPush = wind.storm * (ship.sails <= 1 ? 6 : 23) * swell;
  const current = water.current ** 1.5 * 105;
  ship.vx = Math.cos(ship.heading) * ship.speedNow + Math.cos(wind.direction + 0.7) * weatherPush + Math.cos(water.swirl) * current;
  ship.vy = Math.sin(ship.heading) * ship.speedNow + Math.sin(wind.direction + 0.7) * weatherPush + Math.sin(water.swirl) * current;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.roll = swell * (0.019 + wind.storm * 0.10);
  boundShip(ship);

  const contact = waterAt(world, ship);
  if (contact.islandHit) {
    const { island, edge } = contact.islandHit;
    const outward = bearing(island, ship);
    ship.x = island.x + Math.cos(outward) * (edge + 16);
    ship.y = island.y + Math.sin(outward) * (edge + 16);
    ship.hull -= dt * (island.id === 'serpiente' ? 8 : 4.5);
    ship.speedNow *= 0.93;
    game.hazard = island.id === 'serpiente' ? 'Viper shore · keep to the harbour' : 'Aground · turn out to sea';
  } else if (water.reef) {
    ship.hull -= WEATHER.reefDamage * dt * (0.42 + ship.speedNow / 110);
    game.hazard = 'Reef under keel · steer clear';
  } else if (water.current > 0.25) {
    ship.hull -= water.current ** 3 * 5 * dt;
    game.hazard = 'Whirlpool · helm hard away';
  } else if (wind.storm > 0.55) {
    game.hazard = ship.sails > 1 ? 'Squall · reef canvas [R]' : 'Squall · canvas reefed';
    if (ship.sails > 1) {
      ship.rig = Math.max(18, ship.rig - wind.storm * ship.sails * dt * 0.72);
      ship.hull -= wind.storm * (ship.sails - 1) * WEATHER.stormDamage * dt;
    }
  } else game.hazard = water.shallow > 0.28 ? 'Shoal water' : '';
  decayMotion(ship, dt);
}

function followPatrol(ship, game, dt) {
  const waypoint = ship.route[ship.routeIndex];
  const marker = { x: waypoint[0], y: waypoint[1] };
  const separation = distance(ship, game.player);
  const attacked = ship.alerted > 0;
  const merchant = ship.screen ? game.fleet.find(({ id }) => id === ship.screen) : null;
  const screening = merchant && !merchant.sunk && (merchant.alerted > 0 || distance(merchant, game.player) < 470);
  const notice = ship.id === 'eel' ? 475 : ship.navy ? 255 + game.wanted * 85 : 0;
  const onStation = distance(ship, marker) < (ship.id === 'ironclad' ? 1150 : 930);
  const hunting = !game.safeHarbour && onStation && (screening || separation < notice || (attacked && separation < 860));
  let target = marker;
  let throttle = 1;
  ship.alerted = Math.max(0, ship.alerted - dt);
  if (ship.id === 'goose' && hunting) {
    ship.mode = 'Making sail';
    throttle = 1.16;
  } else if (hunting && ship.range) {
    ship.mode = ship.id === 'eel' ? 'Ambushing' : 'Engaging';
    const angle = bearing(ship, game.player);
    if (separation > ship.range * 0.75) target = game.player;
    else {
      const side = angleDelta(ship.heading, angle) >= 0 ? 1 : -1;
      const tangent = angle - side * (separation < 170 ? 1.9 : 1.37);
      target = { x: ship.x + Math.cos(tangent) * 200, y: ship.y + Math.sin(tangent) * 200 };
      throttle = 0.8;
    }
  } else if (ship.wait > 0) {
    ship.wait -= dt;
    throttle = 0;
    ship.mode = 'At anchor';
  } else if (ship.id === 'eel' && ship.routeIndex === 1 && distance(ship, marker) > 180 && game.player.y > 1850 && !attacked) {
    throttle = 0;
    ship.mode = 'Lying in wait';
  } else {
    ship.mode = ship.id === 'goose' ? 'On schedule' : merchant ? 'Escorting' : 'On patrol';
    if (distance(ship, marker) < 58) {
      ship.routeIndex = (ship.routeIndex + 1) % ship.route.length;
      if (ship.layover && ship.routeIndex % 2 === 1) ship.wait = ship.layover;
    }
  }
  const turn = angleDelta(ship.heading, bearing(ship, target));
  ship.heading += clamp(turn, -ship.turn * dt, ship.turn * dt);
  const damage = crippled(ship) ? 0.28 : 0.50 + ship.rig * 0.005;
  const course = Math.abs(turn) > 1.3 ? 0.68 : 1;
  ship.speedNow = lerp(ship.speedNow, ship.speed * throttle * damage * course, 1 - Math.exp(-dt * 1.8));
  ship.sails = ship.rig < 30 ? 1 : throttle ? 3 : 0;
  ship.vx = Math.cos(ship.heading) * ship.speedNow;
  ship.vy = Math.sin(ship.heading) * ship.speedNow;
  ship.roll = Math.sin(game.time * 1.6 + ship.x / 120) * 0.025;
}

export function sailFleet(game, dt, enemyFire) {
  for (const ship of game.fleet) {
    if (ship.sunk || game.encounter?.target === ship) continue;
    followPatrol(ship, game, dt);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    boundShip(ship);
    const land = waterAt(game.world, ship).islandHit;
    if (land) {
      const outward = bearing(land.island, ship);
      ship.x = land.island.x + Math.cos(outward) * (land.edge + 20);
      ship.y = land.island.y + Math.sin(outward) * (land.edge + 20);
      ship.heading += angleDelta(ship.heading, outward + Math.PI * 0.52) * dt * 2;
    }
    const separation = distance(ship, game.player);
    if (separation < 47 * ship.scale && separation > 0 && !game.safeHarbour) {
      const outward = bearing(ship, game.player);
      const push = 47 * ship.scale - separation;
      game.player.x += Math.cos(outward) * push;
      game.player.y += Math.sin(outward) * push;
      if (ship.speedNow + game.player.speedNow > 125) {
        game.player.hull -= dt * 6;
        game.player.shake = 1.2;
      }
    }
    if (ship.mode === 'Engaging' || ship.mode === 'Ambushing') enemyFire(game, ship);
    decayMotion(ship, dt);
  }
}

export function updateWanted(game, target) {
  if (target.navy) game.wanted = Math.min(5, game.wanted + (target.guns > GUNS.broadside ? 3 : 1));
}
