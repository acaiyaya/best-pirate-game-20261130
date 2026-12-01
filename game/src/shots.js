import { GUNS, SEA } from './config.js';
import { emitWater } from './cannons.js';
import { bearing, distance, TAU } from './random.js';
import { squallsAt } from './world.js';

function place(ship, x, y, heading, speed) {
  Object.assign(ship, { x, y, heading, speedNow: speed,
    vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed });
}

function stageVolley(game, source, target, firstDelay, count) {
  const side = bearing(source, target);
  const x = source.x + Math.cos(side) * 26;
  const y = source.y + Math.sin(side) * 26;
  for (let i = 0; i < count; i++) {
    const delay = firstDelay + i * 0.15;
    const lead = delay + distance(source, target) / GUNS.shotSpeed;
    const aim = bearing({ x, y }, { x: target.x + target.vx * lead * 0.75, y: target.y + target.vy * lead * 0.75 });
    game.balls.push({ x: x + i * 8, y: y - i * 5, source, angle: aim + (i - 1) * 0.036,
      speed: GUNS.shotSpeed, remaining: GUNS.range, reach: GUNS.range, delay,
      strength: source === game.player ? 1 : 0.52, rigging: source === game.player });
  }
  emitWater(game, 'smoke', x, y, 14);
  for (const particle of game.particles.slice(-14)) {
    particle.life = particle.total = 3.6 + game.random() * 1.2;
    particle.vx *= 0.35;
    particle.vy = particle.vy * 0.3 + 8;
    particle.size *= 1.3;
  }
}

export function stageShot(name, game) {
  const { player, fleet, stores, world } = game;
  const kestrel = fleet.find(({ id }) => id === 'kestrel');
  if (name === 'title') {
    game.state = 'title';
    place(player, 1675, 2660, -0.71, 104);
    place(kestrel, 1908, 2445, -1.18, 72);
    place(fleet.find(({ id }) => id === 'eel'), 2040, 2680, -2.86, 62);
  }
  if (name === 'broadside') {
    game.state = 'sailing';
    game.time = 104;
    game.wanted = 1;
    world.waypoint = { ...world.islands[1].harbour, name: world.islands[1].port };
    place(player, 2070, 2160, -0.78, 80);
    place(kestrel, 2350, 2310, -0.50, 81);
    kestrel.routeIndex = 3;
    kestrel.reload.port = kestrel.reloadTotal.port = 3.1;
    kestrel.reload.starboard = kestrel.reloadTotal.starboard = 3.1;
    kestrel.hull = 59;
    player.hull = 96;
    stores.gold = 1240;
    stores.crew = 21;
    stageVolley(game, player, kestrel, 0, 2);
    stageVolley(game, player, kestrel, 1.47, 4);
    stageVolley(game, kestrel, player, 1.83, 3);
  }
  if (name === 'port') {
    const home = world.islands[0];
    game.state = 'docked';
    game.time = 194;
    game.safeHarbour = true;
    game.dock = home;
    place(player, home.harbour.x + 12, home.harbour.y + 23, -0.85, 0);
    player.sails = 0;
    place(kestrel, player.x + 294, player.y + 154, 2.45, 92);
    place(fleet.find(({ id }) => id === 'escort'), player.x + 204, player.y - 217, -0.7, 82);
    stores.gold = 2180;
    stores.crew = 22;
    Object.assign(stores.cargo, { spice: 9, silk: 8, salt: 4, powder: 19 });
  }
  if (name === 'storm') {
    const ironclad = fleet.find(({ id }) => id === 'ironclad');
    game.state = 'sailing';
    game.time = 38 * ((0.18 - game.phase + TAU) % TAU + TAU);
    const storm = squallsAt(game.time, game.phase)[0];
    place(player, storm.x, storm.y, 2.38, 40);
    player.sails = 1;
    place(ironclad, storm.x + 240, storm.y + 162, 2.05, 71);
    ironclad.wait = 0;
    ironclad.routeIndex = 1;
    ironclad.reload.port = ironclad.reloadTotal.port = 3.1;
    ironclad.reload.starboard = ironclad.reloadTotal.starboard = 3.1;
    game.wanted = 3;
    stores.gold = 3760;
    stores.crew = 26;
    stores.morale = 83;
  }
  game.day = 1 + Math.floor(game.time / SEA.day);
}
