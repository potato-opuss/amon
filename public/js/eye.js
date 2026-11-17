let frame = 0;
let pointer = null;

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

function paint() {
  frame = 0;
  if (!pointer) return;
  for (const mark of document.querySelectorAll('.brand-mark[data-living="true"]')) {
    const rect = mark.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = Math.max(-1.5, Math.min(1.5, (pointer.x - centerX) / 120));
    const dy = Math.max(-1.3, Math.min(1.3, (pointer.y - centerY) / 120));
    for (const track of mark.querySelectorAll('.eye-track')) {
      track.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
    }
  }
}

function schedule(event) {
  pointer = { x: event.clientX, y: event.clientY };
  if (!frame) frame = requestAnimationFrame(paint);
}

/**
 * Subtle pupil tracking. Purely decorative: marks stay readable without JS,
 * reduced-motion users get a still eye, and pointer events are passive.
 */
export function initEyeTracking() {
  if (reducedMotion()) return;
  document.addEventListener('pointermove', schedule, { passive: true });
  document.addEventListener('pointerdown', schedule, { passive: true });
}
