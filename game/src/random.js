export const TAU = 2 * Math.PI;
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (from, to, amount) => from + (to - from) * amount;
export const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const bearing = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function compassBearing(angle) {
  return ((Math.round((angle * 180) / Math.PI + 90) % 360) + 360) % 360;
}
