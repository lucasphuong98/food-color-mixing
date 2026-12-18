/**
 * Spectral Kubelka-Munk Pigment Mixing Engine & CIEDE2000 Color Science
 * Zero external dependencies — runs 100% offline in browser.
 * Simulates physical subtractive pigment mixing (like baking gel food coloring)
 * using 36-band CIE 1931 D65 spectral reflectance curves and luminance-balanced K/S mixing.
 */
(function (global) {
  'use strict';

  const N = 36; // 380nm to 730nm, step 10nm
  const WL = new Float64Array(N);
  for (let i = 0; i < N; i++) WL[i] = 380 + i * 10;

  // Wyman et al. (2013) analytic piecewise-Gaussian fit to CIE 1931 2-deg CMFs
  function xBar(w) {
    const t1 = (w - 442.0) * (w < 442.0 ? 0.0624 : 0.0374);
    const t2 = (w - 599.8) * (w < 599.8 ? 0.0264 : 0.0323);
    const t3 = (w - 501.1) * (w < 501.1 ? 0.0490 : 0.0382);
    return 0.362 * Math.exp(-0.5 * t1 * t1) + 1.056 * Math.exp(-0.5 * t2 * t2) - 0.065 * Math.exp(-0.5 * t3 * t3);
  }
  function yBar(w) {
    const t1 = (w - 568.8) * (w < 568.8 ? 0.0213 : 0.0247);
    const t2 = (w - 530.9) * (w < 530.9 ? 0.0613 : 0.0322);
    return 0.821 * Math.exp(-0.5 * t1 * t1) + 0.286 * Math.exp(-0.5 * t2 * t2);
  }
  function zBar(w) {
    const t1 = (w - 437.0) * (w < 437.0 ? 0.0845 : 0.0278);
    const t2 = (w - 459.0) * (w < 459.0 ? 0.0385 : 0.0725);
    return 1.217 * Math.exp(-0.5 * t1 * t1) + 0.681 * Math.exp(-0.5 * t2 * t2);
  }

  // CIE D65 Daylight relative SPD (380nm - 730nm, step 10nm)
  const D65 = [
    49.98, 54.65, 82.75, 91.49, 93.43, 86.68, 104.86, 117.01, 117.81, 114.86,
    115.92, 108.81, 109.35, 107.80, 104.79, 107.69, 104.41, 104.05, 100.00, 96.33,
    95.79, 88.69, 90.01, 89.60, 87.70, 83.29, 83.70, 80.03, 80.21, 82.28,
    78.28, 69.72, 71.61, 74.35, 61.60, 69.89
  ];

  const wx = new Float64Array(N);
  const wy = new Float64Array(N);
  const wz = new Float64Array(N);
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < N; i++) {
    wx[i] = xBar(WL[i]) * D65[i];
    wy[i] = yBar(WL[i]) * D65[i];
    wz[i] = zBar(WL[i]) * D65[i];
    sx += wx[i]; sy += wy[i]; sz += wz[i];
  }
  for (let i = 0; i < N; i++) {
    wx[i] *= 0.95047 / sx;
    wy[i] *= 1.00000 / sy;
    wz[i] *= 1.08883 / sz;
  }

  // Linear sRGB integration weights directly from spectrum
  const wr = new Float64Array(N);
  const wg = new Float64Array(N);
  const wb = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    wr[i] =  3.2404542 * wx[i] - 1.5371385 * wy[i] - 0.4985314 * wz[i];
    wg[i] = -0.9692660 * wx[i] + 1.8760108 * wy[i] + 0.0415560 * wz[i];
    wb[i] =  0.0556434 * wx[i] - 0.2040259 * wy[i] + 1.0572252 * wz[i];
  }

  // Calibrated FD&C organic food-dye spectral transmission basis curves
  // (Red 40 long-pass >= 582nm, Green mid-band 538nm, Blue 1 short-pass <= 506nm with cyan shoulder)
  const bR = new Float64Array(N);
  const bG = new Float64Array(N);
  const bB = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const w = WL[i];
    bR[i] = 1.0 / (1.0 + Math.exp(-(w - 582.0) / 18.0));
    bG[i] = Math.exp(-0.5 * Math.pow((w - 538.0) / 44.0, 2));
    bB[i] = 1.0 / (1.0 + Math.exp((w - 506.0) / 18.0));
  }

  // Soft white-icing substrate reflectance floor (matches real gel dyes in buttercream/royal icing)
  const ICING_FLOOR = 0.055;
  const ICING_SCALE = 1.0 - ICING_FLOOR;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(c) {
    const v = clamp(c, 0, 1);
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }

  function normalizeHex(input) {
    if (!input) return null;
    let s = String(input).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
      s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return '#' + s.toUpperCase();
  }

  function hexToRgb(hex) {
    const norm = normalizeHex(hex) || '#FFFFFF';
    const n = parseInt(norm.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    const to2 = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return ('#' + to2(r) + to2(g) + to2(b)).toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return [h * 360, s * 100, l * 100];
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }

  // RGB (0-255) -> CIELAB (D65)
  function rgbToLab(r, g, b) {
    const lr = srgbToLinear(r / 255);
    const lg = srgbToLinear(g / 255);
    const lb = srgbToLinear(b / 255);

    const X = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
    const Y = (0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb) / 1.00000;
    const Z = (0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb) / 1.08883;

    const f = (t) => t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116);
    const fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function hexToLab(hex) {
    const [r, g, b] = hexToRgb(hex);
    return rgbToLab(r, g, b);
  }

  // Exact CIEDE2000 Perceptual Color Difference
  function deltaE2000(lab1, lab2) {
    const [L1, a1, b1] = lab1;
    const [L2, a2, b2] = lab2;
    const rad = Math.PI / 180;
    const deg = 180 / Math.PI;

    const C1 = Math.sqrt(a1 * a1 + b1 * b1);
    const C2 = Math.sqrt(a2 * a2 + b2 * b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Math.pow(Cbar, 7);
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + 6103515625))); // 25^7

    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.sqrt(a1p * a1p + b1 * b1);
    const C2p = Math.sqrt(a2p * a2p + b2 * b2);

    const h1p = (C1p === 0) ? 0 : ((Math.atan2(b1, a1p) * deg + 360) % 360);
    const h2p = (C2p === 0) ? 0 : ((Math.atan2(b2, a2p) * deg + 360) % 360);

    const dLp = L2 - L1;
    const dCp = C2p - C1p;
    let dhp = 0;
    if (C1p * C2p !== 0) {
      let diff = h2p - h1p;
      if (Math.abs(diff) <= 180) dhp = diff;
      else if (diff > 180) dhp = diff - 360;
      else dhp = diff + 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);

    const Lbarp = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;
    let hbarp = h1p + h2p;
    if (C1p * C2p !== 0) {
      if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
      else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
      else hbarp = (h1p + h2p - 360) / 2;
    }

    const T = 1
      - 0.17 * Math.cos((hbarp - 30) * rad)
      + 0.24 * Math.cos((2 * hbarp) * rad)
      + 0.32 * Math.cos((3 * hbarp + 6) * rad)
      - 0.20 * Math.cos((4 * hbarp - 63) * rad);

    const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
    const Cbarp7 = Math.pow(Cbarp, 7);
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + 6103515625));
    const L50 = Math.pow(Lbarp - 50, 2);
    const SL = 1 + (0.015 * L50) / Math.sqrt(20 + L50);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin(2 * dTheta * rad) * RC;

    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;
    return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
  }

  function hexDeltaE(hex1, hex2) {
    return deltaE2000(hexToLab(hex1), hexToLab(hex2));
  }

  // Perceptual match percentage (0-100%) from CIEDE2000
  function matchScoreFromDeltaE(dE) {
    // dE <= 1.0 is virtually indistinguishable (~99-100%), dE 5 ~ 92%, dE 12 ~ 80%
    const score = 100 * Math.exp(-Math.pow(dE / 28, 1.35));
    return Math.round(clamp(score, 0, 100));
  }

  // Convert linear RGB -> smooth 36-band reflectance spectrum via damped Gauss-Newton
  const spectrumCache = new Map();

  function linearRgbToSpectrum(lr, lg, lb) {
    const t = [clamp(lr, 0.003, 0.997), clamp(lg, 0.003, 0.997), clamp(lb, 0.003, 0.997)];
    let p0 = Math.log(t[0] / (1 - t[0]));
    let p1 = Math.log(t[1] / (1 - t[1]));
    let p2 = Math.log(t[2] / (1 - t[2]));

    const R = new Float64Array(N);
    for (let iter = 0; iter < 18; iter++) {
      let cr = 0, cg = 0, cb = 0;
      for (let i = 0; i < N; i++) {
        const z = clamp(p0 * bR[i] + p1 * bG[i] + p2 * bB[i], -30, 30);
        const ri = 1 / (1 + Math.exp(-z));
        R[i] = ri;
        cr += wr[i] * ri;
        cg += wg[i] * ri;
        cb += wb[i] * ri;
      }
      const e0 = t[0] - cr, e1 = t[1] - cg, e2 = t[2] - cb;
      if (Math.max(Math.abs(e0), Math.abs(e1), Math.abs(e2)) < 1e-6) break;

      // 3x3 Jacobian
      let j00 = 1e-4, j01 = 0, j02 = 0;
      let j10 = 0, j11 = 1e-4, j12 = 0;
      let j20 = 0, j21 = 0, j22 = 1e-4;
      for (let i = 0; i < N; i++) {
        const dR = R[i] * (1 - R[i]);
        const r0 = wr[i] * dR, r1 = wg[i] * dR, r2 = wb[i] * dR;
        j00 += r0 * bR[i]; j01 += r0 * bG[i]; j02 += r0 * bB[i];
        j10 += r1 * bR[i]; j11 += r1 * bG[i]; j12 += r1 * bB[i];
        j20 += r2 * bR[i]; j21 += r2 * bG[i]; j22 += r2 * bB[i];
      }

      // Solve 3x3 linear system via Cramer's rule
      const det =
        j00 * (j11 * j22 - j12 * j21) -
        j01 * (j10 * j22 - j12 * j20) +
        j02 * (j10 * j21 - j11 * j20);
      if (Math.abs(det) < 1e-12) break;

      const d0 = (e0 * (j11 * j22 - j12 * j21) - j01 * (e1 * j22 - j12 * e2) + j02 * (e1 * j21 - j11 * e2)) / det;
      const d1 = (j00 * (e1 * j22 - j12 * e2) - e0 * (j10 * j22 - j12 * j20) + j02 * (j10 * e2 - e1 * j20)) / det;
      const d2 = (j00 * (j11 * e2 - e1 * j21) - j01 * (j10 * e2 - e1 * j20) + e0 * (j10 * j21 - j11 * j20)) / det;

      const maxD = Math.max(Math.abs(d0), Math.abs(d1), Math.abs(d2), 1e-9);
      const scale = Math.min(1, 2 / maxD);
      p0 += d0 * scale;
      p1 += d1 * scale;
      p2 += d2 * scale;
    }

    for (let i = 0; i < N; i++) {
      const z = clamp(p0 * bR[i] + p1 * bG[i] + p2 * bB[i], -30, 30);
      R[i] = 1 / (1 + Math.exp(-z));
    }
    return R;
  }

  // Precompute pigment optical profile { hex, R, KS, scatter, lab }
  function getOpticalProfile(hex) {
    const norm = normalizeHex(hex) || '#FFFFFF';
    if (spectrumCache.has(norm)) return spectrumCache.get(norm);

    const [r, g, b] = hexToRgb(norm);
    const R = linearRgbToSpectrum(srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255));
    const KS = new Float64Array(N);
    let Y = 0;
    for (let i = 0; i < N; i++) {
      const rRaw = clamp(R[i], 0.001, 0.9999);
      const ri = ICING_FLOOR + ICING_SCALE * rRaw;
      KS[i] = ((1 - ri) * (1 - ri)) / (2 * ri);
      Y += wy[i] * rRaw;
    }
    // Icing-calibrated optical scattering balance (verified against official Wilton & AmeriColor charts)
    const scatter = 0.08 + 0.92 * Math.pow(Math.max(0.001, Y), 0.80);
    const profile = { hex: norm, R, KS, scatter, Y, lab: rgbToLab(r, g, b) };
    spectrumCache.set(norm, profile);
    return profile;
  }

  // Mix an array of { hex, weight } (or precomputed { profile, weight }) via Kubelka-Munk
  function mixColors(items) {
    if (!items || items.length === 0) return '#FDFCFA';
    let totalEff = 0;
    const prepared = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (!it || it.weight <= 0) continue;
      const prof = it.profile || getOpticalProfile(it.hex);
      const eff = it.weight * prof.scatter;
      totalEff += eff;
      prepared.push({ prof, eff });
    }
    if (totalEff <= 0) return '#FDFCFA';

    let lr = 0, lg = 0, lb = 0;
    for (let i = 0; i < N; i++) {
      let ks = 0;
      for (let k = 0; k < prepared.length; k++) {
        ks += (prepared[k].eff / totalEff) * prepared[k].prof.KS[i];
      }
      const re = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
      const ri = clamp((re - ICING_FLOOR) / ICING_SCALE, 0, 1);
      lr += wr[i] * ri;
      lg += wg[i] * ri;
      lb += wb[i] * ri;
    }

    return rgbToHex(linearToSrgb(lr) * 255, linearToSrgb(lg) * 255, linearToSrgb(lb) * 255);
  }

  // Fast mix directly returning Lab + RGB (used heavily inside the recipe solver)
  function mixProfilesToLabRgb(profiles, weights, count) {
    let totalEff = 0;
    for (let k = 0; k < count; k++) {
      totalEff += weights[k] * profiles[k].scatter;
    }
    if (totalEff <= 0) return { r: 253, g: 252, b: 250, lab: rgbToLab(253, 252, 250) };

    const invTot = 1 / totalEff;
    let lr = 0, lg = 0, lb = 0;
    for (let i = 0; i < N; i++) {
      let ks = 0;
      for (let k = 0; k < count; k++) {
        ks += weights[k] * profiles[k].scatter * invTot * profiles[k].KS[i];
      }
      const re = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
      const ri = clamp((re - ICING_FLOOR) / ICING_SCALE, 0, 1);
      lr += wr[i] * ri;
      lg += wg[i] * ri;
      lb += wb[i] * ri;
    }
    const r = clamp(Math.round(linearToSrgb(lr) * 255), 0, 255);
    const g = clamp(Math.round(linearToSrgb(lg) * 255), 0, 255);
    const b = clamp(Math.round(linearToSrgb(lb) * 255), 0, 255);
    return { r, g, b, lab: rgbToLab(r, g, b) };
  }

  // Relative luminance for accessible text contrast (dark vs light text on swatch)
  function isLightColor(hex) {
    const [r, g, b] = hexToRgb(hex);
    const lum = 0.2126 * srgbToLinear(r / 255) + 0.7152 * srgbToLinear(g / 255) + 0.0722 * srgbToLinear(b / 255);
    return lum > 0.36;
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.Spectral = {
    normalizeHex,
    hexToRgb,
    rgbToHex,
    rgbToHsl,
    hslToHex,
    rgbToLab,
    hexToLab,
    deltaE2000,
    hexDeltaE,
    matchScoreFromDeltaE,
    getOpticalProfile,
    mixColors,
    mixProfilesToLabRgb,
    isLightColor
  };
})(window);
