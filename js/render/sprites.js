/**
 * Pre-rendered glow sprites. Drawing thousands of arcs with shadowBlur is
 * ~10x slower than blitting a cached radial-gradient sprite; particle-heavy
 * modes use these instead.
 */
const SIZE = 64;
const cache = new Map(); // rgb int -> canvas

export function glowSprite(r, g, b) {
  const key = (r << 16) | (g << 8) | b;
  let c = cache.get(key);
  if (c) return c;

  c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d');
  const half = SIZE / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(255,255,255,1)`);
  grad.addColorStop(0.18, `rgba(${r},${g},${b},0.9)`);
  grad.addColorStop(0.5, `rgba(${r},${g},${b},0.28)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SIZE, SIZE);

  if (cache.size > 512) cache.clear(); // palette churn guard
  cache.set(key, c);
  return c;
}

/** Quantize t (0..1) to n buckets so the sprite cache stays small. */
export function bucket(t, n = 24) {
  return Math.round(Math.max(0, Math.min(1, t)) * (n - 1)) / (n - 1);
}
