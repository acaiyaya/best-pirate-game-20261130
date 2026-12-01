import { GUNS, HELM } from './config.js';
import { recoverLoot } from './cargo.js';
import { angleDelta, bearing, clamp, distance } from './random.js';
import { crippled, updateWanted } from './ships.js';

export const SIDES = ['port', 'starboard'];
export const broadsideAngle = (ship, side) => ship.heading + (side === 'port' ? -1 : 1) * Math.PI / 2;

export function sideInArc(ship, target, reach = GUNS.range) {
  if (distance(ship, target) > reach) return null;
  const angle = bearing(ship, target);
  return SIDES.find((side) => Math.abs(angleDelta(broadsideAngle(ship, side), angle)) <= GUNS.halfArc) ?? null;
}

export function emitWater(game, kind, x, y, count = 1) {
  for (let index = 0; index < count; index++) {
    const random = game.random;
    const life = kind === 'smoke' ? 0.7 + random() * 1.1 : 0.4 + random() * 0.55;
    game.particles.push({ kind, x: x + (random() - 0.5) * 23, y: y + (random() - 0.5) * 23,
      vx: (random() - 0.5) * 42, vy: (random() - 0.5) * 39, life, total: life, size: 7 + random() * 13 });
  }
}

export function nearestBroadside(game) {
  const ranked = game.fleet.filter((ship) => !ship.sunk && sideInArc(game.player, ship));
  const target = ranked.sort((a, b) => distance(a, game.player) - distance(b, game.player))[0];
  return target ? sideInArc(game.player, target) : 'port';
}

export function fireBroadside(game, ship, side, quiet = false) {
  if (ship.reload[side] > 0 || game.encounter || game.safeHarbour) return false;
  const player = ship === game.player;
  const crew = player ? game.stores.crew : ship.crew;
  const guns = player ? GUNS.broadside + game.stores.upgrades.guns : ship.guns;
  const count = player ? Math.min(guns, game.stores.cargo.powder) : guns;
  if (!count) {
    if (!quiet) game.notify('Powder spent. Refit at a port.');
    return false;
  }
  if (player) game.stores.cargo.powder -= count;
  const base = broadsideAngle(ship, side);
  const reach = player ? GUNS.range : ship.range;
  const candidates = player ? game.fleet.filter((enemy) => !enemy.sunk) : [game.player];
  const target = candidates.filter((enemy) => sideInArc(ship, enemy, reach) === side)
    .sort((a, b) => distance(a, ship) - distance(b, ship))[0];
  const flight = target ? distance(ship, target) / GUNS.shotSpeed : 0;
  const lead = target ? { x: target.x + target.vx * flight * 0.75, y: target.y + target.vy * flight * 0.75 } : null;
  const aim = lead ? base + clamp(angleDelta(base, bearing(ship, lead)), -GUNS.halfArc, GUNS.halfArc) : base;
  ship.reload[side] = GUNS.baseReload * (player ? 1 : 1.43) * Math.max(0.51, (23 / (crew + 7)) ** 0.7);
  if (player) ship.reload[side] *= 1 + (100 - game.stores.morale) * 0.004;
  ship.reloadTotal[side] = ship.reload[side];
  ship.recoilX = -Math.cos(base) * (6 + count);
  ship.recoilY = -Math.sin(base) * (6 + count);
  ship.shake = 1.8;
  const startX = ship.x + Math.cos(base) * 25;
  const startY = ship.y + Math.sin(base) * 25;
  const spread = (player ? 0.11 : 0.17) + (target && flight < 0.48 ? 0.02 : 0);
  for (let index = 0; index < count; index++) {
    const offset = (index - (count - 1) / 2) * 10;
    const direction = aim + (count === 1 ? 0 : (index / (count - 1) - 0.5) * spread) + (game.random() - 0.5) * 0.04;
    const x = startX + Math.cos(ship.heading) * offset;
    const y = startY + Math.sin(ship.heading) * offset;
    game.balls.push({ x, y, source: ship, angle: direction, speed: GUNS.shotSpeed,
      remaining: reach, reach, delay: index * 0.042, strength: player ? 1 : ship.id === 'ironclad' ? 0.79 : 0.52,
      rigging: player && target && distance(ship, target) > 215 });
    emitWater(game, 'smoke', x, y, 3);
    emitWater(game, 'flash', x, y);
  }
  if (player || distance(ship, game.player) < 850) game.sound.cannon(player ? 1 : 0.44);
  return true;
}

export function enemyBroadside(game, enemy) {
  const side = sideInArc(enemy, game.player, enemy.range);
  if (side) fireBroadside(game, enemy, side, true);
}

function distanceToShot(ball, before, ship) {
  const dx = ball.x - before.x;
  const dy = ball.y - before.y;
  const ratio = clamp(((ship.x - before.x) * dx + (ship.y - before.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(ship.x - before.x - dx * ratio, ship.y - before.y - dy * ratio);
}

function sinkEnemy(game, ship) {
  ship.sunk = true;
  updateWanted(game, ship);
  game.stores.totals.victories++;
  emitWater(game, 'smoke', ship.x, ship.y, 17);
  if (ship.id === 'ironclad') {
    recoverLoot(game.stores, ship.chest, ship.loot);
    game.victory = 'Ironclad has gone under.';
  } else {
    game.world.wrecks.push({ id: ship.id, name: `Flotsam of ${ship.name}`, x: ship.x, y: ship.y,
      gold: Math.round(ship.chest * 0.82), loot: ship.loot, claimed: false, flotsam: true });
    game.notify(`${ship.name} sunk · recover her flotsam`);
  }
}

export function advanceOrdnance(game, dt) {
  for (const ball of game.balls) {
    if (ball.delay > 0) { ball.delay -= dt; continue; }
    const before = { x: ball.x, y: ball.y };
    ball.x += Math.cos(ball.angle) * ball.speed * dt;
    ball.y += Math.sin(ball.angle) * ball.speed * dt;
    ball.remaining -= ball.speed * dt;
    const candidates = ball.source === game.player ? game.fleet : game.safeHarbour ? [] : [game.player];
    const hit = candidates.find((ship) => !ship.sunk && distanceToShot(ball, before, ship) < 35 * ship.scale);
    if (hit) {
      hit.hull = Math.max(0, hit.hull - GUNS.damage * ball.strength * (ball.rigging ? 0.78 : 1));
      hit.rig = Math.max(0, hit.rig - (ball.rigging ? 7 : 2.6) * ball.strength);
      hit.shake = 3;
      hit.alerted = 34;
      ball.remaining = 0;
      emitWater(game, 'smoke', ball.x, ball.y, 5);
      if (hit === game.player || distance(hit, game.player) < 700) game.sound.splash(0.65);
      if (!hit.hull && hit !== game.player) sinkEnemy(game, hit);
    } else if (ball.remaining <= 0) {
      emitWater(game, 'splash', ball.x, ball.y, 3);
      if (distance(ball, game.player) < 700) game.sound.splash(0.34);
    }
  }
  game.balls = game.balls.filter((ball) => ball.remaining > 0);
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

export function boardableShip(game) {
  return game.fleet.find((enemy) => !enemy.sunk && enemy.id !== 'ironclad' && crippled(enemy)
    && distance(enemy, game.player) < GUNS.grapple);
}

export function beginBoarding(game, target) {
  if (game.player.speedNow > HELM.boardSpeed) return game.notify('Furl to half speed or less before grappling.');
  game.player.sails = 0;
  game.player.speedNow = 0;
  game.encounter = { kind: 'Boarding', target, remaining: GUNS.boardingTime, total: GUNS.boardingTime };
  game.notify(`Grapples fast · boarding ${target.name}`);
}

export function resolveBoarding(game, target) {
  const crew = game.stores.crew;
  const attack = crew * (0.62 + game.stores.morale * 0.007) * (0.88 + game.random() * 0.28);
  const defence = target.crew * (0.42 + 0.65 * target.hull / target.maxHull);
  if (attack < defence) {
    const losses = Math.min(crew - 1, Math.ceil(defence - attack) + 2);
    game.stores.crew -= losses;
    game.stores.morale = Math.max(0, game.stores.morale - 15);
    game.player.hull -= 9;
    target.crew = Math.max(2, target.crew - 3);
    game.notify(`Boarding repelled · ${losses} hands lost`);
    return;
  }
  const losses = Math.min(crew - 1, Math.floor(defence / 7));
  const captured = Math.min(44 - crew + losses, Math.floor(target.crew / 3));
  game.stores.crew += captured - losses;
  game.stores.morale = Math.min(100, game.stores.morale + 11);
  const loaded = recoverLoot(game.stores, target.chest, target.loot);
  target.sunk = true;
  game.stores.totals.victories++;
  updateWanted(game, target);
  game.notify(`Prize taken · ${target.chest} gold, ${loaded} cargo, ${captured} recruits${losses ? `, ${losses} lost` : ''}`);
}
