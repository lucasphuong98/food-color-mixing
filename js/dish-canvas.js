/**
 * 3D Ceramic Mixing Dish Canvas for Food Color Mixing
 * - Authentic 3D normal-mapped squeezed gel-dollop drops (matching real squeezed gel beads
 *   with organic plump silhouette, toroidal collar, sunken valley & raised central nozzle peak)
 * - Realistic auto-mix advection-diffusion animation (manual cursor mixing removed)
 * - Sculpted full-dish 3D cream dollop filling the entire porcelain bowl when blended
 * - Smooth hover light-tilt + Web Audio stirring/chime integration + 0% idle CPU
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Physically rich 3D shading tone (warm daylight highlight, saturated subsurface shadow)
  function shadeToneHex(hex, amount) {
    const [r, g, b] = Spectral.hexToRgb(hex);
    if (amount >= 0) {
      return Spectral.rgbToHex(
        r + (255 - r) * amount,
        g + (254 - g) * amount,
        b + (252 - b) * amount * 0.96
      );
    } else {
      const k = 1 + amount;
      const avg = (r + g + b) / 3;
      const satBoost = 1 + (-amount) * 0.34;
      const sr = clamp((avg + (r - avg) * satBoost) * k, 0, 255);
      const sg = clamp((avg + (g - avg) * satBoost) * k * 0.98, 0, 255);
      const sb = clamp((avg + (b - avg) * satBoost) * k * 1.02, 0, 255);
      return Spectral.rgbToHex(sr, sg, sb);
    }
  }

  // =========================================================================
  // Shared 3D Normal-Mapped Squeezed Gel Dollop Sprite Generator
  // Faithfully reproduces real squeezed gel food coloring drop geometry:
  // organic plump contour + thick rounded outer collar + sunken inner dimple + central nozzle peak
  // =========================================================================
  const DROP_TEX = 76;
  let dropTemplate = null;
  const dropSpriteCache = new Map();

  function getDropTemplate() {
    if (dropTemplate) return dropTemplate;
    const S = DROP_TEX;
    const N = S * S;
    const h = new Float32Array(N);
    const alpha = new Float32Array(N);
    const shadow = new Float32Array(N);
    const nxArr = new Float32Array(N);
    const nyArr = new Float32Array(N);
    const nzArr = new Float32Array(N);

    const half = S * 0.5;
    const invHalf = 1 / half;

    // Perfect circular gel-drop contour with soft toroidal collar & centered nozzle peak
    const edge = 0.80;

    for (let y = 0; y < S; y++) {
      const py = (y + 0.5) * invHalf - 1;
      for (let x = 0; x < S; x++) {
        const px = (x + 0.5) * invHalf - 1;
        const idx = y * S + x;
        const r = Math.hypot(px, py);

        // Soft symmetrical underside contact shadow
        const sy = (py - 0.13) * 1.12;
        const sx = px;
        const sr = Math.hypot(sx, sy);
        shadow[idx] = smoothstep(0.92, 0.42, sr);

        const distIn = edge - r;
        const a = smoothstep(-0.024, 0.030, distIn);
        alpha[idx] = a;
        if (a <= 0.001) continue;

        const rn = clamp(r / edge, 0, 1);

        // 1. Plump rounded outer skirt & toroidal collar
        const skirt = Math.pow(Math.max(0, 1 - Math.pow(rn, 3.2)), 0.52) * 0.64;
        const collar = Math.exp(-Math.pow((rn - 0.60) / 0.25, 2)) * 0.26;
        // 2. Sunken concave dimple valley
        const valley = -Math.exp(-Math.pow((rn - 0.27) / 0.15, 2)) * 0.19;
        // 3. Centered raised nozzle tip peak
        const centerTip = Math.exp(-(r * r) / 0.015) * 0.27;
        // 4. Delicate concentric surface ripple inside the collar
        const ripple = Math.cos(rn * 12.0 - 0.6) * 0.016 * Math.sin(rn * Math.PI);

        h[idx] = Math.max(0, skirt + collar + valley + centerTip + ripple);
      }
    }

    // Compute smooth 3D surface normals via central differences (soft edible gel relief)
    const normalGain = 7.8;
    for (let y = 0; y < S; y++) {
      const yU = y > 0 ? y - 1 : 0;
      const yD = y < S - 1 ? y + 1 : S - 1;
      for (let x = 0; x < S; x++) {
        const idx = y * S + x;
        if (alpha[idx] <= 0.001) continue;
        const xL = x > 0 ? x - 1 : 0;
        const xR = x < S - 1 ? x + 1 : S - 1;
        const dhdx = (h[y * S + xR] - h[y * S + xL]) * 0.5;
        const dhdy = (h[yD * S + x] - h[yU * S + x]) * 0.5;
        let nx = -dhdx * normalGain;
        let ny = -dhdy * normalGain;
        let nz = 1.0;
        const len = Math.hypot(nx, ny, nz);
        nxArr[idx] = nx / len;
        nyArr[idx] = ny / len;
        nzArr[idx] = nz / len;
      }
    }

    dropTemplate = { S, h, alpha, shadow, nx: nxArr, ny: nyArr, nz: nzArr };
    return dropTemplate;
  }

  /**
   * Render & cache a 76x76 photorealistic 3D squeezed gel dollop sprite for any HEX color
   */
  function getGelDollopSprite(hex) {
    const key = hex.toUpperCase();
    if (dropSpriteCache.has(key)) return dropSpriteCache.get(key);

    const tpl = getDropTemplate();
    const S = tpl.S;
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const octx = off.getContext('2d');
    const img = octx.createImageData(S, S);
    const data = img.data;

    const [cr, cg, cb] = Spectral.hexToRgb(key);
    const isLight = Spectral.isLightColor(key);
    const lum = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) / 255;
    const isVeryWhite = lum > 0.86; // Bright White / ultra-pale cream drops on white dish

    // Primary top-left studio softbox light
    let l1x = -0.46, l1y = -0.58, l1z = 0.67;
    const l1Len = Math.hypot(l1x, l1y, l1z);
    l1x /= l1Len; l1y /= l1Len; l1z /= l1Len;
    let h1x = l1x, h1y = l1y, h1z = l1z + 1;
    const h1Len = Math.hypot(h1x, h1y, h1z);
    h1x /= h1Len; h1y /= h1Len; h1z /= h1Len;

    // Secondary lower-right studio bounce light (creates the iconic bottom-right gloss highlight!)
    let l2x = 0.44, l2y = 0.52, l2z = 0.73;
    const l2Len = Math.hypot(l2x, l2y, l2z);
    l2x /= l2Len; l2y /= l2Len; l2z /= l2Len;
    let h2x = l2x, h2y = l2y, h2z = l2z + 1;
    const h2Len = Math.hypot(h2x, h2y, h2z);
    h2x /= h2Len; h2y /= h2Len; h2z /= h2Len;

    let pIdx = 0;
    for (let i = 0; i < S * S; i++) {
      const a = tpl.alpha[i];
      const sh = tpl.shadow[i];

      if (a <= 0.001) {
        // Ground shadow outside the dollop — stronger neutral shadow for Bright White so it never sinks into dish!
        if (sh > 0.01) {
          const shA = sh * (isVeryWhite ? 0.34 : isLight ? 0.27 : 0.22);
          const shTone = isVeryWhite ? 48 : 0.25;
          data[pIdx++] = isVeryWhite ? shTone : Math.round(cr * shTone);
          data[pIdx++] = isVeryWhite ? shTone : Math.round(cg * shTone);
          data[pIdx++] = isVeryWhite ? shTone + 6 : Math.round(cb * shTone);
          data[pIdx++] = Math.round(shA * 255);
        } else {
          data[pIdx++] = 0; data[pIdx++] = 0; data[pIdx++] = 0; data[pIdx++] = 0;
        }
        continue;
      }

      const nx = tpl.nx[i];
      const ny = tpl.ny[i];
      const nz = tpl.nz[i];

      // Soft wrapped diffuse lighting + deeper sculpting on Bright White gel so 3D form pops cleanly on white dish
      const wrapBias = isVeryWhite ? 0.32 : 0.52;
      const diff1 = clamp((nx * l1x + ny * l1y + nz * l1z + wrapBias) / (1 + wrapBias), 0, 1);
      const diff2 = Math.max(0, nx * l2x + ny * l2y + nz * l2z) * (isVeryWhite ? 0.08 : 0.14);
      const valleyAO = isVeryWhite
        ? (0.82 + 0.18 * clamp(tpl.h[i] / 0.65, 0, 1))
        : (0.91 + 0.09 * clamp(tpl.h[i] / 0.65, 0, 1));

      // Gentle soft-gel specular sheen (crisper pure-white peak highlight on Bright White gel)
      const spec1 = Math.pow(Math.max(0, nx * h1x + ny * h1y + nz * h1z), 28) * (isVeryWhite ? 0.34 : 0.23);
      const spec2 = Math.pow(Math.max(0, nx * h2x + ny * h2y + nz * h2z), 22) * (isVeryWhite ? 0.13 : 0.095);
      const fresnel = Math.pow(1 - clamp(nz, 0, 1), 3.0) * 0.04;

      const shade = isVeryWhite
        ? (0.69 + 0.30 * diff1 + diff2) * valleyAO
        : (0.76 + 0.29 * diff1 + diff2) * valleyAO;
      const shadowAmt = Math.max(0, 1 - shade);
      const avgC = (cr + cg + cb) / 3;
      const satGain = 1 + shadowAmt * 0.24;

      let outR = (avgC + (cr - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 255;
      let outG = (avgC + (cg - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 255;
      let outB = (avgC + (cb - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 255;

      // Crisp subtle meniscus contour on Bright White / pale drops so edge stands out cleanly against white plate
      if (isVeryWhite && nz < 0.66) {
        const edgeDark = 1 - (0.66 - nz) * 0.34;
        outR *= edgeDark;
        outG *= edgeDark;
        outB *= edgeDark * 1.01;
      } else if (isLight && nz < 0.54) {
        const edgeDark = 1 - (0.54 - nz) * 0.24;
        outR *= edgeDark;
        outG *= edgeDark;
        outB *= edgeDark;
      }

      data[pIdx++] = clamp(outR, 0, 255);
      data[pIdx++] = clamp(outG, 0, 255);
      data[pIdx++] = clamp(outB, 0, 255);
      data[pIdx++] = Math.round(a * 255);
    }

    octx.putImageData(img, 0, 0);
    if (dropSpriteCache.size > 64) dropSpriteCache.clear();
    dropSpriteCache.set(key, off);
    return off;
  }

  // =========================================================================
  // Main Ceramic Mixing Dish Class (Auto-Mix Only -> Full-Dish 3D Cream Dollop)
  // =========================================================================
  class MixingDishCanvas {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.opts = Object.assign({
        baseHex: '#FDFCFA',
        finish: 'glossy',
        onMixComplete: null,
        onDropClick: null
      }, options || {});

      this.drops = [];
      this.resultHex = this.opts.baseHex;
      this.resultRgb = Spectral.hexToRgb(this.resultHex);
      this.baseHex = this.opts.baseHex;
      this.baseRgb = Spectral.hexToRgb(this.baseHex);
      this.finish = this.opts.finish || 'glossy';

      // Simulation grid (160x160 circular dish)
      const G = 160;
      this.G = G;
      const N = G * G;
      this.rA = new Float32Array(N);
      this.gA = new Float32Array(N);
      this.bA = new Float32Array(N);
      this.hA = new Float32Array(N);

      this.rB = new Float32Array(N);
      this.gB = new Float32Array(N);
      this.bB = new Float32Array(N);
      this.hB = new Float32Array(N);

      this.inDisk = new Uint8Array(N);
      this.edgeAlpha = new Uint8Array(N);
      this.edgeAO = new Float32Array(N);
      this.baseDome = new Float32Array(N);
      this.creamHeight = new Float32Array(N);
      this.creamMask = new Float32Array(N);
      this.creamShadow = new Float32Array(N);

      this._precomputeGeometry();

      this.texCanvas = document.createElement('canvas');
      this.texCanvas.width = G;
      this.texCanvas.height = G;
      this.texCtx = this.texCanvas.getContext('2d');
      this.texImg = this.texCtx.createImageData(G, G);

      // Animation state
      this.mixProgress = 0;
      this.creamBlend = 0; // 0 = base bowl + drops, 1 = full-dish lush 3D whipped cream dollop
      this.isAutoMixing = false;
      this.autoTime = 0;
      this.autoDuration = 2.0;
      this.autoPrevPos = null;
      this.spatulaVisPos = null;
      this.notifiedMixed = false;

      // Subtle hover studio light tilt
      this.lightOffsetX = 0;
      this.lightOffsetY = 0;
      this.targetLightX = 0;
      this.targetLightY = 0;

      this.size = 288;
      this.texDirty = true;
      this.rafId = null;
      this.lastTime = 0;

      this._resetFieldToBase();
      this._bindEvents();
      this.resize();
      this._renderNow();
    }

    _precomputeGeometry() {
      const G = this.G;
      const half = G * 0.5;
      const invHalf = 1 / half;

      for (let y = 0; y < G; y++) {
        const ny = (y + 0.5) * invHalf - 1;
        for (let x = 0; x < G; x++) {
          const nx = (x + 0.5) * invHalf - 1;
          const r2 = nx * nx + ny * ny;
          const idx = y * G + x;

          if (r2 <= 1.0) {
            const r = Math.sqrt(r2);
            this.inDisk[idx] = 1;
            this.edgeAlpha[idx] = r > 0.972 ? Math.round(clamp((1 - r) / 0.028, 0, 1) * 255) : 255;
            this.edgeAO[idx] = 1 - Math.pow(clamp((r - 0.82) / 0.18, 0, 1), 1.8) * 0.11;
            this.baseDome[idx] = Math.pow(Math.max(0, 1 - r2 * 0.88), 0.58) * 0.40;

            // --- Perfectly Round Full-Dish Whipped Cream Cushion (fills 100% of circular dish) ---
            this.creamMask[idx] = 1.0;
            this.creamShadow[idx] = 0.0;

            const theta = Math.atan2(ny, nx);
            // Smooth round pillowy buttercream mound filling the entire circular dish edge-to-edge
            const body = Math.pow(Math.max(0, 1 - r2 * 0.86), 0.55) * 0.56;
            // Soft, subtle creamy spatula swirl folds (gentle rounded buttercream relief)
            const swirlAngle = theta - r * 2.8;
            const broadSwirl = (Math.sin(swirlAngle * 3.0) * 0.5 + 0.5) * 0.11 * Math.sin(r * Math.PI);
            const fineFold = Math.sin(swirlAngle * 5.0 - r * 3.5) * 0.025 * Math.sin(r * Math.PI);
            // Elevated whipped cream peak near center (+20% taller sculpted crown)
            const px = nx + 0.03;
            const py = ny + 0.025;
            const pDist2 = px * px + py * py;
            const peak = Math.exp(-pDist2 * 10.5) * 0.18 + Math.exp(-pDist2 * 26) * 0.065;
            this.creamHeight[idx] = body + broadSwirl + fineFold + peak;
          }
        }
      }
    }

    _sound() {
      return global.ColorLab && global.ColorLab.Sound ? global.ColorLab.Sound : null;
    }

    _ensureRunning() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.04, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        const stillActive = this._update(dt);
        this._renderNow();
        if (stillActive) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.rafId = null;
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssSize = Math.max(200, Math.round(rect.width || 288));
      this.size = cssSize;
      this.canvas.width = cssSize * dpr;
      this.canvas.height = cssSize * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._layoutDrops(false);
      this.texDirty = true;
      this._renderNow();
    }

    setBaseHex(hex) {
      this.baseHex = hex || '#FDFCFA';
      this.baseRgb = Spectral.hexToRgb(this.baseHex);
      if (this.drops.length === 0) {
        this.resultHex = this.baseHex;
        this.resultRgb = this.baseRgb.slice();
      }
      if (this.mixProgress < 0.02 && this.creamBlend < 0.02) {
        this._resetFieldToBase();
      }
      this.texDirty = true;
      this._renderNow();
    }

    setFinish(finish) {
      this.finish = finish === 'matte' ? 'matte' : 'glossy';
      this.texDirty = true;
      this._renderNow();
    }

    setDrops(dropList, resultHex, keepMixed) {
      this.resultHex = resultHex || this.baseHex;
      this.resultRgb = Spectral.hexToRgb(this.resultHex);

      this.drops = (dropList || []).map((d, idx) => {
        const existing = this.drops[idx];
        const isNew = !existing || existing.id !== d.id;
        return {
          id: d.id,
          hex: d.hex,
          rgb: Spectral.hexToRgb(d.hex),
          name: d.name || '',
          index: idx,
          x: existing ? existing.x : 0,
          y: existing ? existing.y : 0,
          targetX: 0,
          targetY: 0,
          r: 24,
          rot: (idx * 1.27) % (Math.PI * 2),
          scale: isNew ? 0.14 : (existing ? existing.scale : 1),
          targetScale: 1,
          disturbed: 0
        };
      });

      this._layoutDrops(true);
      this.isAutoMixing = false;
      this.autoPrevPos = null;
      this.spatulaVisPos = null;

      if (this.drops.length === 0) {
        this.mixProgress = 0;
        this.creamBlend = 0;
        this.notifiedMixed = false;
        this._resetFieldToBase();
      } else if (keepMixed) {
        this.mixProgress = 1;
        this.creamBlend = 1;
        this.notifiedMixed = true;
        for (const d of this.drops) d.disturbed = 1;
        this._fillFieldUniformMixed();
      } else {
        this.mixProgress = 0;
        this.creamBlend = 0;
        this.notifiedMixed = false;
        this._resetFieldToBase();
      }

      this.texDirty = true;
      this._ensureRunning();
    }

    _layoutDrops(animate) {
      const n = this.drops.length;
      if (n === 0) return;
      const cx = this.size / 2;
      const cy = this.size / 2;
      const dishR = this.size * 0.36;

      const dropR = n <= 3 ? this.size * 0.098
        : n <= 6 ? this.size * 0.086
        : this.size * 0.075;

      for (let i = 0; i < n; i++) {
        let angle = -Math.PI / 2;
        let dist = 0;
        if (n === 1) {
          dist = 0;
        } else if (n <= 7) {
          angle = -Math.PI / 2 + (i * Math.PI * 2) / n;
          dist = dishR * (n === 2 ? 0.44 : n <= 4 ? 0.50 : 0.55);
        } else {
          const innerCount = n === 8 ? 2 : 3;
          if (i < innerCount) {
            angle = -Math.PI / 2 + (i * Math.PI * 2) / innerCount;
            dist = dishR * (innerCount === 2 ? 0.27 : 0.30);
          } else {
            const outerIdx = i - innerCount;
            const outerCount = n - innerCount;
            angle = -Math.PI / 2 + (outerIdx * Math.PI * 2) / outerCount + 0.25;
            dist = dishR * 0.67;
          }
        }
        const tx = cx + Math.cos(angle) * dist;
        const ty = cy + Math.sin(angle) * dist;
        this.drops[i].targetX = tx;
        this.drops[i].targetY = ty;
        this.drops[i].r = dropR;
        if (!animate || (this.drops[i].x === 0 && this.drops[i].y === 0)) {
          this.drops[i].x = tx;
          this.drops[i].y = ty;
        }
      }
    }

    _resetFieldToBase() {
      const N = this.G * this.G;
      const [br, bg, bb] = this.baseRgb;
      for (let i = 0; i < N; i++) {
        this.rA[i] = br;
        this.gA[i] = bg;
        this.bA[i] = bb;
        this.hA[i] = this.baseDome[i];
      }
      this.texDirty = true;
    }

    _fillFieldUniformMixed() {
      const N = this.G * this.G;
      const [rr, rg, rb] = this.resultRgb;
      for (let i = 0; i < N; i++) {
        this.rA[i] = rr;
        this.gA[i] = rg;
        this.bA[i] = rb;
        this.hA[i] = this.creamHeight[i];
      }
      this.texDirty = true;
    }

    _stampAllDropsToField() {
      this._resetFieldToBase();
      if (this.drops.length === 0) return;

      const G = this.G;
      const cx = this.size / 2;
      const cy = this.size / 2;
      const innerR = this.size * 0.388;

      for (let k = 0; k < this.drops.length; k++) {
        const d = this.drops[k];
        const gx = ((d.targetX - cx) / innerR) * (G * 0.5) + G * 0.5;
        const gy = ((d.targetY - cy) / innerR) * (G * 0.5) + G * 0.5;
        const gr = (d.r / innerR) * (G * 0.5) * 0.96;
        const gr2 = gr * gr;
        const [dr, dg, db] = d.rgb;

        const minX = Math.max(0, Math.floor(gx - gr - 1));
        const maxX = Math.min(G - 1, Math.ceil(gx + gr + 1));
        const minY = Math.max(0, Math.floor(gy - gr - 1));
        const maxY = Math.min(G - 1, Math.ceil(gy + gr + 1));

        for (let py = minY; py <= maxY; py++) {
          const dy = py + 0.5 - gy;
          for (let px = minX; px <= maxX; px++) {
            const dx = px + 0.5 - gx;
            const dist2 = dx * dx + dy * dy;
            if (dist2 >= gr2) continue;
            const idx = py * G + px;
            if (!this.inDisk[idx]) continue;

            const t = 1 - Math.sqrt(dist2) / gr;
            const alpha = clamp(t * 2.5, 0, 1);
            this.rA[idx] += (dr - this.rA[idx]) * alpha;
            this.gA[idx] += (dg - this.gA[idx]) * alpha;
            this.bA[idx] += (db - this.bA[idx]) * alpha;
            this.hA[idx] += Math.sqrt(Math.max(0, 1 - dist2 / gr2)) * 0.22;
          }
        }
      }
      this.texDirty = true;
    }

    _disturbTouchedDrops(canvasX0, canvasY0, canvasX1, canvasY1, brushCanvasR) {
      const dx = canvasX1 - canvasX0;
      const dy = canvasY1 - canvasY0;
      const len2 = dx * dx + dy * dy;
      for (let i = 0; i < this.drops.length; i++) {
        const d = this.drops[i];
        if (d.disturbed >= 1) continue;
        let t = 0;
        if (len2 > 0.001) {
          t = clamp(((d.x - canvasX0) * dx + (d.y - canvasY0) * dy) / len2, 0, 1);
        }
        const cx = canvasX0 + t * dx;
        const cy = canvasY0 + t * dy;
        const dist = Math.hypot(d.x - cx, d.y - cy);
        if (dist < d.r + brushCanvasR * 0.72) {
          d.disturbed = Math.min(1, d.disturbed + 0.55);
        }
      }
    }

    _applySpatulaStroke(x0, y0, x1, y1, brushR, convergeRate) {
      const G = this.G;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.2) return;

      const ux = dx / segLen;
      const uy = dy / segLen;
      const pxPerp = -uy;
      const pyPerp = ux;
      const [rr, rg, rb] = this.resultRgb;
      const R = brushR;
      const R2 = R * R;

      const minX = Math.max(1, Math.floor(Math.min(x0, x1) - R - 2));
      const maxX = Math.min(G - 2, Math.ceil(Math.max(x0, x1) + R + 2));
      const minY = Math.max(1, Math.floor(Math.min(y0, y1) - R - 2));
      const maxY = Math.min(G - 2, Math.ceil(Math.max(y0, y1) + R + 2));

      const rSrc = this.rA, gSrc = this.gA, bSrc = this.bA, hSrc = this.hA;
      const rDst = this.rB, gDst = this.gB, bDst = this.bB, hDst = this.hB;

      for (let py = minY; py <= maxY; py++) {
        const rowOff = py * G;
        for (let px = minX; px <= maxX; px++) {
          const idx = rowOff + px;
          if (!this.inDisk[idx]) continue;

          const vx = px - x0;
          const vy = py - y0;
          const proj = clamp((vx * dx + vy * dy) / (segLen * segLen), 0, 1);
          const cx = x0 + proj * dx;
          const cy = y0 + proj * dy;
          const ox = px - cx;
          const oy = py - cy;
          const d2 = ox * ox + oy * oy;

          if (d2 >= R2) {
            rDst[idx] = rSrc[idx];
            gDst[idx] = gSrc[idx];
            bDst[idx] = bSrc[idx];
            hDst[idx] = hSrc[idx];
            continue;
          }

          const dNorm = Math.sqrt(d2) / R;
          const falloff = 1 - dNorm * dNorm;
          const w = falloff * falloff;

          const signedCross = (ox * pxPerp + oy * pyPerp) / R;
          const drag = Math.min(segLen * 0.95, R * 0.68) * w;
          const curl = signedCross * drag * 0.14;
          const sx = clamp(px - ux * drag - pxPerp * curl, 1, G - 2.001);
          const sy = clamp(py - uy * drag - pyPerp * curl, 1, G - 2.001);

          const ix = sx | 0;
          const iy = sy | 0;
          const fx = sx - ix;
          const fy = sy - iy;
          const i00 = iy * G + ix;
          const i10 = i00 + 1;
          const i01 = i00 + G;
          const i11 = i01 + 1;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;

          let nr = rSrc[i00] * w00 + rSrc[i10] * w10 + rSrc[i01] * w01 + rSrc[i11] * w11;
          let ng = gSrc[i00] * w00 + gSrc[i10] * w10 + gSrc[i01] * w01 + gSrc[i11] * w11;
          let nb = bSrc[i00] * w00 + bSrc[i10] * w10 + bSrc[i01] * w01 + bSrc[i11] * w11;
          let nh = hSrc[i00] * w00 + hSrc[i10] * w10 + hSrc[i01] * w01 + hSrc[i11] * w11;

          const diffAmt = 0.09 * w;
          const avgR = (rSrc[idx - 1] + rSrc[idx + 1] + rSrc[idx - G] + rSrc[idx + G]) * 0.25;
          const avgG = (gSrc[idx - 1] + gSrc[idx + 1] + gSrc[idx - G] + gSrc[idx + G]) * 0.25;
          const avgB = (bSrc[idx - 1] + bSrc[idx + 1] + bSrc[idx - G] + bSrc[idx + G]) * 0.25;
          nr += (avgR - nr) * diffAmt;
          ng += (avgG - ng) * diffAmt;
          nb += (avgB - nb) * diffAmt;

          const pull = clamp(convergeRate * w, 0, 0.34);
          nr += (rr - nr) * pull;
          ng += (rg - ng) * pull;
          nb += (rb - nb) * pull;

          const flankRidge = Math.sin(dNorm * Math.PI) * (0.42 - dNorm * 0.15) - Math.exp(-dNorm * dNorm * 9) * 0.34;
          const fineStriation = Math.cos(signedCross * 10.5) * 0.042 * falloff;
          const targetH = this.baseDome[idx] + (flankRidge * 0.24 + fineStriation);
          nh += (targetH - nh) * (0.30 * falloff);

          rDst[idx] = nr;
          gDst[idx] = ng;
          bDst[idx] = nb;
          hDst[idx] = nh;
        }
      }

      for (let py = minY; py <= maxY; py++) {
        const rowOff = py * G;
        for (let px = minX; px <= maxX; px++) {
          const idx = rowOff + px;
          if (!this.inDisk[idx]) continue;
          rSrc[idx] = rDst[idx];
          gSrc[idx] = gDst[idx];
          bSrc[idx] = bDst[idx];
          hSrc[idx] = hDst[idx];
        }
      }
      this.texDirty = true;
    }

    _applyGlobalBlendStep(blendRate) {
      const N = this.G * this.G;
      const [rr, rg, rb] = this.resultRgb;
      for (let i = 0; i < N; i++) {
        if (!this.inDisk[i]) continue;
        this.rA[i] += (rr - this.rA[i]) * blendRate;
        this.gA[i] += (rg - this.gA[i]) * blendRate;
        this.bA[i] += (rb - this.bA[i]) * blendRate;
      }
      this.texDirty = true;
    }

    /** Realistic Auto-Mix Animation -> Sculpted Full-Dish 3D Cream Dollop */
    triggerSwirl() {
      if (this.drops.length === 0) return;
      if (this.creamBlend > 0.5) {
        this.showDots();
      }
      this._stampAllDropsToField();
      this.isAutoMixing = true;
      this.autoTime = 0;
      this.autoPrevPos = null;
      this.notifiedMixed = false;
      const snd = this._sound();
      if (snd) snd.startStir();
      this._ensureRunning();
    }

    showDots() {
      this.isAutoMixing = false;
      this.autoTime = 0;
      this.autoPrevPos = null;
      this.spatulaVisPos = null;
      this.mixProgress = 0;
      this.creamBlend = 0;
      this.notifiedMixed = false;
      for (const d of this.drops) d.disturbed = 0;
      this._resetFieldToBase();
      const snd = this._sound();
      if (snd) snd.stopStir();
      this._ensureRunning();
    }

    isMixed() {
      return this.creamBlend >= 0.92;
    }

    _gridToCanvas(gx, gy) {
      const cx = this.size / 2;
      const cy = this.size / 2;
      const innerR = this.size * 0.388;
      return {
        x: ((gx - this.G * 0.5) / (this.G * 0.5)) * innerR + cx,
        y: ((gy - this.G * 0.5) / (this.G * 0.5)) * innerR + cy
      };
    }

    _bindEvents() {
      // Subtle hover light-tilt + click-to-remove untouched drop (manual cursor smearing removed)
      const onMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
        const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
        this.targetLightX = nx * 0.18;
        this.targetLightY = ny * 0.18;
        this._ensureRunning();
      };

      const onLeave = () => {
        this.targetLightX = 0;
        this.targetLightY = 0;
        this._ensureRunning();
      };

      const onClick = (e) => {
        if (!this.opts.onDropClick || this.isAutoMixing || this.creamBlend > 0.1) return;
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        for (let i = this.drops.length - 1; i >= 0; i--) {
          const d = this.drops[i];
          if (d.disturbed < 0.2 && Math.hypot(x - d.x, y - d.y) <= d.r + 4) {
            this.opts.onDropClick(i, d);
            break;
          }
        }
      };

      this.canvas.addEventListener('mousemove', onMove);
      this.canvas.addEventListener('mouseleave', onLeave);
      this.canvas.addEventListener('click', onClick);

      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.canvas);
      }
    }

    _update(dt) {
      let active = false;

      // 1. Droplet pop-in spring
      const posEase = 1 - Math.exp(-15 * dt);
      for (const d of this.drops) {
        if (Math.abs(d.targetX - d.x) > 0.25 || Math.abs(d.targetY - d.y) > 0.25 || Math.abs(d.targetScale - d.scale) > 0.005) {
          d.x += (d.targetX - d.x) * posEase;
          d.y += (d.targetY - d.y) * posEase;
          d.scale += (d.targetScale - d.scale) * posEase;
          active = true;
        } else {
          d.x = d.targetX;
          d.y = d.targetY;
          d.scale = d.targetScale;
        }
      }

      // 2. Smooth studio light-tilt interpolation
      const lightDiff = Math.hypot(this.targetLightX - this.lightOffsetX, this.targetLightY - this.lightOffsetY);
      if (lightDiff > 0.002) {
        const lEase = 1 - Math.exp(-9 * dt);
        this.lightOffsetX += (this.targetLightX - this.lightOffsetX) * lEase;
        this.lightOffsetY += (this.targetLightY - this.lightOffsetY) * lEase;
        this.texDirty = true;
        active = true;
      }

      // 3. Realistic Auto-Mix Animation:
      // Phase 1 (0..0.66): Spatula sweeps through squeezed gel dollops -> marbled ribbons -> smooth blend
      // Phase 2 (0.66..1.0): Sculpt into a full-dish lush 3D whipped cream dollop!
      if (this.isAutoMixing) {
        active = true;
        this.autoTime += dt;
        const u = clamp(this.autoTime / this.autoDuration, 0, 1);
        const snd = this._sound();

        if (u <= 0.66) {
          const p1 = u / 0.66;
          const eased = p1 < 0.5 ? 2 * p1 * p1 : 1 - Math.pow(-2 * p1 + 2, 2) / 2;
          const half = this.G * 0.5;
          const angle = -Math.PI / 2 + eased * Math.PI * 5.8;
          const radiusProfile = p1 < 0.48
            ? 0.58 + 0.13 * Math.sin(p1 * Math.PI * 4.6)
            : 0.58 * (1 - ((p1 - 0.48) / 0.52) * 0.72);

          const gx = half + Math.cos(angle) * (half * radiusProfile);
          const gy = half + Math.sin(angle) * (half * radiusProfile);
          const canvasPt = this._gridToCanvas(gx, gy);

          if (this.autoPrevPos) {
            const prevCanvas = this._gridToCanvas(this.autoPrevPos.x, this.autoPrevPos.y);
            const brushR = 26 + p1 * 10;
            const brushCanvasR = (brushR / (this.G * 0.5)) * (this.size * 0.388);
            this._disturbTouchedDrops(prevCanvas.x, prevCanvas.y, canvasPt.x, canvasPt.y, brushCanvasR);

            const dist = Math.hypot(gx - this.autoPrevPos.x, gy - this.autoPrevPos.y);
            const steps = Math.max(1, Math.min(4, Math.ceil(dist / 6)));
            let px0 = this.autoPrevPos.x, py0 = this.autoPrevPos.y;
            const conv = 0.08 + p1 * 0.16;
            for (let s = 1; s <= steps; s++) {
              const t = s / steps;
              const px1 = this.autoPrevPos.x + (gx - this.autoPrevPos.x) * t;
              const py1 = this.autoPrevPos.y + (gy - this.autoPrevPos.y) * t;
              this._applySpatulaStroke(px0, py0, px1, py1, brushR, conv);
              px0 = px1; py0 = py1;
            }
          }
          this.autoPrevPos = { x: gx, y: gy };
          this.spatulaVisPos = canvasPt;
          this.mixProgress = p1 * 0.84;
          if (p1 > 0.52) this._applyGlobalBlendStep(0.11);
          if (snd) snd.updateStir(0.5 + Math.sin(p1 * Math.PI) * 0.45);
        } else {
          const p2 = (u - 0.66) / 0.34;
          const eased2 = smoothstep(0, 1, p2);
          for (const d of this.drops) d.disturbed = 1;
          this.spatulaVisPos = null;
          this.creamBlend = eased2;
          this.mixProgress = 0.84 + eased2 * 0.16;
          this._applyGlobalBlendStep(0.30);
          this.texDirty = true;
          if (snd) snd.updateStir((1 - eased2) * 0.42);
        }

        if (u >= 1) {
          this.isAutoMixing = false;
          this.autoPrevPos = null;
          this.spatulaVisPos = null;
          this.creamBlend = 1;
          this.mixProgress = 1;
          this._fillFieldUniformMixed();
          if (snd) {
            snd.stopStir();
            snd.playMixDone();
          }
          if (!this.notifiedMixed) {
            this.notifiedMixed = true;
            if (this.opts.onMixComplete) this.opts.onMixComplete(this.resultHex);
          }
        }
      }

      return active;
    }

    _rebuildShadedImage() {
      this.texDirty = false;
      const G = this.G;
      const data = this.texImg.data;
      const rA = this.rA, gA = this.gA, bA = this.bA, hA = this.hA;
      const inDisk = this.inDisk, edgeAlpha = this.edgeAlpha, edgeAO = this.edgeAO;
      const creamMask = this.creamMask, creamHeight = this.creamHeight, creamShadow = this.creamShadow;
      const cb = this.creamBlend;

      // Primary top-left studio light
      let lx = -0.50 + this.lightOffsetX;
      let ly = -0.58 + this.lightOffsetY;
      let lz = 0.64;
      const lLen = Math.hypot(lx, ly, lz);
      lx /= lLen; ly /= lLen; lz /= lLen;

      let hx = lx, hy = ly, hz = lz + 1;
      const hLen = Math.hypot(hx, hy, hz);
      hx /= hLen; hy /= hLen; hz /= hLen;

      // Secondary lower-right studio fill/bounce (gives rich glossy highlight on cream folds!)
      let l2x = 0.46, l2y = 0.54, l2z = 0.70;
      const l2Len = Math.hypot(l2x, l2y, l2z);
      l2x /= l2Len; l2y /= l2Len; l2z /= l2Len;
      let h2x = l2x, h2y = l2y, h2z = l2z + 1;
      const h2Len = Math.hypot(h2x, h2y, h2z);
      h2x /= h2Len; h2y /= h2Len; h2z /= h2Len;

      const isGlossy = this.finish === 'glossy';
      // Crisp, appetizing creamy buttercream highlights (+15% lift so 3D folds clearly catch light)
      const shininess = isGlossy ? 26 : 10;
      const specStrength = isGlossy ? 0.40 : 0.12;
      const spec2Strength = isGlossy ? 0.15 : 0.045;
      const normalScale = 10.5 + cb * 1.8;
      const plateR = 250, plateG = 250, plateB = 251;

      let pIdx = 0;
      for (let y = 0; y < G; y++) {
        const yUp = y > 0 ? y - 1 : 0;
        const yDn = y < G - 1 ? y + 1 : G - 1;
        const row = y * G;
        const rowUp = yUp * G;
        const rowDn = yDn * G;

        for (let x = 0; x < G; x++) {
          const idx = row + x;
          if (!inDisk[idx]) {
            data[pIdx++] = 0; data[pIdx++] = 0; data[pIdx++] = 0; data[pIdx++] = 0;
            continue;
          }

          const xL = x > 0 ? x - 1 : 0;
          const xR = x < G - 1 ? x + 1 : G - 1;

          const hL = hA[row + xL] * (1 - cb) + creamHeight[row + xL] * cb;
          const hR = hA[row + xR] * (1 - cb) + creamHeight[row + xR] * cb;
          const hU = hA[rowUp + x] * (1 - cb) + creamHeight[rowUp + x] * cb;
          const hD = hA[rowDn + x] * (1 - cb) + creamHeight[rowDn + x] * cb;

          const dhdx = (hR - hL) * 0.5;
          const dhdy = (hD - hU) * 0.5;

          let nx = -dhdx * normalScale;
          let ny = -dhdy * normalScale;
          let nz = 1.0;
          const nLen = Math.hypot(nx, ny, nz);
          nx /= nLen; ny /= nLen; nz /= nLen;

          const wrapDiff = clamp((nx * lx + ny * ly + nz * lz + 0.56) / 1.56, 0, 1);
          const bounce = Math.max(0, nx * l2x + ny * l2y + nz * l2z) * 0.09;
          const spec1 = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), shininess) * specStrength;
          const spec2 = Math.pow(Math.max(0, nx * h2x + ny * h2y + nz * h2z), 16) * spec2Strength;
          const fresnel = Math.pow(1 - clamp(nz, 0, 1), 2.8) * (isGlossy ? 0.085 : 0.02);

          const shade = (0.80 + 0.24 * wrapDiff + bounce) * edgeAO[idx];
          const shadowAmt = Math.max(0, 1 - shade);

          const cr = rA[idx], cg = gA[idx], cbl = bA[idx];
          const avgC = (cr + cg + cbl) / 3;
          const satGain = 1 + shadowAmt * 0.22;

          let outR = (avgC + (cr - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 255;
          let outG = (avgC + (cg - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 254;
          let outB = (avgC + (cbl - avgC) * satGain) * shade + (spec1 + spec2 + fresnel) * 252;

          // Subtle organic edge against porcelain rim when full-dish cream dollop finishes
          if (cb > 0.005) {
            const creamVis = 1 - cb * (1 - creamMask[idx]);
            const shDark = 1 - creamShadow[idx] * cb * 0.14;
            const pR = plateR * shDark * edgeAO[idx];
            const pG = plateG * shDark * edgeAO[idx];
            const pB = plateB * shDark * edgeAO[idx];
            outR = pR + (outR - pR) * creamVis;
            outG = pG + (outG - pG) * creamVis;
            outB = pB + (outB - pB) * creamVis;
          }

          data[pIdx++] = clamp(outR, 0, 255);
          data[pIdx++] = clamp(outG, 0, 255);
          data[pIdx++] = clamp(outB, 0, 255);
          data[pIdx++] = edgeAlpha[idx];
        }
      }

      this.texCtx.putImageData(this.texImg, 0, 0);
    }

    _renderNow() {
      const ctx = this.ctx;
      const S = this.size;
      const cx = S / 2;
      const cy = S / 2;
      const outerR = S * 0.455;
      const innerR = S * 0.388;

      if (this.texDirty) {
        this._rebuildShadedImage();
      }

      ctx.clearRect(0, 0, S, S);

      // 1. Neutral Ceramic Dish Shadow
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx + 4, cy + 7, outerR * 0.985, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
      ctx.filter = 'blur(10px)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx + 1, cy + 2.5, outerR * 0.995, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
      ctx.filter = 'blur(2.5px)';
      ctx.fill();
      ctx.restore();

      // 2. Pure White Sculpted Porcelain Rim
      const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      rimGrad.addColorStop(0, '#FFFFFF');
      rimGrad.addColorStop(0.42, '#FAFAFB');
      rimGrad.addColorStop(0.78, '#ECEEF0');
      rimGrad.addColorStop(1, '#DCDFE3');
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = rimGrad;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - 1.5, Math.PI * 0.85, Math.PI * 1.65);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const bevelGrad = ctx.createLinearGradient(cx - innerR, cy - innerR, cx + innerR, cy + innerR);
      bevelGrad.addColorStop(0, '#CFD3D7');
      bevelGrad.addColorStop(0.5, '#F0F1F3');
      bevelGrad.addColorStop(1, '#FFFFFF');
      ctx.beginPath();
      ctx.arc(cx, cy, innerR + 3, 0, Math.PI * 2);
      ctx.fillStyle = bevelGrad;
      ctx.fill();

      // 3. Recessed Bowl Interior + Full-Dish 3D Cream Texture
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.clip();

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.texCanvas, cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      // Draw realistic 3D squeezed gel-dollop sprites (matching user's reference image!)
      for (let i = 0; i < this.drops.length; i++) {
        const d = this.drops[i];
        const beadAlpha = clamp(1 - d.disturbed, 0, 1);
        if (beadAlpha > 0.02) {
          const sprite = getGelDollopSprite(d.hex);
          const drawSize = d.r * 2.55 * d.scale;
          ctx.save();
          ctx.globalAlpha = beadAlpha;
          ctx.drawImage(sprite, d.x - drawSize * 0.5, d.y - drawSize * 0.5, drawSize, drawSize);
          ctx.restore();
        }
      }

      // Concave inner bowl lip shadow
      const wallShadow = ctx.createRadialGradient(
        cx + innerR * 0.14, cy + innerR * 0.16, innerR * 0.74,
        cx, cy, innerR * 1.03
      );
      wallShadow.addColorStop(0, 'rgba(0,0,0,0)');
      wallShadow.addColorStop(0.84, 'rgba(0, 0, 0, 0.04)');
      wallShadow.addColorStop(1, 'rgba(0, 0, 0, 0.15)');
      ctx.fillStyle = wallShadow;
      ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      // Subtle translucent spatula tip indicator during auto-mix sweep
      if (this.spatulaVisPos) {
        const sp = this.spatulaVisPos;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      if (this.drops.length === 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, innerR * 0.45, 0, Math.PI * 2);
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(95, 99, 104, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.MixingDishCanvas = MixingDishCanvas;
  global.ColorLab.shadeToneHex = shadeToneHex;
  global.ColorLab.getGelDollopSprite = getGelDollopSprite;
})(window);
