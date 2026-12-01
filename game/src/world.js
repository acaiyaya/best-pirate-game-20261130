import { HELM, ISLANDS, SEA, WEATHER, WRECKS } from './config.js';
import { TAU, clamp, distance, mulberry32 } from './random.js';

const REEF_FIELDS = [
  [2740, 1490, 96], [2870, 1375, 105], [2980, 1480, 78], [3170, 1510, 48],
  [3390, 1190, 99], [3430, 1040, 82], [3520, 1110, 49], [3010, 856, 69],
  [2620, 990, 82], [2030, 1730, 78], [3980, 2810, 84], [5670, 3760, 96],
  [6100, 1525, 74], [6210, 1400, 101],
];

export function createWorld(seed) {
  const random = mulberry32(seed ^ 0x4791);
  const islands = ISLANDS.map((island) => ({
    ...island,
    coast: Array.from({ length: 34 }, (_, index) => {
      const angle = (index / 34) * TAU;
      const bay = Math.max(0, Math.cos(angle - island.bay)) ** 20;
      return 0.94 + Math.sin(angle * 3 + island.x) * 0.10 + random() * 0.16 - bay * 0.18;
    }),
    harbour: {
      x: island.x + Math.cos(island.bay) * (island.radius + 93),
      y: island.y + Math.sin(island.bay) * (island.radius + 93),
    },
  }));
  const caches = [[1850, 4490], [4490, 2600], [4720, 4460], [3770, 1630]];
  const [x, y] = caches[Math.floor(random() * caches.length)];
  return {
    islands, wrecks: WRECKS.map((wreck) => ({ ...wreck, claimed: false })),
    reefs: REEF_FIELDS.map(([rx, ry, radius]) => ({ x: rx, y: ry, radius })),
    whirlpool: WEATHER.whirlpool, waypoint: null,
    treasure: { x, y, known: false, claimed: false, name: 'Voss’s buried cache', gold: 2670 },
  };
}

export function squallsAt(time, phase) {
  const wave = time / 38 + phase;
  return [
    { x: 5780 + Math.cos(wave) * 660, y: 1440 + Math.sin(wave) * 610, radius: WEATHER.squallRadius },
    { x: 4450 + Math.cos(wave * 0.48 + 2) * 1040, y: 2420 + Math.sin(wave * 0.66 + 1) * 920, radius: 425 },
  ];
}

export function waterAt(world, point) {
  let shallow = 0;
  let islandHit = null;
  for (const island of world.islands) {
    const span = distance(island, point);
    if (span > island.radius * 1.67) continue;
    const angle = (Math.atan2(point.y - island.y, point.x - island.x) + TAU) % TAU;
    const position = angle / TAU * island.coast.length;
    const index = Math.floor(position);
    const edge = island.radius * (island.coast[index] + (island.coast[(index + 1) % island.coast.length] - island.coast[index]) * (position - index));
    shallow = Math.max(shallow, 1 - clamp((span - edge) / 105, 0, 1));
    if (span < edge + 15) islandHit = { island, edge };
  }
  const reef = world.reefs.find((entry) => distance(entry, point) < entry.radius);
  if (reef) shallow = Math.max(shallow, 0.72);
  const vortex = world.whirlpool;
  const vortexDistance = distance(point, vortex);
  const current = 1 - clamp(vortexDistance / vortex.radius, 0, 1);
  const swirl = Math.atan2(vortex.y - point.y, vortex.x - point.x) + 1.03;
  return { shallow, islandHit, reef, current, swirl };
}

export function nearbyPort(world, ship) {
  return world.islands.find((island) => distance(island.harbour, ship) <= HELM.harbour);
}

export function nearbySalvage(world, ship) {
  if (world.treasure.known && !world.treasure.claimed && distance(world.treasure, ship) < 115) return world.treasure;
  return world.wrecks.find((wreck) => !wreck.claimed && distance(wreck, ship) < 124);
}

export function setWaypoint(world, target) {
  if (target && world.waypoint?.name === target.name) world.waypoint = null;
  else world.waypoint = target ? { ...(target.harbour ?? target), name: target.name } : null;
}

export function boundShip(ship) {
  ship.x = clamp(ship.x, 28, SEA.width - 28);
  ship.y = clamp(ship.y, 28, SEA.height - 28);
}
