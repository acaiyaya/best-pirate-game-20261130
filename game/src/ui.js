import { GUNS, SEA, STORES, UPGRADES } from './config.js';
import { cargoWeight, crewLimit, holdCapacity, marketRows } from './cargo.js';
import { compassBearing, distance } from './random.js';
import { sideInArc, SIDES } from './cannons.js';
import { pointOfSail, windRose } from './wind.js';

const trimNames = ['Furled', 'Reefed', 'Half sail', 'Full sail'];
const coins = new Intl.NumberFormat('en-US');

export function createUI() {
  const el = (id) => document.getElementById(id);
  const root = el('game');
  const text = (id, value) => {
    if (el(id).textContent !== String(value)) el(id).textContent = value;
  };
  const batteryButtons = Object.fromEntries(SIDES.map((side) => [side, document.querySelector(`[data-action=${side}]`)]));
  let lastPort = '';
  let lastResult = '';
  let tab = 'market';

  function updatePort(game) {
    const { dock, stores, player } = game;
    const key = `${dock.id}:${tab}:${game.day}:${stores.gold}:${stores.crew}:${stores.morale}:${player.hull}:${player.rig}:${Object.values(stores.cargo)}:${Object.values(stores.upgrades)}`;
    if (key === lastPort) return;
    lastPort = key;
    const content = el('port-content');
    const scroll = content.scrollTop;
    const focused = content.contains(document.activeElement) ? document.activeElement.dataset.action : null;
    text('port-region', dock.name === dock.port ? 'SAFE HARBOUR' : dock.name.toUpperCase());
    text('port-name', dock.port);
    text('port-note', dock.note);
    text('port-stock', `Hold ${cargoWeight(stores)} / ${holdCapacity(stores)} · ${stores.crew} hands`);
    document.querySelectorAll('.port-tabs button').forEach((button) => {
      const active = button.dataset.action === `tab-${tab}`;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-pressed', active);
    });
    if (tab === 'market') {
      const headings = '<div class="market-grid market-head"><span>Goods</span><span>Hold</span><span>Buy / Sell</span><span>Buy</span><span>Sell</span></div>';
      const rows = marketRows(stores, dock, game.day).map((row) => {
        const buttons = (action, disabled) => [1, 5].map((amount) => `<button type="button" data-action="${action}-${row.id}-${amount}" aria-label="${action} ${amount} ${row.name.toLowerCase()}"${disabled ? ' disabled' : ''}>${amount}</button>`).join('');
        const canBuy = row.stock && stores.gold >= row.buy && cargoWeight(stores) + row.weight <= holdCapacity(stores);
        return `<div class="market-grid"><b><i class="good-mark">${row.mark}</i>${row.name}</b><span>${row.owned}</span><span>${row.buy}/${row.sell}</span><div class="market-buttons">${buttons('buy', !canBuy)}</div><div class="market-buttons">${buttons('sell', !row.owned)}</div></div>`;
      });
      content.innerHTML = headings + rows.join('');
    } else if (tab === 'crew') {
      content.innerHTML = service('Sign on hands', `${stores.crew}/${crewLimit()} aboard · up to 4 hands per hire`, `${dock.hire} G / hand`, 'hire', stores.gold < dock.hire || stores.crew >= crewLimit())
        + service('Break out the rum', `${Math.ceil(stores.crew / 8)} rations and ${Math.ceil(stores.crew / 3) * STORES.wage} G wages per watch`, 'Issue rum', 'rum', !stores.cargo.rum || stores.morale >= 100);
    } else {
      content.innerHTML = service('Hull and rigging', `${Math.ceil(player.hull)}/${player.maxHull} hull · ${Math.round(player.rig)}% rigging`, `Repair · ${dock.repair} G/HP`, 'repair', player.hull === player.maxHull && player.rig === 100)
        + Object.entries(UPGRADES).map(([id, upgrade]) => {
          const cost = upgrade.cost + stores.upgrades[id] * 240;
          const full = stores.upgrades[id] >= upgrade.max;
          return service(upgrade.name, upgrade.detail, full ? 'Fitted' : `${cost} G`, `fit-${id}`, full || cost > stores.gold);
        }).join('');
    }
    content.scrollTop = scroll;
    if (focused) content.querySelector(`[data-action="${focused}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  function service(name, detail, button, action, disabled) {
    return `<div class="service"><div><strong>${name}</strong><small>${detail}</small></div><button type="button" data-action="${action}"${disabled ? ' disabled' : ''}>${button}</button></div>`;
  }

  function resultPanel(game) {
    const state = game.paused ? 'paused' : game.state;
    const open = ['paused', 'victory', 'gameover'].includes(state);
    el('veil').hidden = !open;
    if (!open) { lastResult = ''; return; }
    if (state === lastResult) return;
    lastResult = state;
    const paused = state === 'paused';
    const won = state === 'victory';
    text('result-kicker', paused ? 'CAPTAIN’S LOG' : won ? 'THE REACH REMEMBERS' : 'END OF THE VOYAGE');
    text('result-title', paused ? 'Hold fast' : won ? 'The Reach is yours' : game.defeat === 'mutiny' ? 'Mutiny aboard' : 'Lost to the sea');
    text('result-note', paused ? 'W / S trim sails. A / D steer. Q / E fire. F docks, boards or salvages. R reefs. C opens the chart.' : won ? game.victory : game.defeat === 'mutiny' ? 'With morale gone and the strongbox empty, the hands took the brig.' : 'The Widow’s Wake has slipped beneath the waves.');
    text('result-button', paused ? 'Resume voyage' : 'Sail again');
    const sum = game.stores.totals;
    el('result-extra').innerHTML = paused ? '' : `<dl><dt>Days at sea</dt><dd>${game.day}</dd><dt>Strongbox</dt><dd>${coins.format(game.stores.gold)} G</dd><dt>Ships taken or sunk</dt><dd>${sum.victories}</dd><dt>Gold recovered</dt><dd>${coins.format(sum.recovered)} G</dd></dl>`;
  }

  return {
    root,
    selectTab(next) { tab = next; lastPort = ''; el('port-content').scrollTop = 0; },
    mute(muted) { el('mute').setAttribute('aria-pressed', muted); },
    update(game) {
      const { stores, player, state } = game;
      if (root.dataset.state !== state) root.dataset.state = state;
      el('title-screen').hidden = state !== 'title';
      el('port-screen').hidden = state !== 'docked';
      el('dispatch').hidden = state !== 'sailing';
      el('chart-panel').classList.toggle('expanded', game.chartExpanded);
      text('chart-icon', game.chartExpanded ? '×' : '⤢');
      text('day', String(game.day).padStart(2, '0'));
      text('heading', `${String(compassBearing(player.heading)).padStart(3, '0')}°`);
      const rose = windRose(game.wind);
      text('wind', `${rose.from} · ${rose.knots} kn`);
      el('wind-needle').style.transform = `rotate(${rose.degree}deg)`;
      text('gold', `${coins.format(stores.gold)} G`);
      text('crew', stores.crew);
      text('morale', `${Math.round(stores.morale)}%`);
      text('hull', Math.max(0, Math.ceil(player.hull)));
      el('hull-meter').value = player.hull;
      const weight = cargoWeight(stores);
      const cap = holdCapacity(stores);
      text('hold', `${weight}/${cap}`);
      el('hold-meter').max = cap;
      el('hold-meter').value = weight;
      text('powder', stores.cargo.powder);
      text('rations', stores.cargo.rations);
      text('wanted', '◆'.repeat(game.wanted) + '◇'.repeat(5 - game.wanted));
      el('wanted').setAttribute('aria-label', `Navy attention ${game.wanted} of 5`);
      text('trim', trimNames[player.sails].toUpperCase());
      text('speed', `${Math.round(player.speedNow / 10)} kn · ${pointOfSail(player.heading, game.wind, stores.upgrades.sails).name}`);
      const inArc = game.fleet.filter((ship) => !ship.sunk).map((ship) => sideInArc(player, ship));
      const label = state === 'docked' ? 'SAFE HARBOUR' : game.safeHarbour && state === 'sailing' ? 'HOLD YOUR FIRE' : !stores.cargo.powder ? 'NO POWDER' : inArc.some(Boolean) ? 'TARGET IN ARC' : `${GUNS.broadside + stores.upgrades.guns} GUNS PER SIDE`;
      text('battery-status', label);
      for (const side of SIDES) {
        const button = batteryButtons[side];
        const reload = player.reload[side];
        button.disabled = state !== 'sailing' || game.safeHarbour || !stores.cargo.powder || reload > 0 || !!game.encounter;
        button.classList.toggle('on-target', inArc.includes(side));
        button.style.setProperty('--charge', `${Math.round(100 * (1 - reload / player.reloadTotal[side]))}%`);
        const labelNode = button.querySelector('span');
        const sideLabel = side === 'port' ? 'Port' : 'Starboard';
        labelNode.textContent = reload > 0 && state === 'sailing' ? `${sideLabel} ${Math.ceil(reload)}s` : sideLabel;
      }
      if (state === 'docked') updatePort(game);
      if (state === 'sailing') {
        const nearest = game.world.islands.reduce((a, b) => distance(a, player) < distance(b, player) ? a : b);
        text('dispatch-kicker', game.wind.storm > 0.52 ? 'SQUALL WARNING' : 'CAPTAIN’S LOG');
        text('dispatch-title', game.shot?.name === 'broadside' ? 'The Saltspire Run' : nearest.name);
        const course = game.world.waypoint;
        const courseNote = course ? `Course set for ${course.name} · ${Math.ceil(distance(player, course) / 175)} cables` : '';
        const tip = game.shot?.name === 'broadside' ? 'HMS Kestrel · bearing down on the brig' : game.shot?.name === 'storm' ? 'Bellkeeper’s Rest lies beyond the squall.' : game.time < 38 ? 'W/S trim · A/D steer · C opens the chart' : '10,000 gold or sink HMS Ironclad';
        text('dispatch-note', game.hazard || courseNote || tip);
      }
      el('interact').hidden = !game.prompt || state !== 'sailing' || !!game.encounter;
      if (game.prompt) text('interact-text', game.prompt.label);
      el('toast').hidden = !game.toast || game.visualTime > game.toast.until;
      if (game.toast) text('toast', game.toast.message);
      el('encounter').hidden = !game.encounter;
      if (game.encounter) {
        text('encounter-label', game.encounter.kind);
        el('encounter-progress').value = 1 - game.encounter.remaining / game.encounter.total;
      }
      resultPanel(game);
    },
  };
}
