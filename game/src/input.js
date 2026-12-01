const ACTIONS = {
  Enter: 'confirm', KeyQ: 'port', KeyE: 'starboard-key', Space: 'nearest', KeyF: 'interact',
  KeyR: 'reef', KeyC: 'chart', Tab: 'chart', KeyM: 'mute', KeyP: 'pause', Escape: 'pause',
  KeyW: 'raise', ArrowUp: 'raise', KeyS: 'lower', ArrowDown: 'lower',
};
const STEERING = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

export function bindInput(root, sea, chart, action, onWater, onChart) {
  const down = new Set();
  const touches = new Map();

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const steering = STEERING[event.code];
    const command = ACTIONS[event.code];
    if (event.target.closest?.('button') && ['Enter', 'Space'].includes(event.code)) return;
    if (event.code === 'Tab' && (event.shiftKey || event.target.closest?.('button'))) return;
    if (!steering && !command) return;
    event.preventDefault();
    if (steering) down.add(event.code);
    if (command && !event.repeat) action(command);
  });
  window.addEventListener('keyup', (event) => down.delete(event.code));
  window.addEventListener('blur', () => { down.clear(); touches.clear(); });

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    action(button.dataset.action);
    if (event.detail && !button.closest('#port-content')) button.blur();
  });
  root.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('button[data-hold]');
    if (!button) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, button.dataset.hold);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, (event) => touches.delete(event.pointerId));
  }

  sea.addEventListener('pointermove', (event) => onWater(event.offsetX, event.offsetY, false));
  sea.addEventListener('pointerleave', () => onWater(null, null, false));
  sea.addEventListener('click', (event) => onWater(event.offsetX, event.offsetY, true));
  chart.addEventListener('click', (event) => onChart(event.offsetX, event.offsetY));

  return () => {
    const held = [...down].map((key) => STEERING[key]).concat([...touches.values()]);
    return Number(held.includes('right')) - Number(held.includes('left'));
  };
}
