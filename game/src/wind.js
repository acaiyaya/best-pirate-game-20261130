import { WEATHER } from './config.js';
import { angleDelta, clamp, compassBearing, distance, lerp } from './random.js';

export function windAt(x, y, time, squalls, phase) {
  let storm = 0;
  for (const squall of squalls) {
    storm = Math.max(storm, clamp((1 - distance({ x, y }, squall) / squall.radius) * 2.2, 0, 1));
  }
  const drift = Math.sin(time / 32 + x / 1900 + phase) * 0.52;
  const region = Math.cos(y / 790 - x / 1700) * 0.48;
  const gust = Math.sin(time * 2.3 + x / 90 + y / 285) * storm;
  const direction = -0.35 + drift + region + gust * 0.43;
  const speed = WEATHER.baseSpeed + Math.cos(time / 17 + y / 1220) * 4 + storm * 11 + gust * 7;
  return { direction, speed, storm };
}

export function pointOfSail(heading, wind, sailFit = 0) {
  const offWind = Math.abs(angleDelta(wind.direction, heading));
  if (offWind < 0.75) return { drive: 0.82, turn: 0.62, name: 'Running' };
  if (offWind < 1.99) return { drive: lerp(1.03, 1.14, 1 - Math.abs(offWind - Math.PI / 2)), turn: 1, name: 'Beam reach' };
  if (offWind < 2.66) return { drive: 0.64 + sailFit * 0.05, turn: 1.08, name: 'Close-hauled' };
  return { drive: 0.28 + sailFit * 0.05, turn: 1.15, name: 'In irons' };
}

export function windRose(wind) {
  const degree = compassBearing(wind.direction + Math.PI);
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return { from: names[Math.round(degree / 45) % 8], degree, knots: Math.round(wind.speed) };
}
