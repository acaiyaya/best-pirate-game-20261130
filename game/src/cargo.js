import { GOODS, STORES, UPGRADES } from './config.js';
import { clamp } from './random.js';

export function createStores() {
  return {
    gold: STORES.gold, crew: STORES.crew, morale: 100, cargo: { ...STORES.cargo },
    upgrades: { guns: 0, copper: 0, hold: 0, sails: 0 }, rationClock: 0,
    markets: new Map(), totals: { victories: 0, recovered: 0, traded: 0 },
  };
}

export const holdCapacity = (stores) => STORES.capacity + stores.upgrades.hold * 36;
export const cargoWeight = (stores) => Object.entries(GOODS).reduce((sum, [id, good]) => sum + stores.cargo[id] * good.weight, 0);
export const crewLimit = () => STORES.maxCrew;

export function addCargo(stores, loot) {
  let loaded = 0;
  for (const [good, count] of Object.entries(loot)) {
    const fit = Math.floor((holdCapacity(stores) - cargoWeight(stores)) / GOODS[good].weight);
    const amount = Math.min(count, fit);
    stores.cargo[good] += amount;
    loaded += amount;
  }
  return loaded;
}

export function recoverLoot(stores, gold, loot) {
  stores.gold += gold;
  stores.totals.recovered += gold;
  return addCargo(stores, loot);
}

export function marketRows(stores, port, day) {
  let entry = stores.markets.get(port.id);
  if (!entry || entry.day !== day) {
    const stock = Object.fromEntries(Object.keys(GOODS).map((id, index) => [id, port.prices[index] <= [32, 50, 60, 24, 16, 12][index] ? 52 : 26]));
    entry = { day, stock };
    stores.markets.set(port.id, entry);
  }
  return Object.entries(GOODS).map(([id, good], index) => ({
    id, ...good, buy: port.prices[index], sell: Math.floor(port.prices[index] * 0.81),
    stock: entry.stock[id], owned: stores.cargo[id],
  }));
}

export function tradeCargo(stores, port, day, item, buying, requested) {
  const row = marketRows(stores, port, day).find(({ id }) => id === item);
  const price = buying ? row.buy : row.sell;
  const available = buying ? Math.min(row.stock, Math.floor(stores.gold / price), Math.floor((holdCapacity(stores) - cargoWeight(stores)) / row.weight)) : row.owned;
  const count = Math.min(available, requested);
  if (!count) return { message: buying ? 'Check your gold, hold space and market stock.' : `No ${row.name.toLowerCase()} in the hold.` };
  stores.gold += price * count * (buying ? -1 : 1);
  stores.cargo[item] += count * (buying ? 1 : -1);
  const market = stores.markets.get(port.id).stock;
  market[item] = clamp(market[item] + count * (buying ? -1 : 1), 0, 70);
  if (!buying) stores.totals.traded += price * count;
  return { message: `${buying ? 'Bought' : 'Sold'} ${count} ${row.name.toLowerCase()} · ${price * count} gold`, success: true };
}

export function hireCrew(stores, port) {
  const count = Math.min(4, crewLimit() - stores.crew, Math.floor(stores.gold / port.hire));
  if (!count) return stores.crew >= crewLimit() ? 'The berth is full.' : 'Too little gold to hire hands.';
  stores.gold -= count * port.hire;
  stores.crew += count;
  stores.morale = clamp(stores.morale + count * 1.5, 0, 100);
  return `${count} hands signed on · ${count * port.hire} gold`;
}

export function repairHull(stores, port, ship) {
  const amount = Math.min(Math.ceil(ship.maxHull - ship.hull), Math.floor(stores.gold / port.repair));
  if (ship.hull === ship.maxHull && ship.rig === 100) return 'Hull and rigging are sound.';
  if (!amount && stores.gold < port.repair * 8) return 'Too little gold for the shipwright.';
  const cost = amount * port.repair || port.repair * 8;
  stores.gold -= cost;
  ship.hull = Math.min(ship.maxHull, ship.hull + amount);
  ship.rig = 100;
  return `Shipwright paid ${cost} gold.`;
}

export function fitUpgrade(stores, key) {
  const upgrade = UPGRADES[key];
  const cost = upgrade.cost + stores.upgrades[key] * 240;
  if (stores.upgrades[key] >= upgrade.max) return 'Already fitted to its limit.';
  if (stores.gold < cost) return 'Too little gold for that fitting.';
  stores.gold -= cost;
  stores.upgrades[key] += 1;
  return `${upgrade.name} fitted · ${cost} gold`;
}

export function issueRum(stores) {
  if (!stores.cargo.rum) return 'No rum left in the hold.';
  if (stores.morale === 100) return 'Morale is already at its peak.';
  stores.cargo.rum -= 1;
  stores.morale = clamp(stores.morale + 18, 0, 100);
  return 'A tot for every hand · morale restored';
}

export function feedCrew(stores, dt, notify) {
  stores.rationClock += dt;
  if (stores.rationClock < STORES.rationPeriod) return;
  stores.rationClock -= STORES.rationPeriod;
  const meal = Math.ceil(stores.crew / 8);
  const pay = Math.ceil(stores.crew / 3) * STORES.wage;
  const fed = stores.cargo.rations >= meal;
  const paid = stores.gold >= pay;
  stores.cargo.rations = Math.max(0, stores.cargo.rations - meal);
  stores.gold = Math.max(0, stores.gold - pay);
  stores.morale = clamp(stores.morale + (fed ? 3 : -14) + (paid ? 1 : -11), 0, 100);
  if (!fed || !paid) notify(!fed ? 'Empty mess tins. Buy rations at the next port.' : 'Wages unpaid. The crew is restless.');
}
