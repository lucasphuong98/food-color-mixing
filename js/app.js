/**
 * Main Application Controller for Bếp Pha Màu (Material Design 3 + 3D Gel Shading)
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;
  const Pigments = global.ColorLab.Pigments;
  const Solver = global.ColorLab.Solver;
  const Namer = global.ColorLab.Namer;
  const Sound = global.ColorLab.Sound;
  const CakeTrends = global.ColorLab.CakeTrends;
  const ColorDescribe = global.ColorLab.ColorDescribe;
  const MixingDishCanvas = global.ColorLab.MixingDishCanvas;
  const shadeToneHex = global.ColorLab.shadeToneHex;

  const STORAGE_SWATCHES_KEY = 'bepphamau_swatches_v1';
  const STORAGE_OWNED_KEY = 'bepphamau_owned_v1';
  const STORAGE_THEME_KEY = 'bepphamau_theme_v1';
  const MAX_DROPS = 10;

  // =========================================================================
  // Application State
  // =========================================================================
  const state = {
    activeTab: 'hex-finder',
    baseId: 'white',    // 'white' (Kem sữa tươi) | 'buttercream' (Kem bơ)
    finish: 'matte',    // 'matte' (Kem sữa tươi lì–mờ) | 'glossy' (Kem bơ bóng mịn)
    theme: loadSavedTheme(), // 'light' | 'dark'

    // Tab 1: HEX Finder
    targetHex: '#C98A92',
    paletteScope: 'basic12',
    ownedPigmentIds: loadOwnedPigments(),
    hexSolution: null,
    hexNameVariant: 0,
    hexCustomName: null,
    presetRefreshCount: 0,

    // Tab 2: Free-Mix Studio (max 10 drops)
    freeDrops: [],
    freeFilterCat: 'all',
    freeMixedHex: '#FDFCFA',
    freeNameVariant: 0,
    freeCustomName: null,
    freeHasSwirled: false,
    freeOptimized: null,

    // Tab 3: Color Description & Harmony Studio
    describeQuery: 'Tiramisu',
    describeCount: 4,
    describeSeed: 0,
    describeResult: null,
    describeSelectedHex: null,
    harmonySeed: 0,
    harmonyFilter: 'all',

    // Tab 4: Saved Swatch Book
    savedSwatches: loadSavedSwatches(),
    savedQuery: '',

    pendingSavePayload: null
  };

  let hexDish = null;
  let freeDish = null;
  let snackbarTimer = null;

  const TAB_TITLES = {
    'hex-finder': 'Food Color Mixing',
    'free-mix': 'Food Color Mixing · Tự Chọn Pha',
    'color-describe': 'Food Color Mixing · Mô Tả Màu',
    'saved-book': 'Food Color Mixing · Sổ Màu'
  };

  // =========================================================================
  // Storage Helpers
  // =========================================================================
  function loadSavedSwatches() {
    try {
      const raw = localStorage.getItem(STORAGE_SWATCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function persistSavedSwatches() {
    try {
      localStorage.setItem(STORAGE_SWATCHES_KEY, JSON.stringify(state.savedSwatches));
    } catch (_) { /* ignore */ }
  }

  function loadSavedTheme() {
    try {
      const v = localStorage.getItem(STORAGE_THEME_KEY);
      if (v === 'dark' || v === 'light') return v;
    } catch (_) { /* ignore */ }
    return 'light';
  }

  function applyTheme(theme, persist) {
    const isDark = theme === 'dark';
    state.theme = isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);

    const meta = $('metaThemeColor');
    if (meta) meta.setAttribute('content', isDark ? '#121315' : '#FFFFFF');

    const btn = $('btnThemeToggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.title = isDark ? 'Đang ở chế độ Tối (bấm để chuyển Sáng)' : 'Đang ở chế độ Sáng (bấm để chuyển Tối)';
    }
    const iconDark = $('iconThemeDark');
    const iconLight = $('iconThemeLight');
    if (iconDark) iconDark.style.display = isDark ? 'none' : 'block';
    if (iconLight) iconLight.style.display = isDark ? 'block' : 'none';

    if (persist) {
      try { localStorage.setItem(STORAGE_THEME_KEY, state.theme); } catch (_) { /* ignore */ }
    }

    // Sync native macOS WKWebView window titlebar appearance if running inside the desktop app!
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.theme) {
        window.webkit.messageHandlers.theme.postMessage(state.theme);
      }
    } catch (_) { /* ignore in plain browser */ }
  }

  function loadOwnedPigments() {
    try {
      const raw = localStorage.getItem(STORAGE_OWNED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) { /* fallback */ }
    return Pigments.PIGMENTS.filter((p) => p.isBasic12).map((p) => p.id);
  }

  function persistOwnedPigments() {
    try {
      localStorage.setItem(STORAGE_OWNED_KEY, JSON.stringify(state.ownedPigmentIds));
    } catch (_) { /* ignore */ }
  }

  // =========================================================================
  // Utilities
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = $('snackbar');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg || 'Đã sao chép!'),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg || 'Đã sao chép!');
    } catch (_) {
      showToast('Không thể sao chép tự động');
    }
    document.body.removeChild(ta);
  }

  function expandIngredientsToDrops(ingredients) {
    const list = [];
    for (const ing of ingredients) {
      for (let i = 0; i < ing.drops; i++) {
        list.push({ id: ing.id, hex: ing.pigment.hex, name: ing.pigment.name });
      }
    }
    return list;
  }

  function summarizeDropsArray(dropIds) {
    const counts = new Map();
    for (const id of dropIds) counts.set(id, (counts.get(id) || 0) + 1);
    const total = dropIds.length;
    const ingredients = [];
    for (const [id, drops] of counts.entries()) {
      const pigment = Pigments.getPigmentById(id);
      if (pigment) {
        ingredients.push({
          id,
          pigment,
          drops,
          percent: total > 0 ? Math.round((drops / total) * 100) : 0
        });
      }
    }
    ingredients.sort((a, b) => b.drops - a.drops);
    return ingredients;
  }

  function renderPersonalColorRow(el, hex) {
    if (!el) return;
    const pc = Namer.analyzePersonalColor(hex);
    const dots = pc.swatches.map((c) => `<span class="pc-dot" style="background:${c}" title="${c}"></span>`).join('');
    el.style.display = 'flex';
    el.innerHTML = `
      <div class="pc-info">
        <div class="pc-title">Personal Color: ${escapeHtml(pc.en)} (${escapeHtml(pc.vi)})</div>
        <div class="pc-traits">Nhóm mùa ${escapeHtml(pc.season)} · ${escapeHtml(pc.traits)}</div>
      </div>
      <div class="pc-swatches" title="Bảng màu hài hòa ${escapeHtml(pc.en)}">${dots}</div>
    `;
  }

  function updateSoundButtonUI() {
    const enabled = Sound ? Sound.isEnabled() : false;
    const btn = $('btnSoundToggle');
    if (!btn) return;
    btn.classList.toggle('muted', !enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    btn.title = enabled ? 'Đang bật âm thanh (bấm để tắt)' : 'Đang tắt âm thanh (bấm để bật)';
    $('iconSoundOn').style.display = enabled ? 'block' : 'none';
    $('iconSoundOff').style.display = enabled ? 'none' : 'block';
  }

  function formatRecipePlainText(name, hex, ingredients, baseId) {
    const base = Pigments.getBaseById(baseId);
    const pc = Namer.analyzePersonalColor(hex);
    const total = ingredients.reduce((s, i) => s + i.drops, 0);
    const lines = [
      `🎨 ${name} (${hex})`,
      `✨ Personal Color: ${pc.en} (${pc.vi} — ${pc.traits})`,
      `🧁 Nền: ${base ? base.name : 'Kem sữa tươi (lì–mờ)'}`,
      `💧 Công thức (${total} giọt):`
    ];
    for (const ing of ingredients) {
      lines.push(`  • ${ing.pigment.name} (${ing.pigment.enName}): ${ing.drops} giọt (${ing.percent}%)`);
    }
    return lines.join('\n');
  }

  // Update 3-tone (Highlight / Midtone / Shadow) strip & 3D sphere swatch
  function update3DColorPreview(swatchEl, hiEl, midEl, shEl, hex) {
    if (swatchEl) swatchEl.style.setProperty('--dot-color', hex);
    const hiHex = shadeToneHex(hex, 0.28);
    const shHex = shadeToneHex(hex, -0.26);

    const applyCell = (el, bg, label) => {
      if (!el) return;
      el.style.backgroundColor = bg;
      el.style.color = Spectral.isLightColor(bg) ? '#1F1F1F' : '#FFFFFF';
      el.textContent = label;
      el.title = `${label}: ${bg}`;
    };
    applyCell(hiEl, hiHex, 'Ánh sáng');
    applyCell(midEl, hex, 'Thân màu');
    applyCell(shEl, shHex, 'Vùng tối');
  }

  function renderTipIconSvg(iconName) {
    switch (iconName) {
      case 'schedule':
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
      case 'bakery_dining':
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3"/><path d="M12 8v3"/><path d="M17 8v3"/></svg>';
      case 'colorize':
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>';
      case 'auto_fix_high':
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>';
      case 'info':
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
      default:
        return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>';
    }
  }

  function renderTipsList(containerEl, tips) {
    containerEl.innerHTML = tips.map((t) => `
      <div class="tip-card">
        <div class="tip-icon">${renderTipIconSvg(t.icon)}</div>
        <div>
          <p class="tip-title">${escapeHtml(t.title)}</p>
          <p class="tip-text">${escapeHtml(t.text)}</p>
        </div>
      </div>
    `).join('');
  }

  // =========================================================================
  // Tab 1: HEX Finder Logic
  // =========================================================================
  function getActiveScopePigmentIds() {
    if (state.paletteScope === 'basic12') {
      return Pigments.PIGMENTS.filter((p) => p.isBasic12).map((p) => p.id);
    }
    if (state.paletteScope === 'owned') {
      return state.ownedPigmentIds.length > 0
        ? state.ownedPigmentIds
        : Pigments.PIGMENTS.filter((p) => p.isBasic12).map((p) => p.id);
    }
    return Pigments.PIGMENTS.map((p) => p.id);
  }

  function syncSlidersToHex(hex) {
    const [r, g, b] = Spectral.hexToRgb(hex);
    const [h, s, l] = Spectral.rgbToHsl(r, g, b);
    const hr = Math.round(h), sr = Math.round(s), lr = Math.round(l);

    $('sliderHue').value = hr;
    $('sliderSat').value = sr;
    $('sliderLight').value = Math.max(10, Math.min(96, lr));
    $('hueVal').textContent = `${hr}°`;
    $('satVal').textContent = `${sr}%`;
    $('lightVal').textContent = `${lr}%`;

    document.documentElement.style.setProperty('--current-pure-hue', Spectral.hslToHex(hr, 100, 50));
  }

  function updateHexTarget(newHex, opts) {
    const norm = Spectral.normalizeHex(newHex);
    if (!norm) return;
    const options = opts || {};

    state.targetHex = norm;
    state.hexNameVariant = 0;
    state.hexCustomName = null;

    if (!options.fromText) $('hexTextInput').value = norm;
    if (!options.fromNative) $('nativeColorPicker').value = norm;
    if (!options.fromSliders) syncSlidersToHex(norm);

    solveAndRenderHex();
  }

  function solveAndRenderHex(useAlternative) {
    const scopeIds = getActiveScopePigmentIds();
    const res = Solver.solveRecipe(state.targetHex, scopeIds, {
      maxDrops: MAX_DROPS,
      baseId: state.baseId
    });

    let activeRec = res.primary;
    let altRec = res.alternative;
    if (useAlternative && res.alternative) {
      activeRec = res.alternative;
      altRec = res.primary;
    }

    state.hexSolution = {
      primary: activeRec,
      alternative: altRec,
      tips: res.tips,
      showingAlt: Boolean(useAlternative && res.alternative)
    };
    renderHexResult();
  }

  function renderHexResult() {
    const sol = state.hexSolution;
    if (!sol || !sol.primary) return;
    const rec = sol.primary;

    // 1. Comparison Strip
    const targetBox = $('compareTargetBox');
    const mixedBox = $('compareMixedBox');
    targetBox.style.backgroundColor = rec.targetHex;
    targetBox.style.color = Spectral.isLightColor(rec.targetHex) ? '#1F1F1F' : '#FFFFFF';
    $('compareTargetHex').textContent = rec.targetHex;

    mixedBox.style.backgroundColor = rec.mixedHex;
    mixedBox.style.color = Spectral.isLightColor(rec.mixedHex) ? '#1F1F1F' : '#FFFFFF';
    $('compareMixedHex').textContent = rec.mixedHex;

    // 2. Match Badge
    const badge = $('hexMatchBadge');
    badge.textContent = `Khớp ${rec.matchPercent}%`;
    badge.className = 'match-badge ' + (rec.matchPercent >= 88 ? 'match-high' : 'match-mid');
    badge.title = `Độ sai lệch cảm nhận CIEDE2000 ΔE = ${rec.dE}`;

    // 3. 3D Dish Canvas Drops
    const baseObj = Pigments.getBaseById(state.baseId);
    hexDish.setBaseHex(baseObj.hex);
    hexDish.setDrops(expandIngredientsToDrops(rec.ingredients), rec.mixedHex, false);
    $('hexDishHint').textContent = `${rec.totalDrops} giọt màu gel — bấm Khuấy trộn màu để đánh tan thành kem!`;

    // 4. Creative Name, 3D Sphere + 3-Tone Strip + 12-Season Personal Color
    const named = Namer.nameColor(rec.mixedHex, state.hexNameVariant);
    update3DColorPreview(
      $('hexResultSwatch'),
      $('hexToneHighlight'),
      $('hexToneMid'),
      $('hexToneShadow'),
      rec.mixedHex
    );
    renderPersonalColorRow($('hexPersonalColor'), rec.mixedHex);
    $('hexColorNameInput').value = state.hexCustomName || named.name;
    $('hexColorEnName').textContent = named.en;
    $('hexResultCode').textContent = rec.mixedHex;
    $('hexColorVibe').textContent = named.vibe;

    // 5. Formula Summary & 3D Gel Dots Banner
    $('hexFormulaSummary').textContent =
      `Tổng ${rec.totalDrops} giọt (${rec.ingredients.length} màu) · Sai lệch ΔE ${rec.dE}`;

    const dotsHtml = rec.ingredients.map((ing, idx) => {
      const dots = Array.from({ length: ing.drops }, () =>
        `<span class="gel-dot" style="--dot-color:${ing.pigment.hex}" title="${escapeHtml(ing.pigment.name)}"></span>`
      ).join('');
      const plus = idx > 0 ? '<span class="formula-plus">+</span>' : '';
      return `${plus}<div class="formula-dot-group" title="${escapeHtml(ing.pigment.name)}: ${ing.drops} giọt">${dots}</div>`;
    }).join('');
    $('hexDotsBanner').innerHTML = dotsHtml;

    // 6. Ratio Bar
    $('hexRatioBar').innerHTML = rec.ingredients.map((ing) =>
      `<div class="ratio-bar-seg" style="width:${(ing.drops / rec.totalDrops) * 100}%; background:${ing.pigment.hex}" title="${escapeHtml(ing.pigment.name)} (${ing.percent}%)"></div>`
    ).join('');

    // 7. Detailed Ingredient Rows
    $('hexRecipeList').innerHTML = rec.ingredients.map((ing) => `
      <div class="recipe-item">
        <div class="recipe-item-left">
          <span class="gel-dot" style="--dot-color:${ing.pigment.hex}"></span>
          <div>
            <div class="recipe-item-name">${escapeHtml(ing.pigment.name)}</div>
            <div class="recipe-item-sub">${escapeHtml(ing.pigment.enName)} · ${escapeHtml(ing.pigment.brandRef)}</div>
          </div>
        </div>
        <div class="recipe-item-right">
          <span class="drop-count-pill">${ing.drops} giọt</span>
          <span class="ratio-pct">${ing.percent}%</span>
        </div>
      </div>
    `).join('');

    // 8. Optional Alternative Recipe
    const altBox = $('hexAltBox');
    if (sol.alternative) {
      const alt = sol.alternative;
      const altDots = alt.ingredients.map((i) =>
        `<span class="gel-dot gel-dot-sm" style="--dot-color:${i.pigment.hex}"></span>`
      ).join('');
      const altLabel = sol.showingAlt
        ? `Quay lại công thức chuẩn nhất (${alt.ingredients.length} màu · Khớp ${alt.matchPercent}%)`
        : `Phương án gọn hơn chỉ ${alt.ingredients.length} màu (${alt.totalDrops} giọt · Khớp ${alt.matchPercent}%)`;
      altBox.style.display = 'flex';
      altBox.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px;">
          <div style="display:inline-flex; gap:5px;">${altDots}</div>
          <span style="font-size:13px; color:var(--md-sys-color-on-surface-variant);">${escapeHtml(altLabel)}</span>
        </div>
        <button class="md-btn md-btn-text md-btn-sm" id="btnToggleAltRecipe">Đổi phương án</button>
      `;
      $('btnToggleAltRecipe').addEventListener('click', () => {
        solveAndRenderHex(!sol.showingAlt);
      });
    } else {
      altBox.style.display = 'none';
    }

    // 9. Tips
    renderTipsList($('hexTipsList'), sol.tips);
  }

  // =========================================================================
  // Tab 2: Free-Mix Studio (Max 10 Drops)
  // =========================================================================
  function addFreeDrop(pigmentId) {
    if (state.freeDrops.length >= MAX_DROPS) {
      showToast('Đã đạt tối đa 10 giọt màu! Chạm vào chấm đã chọn để bớt.');
      return;
    }
    state.freeDrops.push(pigmentId);
    state.freeNameVariant = 0;
    state.freeCustomName = null;
    state.freeHasSwirled = false;
    if (Sound) Sound.playDropPlop(state.freeDrops.length - 1);
    renderFreeMix(false);
  }

  function removeOneDropOf(pigmentId) {
    const idx = state.freeDrops.lastIndexOf(pigmentId);
    if (idx === -1) return;
    state.freeDrops.splice(idx, 1);
    state.freeNameVariant = 0;
    state.freeCustomName = null;
    state.freeHasSwirled = false;
    if (Sound) Sound.playRemovePop();
    renderFreeMix(false);
  }

  function removeDropAtIndex(idx) {
    if (idx < 0 || idx >= state.freeDrops.length) return;
    state.freeDrops.splice(idx, 1);
    state.freeNameVariant = 0;
    state.freeCustomName = null;
    state.freeHasSwirled = false;
    if (Sound) Sound.playRemovePop();
    renderFreeMix(false);
  }

  function resetFreeMix() {
    state.freeDrops = [];
    state.freeNameVariant = 0;
    state.freeCustomName = null;
    state.freeHasSwirled = false;
    if (Sound) Sound.playRemovePop();
    renderFreeMix(false);
    showToast('Đã làm sạch khay pha màu');
  }

  function renderFreeMix(keepSwirled) {
    const n = state.freeDrops.length;
    const baseObj = Pigments.getBaseById(state.baseId);
    const ingredients = summarizeDropsArray(state.freeDrops);
    const mixedHex = n > 0 ? Solver.mixDrops(state.freeDrops, state.baseId) : baseObj.hex;
    state.freeMixedHex = mixedHex;

    $('freeDropCounter').textContent = `${n} / ${MAX_DROPS} giọt`;
    $('btnFreeUndo').disabled = n === 0;
    $('btnFreeSwirl').disabled = n === 0;
    $('btnFreeReset').disabled = n === 0;
    $('btnFreeSave').disabled = n === 0;
    $('btnFreeCopyFormula').disabled = n === 0;
    $('btnFreeRerollName').disabled = n === 0;

    const dropObjs = state.freeDrops.map((id) => {
      const p = Pigments.getPigmentById(id);
      return { id, hex: p ? p.hex : '#FFFFFF', name: p ? p.name : '' };
    });
    freeDish.setBaseHex(baseObj.hex);
    freeDish.setDrops(dropObjs, mixedHex, Boolean(keepSwirled && state.freeHasSwirled));

    if (n === 0) {
      $('freeDishHint').textContent = 'Chọn màu thực phẩm ở danh sách bên cạnh để nhỏ lên đĩa sứ';
    } else if (state.freeHasSwirled) {
      $('freeDishHint').textContent = 'Đã đánh bông thành kem đầy đĩa! Di chuột nhẹ trên đĩa để quan sát bề mặt kem.';
    } else {
      $('freeDishHint').textContent = `Đã nhỏ ${n} giọt màu gel — bấm Khuấy trộn màu để đánh thành kem!`;
    }

    // 10 Visual 3D Drop Slots
    let slotsHtml = '';
    for (let i = 0; i < MAX_DROPS; i++) {
      if (i < n) {
        const p = Pigments.getPigmentById(state.freeDrops[i]);
        slotsHtml += `<button class="drop-slot filled" data-slot-idx="${i}" style="--dot-color:${p.hex}" title="Bỏ 1 giọt ${escapeHtml(p.name)}" aria-label="Bỏ giọt ${escapeHtml(p.name)}"></button>`;
      } else {
        slotsHtml += `<div class="drop-slot" aria-hidden="true"></div>`;
      }
    }
    $('freeDropSlots').innerHTML = slotsHtml;

    // 3D Sphere + 3-Tone Strip
    update3DColorPreview(
      $('freeResultSwatch'),
      $('freeToneHighlight'),
      $('freeToneMid'),
      $('freeToneShadow'),
      mixedHex
    );
    $('freeResultCode').textContent = mixedHex;

    if (n === 0) {
      $('freeColorNameInput').value = baseObj.name;
      $('freeColorEnName').textContent = 'Chọn màu bên phải để bắt đầu pha';
      $('freeColorVibe').textContent = 'Nhỏ từng chấm màu gel lên đĩa sứ (tối đa 10 giọt) và thử nghiệm tỉ lệ pha màu của riêng bạn.';
      $('freePersonalColor').style.display = 'none';
      $('freeRatioSection').style.display = 'none';
      $('freeOptimizeBox').style.display = 'none';
      state.freeOptimized = null;
      $('freeTipsCard').style.display = 'none';
    } else {
      const named = Namer.nameColor(mixedHex, state.freeNameVariant);
      renderPersonalColorRow($('freePersonalColor'), mixedHex);
      $('freeColorNameInput').value = state.freeCustomName || named.name;
      $('freeColorEnName').textContent = named.en;
      $('freeColorVibe').textContent = named.vibe;

      $('freeRatioSection').style.display = 'block';
      $('freeRatioBar').innerHTML = ingredients.map((ing) =>
        `<div class="ratio-bar-seg" style="width:${(ing.drops / n) * 100}%; background:${ing.pigment.hex}" title="${escapeHtml(ing.pigment.name)} (${ing.percent}%)"></div>`
      ).join('');

      $('freeRecipeList').innerHTML = ingredients.map((ing) => `
        <div class="recipe-item" style="padding:8px 12px;">
          <div class="recipe-item-left">
            <span class="gel-dot gel-dot-sm" style="--dot-color:${ing.pigment.hex}"></span>
            <span class="recipe-item-name" style="font-size:13px;">${escapeHtml(ing.pigment.name)}</span>
          </div>
          <div class="recipe-item-right">
            <span class="drop-count-pill" style="font-size:12px; padding:2px 9px;">${ing.drops} giọt</span>
            <span class="ratio-pct" style="font-size:12px;">${ing.percent}%</span>
          </div>
        </div>
      `).join('');

      // Smart Minimal-Color Equivalent Recipe Suggestion
      renderFreeOptimizeBox(mixedHex);

      const tips = Solver.generateBakerTips(mixedHex, ingredients, state.baseId);
      $('freeTipsCard').style.display = 'block';
      renderTipsList($('freeTipsList'), tips);
    }

    updatePigmentCatalogCounts();
  }

  function renderFreeOptimizeBox(mixedHex) {
    const optBox = $('freeOptimizeBox');
    if (!optBox || !Solver.optimizeRecipe || state.freeDrops.length === 0) {
      if (optBox) optBox.style.display = 'none';
      state.freeOptimized = null;
      return;
    }

    const opt = Solver.optimizeRecipe(mixedHex, state.freeDrops, { baseId: state.baseId });
    state.freeOptimized = opt;
    if (!opt || !opt.best) {
      optBox.style.display = 'none';
      return;
    }

    const rec = opt.best;
    optBox.style.display = 'flex';
    $('freeOptSubtitle').textContent = opt.subtitle;

    const badgeEl = $('freeOptBadge');
    badgeEl.textContent = opt.badge;
    badgeEl.className = 'match-badge ' + (rec.matchPercent >= 90 ? 'match-high' : 'match-mid');

    const fgUser = Spectral.isLightColor(mixedHex) ? '#1F1F1F' : '#FFFFFF';
    const fgOpt = Spectral.isLightColor(rec.mixedHex) ? '#1F1F1F' : '#FFFFFF';
    $('freeOptCompare').innerHTML = `
      <div class="free-opt-swatch" style="background:${mixedHex}; color:${fgUser};">
        <span>Màu bạn tự pha (${opt.currentDistinct} màu)</span>
        <span>${mixedHex}</span>
      </div>
      <div class="free-opt-swatch" style="background:${rec.mixedHex}; color:${fgOpt};">
        <span>Gợi ý tối ưu (${rec.distinct} màu)</span>
        <span>${rec.mixedHex}</span>
      </div>
    `;

    $('freeOptDotsBanner').innerHTML = rec.ingredients.map((ing, idx) => {
      const dots = Array.from({ length: ing.drops }, () =>
        `<span class="gel-dot gel-dot-sm" style="--dot-color:${ing.pigment.hex}" title="${escapeHtml(ing.pigment.name)}"></span>`
      ).join('');
      const plus = idx > 0 ? '<span class="formula-plus">+</span>' : '';
      return `${plus}<div class="formula-dot-group" title="${escapeHtml(ing.pigment.name)}: ${ing.drops} giọt">${dots}</div>`;
    }).join('');

    $('freeOptRecipeList').innerHTML = rec.ingredients.map((ing) => `
      <div class="recipe-item" style="padding:7px 10px;">
        <div class="recipe-item-left">
          <span class="gel-dot gel-dot-sm" style="--dot-color:${ing.pigment.hex}"></span>
          <span class="recipe-item-name" style="font-size:12.5px;">${escapeHtml(ing.pigment.name)}</span>
        </div>
        <div class="recipe-item-right">
          <span class="drop-count-pill" style="font-size:11.5px; padding:2px 8px;">${ing.drops} giọt</span>
          <span class="ratio-pct" style="font-size:11.5px;">${ing.percent}%</span>
        </div>
      </div>
    `).join('');

    const applyBtn = $('btnApplyFreeOpt');
    applyBtn.disabled = Boolean(rec.isSameAsUser);
    applyBtn.textContent = rec.isSameAsUser ? 'Đang dùng công thức tối ưu' : 'Áp dụng công thức gọn này';
  }

  function renderPigmentFilterChips() {
    const checkSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    $('pigmentFilterChips').innerHTML = Pigments.CATEGORIES.map((cat) => `
      <button class="md-chip ${state.freeFilterCat === cat.id ? 'selected' : ''}" data-cat="${cat.id}">
        <span class="chip-check">${checkSvg}</span>${escapeHtml(cat.label)}
      </button>
    `).join('');
  }

  // Full grid build only when filter category changes
  function renderPigmentCatalog() {
    const list = Pigments.PIGMENTS.filter((p) => {
      if (state.freeFilterCat === 'all') return true;
      if (state.freeFilterCat === 'basic12') return p.isBasic12;
      return p.category === state.freeFilterCat;
    });

    $('pigmentCatalogGrid').innerHTML = list.map((p) => `
      <div class="pigment-card" data-pigment-id="${p.id}" role="button" tabindex="0" title="${escapeHtml(p.note)}">
        <div class="pigment-card-top">
          <span class="pigment-drop-dot" style="--dot-color:${p.hex}"></span>
          <span class="pigment-count-badge hidden" data-badge-for="${p.id}">×0</span>
        </div>
        <div>
          <div class="pigment-name">${escapeHtml(p.name)}</div>
          <div class="pigment-en">${escapeHtml(p.enName)}</div>
        </div>
        <div class="pigment-controls">
          <span style="font-family:var(--md-font-mono); font-size:11px; color:var(--md-sys-color-on-surface-variant);">${p.hex}</span>
          <div class="mini-stepper">
            <button type="button" class="mini-step-btn hidden" data-action="dec" data-id="${p.id}" aria-label="Bớt 1 giọt ${escapeHtml(p.name)}">−</button>
            <button type="button" class="mini-step-btn" data-action="inc" data-id="${p.id}" aria-label="Thêm 1 giọt ${escapeHtml(p.name)}">+</button>
          </div>
        </div>
      </div>
    `).join('');

    updatePigmentCatalogCounts();
  }

  // Lightweight in-place DOM patch (zero innerHTML flicker when tapping drops!)
  function updatePigmentCatalogCounts() {
    const counts = new Map();
    for (const id of state.freeDrops) counts.set(id, (counts.get(id) || 0) + 1);
    const atLimit = state.freeDrops.length >= MAX_DROPS;

    const cards = $('pigmentCatalogGrid').querySelectorAll('.pigment-card');
    cards.forEach((card) => {
      const id = card.dataset.pigmentId;
      const c = counts.get(id) || 0;
      card.classList.toggle('has-drops', c > 0);
      const badge = card.querySelector('.pigment-count-badge');
      if (badge) {
        badge.textContent = `×${c}`;
        badge.classList.toggle('hidden', c === 0);
      }
      const decBtn = card.querySelector('[data-action="dec"]');
      if (decBtn) decBtn.classList.toggle('hidden', c === 0);
      const incBtn = card.querySelector('[data-action="inc"]');
      if (incBtn) incBtn.disabled = atLimit;
    });
  }

  // =========================================================================
  // Tab 3: Saved Swatch Book
  // =========================================================================
  function updateSavedCountBadge() {
    const badge = $('savedCountBadge');
    const len = state.savedSwatches.length;
    badge.textContent = String(len);
    badge.classList.toggle('zero', len === 0);
  }

  function openSaveModal(payload) {
    state.pendingSavePayload = payload;
    $('saveModalSwatch').style.setProperty('--dot-color', payload.hex);
    $('saveModalHex').textContent = payload.hex;
    $('saveModalNameInput').value = payload.name || '';
    $('saveModalNoteInput').value = '';

    const summary = payload.ingredients.map((i) => `${i.drops} ${i.pigment.name}`).join(' + ');
    $('saveModalFormulaPreview').textContent = summary;

    $('saveModalBackdrop').classList.add('open');
    setTimeout(() => $('saveModalNameInput').focus(), 60);
  }

  function closeSaveModal() {
    $('saveModalBackdrop').classList.remove('open');
    state.pendingSavePayload = null;
  }

  function confirmSaveSwatch() {
    const p = state.pendingSavePayload;
    if (!p) return;
    const finalName = $('saveModalNameInput').value.trim() || p.name || 'Màu kem tự pha';
    const note = $('saveModalNoteInput').value.trim();

    const item = {
      id: 'sw_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: finalName,
      enName: p.enName || '',
      hex: p.hex,
      targetHex: p.targetHex || null,
      baseId: p.baseId || 'white',
      note,
      createdAt: new Date().toISOString(),
      entries: p.ingredients.map((i) => ({ id: i.id, drops: i.drops }))
    };

    state.savedSwatches.unshift(item);
    persistSavedSwatches();
    updateSavedCountBadge();
    renderSavedBook();
    closeSaveModal();
    if (Sound) Sound.playSaveChime();
    showToast(`Đã lưu "${finalName}" vào Sổ màu!`);
  }

  function renderSavedBook() {
    updateSavedCountBadge();
    const grid = $('savedSwatchGrid');
    const empty = $('savedEmptyState');
    const q = state.savedQuery.trim().toLowerCase();

    const filtered = state.savedSwatches.filter((sw) => {
      if (!q) return true;
      const ingNames = (sw.entries || [])
        .map((e) => {
          const p = Pigments.getPigmentById(e.id);
          return p ? `${p.name} ${p.enName}` : '';
        })
        .join(' ')
        .toLowerCase();
      return (
        (sw.name || '').toLowerCase().includes(q) ||
        (sw.hex || '').toLowerCase().includes(q) ||
        (sw.note || '').toLowerCase().includes(q) ||
        ingNames.includes(q)
      );
    });

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }

    empty.style.display = 'none';
    grid.innerHTML = filtered.map((sw) => {
      const base = Pigments.getBaseById(sw.baseId);
      const totalDrops = (sw.entries || []).reduce((acc, e) => acc + e.drops, 0);
      const dotsHtml = (sw.entries || []).map((e) => {
        const p = Pigments.getPigmentById(e.id);
        if (!p) return '';
        return Array.from({ length: e.drops }, () =>
          `<span class="gel-dot gel-dot-sm" style="--dot-color:${p.hex}" title="${escapeHtml(p.name)}"></span>`
        ).join('');
      }).join('');

      const formulaLine = (sw.entries || []).map((e) => {
        const p = Pigments.getPigmentById(e.id);
        return p ? `${e.drops} ${p.name}` : '';
      }).filter(Boolean).join(' · ');

      const dateStr = sw.createdAt
        ? new Date(sw.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : '';
      const pc = Namer.analyzePersonalColor(sw.hex);

      return `
        <article class="swatch-card" data-swatch-id="${sw.id}">
          <div class="swatch-banner" style="background-color:${sw.hex}">
            <button class="swatch-hex-pill" data-sw-action="copy-hex" data-hex="${sw.hex}" title="Sao chép mã HEX">${sw.hex}</button>
            <span class="swatch-base-tag">${escapeHtml(base.shortName)}</span>
          </div>
          <div class="swatch-body">
            <div>
              <h3 class="swatch-title">${escapeHtml(sw.name)}</h3>
              <div class="swatch-meta">${totalDrops} giọt ${dateStr ? '· Lưu ngày ' + dateStr : ''}</div>
            </div>
            <div class="swatch-pc-pill">Personal Color: ${escapeHtml(pc.en)} (${escapeHtml(pc.vi)})</div>
            <div class="swatch-dots-line">${dotsHtml}</div>
            <div class="swatch-formula-text">${escapeHtml(formulaLine)}</div>
            ${sw.note ? `<p class="swatch-note">📝 ${escapeHtml(sw.note)}</p>` : ''}
            <div class="swatch-actions">
              <button class="md-btn md-btn-tonal md-btn-sm" data-sw-action="remix" data-id="${sw.id}">Pha lại</button>
              <div style="display:flex; gap:2px;">
                <button class="md-btn md-btn-text md-btn-sm" data-sw-action="copy-recipe" data-id="${sw.id}">Chép</button>
                <button class="md-btn md-btn-text md-btn-sm" data-sw-action="delete" data-id="${sw.id}" style="color:var(--md-sys-color-error);">Xóa</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  // =========================================================================
  // Owned Pigments Modal
  // =========================================================================
  let tempOwnedSet = new Set();

  function openOwnedModal() {
    tempOwnedSet = new Set(state.ownedPigmentIds);
    renderOwnedGrid();
    $('ownedModalBackdrop').classList.add('open');
  }

  function renderOwnedGrid() {
    $('ownedPigmentsGrid').innerHTML = Pigments.PIGMENTS.map((p) => {
      const checked = tempOwnedSet.has(p.id);
      return `
        <button type="button" class="owned-item ${checked ? 'checked' : ''}" data-owned-id="${p.id}">
          <span class="gel-dot gel-dot-sm" style="--dot-color:${p.hex}"></span>
          <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(p.name)}</span>
          <span style="font-weight:700;">${checked ? '✓' : ''}</span>
        </button>
      `;
    }).join('');
  }

  function updateOwnedLabel() {
    $('ownedCountLabel').textContent = String(state.ownedPigmentIds.length);
  }

  // =========================================================================
  // TAB 3: Color Description & Generative Harmony Studio
  // =========================================================================
  function jumpToHexMix(hex, label) {
    if (Sound) Sound.playTabClick();
    switchTab('hex-finder');
    updateHexTarget(hex);
    showToast(`Đã nạp ${label ? `"${label}" (${hex})` : hex} sang công thức pha màu!`);
  }

  function renderColorDescribe() {
    if (!ColorDescribe) return;
    const res = ColorDescribe.generateFromDescription(state.describeQuery, state.describeCount, state.describeSeed);
    state.describeResult = res;

    $('describeInterpretation').textContent = res.interpretation;
    $('describeMatchedTags').innerHTML = res.matchedTags
      .map((tag) => `<span class="describe-tag-pill">${escapeHtml(tag)}</span>`)
      .join('');

    if (!res.colors.some((c) => c.hex === state.describeSelectedHex)) {
      state.describeSelectedHex = res.colors[0] ? res.colors[0].hex : '#C98A92';
      state.harmonySeed = 0;
    }

    renderDescribeCards();
    renderHarmonyStudio();
  }

  function renderDescribeCards() {
    const res = state.describeResult;
    if (!res) return;
    const grid = $('describeSuggestionsGrid');

    grid.innerHTML = res.colors.map((c) => {
      const isSelected = c.hex === state.describeSelectedHex;
      return `
        <article class="desc-color-card ${isSelected ? 'selected' : ''}" data-select-hex="${c.hex}" tabindex="0" role="button" aria-pressed="${isSelected}">
          <div class="desc-color-banner" style="background-color:${c.hex}">
            <button type="button" class="swatch-hex-pill" data-copy-hex="${c.hex}" title="Sao chép mã HEX">${c.hex}</button>
            ${isSelected ? '<span class="desc-selected-pill">Đang phối màu</span>' : ''}
          </div>
          <div class="desc-color-body">
            <h3 class="desc-color-name">${escapeHtml(c.name)}</h3>
            <p class="desc-color-role">${escapeHtml(c.role)}</p>
            <span class="swatch-pc-pill">${escapeHtml(c.personalColor.vi)}</span>
            <div class="desc-color-actions">
              <button type="button" class="md-btn md-btn-text md-btn-sm" data-select-hex="${c.hex}">
                ${isSelected ? '✓ Đang chọn' : 'Phối màu'}
              </button>
              <button type="button" class="md-btn md-btn-tonal md-btn-sm" data-mix-hex="${c.hex}" data-mix-name="${escapeHtml(c.name)}">
                Pha màu →
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderHarmonyStudio() {
    if (!ColorDescribe || !state.describeSelectedHex) return;
    const anchorHex = state.describeSelectedHex;
    const anchorNamed = Namer.nameColor(anchorHex, 0);
    const anchorPc = Namer.analyzePersonalColor(anchorHex);

    $('harmonyAnchorBar').innerHTML = `
      <div class="harmony-anchor-left">
        <div class="swatch-3d-sphere" style="--dot-color:${anchorHex}; width:44px; height:44px;"></div>
        <div style="min-width:0;">
          <div class="harmony-anchor-title">Màu gốc đang phối: ${escapeHtml(anchorNamed.name)} <span style="font-family:var(--md-font-mono); font-size:12.5px; font-weight:600; color:var(--md-sys-color-on-surface-variant);">(${anchorHex})</span></div>
          <div class="harmony-anchor-sub">${escapeHtml(anchorNamed.en)} · ${escapeHtml(anchorPc.vi)} (${escapeHtml(anchorPc.traits)})</div>
        </div>
      </div>
      <button type="button" class="md-btn md-btn-filled md-btn-sm" data-mix-hex="${anchorHex}" data-mix-name="${escapeHtml(anchorNamed.name)}">
        Pha màu gốc này →
      </button>
    `;

    const allHarmonies = ColorDescribe.generateHarmonies(anchorHex, state.harmonySeed);
    const list = state.harmonyFilter === 'all'
      ? allHarmonies
      : allHarmonies.filter((h) => h.id === state.harmonyFilter);

    $('harmonyCardsGrid').innerHTML = list.map((h) => {
      const stripHtml = h.colors.map((c) => {
        const fg = Spectral.isLightColor(c.hex) ? '#1F1F1F' : '#FFFFFF';
        const flexW = parseInt(c.ratio, 10) || 25;
        return `
          <button type="button" class="harmony-strip-seg" data-copy-hex="${c.hex}"
            style="flex:${flexW} 1 0; background-color:${c.hex}; color:${fg};"
            title="Chạm để sao chép ${c.hex} (${escapeHtml(c.name)})">
            <span>${c.hex}</span>
          </button>
        `;
      }).join('');

      const swatchesHtml = h.colors.map((c) => `
        <div class="harmony-swatch-item">
          <div class="harmony-swatch-left">
            <span class="gel-dot gel-dot-sm" style="--dot-color:${c.hex}"></span>
            <div class="harmony-swatch-meta">
              <div class="harmony-swatch-name">${escapeHtml(c.name)}</div>
              <div class="harmony-swatch-hex">${c.hex} · ${c.ratio}</div>
            </div>
          </div>
          <button type="button" class="harmony-mix-mini" data-mix-hex="${c.hex}" data-mix-name="${escapeHtml(c.name)}" title="Chuyển sang tìm công thức pha giọt màu này">
            Pha →
          </button>
        </div>
      `).join('');

      const tagsHtml = h.moodTags
        .map((t) => `<span class="harmony-mood-tag">${escapeHtml(t)}</span>`)
        .join('');

      return `
        <article class="harmony-card">
          <div class="harmony-card-head">
            <h3 class="harmony-principle">${escapeHtml(h.principle)}</h3>
            <span class="harmony-rule-badge">${escapeHtml(h.ruleBadge)}</span>
          </div>
          <div class="harmony-strip" aria-label="Dải tỉ lệ màu phối">${stripHtml}</div>
          <div class="harmony-swatches-list">${swatchesHtml}</div>
          <div class="harmony-mood-box">
            <div class="harmony-mood-title">Mood &amp; Vibe: ${escapeHtml(h.moodTitle)}</div>
            <div class="harmony-mood-tags">${tagsHtml}</div>
            <p class="harmony-mood-vibe">${escapeHtml(h.moodVibe)}</p>
            <p class="harmony-baking-guide"><strong>Gợi ý lên bánh:</strong> ${escapeHtml(h.bakingGuide)}</p>
          </div>
        </article>
      `;
    }).join('');
  }

  // =========================================================================
  // Navigation, Base & 3D Finish Controls
  // =========================================================================
  function switchTab(tabId) {
    if (state.activeTab !== tabId && Sound) Sound.playTabClick();
    state.activeTab = tabId;
    document.querySelectorAll('.md-nav-item').forEach((btn) => {
      const isAct = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'view-' + tabId);
    });
    const heading = $('topBarHeading');
    if (heading && TAB_TITLES[tabId]) heading.textContent = TAB_TITLES[tabId];

    requestAnimationFrame(() => {
      if (tabId === 'hex-finder' && hexDish) hexDish.resize();
      if (tabId === 'free-mix' && freeDish) freeDish.resize();
    });
  }

  function setFrostingBase(baseId) {
    if (state.baseId !== baseId && Sound) Sound.playTabClick();
    state.baseId = baseId;
    document.querySelectorAll('[data-base]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.base === baseId);
    });
    const base = Pigments.getBaseById(baseId);
    // Sync realistic cream surface finish: Kem sữa tươi -> matte (lì–mờ), Kem bơ -> glossy (bóng mịn)
    if (base && base.defaultFinish) {
      state.finish = base.defaultFinish;
      document.querySelectorAll('[data-finish]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.finish === state.finish);
      });
      if (hexDish) hexDish.setFinish(state.finish);
      if (freeDish) freeDish.setFinish(state.finish);
    }
    solveAndRenderHex();
    renderFreeMix(true);
    showToast(`Đã chuyển sang ${base.name}`);
  }

  function setSurfaceFinish(finish) {
    if (state.finish !== finish && Sound) Sound.playSoftTick();
    state.finish = finish;
    document.querySelectorAll('[data-finish]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.finish === finish);
    });
    if (hexDish) hexDish.setFinish(finish);
    if (freeDish) freeDish.setFinish(finish);
    showToast(finish === 'glossy' ? 'Bề mặt kem: Bóng mịn (Kem bơ)' : 'Bề mặt kem: Lì–mờ (Kem sữa tươi)');
  }

  function pickRandomColor() {
    const h = Math.floor(Math.random() * 360);
    const s = 22 + Math.floor(Math.random() * 62);
    const l = 28 + Math.floor(Math.random() * 56);
    if (state.activeTab !== 'hex-finder') switchTab('hex-finder');
    updateHexTarget(Spectral.hslToHex(h, s, l));
  }

  // =========================================================================
  // Init & Event Wiring
  // =========================================================================
  function init() {
    hexDish = new MixingDishCanvas($('hexDishCanvas'), {
      baseHex: Pigments.getBaseById(state.baseId).hex,
      finish: state.finish,
      onMixComplete: () => {
        $('hexDishHint').textContent = 'Đã đánh bông thành kem đầy đĩa! Di chuột nhẹ trên đĩa để quan sát bề mặt kem.';
      }
    });

    freeDish = new MixingDishCanvas($('freeDishCanvas'), {
      baseHex: Pigments.getBaseById(state.baseId).hex,
      finish: state.finish,
      onMixComplete: () => {
        state.freeHasSwirled = true;
        $('freeDishHint').textContent = 'Đã đánh bông thành kem đầy đĩa! Bạn có thể lưu màu này hoặc bấm Pha lại.';
      },
      onDropClick: (idx) => {
        removeDropAtIndex(idx);
      }
    });

    // Cake Trend Presets (with 3D gel dots + Algorithmic Viral Trend Refresh!)
    function renderCakePresets(list, badgeText) {
      $('cakePresetsContainer').innerHTML = list.map((pr) => `
        <button type="button" class="preset-chip" data-preset-hex="${pr.hex}" title="${escapeHtml(pr.source ? `${pr.source} · ${pr.hex}` : pr.hex)}">
          <span class="gel-dot gel-dot-sm" style="--dot-color:${pr.hex}"></span>
          <span>${escapeHtml(pr.name)}</span>
        </button>
      `).join('');
      const tag = $('presetTrendTag');
      if (tag && badgeText) tag.textContent = badgeText;
    }

    renderCakePresets(Pigments.CAKE_PRESETS, 'Cổ điển · 12 tông bánh');

    $('btnRefreshPresets').addEventListener('click', () => {
      if (!CakeTrends) return;
      state.presetRefreshCount += 1;
      const btn = $('btnRefreshPresets');
      btn.classList.remove('spinning');
      void btn.offsetWidth; // restart CSS spin cleanly
      btn.classList.add('spinning');
      setTimeout(() => btn.classList.remove('spinning'), 380);

      if (Sound) Sound.playSoftTick();
      const batch = CakeTrends.generateViralPresets(state.presetRefreshCount, 12);
      renderCakePresets(batch.presets, batch.waveBadge);
      showToast(`Đã làm mới 12 tông bánh (${batch.waveBadge})`);
    });

    $('cakePresetsContainer').addEventListener('click', (e) => {
      const btn = e.target.closest('.preset-chip');
      if (btn && btn.dataset.presetHex) {
        if (Sound) Sound.playSoftTick();
        updateHexTarget(btn.dataset.presetHex);
      }
    });

    // Theme (Dark Mode) Toggle + Sound Toggle
    applyTheme(state.theme, false);
    $('btnThemeToggle').addEventListener('click', () => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      if (Sound) Sound.playTabClick();
      showToast(next === 'dark' ? 'Đã bật chế độ Dark Mode' : 'Đã chuyển sang chế độ Sáng');
    });

    updateSoundButtonUI();
    $('btnSoundToggle').addEventListener('click', () => {
      if (!Sound) return;
      const next = !Sound.isEnabled();
      Sound.setEnabled(next);
      updateSoundButtonUI();
      if (next) Sound.playTabClick();
      showToast(next ? 'Đã bật hiệu ứng âm thanh' : 'Đã tắt âm thanh');
    });

    // Navigation Rail / Bar, FAB, Base & Finish Controls
    document.querySelectorAll('.md-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('btnRailFabRandom').addEventListener('click', pickRandomColor);

    document.querySelectorAll('[data-base]').forEach((btn) => {
      btn.addEventListener('click', () => setFrostingBase(btn.dataset.base));
    });
    document.querySelectorAll('[data-finish]').forEach((btn) => {
      btn.addEventListener('click', () => setSurfaceFinish(btn.dataset.finish));
    });

    // Tab 1 Events (RAF-throttled continuous color picking for buttery smooth 60fps sliders)
    let pendingPickerHex = null;
    let pendingPickerOpts = null;
    let pickerRaf = null;
    function scheduleHexTarget(hex, opts) {
      pendingPickerHex = hex;
      pendingPickerOpts = opts;
      if (pickerRaf !== null) return;
      pickerRaf = requestAnimationFrame(() => {
        pickerRaf = null;
        if (pendingPickerHex) updateHexTarget(pendingPickerHex, pendingPickerOpts);
      });
    }

    $('nativeColorPicker').addEventListener('input', (e) => {
      scheduleHexTarget(e.target.value, { fromNative: true });
    });

    $('hexTextInput').addEventListener('input', (e) => {
      const norm = Spectral.normalizeHex(e.target.value);
      if (norm) updateHexTarget(norm, { fromText: true });
    });

    $('hexTextInput').addEventListener('blur', (e) => {
      const norm = Spectral.normalizeHex(e.target.value);
      e.target.value = norm || state.targetHex;
    });

    const onSliderChange = () => {
      const h = Number($('sliderHue').value);
      const s = Number($('sliderSat').value);
      const l = Number($('sliderLight').value);
      $('hueVal').textContent = `${h}°`;
      $('satVal').textContent = `${s}%`;
      $('lightVal').textContent = `${l}%`;
      document.documentElement.style.setProperty('--current-pure-hue', Spectral.hslToHex(h, 100, 50));
      scheduleHexTarget(Spectral.hslToHex(h, s, l), { fromSliders: true });
    };
    $('sliderHue').addEventListener('input', onSliderChange);
    $('sliderSat').addEventListener('input', onSliderChange);
    $('sliderLight').addEventListener('input', onSliderChange);

    $('btnRandomTarget').addEventListener('click', pickRandomColor);

    document.querySelectorAll('[data-scope]').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (Sound) Sound.playSoftTick();
        state.paletteScope = chip.dataset.scope;
        document.querySelectorAll('[data-scope]').forEach((c) => c.classList.toggle('selected', c === chip));
        solveAndRenderHex();
      });
    });

    $('btnEditOwned').addEventListener('click', openOwnedModal);
    $('btnHexSwirl').addEventListener('click', () => hexDish.triggerSwirl());
    $('btnHexShowDots').addEventListener('click', () => {
      if (Sound) Sound.playRemovePop();
      hexDish.showDots();
      if (state.hexSolution && state.hexSolution.primary) {
        $('hexDishHint').textContent = `${state.hexSolution.primary.totalDrops} giọt màu gel — bấm Khuấy trộn màu để đánh tan thành kem!`;
      }
    });

    $('btnHexRerollName').addEventListener('click', () => {
      if (Sound) Sound.playSoftTick();
      state.hexCustomName = null;
      state.hexNameVariant = (state.hexNameVariant + 1) % 8;
      if (state.hexSolution && state.hexSolution.primary) {
        const named = Namer.nameColor(state.hexSolution.primary.mixedHex, state.hexNameVariant);
        $('hexColorNameInput').value = named.name;
        $('hexColorEnName').textContent = named.en;
        $('hexColorVibe').textContent = named.vibe;
      }
    });

    $('hexColorNameInput').addEventListener('input', (e) => {
      state.hexCustomName = e.target.value;
    });

    $('btnHexCopyCode').addEventListener('click', () => {
      if (state.hexSolution && state.hexSolution.primary) {
        copyToClipboard(state.hexSolution.primary.mixedHex, `Đã chép mã màu ${state.hexSolution.primary.mixedHex}`);
      }
    });

    $('btnCopyFormulaText').addEventListener('click', () => {
      if (!state.hexSolution || !state.hexSolution.primary) return;
      const rec = state.hexSolution.primary;
      const name = $('hexColorNameInput').value.trim() || 'Màu pha thực phẩm';
      copyToClipboard(formatRecipePlainText(name, rec.mixedHex, rec.ingredients, state.baseId), 'Đã chép công thức pha màu!');
    });

    $('btnHexSave').addEventListener('click', () => {
      if (!state.hexSolution || !state.hexSolution.primary) return;
      const rec = state.hexSolution.primary;
      openSaveModal({
        name: $('hexColorNameInput').value.trim(),
        enName: $('hexColorEnName').textContent,
        hex: rec.mixedHex,
        targetHex: rec.targetHex,
        baseId: state.baseId,
        ingredients: rec.ingredients
      });
    });

    $('btnHexToFreeMix').addEventListener('click', () => {
      if (!state.hexSolution || !state.hexSolution.primary) return;
      const rec = state.hexSolution.primary;
      const expanded = [];
      for (const ing of rec.ingredients) {
        for (let k = 0; k < ing.drops && expanded.length < MAX_DROPS; k++) {
          expanded.push(ing.id);
        }
      }
      state.freeDrops = expanded;
      state.freeNameVariant = state.hexNameVariant;
      state.freeCustomName = $('hexColorNameInput').value.trim();
      state.freeHasSwirled = false;
      switchTab('free-mix');
      renderFreeMix(false);
      showToast('Đã đưa các chấm màu sang Khay pha tự do!');
    });

    $('btnHexReset').addEventListener('click', () => {
      if (hexDish.isMixed()) {
        hexDish.showDots();
        showToast('Đã tách lại các giọt màu để pha lại!');
      } else {
        const candidates = Pigments.CAKE_PRESETS.filter((p) => p.hex !== state.targetHex);
        const next = candidates[Math.floor(Math.random() * candidates.length)] || Pigments.CAKE_PRESETS[0];
        updateHexTarget(next.hex);
        showToast(`Đã đổi sang tông ${next.name}`);
      }
    });

    // Tab 2 Events
    renderPigmentFilterChips();
    renderPigmentCatalog();
    $('pigmentFilterChips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-cat]');
      if (!chip) return;
      if (Sound) Sound.playSoftTick();
      state.freeFilterCat = chip.dataset.cat;
      renderPigmentFilterChips();
      renderPigmentCatalog();
    });

    $('pigmentCatalogGrid').addEventListener('click', (e) => {
      const stepBtn = e.target.closest('.mini-step-btn');
      if (stepBtn) {
        e.stopPropagation();
        if (stepBtn.dataset.action === 'inc') addFreeDrop(stepBtn.dataset.id);
        else if (stepBtn.dataset.action === 'dec') removeOneDropOf(stepBtn.dataset.id);
        return;
      }
      const card = e.target.closest('.pigment-card');
      if (card && card.dataset.pigmentId) addFreeDrop(card.dataset.pigmentId);
    });

    $('pigmentCatalogGrid').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('.pigment-card');
        if (card && card.dataset.pigmentId) {
          e.preventDefault();
          addFreeDrop(card.dataset.pigmentId);
        }
      }
    });

    $('freeDropSlots').addEventListener('click', (e) => {
      const slot = e.target.closest('.drop-slot.filled');
      if (slot && slot.dataset.slotIdx !== undefined) {
        removeDropAtIndex(Number(slot.dataset.slotIdx));
      }
    });

    $('btnFreeUndo').addEventListener('click', () => {
      if (state.freeDrops.length > 0) removeDropAtIndex(state.freeDrops.length - 1);
    });

    $('btnFreeSwirl').addEventListener('click', () => {
      if (state.freeDrops.length === 0) return;
      if (freeDish.isMixed()) {
        freeDish.showDots();
        setTimeout(() => freeDish.triggerSwirl(), 80);
      } else {
        freeDish.triggerSwirl();
      }
    });

    $('btnFreeReset').addEventListener('click', resetFreeMix);

    $('btnFreeRerollName').addEventListener('click', () => {
      if (state.freeDrops.length === 0) return;
      state.freeCustomName = null;
      state.freeNameVariant = (state.freeNameVariant + 1) % 8;
      const named = Namer.nameColor(state.freeMixedHex, state.freeNameVariant);
      $('freeColorNameInput').value = named.name;
      $('freeColorEnName').textContent = named.en;
      $('freeColorVibe').textContent = named.vibe;
    });

    $('freeColorNameInput').addEventListener('input', (e) => {
      state.freeCustomName = e.target.value;
    });

    $('btnFreeCopyCode').addEventListener('click', () => {
      copyToClipboard(state.freeMixedHex, `Đã chép mã màu ${state.freeMixedHex}`);
    });

    $('btnFreeCopyFormula').addEventListener('click', () => {
      if (state.freeDrops.length === 0) return;
      const ingredients = summarizeDropsArray(state.freeDrops);
      const name = $('freeColorNameInput').value.trim() || 'Màu tự pha';
      copyToClipboard(formatRecipePlainText(name, state.freeMixedHex, ingredients, state.baseId), 'Đã chép tỉ lệ pha màu!');
    });

    $('btnFreeSave').addEventListener('click', () => {
      if (state.freeDrops.length === 0) return;
      const ingredients = summarizeDropsArray(state.freeDrops);
      openSaveModal({
        name: $('freeColorNameInput').value.trim(),
        enName: $('freeColorEnName').textContent,
        hex: state.freeMixedHex,
        baseId: state.baseId,
        ingredients
      });
    });

    $('btnApplyFreeOpt').addEventListener('click', () => {
      if (!state.freeOptimized || !state.freeOptimized.best) return;
      const rec = state.freeOptimized.best;
      const expanded = [];
      for (const ing of rec.ingredients) {
        for (let k = 0; k < ing.drops && expanded.length < MAX_DROPS; k++) {
          expanded.push(ing.id);
        }
      }
      if (Sound) Sound.playTabClick();
      state.freeDrops = expanded;
      state.freeCustomName = null;
      state.freeHasSwirled = false;
      renderFreeMix(false);
      showToast(`Đã áp dụng công thức tối ưu (${rec.distinct} màu · ${rec.totalDrops} giọt)!`);
    });

    $('btnViewFreeOptInHex').addEventListener('click', () => {
      if (state.freeDrops.length === 0) return;
      jumpToHexMix(state.freeMixedHex, $('freeColorNameInput').value.trim());
    });

    // Tab 3 Events: Color Description & Harmony Studio
    if (ColorDescribe) {
      $('describeSampleChips').innerHTML = ColorDescribe.SAMPLE_PROMPTS.map((sample) => `
        <button type="button" class="preset-chip" data-desc-sample="${escapeHtml(sample)}">
          <span>${escapeHtml(sample)}</span>
        </button>
      `).join('');

      $('describeSampleChips').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-desc-sample]');
        if (!chip) return;
        if (Sound) Sound.playSoftTick();
        const q = chip.dataset.descSample;
        $('describeQueryInput').value = q;
        state.describeQuery = q;
        state.describeSeed = 0;
        state.describeSelectedHex = null;
        renderColorDescribe();
      });

      $('describeForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const q = $('describeQueryInput').value.trim();
        if (!q) {
          showToast('Hãy nhập mô tả màu hoặc mã HEX (VD: tiramisu, matcha, #8B2635)');
          $('describeQueryInput').focus();
          return;
        }
        if (Sound) Sound.playTabClick();
        if (q.toLowerCase() === state.describeQuery.toLowerCase()) {
          state.describeSeed += 1;
        } else {
          state.describeQuery = q;
          state.describeSeed = 0;
        }
        state.describeSelectedHex = null;
        renderColorDescribe();
      });

      $('btnDescribeRegenerate').addEventListener('click', () => {
        const q = $('describeQueryInput').value.trim() || state.describeQuery;
        state.describeQuery = q;
        state.describeSeed += 1;
        state.describeSelectedHex = null;
        if (Sound) Sound.playSoftTick();
        renderColorDescribe();
        showToast('Đã tạo bộ biến thể sắc độ mới!');
      });

      $('describeCountSeg').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-desc-count]');
        if (!btn) return;
        const n = Number(btn.dataset.descCount);
        if (n === state.describeCount) return;
        state.describeCount = n;
        document.querySelectorAll('[data-desc-count]').forEach((b) => {
          b.classList.toggle('active', Number(b.dataset.descCount) === n);
        });
        if (Sound) Sound.playSoftTick();
        renderColorDescribe();
      });

      $('describeSuggestionsGrid').addEventListener('click', (e) => {
        const copyBtn = e.target.closest('[data-copy-hex]');
        if (copyBtn) {
          e.stopPropagation();
          copyToClipboard(copyBtn.dataset.copyHex, `Đã chép mã màu ${copyBtn.dataset.copyHex}`);
          return;
        }
        const mixBtn = e.target.closest('[data-mix-hex]');
        if (mixBtn) {
          e.stopPropagation();
          jumpToHexMix(mixBtn.dataset.mixHex, mixBtn.dataset.mixName);
          return;
        }
        const card = e.target.closest('[data-select-hex]');
        if (card) {
          const hex = card.dataset.selectHex;
          if (hex && hex !== state.describeSelectedHex) {
            state.describeSelectedHex = hex;
            state.harmonySeed = 0;
            if (Sound) Sound.playSoftTick();
            renderDescribeCards();
            renderHarmonyStudio();
          }
        }
      });

      $('describeSuggestionsGrid').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          const card = e.target.closest('.desc-color-card');
          if (card && card.dataset.selectHex) {
            e.preventDefault();
            state.describeSelectedHex = card.dataset.selectHex;
            state.harmonySeed = 0;
            renderDescribeCards();
            renderHarmonyStudio();
          }
        }
      });

      $('btnHarmonyShuffle').addEventListener('click', () => {
        state.harmonySeed += 1;
        if (Sound) Sound.playSoftTick();
        renderHarmonyStudio();
        showToast('Đã sinh biến tấu phối màu & sắc thái Mood mới!');
      });

      $('harmonyFilterChips').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-harmony-filter]');
        if (!chip) return;
        state.harmonyFilter = chip.dataset.harmonyFilter;
        document.querySelectorAll('[data-harmony-filter]').forEach((c) => {
          c.classList.toggle('selected', c.dataset.harmonyFilter === state.harmonyFilter);
        });
        if (Sound) Sound.playSoftTick();
        renderHarmonyStudio();
      });

      const handleHarmonyAction = (e) => {
        const copyBtn = e.target.closest('[data-copy-hex]');
        if (copyBtn) {
          copyToClipboard(copyBtn.dataset.copyHex, `Đã chép mã màu ${copyBtn.dataset.copyHex}`);
          return;
        }
        const mixBtn = e.target.closest('[data-mix-hex]');
        if (mixBtn) {
          jumpToHexMix(mixBtn.dataset.mixHex, mixBtn.dataset.mixName);
        }
      };

      $('harmonyAnchorBar').addEventListener('click', handleHarmonyAction);
      $('harmonyCardsGrid').addEventListener('click', handleHarmonyAction);
    }

    // Tab 4 Events (Saved Swatch Book)
    $('savedSearchInput').addEventListener('input', (e) => {
      state.savedQuery = e.target.value;
      renderSavedBook();
    });

    $('btnGoToMixer').addEventListener('click', () => switchTab('hex-finder'));

    $('savedSwatchGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sw-action]');
      if (!btn) return;
      const action = btn.dataset.swAction;
      if (action === 'copy-hex') {
        copyToClipboard(btn.dataset.hex, `Đã chép mã màu ${btn.dataset.hex}`);
        return;
      }
      const sw = state.savedSwatches.find((s) => s.id === btn.dataset.id);
      if (!sw) return;

      if (action === 'remix') {
        const drops = [];
        for (const entry of sw.entries || []) {
          for (let k = 0; k < entry.drops && drops.length < MAX_DROPS; k++) {
            drops.push(entry.id);
          }
        }
        state.baseId = sw.baseId || 'white';
        document.querySelectorAll('[data-base]').forEach((bp) => {
          bp.classList.toggle('active', bp.dataset.base === state.baseId);
        });
        state.freeDrops = drops;
        state.freeCustomName = sw.name;
        state.freeHasSwirled = false;
        switchTab('free-mix');
        renderFreeMix(false);
        showToast(`Đã nạp "${sw.name}" lên khay pha!`);
      } else if (action === 'copy-recipe') {
        const total = (sw.entries || []).reduce((s, x) => s + x.drops, 0);
        const ingredients = (sw.entries || []).map((x) => ({
          id: x.id,
          pigment: Pigments.getPigmentById(x.id),
          drops: x.drops,
          percent: total > 0 ? Math.round((x.drops / total) * 100) : 0
        })).filter((x) => x.pigment);
        copyToClipboard(formatRecipePlainText(sw.name, sw.hex, ingredients, sw.baseId), 'Đã chép công thức!');
      } else if (action === 'delete') {
        state.savedSwatches = state.savedSwatches.filter((s) => s.id !== sw.id);
        persistSavedSwatches();
        renderSavedBook();
        showToast(`Đã xóa "${sw.name}"`);
      }
    });

    $('btnExportSwatches').addEventListener('click', () => {
      if (state.savedSwatches.length === 0) {
        showToast('Sổ màu đang trống');
        return;
      }
      const blob = new Blob([JSON.stringify(state.savedSwatches, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `so-mau-lam-banh-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải xuống file sao lưu JSON');
    });

    $('btnClearAllSwatches').addEventListener('click', () => {
      if (state.savedSwatches.length === 0) return;
      if (confirm('Bạn có chắc muốn xóa toàn bộ Sổ màu đã lưu?')) {
        state.savedSwatches = [];
        persistSavedSwatches();
        renderSavedBook();
        showToast('Đã xóa toàn bộ Sổ màu');
      }
    });

    // Save Dialog
    $('btnCancelSave').addEventListener('click', closeSaveModal);
    $('btnConfirmSave').addEventListener('click', confirmSaveSwatch);
    $('saveModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('saveModalBackdrop')) closeSaveModal();
    });
    $('saveModalNameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirmSaveSwatch();
    });

    // Owned Pigments Dialog
    $('ownedPigmentsGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-owned-id]');
      if (!btn) return;
      const id = btn.dataset.ownedId;
      if (tempOwnedSet.has(id)) {
        if (tempOwnedSet.size <= 2) {
          showToast('Cần giữ tối thiểu 2 màu để có thể pha trộn!');
          return;
        }
        tempOwnedSet.delete(id);
      } else {
        tempOwnedSet.add(id);
      }
      renderOwnedGrid();
    });

    $('btnOwnedBasic12').addEventListener('click', () => {
      tempOwnedSet = new Set(Pigments.PIGMENTS.filter((p) => p.isBasic12).map((p) => p.id));
      renderOwnedGrid();
    });

    $('btnOwnedSelectAll').addEventListener('click', () => {
      tempOwnedSet = new Set(Pigments.PIGMENTS.map((p) => p.id));
      renderOwnedGrid();
    });

    $('btnCloseOwned').addEventListener('click', () => $('ownedModalBackdrop').classList.remove('open'));
    $('ownedModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('ownedModalBackdrop')) $('ownedModalBackdrop').classList.remove('open');
    });

    $('btnApplyOwned').addEventListener('click', () => {
      state.ownedPigmentIds = Array.from(tempOwnedSet);
      persistOwnedPigments();
      updateOwnedLabel();
      state.paletteScope = 'owned';
      document.querySelectorAll('[data-scope]').forEach((c) => {
        c.classList.toggle('selected', c.dataset.scope === 'owned');
      });
      $('ownedModalBackdrop').classList.remove('open');
      solveAndRenderHex();
      showToast(`Đã cập nhật bộ ${state.ownedPigmentIds.length} màu của bạn!`);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSaveModal();
        $('ownedModalBackdrop').classList.remove('open');
      }
    });

    // Initial Render
    updateOwnedLabel();
    updateHexTarget(state.targetHex);
    renderFreeMix(false);
    renderColorDescribe();
    renderSavedBook();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
