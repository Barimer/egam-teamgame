'use strict';

/*
 * Adapted for the case board from DesignBookmark's Magnetic Button:
 * https://designbookmark.com/motion-src/magnetic-button/
 *
 * The original component uses body 170/13, label 220/15 and scale 400/18
 * (stiffness/damping); its shared preset tokens are retained in styles.css.
 * The travel is bounded to keep neighbouring quiz controls easy to click.
 */
function installMagneticTiles(board) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const styles = getComputedStyle(document.documentElement);
  const pair = name => styles.getPropertyValue(name).trim().split(/\s+/).map(Number);
  const bodySpring = pair('--magnetic-body');
  const labelSpring = pair('--magnetic-label');
  const scaleSpring = pair('--magnetic-scale');
  const spring = (initial, values) => ({ x: initial, velocity: 0, target: initial, stiffness: values[0], damping: values[1] });
  const step = (value, dt) => {
    const acceleration = -value.stiffness * (value.x - value.target) - value.damping * value.velocity;
    value.velocity += acceleration * dt;
    value.x += value.velocity * dt;
  };
  const limit = (value, maximum) => Math.max(-maximum, Math.min(maximum, value));

  board.querySelectorAll('[data-magnetic]').forEach(field => {
    const button = field.querySelector('.case-tile:not(:disabled)');
    if (!button) return;
    const label = button.querySelector('.tile-content');
    const x = spring(0, bodySpring), y = spring(0, bodySpring);
    const labelX = spring(0, labelSpring), labelY = spring(0, labelSpring), scale = spring(1, scaleSpring);
    const springs = [x, y, labelX, labelY, scale];
    let frame = 0, previousTime = 0, over = false, pressed = false, lastPull = 0;

    function tick(now) {
      const dt = Math.min(previousTime ? (now - previousTime) / 1000 : 1 / 60, 1 / 30);
      previousTime = now;
      for (let iteration = 0; iteration < 4; iteration++) springs.forEach(value => step(value, dt / 4));
      button.style.transform = 'translate(' + x.x.toFixed(2) + 'px,' + y.x.toFixed(2) + 'px) scale(' + scale.x.toFixed(4) + ')';
      label.style.transform = 'translate(' + labelX.x.toFixed(2) + 'px,' + labelY.x.toFixed(2) + 'px)';
      const moving = springs.some(value => Math.abs(value.x - value.target) > 0.01 || Math.abs(value.velocity) > 0.01);
      if (moving || over || pressed) frame = requestAnimationFrame(tick);
      else { frame = 0; previousTime = 0; button.style.transform = ''; label.style.transform = ''; }
    }
    function start() { if (!frame) frame = requestAnimationFrame(tick); }
    function follow(event) {
      if (event.pointerType === 'touch') return;
      over = true;
      const rect = field.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      lastPull = distance < 130 ? 1 - distance / 130 * 0.35 : 0;
      x.target = limit(dx * 0.32 * lastPull, 8);
      y.target = limit(dy * 0.38 * lastPull, 6);
      labelX.target = limit(dx * 0.14 * lastPull, 5);
      labelY.target = limit(dy * 0.18 * lastPull, 4);
      scale.target = pressed ? 0.94 : 1 + 0.06 * lastPull;
      start();
    }
    function release() {
      pressed = false;
      scale.target = over ? 1 + 0.06 * lastPull : 1;
      scale.velocity = 3;
      start();
    }
    field.addEventListener('pointermove', follow);
    field.addEventListener('pointerleave', () => {
      over = false; pressed = false; lastPull = 0;
      x.target = y.target = labelX.target = labelY.target = 0;
      scale.target = 1;
      start();
    });
    button.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') return;
      pressed = true; scale.target = 0.94; start();
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
  });
}
