import { useEffect, useRef } from 'react';

// Dithered dot-grid "garden" on canvas, after the 21st.dev "Ink Garden" ASCII look.
// Flowers are procedural (no source photo): petal-shaped blooms textured with noise,
// thresholded through a 4x4 Bayer matrix. Drifts slowly; blooms brighten under the cursor.
// Pauses offscreen and renders a single still frame under prefers-reduced-motion.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

// Warm ink palette: [shadow, mid, highlight] per bloom family.
const FAMILIES = [
  ['#5a3a1c', '#c98a3c', '#f0c27a'], // amber
  ['#4a2426', '#a55a52', '#e3a596'], // rose
  ['#3a3530', '#9a8f80', '#e8dcc6'], // bone
];
const LEAF = '#3b3a2c';

function hash(x, y) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y) {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
}

function makeBlooms(seed, count) {
  const blooms = [];
  for (let i = 0; i < count; i++) {
    const r = (k) => hash(seed + i * 17, k);
    blooms.push({
      x: 0.25 + r(1) * 0.85, // biased right so text on the left stays readable
      y: r(2) * 1.05 - 0.02,
      radius: 0.1 + r(3) * 0.13,
      petals: 5 + Math.floor(r(4) * 4),
      rot: r(5) * Math.PI * 2,
      spin: (r(6) - 0.5) * 0.08,
      family: Math.floor(r(7) * FAMILIES.length),
      phase: r(8) * Math.PI * 2,
    });
  }
  return blooms;
}

export function InkGarden({ className = '', cell = 7, seed = 7, blooms: bloomCount = 16 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const blooms = makeBlooms(seed, bloomCount);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -1, y: -1, strength: 0 };

    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;
    let last = 0;
    const start = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(reduced ? 0 : (performance.now() - start) / 1000);
    };

    function draw(t) {
      ctx.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);
      const aspect = width / Math.max(height, 1);
      const dot = cell - 1.5;

      for (let row = 0; row < rows; row++) {
        const ny = (row + 0.5) / rows;
        for (let col = 0; col < cols; col++) {
          const nx = (col + 0.5) / cols;
          const px = nx * aspect;

          let best = 0;
          let family = -1;
          for (let i = 0; i < blooms.length; i++) {
            const b = blooms[i];
            const bx = b.x * aspect + Math.sin(t * 0.07 + b.phase) * 0.02;
            const by = b.y + Math.cos(t * 0.06 + b.phase) * 0.015;
            const dx = px - bx;
            const dy = ny - by;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d > b.radius * 1.3) continue;
            const a = Math.atan2(dy, dx);
            const edge = b.radius * (0.86 + 0.14 * Math.cos(b.petals * a + b.rot + t * b.spin));
            let v = 1 - d / edge;
            if (v <= 0) continue;
            // petal folds + a darker core
            v = Math.sqrt(v) * (0.78 + 0.22 * Math.cos(b.petals * 2 * a + b.rot));
            if (d < b.radius * 0.18) v *= 0.55;
            if (v > best) {
              best = v;
              family = b.family;
            }
          }

          const tex = fbm(px * 9 + t * 0.03, ny * 9);
          let value = best > 0 ? Math.min(1, best * 1.35) * (0.45 + tex * 0.75) : 0;
          let color;

          // sparse foliage between blooms
          if (value <= 0) {
            const leaf = fbm(px * 3.2 + 11, ny * 3.2 - t * 0.01) - 0.46;
            if (leaf <= 0 || nx < 0.3) continue;
            value = leaf * 2.2 * Math.min(1, (nx - 0.3) * 3);
            color = LEAF;
          }

          if (pointer.strength > 0) {
            const dx = (nx - pointer.x) * aspect;
            const dy = ny - pointer.y;
            const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 0.14);
            value = Math.min(1, value + glow * glow * 0.45 * pointer.strength);
          }

          if (value < BAYER[(row % 4) * 4 + (col % 4)]) continue;

          if (!color) {
            const fam = FAMILIES[family];
            color = value > 0.72 ? fam[2] : value > 0.4 ? fam[1] : fam[0];
          }
          const size = dot * (0.55 + value * 0.45);
          ctx.fillStyle = color;
          ctx.fillRect(col * cell + (cell - size) / 2, row * cell + (cell - size) / 2, size, size);
        }
      }
    }

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < 1000 / 24) return;
      last = now;
      pointer.strength *= 0.96;
      draw((now - start) / 1000);
    };

    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = (e.clientX - rect.left) / rect.width;
      pointer.y = (e.clientY - rect.top) / rect.height;
      pointer.strength = 1;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);

    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true });
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
    };
  }, [cell, seed, bloomCount]);

  return <canvas ref={canvasRef} className={`block h-full w-full ${className}`} aria-hidden="true" />;
}

export default InkGarden;
