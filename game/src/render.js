import { GUNS, HELM, SEA } from './config.js';
import { broadsideAngle, sideInArc, SIDES } from './cannons.js';
import { clamp, distance, TAU } from './random.js';

const gold = '#d3a767';
const paper = '#efe6c8';
const ink = '#10272b';

function fitCanvas(ctx) {
  const { canvas } = ctx;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  const pixels = Math.round(width * ratio);
  const rows = Math.round(height * ratio);
  if (canvas.width !== pixels) canvas.width = pixels;
  if (canvas.height !== rows) canvas.height = rows;
  ctx.setTransform(width ? pixels / width : 1, 0, 0, height ? rows / height : 1, 0, 0);
  return { width, height };
}

function noise(index) {
  const value = Math.sin(index * 12.9898 + 0.137) * 43758.5453;
  return value - Math.floor(value);
}

function disc(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function cross(ctx, x, y, radius, color, width = 2) {
  ctx.beginPath();
  ctx.moveTo(x - radius, y - radius);
  ctx.lineTo(x + radius, y + radius);
  ctx.moveTo(x - radius, y + radius);
  ctx.lineTo(x + radius, y - radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 16, color = paper) {
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#10272bef';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawSea(ctx, game, camera) {
  const { width, height, x, y, zoom } = camera;
  const water = ctx.createLinearGradient(0, 0, width * 0.78, height);
  water.addColorStop(0, '#0e2f38');
  water.addColorStop(0.57, '#123f45');
  water.addColorStop(1, '#1a4e51');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(width * 0.62, height * 0.43, 0, width * 0.59, height * 0.47, width * 0.67);
  light.addColorStop(0, '#64b69a21');
  light.addColorStop(1, '#071b2d29');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);

  const swell = 1 + game.wind.storm * 1.65;
  const t = game.visualTime;
  const stepX = 91;
  const stepY = 65;
  for (let row = Math.floor(y / stepY) - 2; row < (y + height / zoom) / stepY + 2; row++) {
    for (let col = Math.floor(x / stepX) - 2; col < (x + width / zoom) / stepX + 2; col++) {
      const key = col * 283 + row * 383;
      const n = noise(key);
      const cycle = Math.sin(t * (1.15 + n) + key);
      const px = (col * stepX + noise(key + 1) * 82 - x) * zoom;
      const py = (row * stepY + n * 49 - y) * zoom + cycle * 7 * swell;
      const length = (22 + noise(key + 3) * 109) * zoom;
      ctx.beginPath();
      ctx.moveTo(px - length * 0.68, py + 7);
      ctx.bezierCurveTo(px - length * 0.22, py - 6 * swell, px + length * 0.18, py + 3, px + length * 0.60, py - 4);
      ctx.strokeStyle = n > 0.71 ? `rgba(153,215,199,${0.15 + cycle * 0.07})` : '#61acac25';
      ctx.lineWidth = n > 0.82 ? 1.7 : 0.8;
      ctx.stroke();
      if (n > 0.72) {
        ctx.beginPath();
        ctx.moveTo(px - length * 0.18, py + 5);
        ctx.quadraticCurveTo(px + 7, py + 9, px + length * 0.23, py + 4);
        ctx.strokeStyle = cycle > 0.56 ? '#b7e1cf57' : '#9cdbca26';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }
  ctx.save();
  ctx.setLineDash([3, 10]);
  for (let gx = Math.ceil(x / 300) * 300; gx < x + width / zoom; gx += 300) {
    const px = (gx - x) * zoom;
    line(ctx, [[px, 0], [px, height]], '#9dbdb42a', 0.7);
  }
  for (let gy = Math.ceil(y / 300) * 300; gy < y + height / zoom; gy += 300) {
    const py = (gy - y) * zoom;
    line(ctx, [[0, py], [width, py]], '#9dbdb42a', 0.7);
  }
  ctx.restore();
}

function coast(ctx, island, scale, offsetX = 0, offsetY = 0) {
  const points = island.coast.map((shape, index) => {
    const angle = index / island.coast.length * TAU;
    const radius = island.radius * shape * scale;
    return [island.x + offsetX + Math.cos(angle) * radius, island.y + offsetY + Math.sin(angle) * radius];
  });
  const last = points.at(-1);
  ctx.beginPath();
  ctx.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2);
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.closePath();
}

function drawShoal(ctx, island, time) {
  const { x, y, radius } = island;
  const shallows = ctx.createRadialGradient(x, y, radius * 0.68, x, y, radius * 1.54);
  shallows.addColorStop(0, '#b4ccb5');
  shallows.addColorStop(0.63, '#4d9d8a70');
  shallows.addColorStop(1, '#66b9a000');
  coast(ctx, island, 1.55);
  ctx.fillStyle = shallows;
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    coast(ctx, island, 1.06 + i * 0.097 + Math.sin(time * 1.7 + i) * 0.014);
    ctx.lineWidth = i === 0 ? 2.5 : 1.2;
    ctx.strokeStyle = ['#c9e6bd9c', '#a7d9c376', '#81b6ae4c'][i];
    ctx.stroke();
  }
}

function drawIsland(ctx, island, time) {
  const { x, y, radius, harbour, bay } = island;
  coast(ctx, island, 1, 8, 12);
  ctx.fillStyle = '#0b252995';
  ctx.fill();
  coast(ctx, island, 1);
  ctx.fillStyle = '#b4a579';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#edce92';
  ctx.stroke();
  coast(ctx, island, 0.946);
  const terrain = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  terrain.addColorStop(0, '#354f42');
  terrain.addColorStop(0.49, island.color);
  terrain.addColorStop(1, '#263d35');
  ctx.fillStyle = terrain;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 100; i++) {
    const theta = noise(i + x) * TAU;
    const span = Math.sqrt(noise(i + y)) * radius * 0.93;
    const px = x + Math.cos(theta) * span;
    const py = y + Math.sin(theta) * span;
    const size = (2.8 + noise(i * 3.7 + x) * 10) * (island.id === 'teeth' ? 1.4 : 1);
    disc(ctx, px + 3, py + 4, size * 1.05, '#21382c62');
    disc(ctx, px, py, size, i % 4 ? '#94a67a3b' : '#c7ac7650');
  }
  for (const [dx, dy, scale] of [[-0.23, -0.10, 0.49], [0.30, 0.25, 0.28], [-0.35, 0.45, 0.19]]) {
    for (let i = 0; i < 5; i++) {
      coast(ctx, island, scale - i * scale * 0.15, dx * radius, dy * radius);
      ctx.strokeStyle = i % 2 ? '#20362f95' : '#b0aa7850';
      ctx.lineWidth = i === 0 ? 2 : 1.25;
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bay);
  const quay = radius * 0.93;
  line(ctx, [[radius * 0.42, 25], [radius * 0.58, 10], [quay - 19, 4], [quay + 46, 4]], '#e4c692a0', 3);
  ctx.fillStyle = '#563e32';
  ctx.fillRect(quay - 13, -10, 76, 21);
  ctx.fillStyle = '#a68057';
  ctx.fillRect(quay - 13, -12, 76, 16);
  for (let i = 0; i < 10; i++) line(ctx, [[quay - 10 + i * 7, -11], [quay - 10 + i * 7, 3]], '#d1a36b9c');
  for (const [dx, dy, width, roof] of [[-13, -34, 25, '#8f5947'], [-38, -18, 18, '#a07250'],
    [-6, 24, 20, '#796052'], [-31, 32, 19, '#a37455'], [-48, 13, 16, '#855242']]) {
    ctx.fillStyle = '#27302b93';
    ctx.fillRect(quay + dx + 3, dy + 4, width, 14);
    ctx.fillStyle = '#c3ac83';
    ctx.fillRect(quay + dx, dy + 2, width, 12);
    polygon(ctx, [[quay + dx - 2, dy + 5], [quay + dx + width / 2, dy - 3],
      [quay + dx + width + 2, dy + 5], [quay + dx + width, dy + 10], [quay + dx, dy + 10]], roof, '#543f36');
  }
  ctx.restore();

  const ring = HELM.harbour;
  ctx.beginPath();
  ctx.arc(harbour.x, harbour.y, ring, 0, TAU);
  ctx.strokeStyle = '#c7e7bc7c';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const angle of [bay - 1.04, bay + 1.04]) {
    const bx = harbour.x + Math.cos(angle) * ring;
    const by = harbour.y + Math.sin(angle) * ring + Math.sin(time * 2 + angle) * 2;
    disc(ctx, bx + 2, by + 3, 6, '#0e343a');
    disc(ctx, bx, by, 5, '#dfad67');
    disc(ctx, bx - 1, by - 2, 2, '#ffe2a1');
  }
  ctx.fillStyle = '#e9cf93';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚓', harbour.x - 23, harbour.y - 45);
  label(ctx, island.name, x, y - radius * 0.22, 21);
  if (island.port !== island.name) label(ctx, island.port, harbour.x, harbour.y + 48, 14, '#e3cc94');
}

function drawReef(ctx, reef, time) {
  const { x, y, radius } = reef;
  const color = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.12);
  color.addColorStop(0, '#7ca88983');
  color.addColorStop(1, '#73b39a00');
  disc(ctx, x, y, radius * 1.12, color);
  for (let i = 0; i < 12; i++) {
    const theta = noise(i + x) * TAU;
    const spread = Math.sqrt(noise(i + y)) * radius * 0.86;
    const px = x + Math.cos(theta) * spread;
    const py = y + Math.sin(theta) * spread;
    const size = 4 + noise(i * 27 + x) * 14;
    polygon(ctx, [[px - size, py + 2], [px - size * 0.32, py - size * 0.58],
      [px + size * 0.37, py - size * 0.5], [px + size, py + 2], [px + size * 0.55, py + size * 0.37]], '#a6b3a0', '#516a64');
    line(ctx, [[px - size, py + 5], [px, py + size * 0.47 + Math.sin(time * 3 + i) * 3], [px + size, py + 4]], '#ccedda8c');
  }
}

function drawWreck(ctx, wreck) {
  const { x, y } = wreck;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  polygon(ctx, [[-25, 7], [-31, -4], [-14, -12], [20, -11], [26, -4], [10, 6], [0, 1], [-7, 9]], '#483b34', '#ad9580', 2);
  line(ctx, [[-11, 4], [-7, -32], [-12, -35]], '#b3a58a', 4);
  line(ctx, [[-23, -19], [1, -26], [8, -21]], '#7e7769', 3);
  line(ctx, [[-26, 12], [-13, 15], [-2, 12], [13, 13], [26, 7]], '#abdec1a0', 2);
  ctx.restore();
  if (!wreck.claimed) label(ctx, wreck.name, x, y + 28, 14, '#e6cd9d');
}

function drawWhirlpool(ctx, vortex, time) {
  const { x, y, radius } = vortex;
  const water = ctx.createRadialGradient(x, y, 3, x, y, radius);
  water.addColorStop(0, '#06161eea');
  water.addColorStop(0.35, '#0a2430a5');
  water.addColorStop(0.7, '#60a79e26');
  water.addColorStop(1, '#7dd4c600');
  disc(ctx, x, y, radius, water);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    for (let step = 0; step < 116; step++) {
      const theta = i * TAU / 4 + step * 0.064 + time * 0.43;
      const span = radius * (step / 116) ** 1.67;
      const px = x + Math.cos(theta) * span;
      const py = y + Math.sin(theta) * span * 0.79;
      if (step) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.strokeStyle = i % 2 ? '#97ccbf59' : '#c4e6cf91';
    ctx.lineWidth = i % 2 ? 2 : 3;
    ctx.stroke();
  }
  label(ctx, 'Chapel Whirlpool', x, y + radius * 0.67, 16, '#c9ddc4');
}

function drawSquall(ctx, squall) {
  const { x, y, radius } = squall;
  const shadow = ctx.createRadialGradient(x, y, radius * 0.12, x, y, radius * 1.18);
  shadow.addColorStop(0, '#0c172a9c');
  shadow.addColorStop(0.72, '#13273e72');
  shadow.addColorStop(1, '#13273e00');
  disc(ctx, x, y, radius * 1.18, shadow);
  for (let i = 0; i < 10; i++) {
    const angle = i * TAU / 10;
    const px = x + Math.cos(angle) * radius * 0.65;
    const py = y + Math.sin(angle) * radius * 0.65;
    const span = radius * (0.33 + noise(i + 2) * 0.15);
    const cloud = ctx.createRadialGradient(px, py, 0, px, py, span);
    cloud.addColorStop(0, '#0b193036');
    cloud.addColorStop(1, '#0b193000');
    disc(ctx, px, py, span, cloud);
  }
}

function drawRoute(ctx, start, end) {
  ctx.setLineDash([8, 8]);
  line(ctx, [[start.x, start.y], [end.x, end.y]], '#edc37fa1', 1.7);
  ctx.setLineDash([]);
  cross(ctx, end.x, end.y, 7, '#f5cf8c', 2.4);
}

function drawArcs(ctx, game) {
  const ship = game.player;
  const targets = game.fleet.filter((enemy) => !enemy.sunk).map((enemy) => sideInArc(ship, enemy));
  for (const side of SIDES) {
    const aim = broadsideAngle(ship, side);
    const active = targets.includes(side) || game.hoverSide === side;
    const fixed = game.state === 'docked' || game.safeHarbour;
    const start = aim - GUNS.halfArc;
    const end = aim + GUNS.halfArc;
    const gradient = ctx.createRadialGradient(ship.x, ship.y, 33, ship.x, ship.y, GUNS.range);
    gradient.addColorStop(0, active ? '#ffcf7060' : '#e6ba6a37');
    gradient.addColorStop(0.81, active ? '#eab96931' : '#d3a76723');
    gradient.addColorStop(1, active ? '#f8c97746' : '#d3a76727');
    ctx.save();
    ctx.globalAlpha = fixed ? 0.49 : 1;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.arc(ship.x, ship.y, GUNS.range, start, end);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = active ? '#f2c77fdf' : '#dcb06c8f';
    ctx.lineWidth = active ? 2.1 : 1.3;
    ctx.stroke();
    ctx.setLineDash([5, 8]);
    for (const fraction of [0.43, 0.73, 0.975]) {
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, GUNS.range * fraction, start + 0.035, end - 0.035);
      ctx.strokeStyle = active ? '#f2c77f93' : '#dcb06c62';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }
}

const silhouettes = {
  brig: { bow: 66, stern: -57, width: 22, masts: [[-18, 34], [24, 27]], trim: '#c15e46' },
  cutter: { bow: 62, stern: -48, width: 15, masts: [[6, 32]], trim: '#b67c59' },
  galleon: { bow: 64, stern: -58, width: 25, masts: [[-36, 21], [-3, 35], [30, 27]], castle: true, trim: '#ddb075' },
  flagship: { bow: 71, stern: -61, width: 25, masts: [[-37, 24], [-4, 35], [31, 28]], castle: true, trim: '#e4b968' },
  sloop: { bow: 47, stern: -39, width: 16, masts: [[3, 27]], trim: '#a46e5e' },
};

function drawWake(ctx, ship, time) {
  const power = clamp(ship.speedNow / 116, 0, 1.25);
  if (power < 0.04) return;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const phase = (time * (0.55 + power * 0.34) + i / 4) % 1;
      const linger = 61 + phase * 106 * power;
      ctx.beginPath();
      ctx.moveTo(-31 - i * 4, side * (13 + i * 2));
      ctx.bezierCurveTo(-35 - phase * 34, side * 25, -linger * 0.72, side * (21 + phase * 15),
        -linger, side * (18 + phase * 44));
      ctx.strokeStyle = `rgba(188,232,211,${(1 - phase) * power * 0.32})`;
      ctx.lineWidth = 1.3 + (1 - phase) * 2.3;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function hullPath(ctx, spec) {
  const { bow, stern, width, castle } = spec;
  ctx.beginPath();
  ctx.moveTo(bow, 0);
  ctx.bezierCurveTo(bow * 0.62, -width * 1.1, 9, -width, -16, -width);
  ctx.quadraticCurveTo(stern + 15, -width, stern, -width * (castle ? 0.88 : 0.57));
  ctx.quadraticCurveTo(stern - 6, 0, stern, width * (castle ? 0.88 : 0.57));
  ctx.quadraticCurveTo(stern + 15, width, -16, width);
  ctx.bezierCurveTo(9, width, bow * 0.62, width * 1.1, bow, 0);
  ctx.closePath();
}

function drawSail(ctx, x, span, ship, game, player, index) {
  const billow = 4 + Math.sin(game.visualTime * 3.8 + index + ship.x * 0.02) * (1.4 + game.wind.storm * 2.7);
  const width = span * [0, 0.53, 0.81, 1][ship.sails] * (0.67 + ship.rig * 0.0033);
  const yard = ship.sails ? width : span * 0.45;
  const rake = (game.wind.direction - ship.heading) * 0.12;
  ctx.save();
  ctx.translate(x, -2);
  ctx.rotate(Math.sin(rake) * 0.28 - 0.12);
  line(ctx, [[-2, -yard - 3], [-2, yard + 3]], '#352f2d', 4);
  if (ship.sails) {
    ctx.beginPath();
    ctx.moveTo(-6, -width);
    ctx.quadraticCurveTo(23 + billow, -width * 0.58, 13 + billow, width * 0.11);
    ctx.quadraticCurveTo(9, width * 0.57, -6, width);
    ctx.quadraticCurveTo(1, 0, -6, -width);
    const fabric = ctx.createLinearGradient(-7, -width, 18, width);
    fabric.addColorStop(0, player ? '#ffefc9' : '#e3b6a0');
    fabric.addColorStop(0.48, player ? '#efe6c8' : '#b48680');
    fabric.addColorStop(1, player ? '#9eaa9d' : '#694f58');
    ctx.fillStyle = fabric;
    ctx.fill();
    ctx.strokeStyle = player ? '#352f2a' : '#4a353a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, -width * 0.54);
    ctx.quadraticCurveTo(8, -width * 0.41, 17 + billow * 0.4, -width * 0.31);
    ctx.moveTo(-2, width * 0.38);
    ctx.quadraticCurveTo(8, width * 0.25, 15 + billow * 0.42, width * 0.29);
    ctx.strokeStyle = player ? '#856f5d82' : '#5e3e478d';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (player && index === 0 && ship.sails > 1) {
      line(ctx, [[9, -width * 0.76], [13, -width * 0.48], [14, -width * 0.03], [11, width * 0.41]], '#9a524c', 2.2);
    }
  }
  disc(ctx, -3, -4, 3, '#e0bd82');
  ctx.restore();
}

function drawShip(ctx, ship, game) {
  const player = ship === game.player;
  const spec = silhouettes[ship.model];
  const t = game.visualTime;
  const roll = game.state === 'sailing' ? ship.roll : Math.sin(t * 1.65 + ship.x / 140) * 0.024;
  const shake = Math.sin(t * 52) * ship.shake;
  ctx.save();
  ctx.translate(ship.x + ship.recoilX + shake, ship.y + ship.recoilY);
  ctx.rotate(ship.heading + roll);
  ctx.scale(ship.scale, ship.scale * (1 + roll));

  ctx.save();
  ctx.translate(-3, 7);
  hullPath(ctx, spec);
  ctx.fillStyle = '#081c277c';
  ctx.fill();
  ctx.restore();
  hullPath(ctx, spec);
  ctx.fillStyle = player || ship.model === 'flagship' ? '#181f24' : '#453437';
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = spec.trim;
  ctx.stroke();

  ctx.save();
  ctx.scale(0.91, 0.78);
  hullPath(ctx, spec);
  const deck = ctx.createLinearGradient(0, -spec.width, 0, spec.width);
  deck.addColorStop(0, '#bd976e');
  deck.addColorStop(1, '#604942');
  ctx.fillStyle = deck;
  ctx.fill();
  ctx.clip();
  for (let offset = -20; offset <= 20; offset += 5) {
    line(ctx, [[spec.stern, offset], [spec.bow, offset]], '#42332e95', 1);
  }
  ctx.restore();
  if (spec.castle) {
    polygon(ctx, [[spec.stern + 4, -17], [-34, -18], [-27, -11], [-27, 11],
      [-34, 18], [spec.stern + 4, 16]], '#5a4140', spec.trim, 2);
    for (let y = -11; y < 14; y += 7) disc(ctx, spec.stern + 8, y, 2.4, '#e2ad65');
  }
  const gunCount = player ? GUNS.broadside + game.stores.upgrades.guns : ship.guns;
  for (const side of [-1, 1]) {
    for (let i = 0; i < gunCount; i++) {
      const px = 3 + (i - (gunCount - 1) / 2) * 10;
      const py = side * spec.width;
      line(ctx, [[px, py * 0.68], [px, py + side * 3.8]], '#141e23', 3.7);
      disc(ctx, px, py * 0.83, 1.8, spec.trim);
    }
  }
  line(ctx, [[spec.stern + 8, 0], [spec.bow + 13, 0]], '#e1bd8e9c', 1.8);
  for (const [x, span] of spec.masts) {
    if (ship.sails) line(ctx, [[spec.stern + 3, 0], [x, -span * 0.76], [spec.bow + 12, 0], [x, span * 0.76]], '#382e2aa7', 1);
  }
  spec.masts.forEach(([x, span], index) => drawSail(ctx, x, span, ship, game, player, index));

  const stern = spec.stern + 10;
  const lift = Math.sin(t * 5 + ship.x / 20) * 3;
  line(ctx, [[stern + 4, 3], [stern, -17]], '#eed3a1', 1.8);
  ctx.beginPath();
  ctx.moveTo(stern, -17);
  ctx.quadraticCurveTo(stern - 16, -21 + lift, stern - 30, -16 - lift);
  ctx.lineTo(stern - 23, -9 - lift);
  ctx.lineTo(stern - 30, -3 - lift);
  ctx.quadraticCurveTo(stern - 15, -8 + lift, stern + 2, -5);
  ctx.closePath();
  ctx.fillStyle = player ? '#141b22' : '#a63d45';
  ctx.fill();
  ctx.strokeStyle = player ? '#b3a490' : '#efac7f';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  if (player) {
    const flagX = stern - 13;
    const flagY = -11 + lift * 0.24;
    disc(ctx, flagX, flagY - 1, 2.7, '#e9d8b2');
    cross(ctx, flagX, flagY + 2, 2.9, '#e9d8b2', 0.9);
  }
  ctx.restore();
}

function drawOrdnance(ctx, game) {
  for (const ball of game.balls) {
    if (ball.delay > 0) continue;
    const x = ball.x - Math.cos(ball.angle) * 20;
    const y = ball.y - Math.sin(ball.angle) * 20;
    const wake = ctx.createLinearGradient(x, y, ball.x, ball.y);
    wake.addColorStop(0, '#ecf6e300');
    wake.addColorStop(1, '#f1f3d5db');
    line(ctx, [[x, y], [ball.x, ball.y]], wake, 2.3);
    disc(ctx, ball.x, ball.y, 4.6, '#e5ddae');
    disc(ctx, ball.x + 0.4, ball.y - 0.6, 3.6, '#101d24');
  }
  for (const particle of game.particles) {
    const { kind, x, y, life, total, size } = particle;
    const age = 1 - life / total;
    const radius = size * (0.43 + age * 1.2);
    if (kind === 'smoke') {
      const smoke = ctx.createRadialGradient(x - radius * 0.23, y - radius * 0.24, 0, x, y, radius);
      smoke.addColorStop(0, `rgba(226,220,198,${(1 - age) * 0.64})`);
      smoke.addColorStop(0.53, `rgba(154,170,165,${(1 - age) * 0.44})`);
      smoke.addColorStop(1, '#9db2a700');
      disc(ctx, x, y, radius, smoke);
    } else if (kind === 'splash') {
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * 0.56, 0, 0, TAU);
      ctx.strokeStyle = `rgba(213,244,227,${(1 - age) * 0.73})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      disc(ctx, x + radius * 0.2, y - Math.sin(age * Math.PI) * 16, 2.5 * (1 - age), '#d4ead7');
    } else if (age < 0.32) {
      const flash = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.95);
      flash.addColorStop(0, '#fff6c4');
      flash.addColorStop(0.35, '#ffc26edb');
      flash.addColorStop(1, '#ff884200');
      disc(ctx, x, y, radius * 1.95, flash);
    }
  }
}

function drawEncounter(ctx, game) {
  if (!game.encounter) return;
  const { player, encounter: { kind, target } } = game;
  if (kind === 'Boarding') {
    for (const offset of [-12, 0, 12]) {
      const points = [[player.x + offset, player.y + 8], [target.x + offset, target.y + 8]];
      line(ctx, points, '#1c2225', 4);
      line(ctx, points, '#c6ae81', 1.8);
      disc(ctx, target.x + offset, target.y + 8, 3.2, gold);
    }
  } else {
    ctx.setLineDash([4, 5]);
    line(ctx, [[player.x, player.y], [target.x, target.y]], '#f0d29c', 2.2);
    ctx.setLineDash([]);
  }
}

function drawShipLabel(ctx, ship, game) {
  const friendly = ship === game.player;
  const y = ship.y + Math.abs(Math.sin(ship.heading)) * 25 * ship.scale + 36 * ship.scale;
  label(ctx, ship.name, ship.x, y, friendly ? 18 : 16, friendly ? paper : '#f1c6a2');
  if (!friendly && ship.hull < ship.maxHull) {
    const width = 58 * ship.scale;
    ctx.fillStyle = '#14262ce4';
    ctx.fillRect(ship.x - width / 2 - 1, y + 13, width + 2, 6);
    ctx.fillStyle = '#a7564f';
    ctx.fillRect(ship.x - width / 2, y + 14, width * ship.hull / ship.maxHull, 4);
  }
}

function drawRain(ctx, game, camera) {
  const { width, height, x, y, zoom } = camera;
  if (!game.squalls.some((squall) => distance(squall, {
    x: clamp(squall.x, x, x + width / zoom),
    y: clamp(squall.y, y, y + height / zoom),
  }) < squall.radius)) return;
  const t = game.visualTime;
  ctx.lineWidth = 1;
  for (let i = 0; i < 410; i++) {
    const px = ((noise(i + 849) * width + t * (150 + noise(i + 40) * 260)) % width);
    const py = ((noise(i + 665) * height + t * (430 + noise(i + 53) * 430)) % height);
    const location = { x: x + px / zoom, y: y + py / zoom };
    if (!game.squalls.some((squall) => distance(squall, location) < squall.radius)) continue;
    const length = 8 + noise(i) * 24;
    line(ctx, [[px, py], [px - length * 0.48, py - length]], i % 5 ? '#b9dae24e' : '#e5f1eb83');
  }
  if (game.lightning > 0) {
    ctx.fillStyle = `rgba(204,225,255,${game.lightning * 0.19})`;
    ctx.fillRect(0, 0, width, height);
    const strike = [[0.61, 0.035], [0.57, 0.125], [0.60, 0.13], [0.53, 0.32], [0.575, 0.19], [0.55, 0.184], [0.61, 0.035]]
      .map(([px, py]) => [px * width, py * height]);
    ctx.globalAlpha = Math.min(1, game.lightning * 2.8);
    line(ctx, strike, '#a8cef766', 8);
    line(ctx, strike, '#e5f0ff', 2.2);
    ctx.globalAlpha = 1;
  }
}

export function renderGame(ctx, game, camera) {
  fitCanvas(ctx);
  if (!camera.width || !camera.height) return;
  drawSea(ctx, game, camera);
  const { world, visualTime: t } = game;
  const visible = (point, margin) => point.x >= camera.x - margin && point.y >= camera.y - margin
    && point.x <= camera.x + camera.width / camera.zoom + margin && point.y <= camera.y + camera.height / camera.zoom + margin;
  const islands = world.islands.filter((island) => visible(island, island.radius * 1.55));
  const ships = [game.player, ...game.fleet].filter((ship) => !ship.sunk && visible(ship, 160));
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  for (const island of islands) drawShoal(ctx, island, t);
  for (const reef of world.reefs) if (visible(reef, reef.radius * 1.2)) drawReef(ctx, reef, t);
  for (const wreck of world.wrecks) if (visible(wreck, 115)) drawWreck(ctx, wreck);
  if (visible(world.whirlpool, world.whirlpool.radius)) drawWhirlpool(ctx, world.whirlpool, t);
  for (const island of islands) drawIsland(ctx, island, t);
  for (const squall of game.squalls) if (visible(squall, squall.radius * 1.19)) drawSquall(ctx, squall);
  if (world.waypoint) drawRoute(ctx, game.player, world.waypoint);
  if (world.treasure.known && !world.treasure.claimed && visible(world.treasure, 100)) {
    const { x, y, name } = world.treasure;
    cross(ctx, x, y, 14, '#251d1b', 8);
    cross(ctx, x, y, 14, '#f5c47b', 3);
    label(ctx, name, x, y + 31, 16);
  }
  drawArcs(ctx, game);
  for (const ship of ships) drawWake(ctx, ship, t);
  for (const ship of ships) drawShip(ctx, ship, game);
  drawOrdnance(ctx, game);
  drawEncounter(ctx, game);
  for (const ship of ships) drawShipLabel(ctx, ship, game);
  ctx.restore();
  drawRain(ctx, game, camera);
}

export function chartProjection(width, height) {
  const scale = Math.max(0.001, Math.min((width - 12) / SEA.width, (height - 10) / SEA.height));
  return { scale, x: (width - SEA.width * scale) / 2, y: (height - SEA.height * scale) / 2 };
}

export function renderChart(ctx, game) {
  const { width, height } = fitCanvas(ctx);
  if (!width || !height) return;
  const map = chartProjection(width, height);
  const point = (x, y) => [map.x + x * map.scale, map.y + y * map.scale];
  const key = ctx.createLinearGradient(0, 0, width, height);
  key.addColorStop(0, '#f2e4b9');
  key.addColorStop(0.57, '#e8d9a8');
  key.addColorStop(1, '#c8b286');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#86775b8c';
  ctx.strokeRect(3.5, 3.5, width - 7, height - 7);
  for (let x = 650; x < SEA.width; x += 700) line(ctx, [point(x, 0), point(x, SEA.height)], '#8c856744', 0.6);
  for (let y = 480; y < SEA.height; y += 650) line(ctx, [point(0, y), point(SEA.width, y)], '#8c856744', 0.6);
  const mark = width > 280 ? 4 : 3;
  ctx.setLineDash([3, 3]);
  for (const ship of game.fleet) {
    if (ship.sunk) continue;
    const route = ship.route.map(([x, y]) => point(x, y));
    line(ctx, [...route, route[0]], ship.navy ? '#9c4d43' : '#776645', 0.9);
  }
  const { world } = game;
  if (world.waypoint) line(ctx, [point(game.player.x, game.player.y), point(world.waypoint.x, world.waypoint.y)], '#765721', 1.5);
  ctx.setLineDash([]);
  const size = width > 280 ? 13 : 8.5;
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const island of world.islands) {
    const [x, y] = point(island.x, island.y);
    disc(ctx, x, y, Math.max(mark, island.radius * map.scale * 0.78), '#4c5f4d');
    ctx.fillStyle = '#293a33';
    ctx.fillText(width > 350 ? island.name : island.short, x, y - mark - size * 0.75);
  }
  for (const wreck of world.wrecks) {
    if (!wreck.claimed) cross(ctx, ...point(wreck.x, wreck.y), mark * 0.76, '#795047', 1.25);
  }
  if (world.treasure.known && !world.treasure.claimed) cross(ctx, ...point(world.treasure.x, world.treasure.y), mark * 1.46, '#962b31', 2);
  const [x, y] = point(game.player.x, game.player.y);
  polygon(ctx, [[x, y - mark - 2], [x + mark + 1, y], [x, y + mark + 2], [x - mark - 1, y]], ink, '#fae8b6', 1);
  ctx.font = 'bold 9px Georgia, serif';
  ctx.fillStyle = '#564d37';
  ctx.fillText('N', width - 13, 13);
  line(ctx, [[width - 13, 19], [width - 13, 29]], '#564d37');
}
