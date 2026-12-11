import { useEffect, useRef } from 'react';

/*
 * Ink Garden: an image rendered as dithered ink dots, after the 21st.dev "Ink Garden" ASCII effect.
 *
 * Pipeline (following unslop's effects guide):
 *   1. A source image: either `src`, or a garden of layered, shaded flowers painted once on a hidden canvas.
 *   2. Sampled ONCE per resize into a grid (one pixel per cell). No getImageData in the animation loop.
 *   3. Each cell is a square dot whose size follows brightness, thresholded by a 4x4 Bayer matrix,
 *      coloured from the image.
 *   4. The full frame is drawn once. Each step (10/s) redraws only the few cells that twinkle and the
 *      cells under the cursor. Pauses offscreen; a single still frame under prefers-reduced-motion.
 */

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const SOURCE_W = 1200;
const SOURCE_H = 760;
const FPS = 10;
const POINTER_RADIUS = 110; // css px

// Petal palettes: [shadow, body, edge highlight]
const FLOWERS = {
  amber: ['#5e3410', '#c8822f', '#f6cf8c'],
  rose: ['#45201f', '#a8594f', '#f0b3a2'],
  bone: ['#3c352c', '#a99c86', '#f1e7d4'],
  peach: ['#5a2f1c', '#cf8a62', '#f7c9a8'],
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function petal(ctx, cx, cy, angle, dist, len, wid, [shadow, body, edge], tone = 1) {
  ctx.save();
  ctx.globalAlpha = 0.78 + tone * 0.22;
  ctx.translate(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist);
  ctx.rotate(angle);
  const g = ctx.createRadialGradient(-len * 0.6, 0, 0, -len * 0.2, 0, len * 1.1);
  g.addColorStop(0, shadow);
  g.addColorStop(0.35, shadow);
  g.addColorStop(0.7, body);
  g.addColorStop(1, tone > 0.6 ? edge : body);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
  ctx.fill();
  // a dark fold where the petal tucks under the next ring
  ctx.strokeStyle = 'rgba(8,6,4,0.7)';
  ctx.lineWidth = Math.max(1.5, wid * 0.14);
  ctx.stroke();
  ctx.restore();
}

function flower(ctx, cx, cy, radius, palette, rand) {
  // soft contact shadow so blooms sit in the foliage
  const shade = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 1.35);
  shade.addColorStop(0, 'rgba(0,0,0,0.55)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  const rings = 6 + Math.floor(rand() * 2);
  const twist = rand() * Math.PI * 2;
  for (let ring = 0; ring < rings; ring++) {
    const t = ring / rings; // 0 outer -> 1 inner
    const r = radius * (1 - t * 0.82);
    const count = Math.max(5, Math.round(11 - ring * 1.1));
    for (let i = 0; i < count; i++) {
      const a = twist + ring * 0.7 + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      // light comes from the upper right: petals facing it are brighter
      const facing = 0.5 + 0.5 * Math.cos(a + Math.PI / 4);
      const tone = Math.min(1, facing * 0.8 + rand() * 0.35);
      petal(ctx, cx, cy, a, r * 0.55, r * (0.42 + rand() * 0.1), r * (0.28 + rand() * 0.07), palette, tone);
    }
  }
  // dense dark heart
  const heart = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.2);
  heart.addColorStop(0, 'rgba(20,10,4,0.9)');
  heart.addColorStop(1, 'rgba(20,10,4,0)');
  ctx.fillStyle = heart;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx, x, y, len, angle, rand) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, -len * 0.3, 0, len * 0.3);
  const light = 44 + Math.floor(rand() * 26);
  g.addColorStop(0, `rgb(${light},${light + 4},${light - 10})`);
  g.addColorStop(1, 'rgb(14,15,10)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, -len * 0.38, len, 0);
  ctx.quadraticCurveTo(0, len * 0.38, -len, 0);
  ctx.fill();
  ctx.restore();
}

let paintedCache = null;

// The flowers sit right and low, leaving the upper left calm for the headline.
function paintGarden(seed = 11) {
  if (paintedCache) return paintedCache;
  const canvas = document.createElement('canvas');
  canvas.width = SOURCE_W;
  canvas.height = SOURCE_H;
  const ctx = canvas.getContext('2d');
  const rand = rng(seed);

  ctx.fillStyle = '#0b0a08';
  ctx.fillRect(0, 0, SOURCE_W, SOURCE_H);

  for (let i = 0; i < 70; i++) {
    const x = SOURCE_W * (0.38 + rand() * 0.66);
    const y = SOURCE_H * rand();
    leaf(ctx, x, y, 40 + rand() * 70, rand() * Math.PI * 2, rand);
  }
  for (let i = 0; i < 18; i++) {
    leaf(ctx, SOURCE_W * rand() * 0.5, SOURCE_H * (0.72 + rand() * 0.3), 30 + rand() * 50, rand() * Math.PI, rand);
  }

  const blooms = [
    [0.62, 0.22, 120, 'amber'],
    [0.86, 0.12, 105, 'rose'],
    [0.98, 0.42, 140, 'bone'],
    [0.74, 0.52, 95, 'peach'],
    [0.53, 0.72, 110, 'rose'],
    [0.88, 0.8, 150, 'amber'],
    [0.66, 0.96, 90, 'bone'],
    [0.3, 0.98, 100, 'amber'],
    [0.12, 0.9, 80, 'rose'],
    [0.46, 0.38, 60, 'bone'],
    [1.04, 0.95, 90, 'peach'],
  ];
  for (const [x, y, r, name] of blooms) {
    flower(ctx, x * SOURCE_W, y * SOURCE_H, r, FLOWERS[name], rand);
  }

  // grain: blotches of shadow and light, so the dither breaks up like a photo
  for (let i = 0; i < 5000; i++) {
    const dark = rand() < 0.7;
    ctx.fillStyle = dark ? `rgba(0,0,0,${0.12 + rand() * 0.22})` : `rgba(255,236,200,${0.04 + rand() * 0.06})`;
    ctx.beginPath();
    ctx.arc(rand() * SOURCE_W, rand() * SOURCE_H, 1 + rand() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const fall = ctx.createLinearGradient(SOURCE_W, 0, SOURCE_W * 0.4, SOURCE_H);
  fall.addColorStop(0, 'rgba(0,0,0,0)');
  fall.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, SOURCE_W, SOURCE_H);

  // photographic softness, then a vignette that keeps the upper left dark
  const soft = document.createElement('canvas');
  soft.width = SOURCE_W;
  soft.height = SOURCE_H;
  const sctx = soft.getContext('2d');
  sctx.filter = 'blur(1.5px)';
  sctx.drawImage(canvas, 0, 0);
  sctx.filter = 'none';
  const v = sctx.createLinearGradient(0, 0, SOURCE_W * 0.55, SOURCE_H * 0.35);
  v.addColorStop(0, 'rgba(11,10,8,0.96)');
  v.addColorStop(1, 'rgba(11,10,8,0)');
  sctx.fillStyle = v;
  sctx.fillRect(0, 0, SOURCE_W, SOURCE_H);

  paintedCache = soft;
  return soft;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function InkGarden({ src, cell = 7, className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let source = null;
    let cols = 0;
    let rows = 0;
    let cells = null; // Float32Array: [light, r, g, b, seed] per cell
    let colors = null; // precomputed css colour per cell
    let raf = 0;
    let step = 0;
    let last = 0;
    let visible = true;
    let disposed = false;
    const pointer = { x: -9999, y: -9999, px: -9999, py: -9999, energy: 0 };

    const twinkles = (i, s) => Math.sin(cells[i * 5 + 4] * 997 + s * 0.45) > 0.965;

    function drawCell(i, boost) {
      const col = i % cols;
      const row = (i / cols) | 0;
      const x = col * cell;
      const y = row * cell;
      ctx.clearRect(x, y, cell, cell);
      let light = cells[i * 5] + boost;
      if (twinkles(i, step)) light += 0.18;
      if (light < BAYER[(row & 3) * 4 + (col & 3)]) return;
      const size = Math.min(cell - 1, (cell - 1) * (0.42 + Math.min(1, light) * 0.58));
      const o = (cell - size) / 2;
      ctx.fillStyle = colors[i];
      ctx.fillRect(x + o, y + o, size, size);
    }

    function pointerBoost(i) {
      if (pointer.energy <= 0.01) return 0;
      const cx = (i % cols) * cell + cell / 2;
      const cy = ((i / cols) | 0) * cell + cell / 2;
      const d = Math.hypot(cx - pointer.x, cy - pointer.y) / POINTER_RADIUS;
      return d >= 1 ? 0 : (1 - d) * (1 - d) * 0.55 * pointer.energy;
    }

    function sample() {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);

      // cover-fit the source into the grid, anchored right so the subject stays on the right
      const grid = document.createElement('canvas');
      grid.width = cols;
      grid.height = rows;
      const g = grid.getContext('2d', { willReadFrequently: true });
      const sw = source.width;
      const sh = source.height;
      const scale = Math.max(cols / sw, rows / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      g.imageSmoothingQuality = 'high';
      g.drawImage(source, cols - dw, (rows - dh) / 2, dw, dh);
      const px = g.getImageData(0, 0, cols, rows).data;

      const n = cols * rows;
      cells = new Float32Array(n * 5);
      colors = new Array(n);
      for (let i = 0; i < n; i++) {
        const r = px[i * 4];
        const gr = px[i * 4 + 1];
        const b = px[i * 4 + 2];
        const lum = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 255;
        cells[i * 5] = Math.min(1, Math.pow(lum, 0.9) * 1.5);
        cells[i * 5 + 4] = Math.random();
        // lift colour so dim dots stay legible as ink, keep hue from the image
        const lift = lum < 0.04 ? 0 : Math.min(1.7, 0.4 / Math.max(lum, 0.12) + 0.8);
        colors[i] = `rgb(${Math.min(255, r * lift) | 0},${Math.min(255, gr * lift) | 0},${Math.min(255, b * lift) | 0})`;
      }
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < n; i++) drawCell(i, 0);
    }

    function redrawAround(x, y) {
      if (x < -POINTER_RADIUS) return;
      const c0 = Math.max(0, Math.floor((x - POINTER_RADIUS) / cell));
      const c1 = Math.min(cols - 1, Math.ceil((x + POINTER_RADIUS) / cell));
      const r0 = Math.max(0, Math.floor((y - POINTER_RADIUS) / cell));
      const r1 = Math.min(rows - 1, Math.ceil((y + POINTER_RADIUS) / cell));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const i = row * cols + col;
          drawCell(i, pointerBoost(i));
        }
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      if (!visible || !cells || now - last < 1000 / FPS) return;
      last = now;
      const prev = step++;
      const n = cols * rows;
      for (let i = 0; i < n; i++) {
        if (twinkles(i, prev) !== twinkles(i, step)) drawCell(i, pointerBoost(i));
      }
      redrawAround(pointer.px, pointer.py); // clear the old bloom
      redrawAround(pointer.x, pointer.y);
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.energy *= 0.92;
    }

    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.energy = 1;
    };

    let resizeTimer = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => source && sample(), 120);
    });
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });

    (src ? loadImage(src).catch(() => paintGarden()) : Promise.resolve(paintGarden())).then((img) => {
      if (disposed) return;
      source = img;
      sample();
      ro.observe(canvas);
      io.observe(canvas);
      if (!reduced) {
        window.addEventListener('pointermove', onMove, { passive: true });
        raf = requestAnimationFrame(tick);
      }
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
    };
  }, [src, cell]);

  return <canvas ref={canvasRef} className={`block h-full w-full ${className}`} aria-hidden="true" />;
}

export default InkGarden;
