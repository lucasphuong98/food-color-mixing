/**
 * Inverse Kubelka-Munk Food Coloring Recipe Solver & Baker Tips Engine
 * Finds the closest integer drop ratio (1..10 drops) from available gel colors
 * to reproduce any target HEX color with minimal CIEDE2000 perceptual error.
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;
  const Pigments = global.ColorLab.Pigments;

  // Precompute optical profiles for all pigments and bases once
  const profileById = new Map();
  function ensureProfiles() {
    if (profileById.size > 0) return;
    for (const p of Pigments.PIGMENTS) {
      profileById.set(p.id, Spectral.getOpticalProfile(p.hex));
    }
    for (const b of Pigments.FROSTING_BASES) {
      profileById.set('base:' + b.id, Spectral.getOpticalProfile(b.hex));
    }
  }

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
  }

  function simplifyCounts(entries) {
    // entries: [{ id, drops }] with drops > 0
    if (entries.length === 0) return [];
    let g = entries[0].drops;
    for (let i = 1; i < entries.length; i++) g = gcd(g, entries[i].drops);
    if (g <= 1) return entries;
    return entries.map((e) => ({ id: e.id, drops: e.drops / g }));
  }

  /**
   * Single source of truth for mixing gel drops + optional frosting base.
   * entries: [{ id, drops }] (or array of pigment ids)
   */
  function mixDrops(entries, baseId) {
    ensureProfiles();
    const list = normalizeEntries(entries);
    if (list.length === 0) {
      const base = Pigments.getBaseById(baseId);
      return base ? base.hex : '#FDFCFA';
    }

    const base = Pigments.getBaseById(baseId);
    const items = [];
    let totalDrops = 0;
    for (const e of list) {
      if (e.drops <= 0) continue;
      const prof = profileById.get(e.id);
      if (!prof) continue;
      items.push({ profile: prof, weight: e.drops });
      totalDrops += e.drops;
    }

    // Scale-invariant frosting base influence (buttercream adds subtle warm butter tint)
    if (base && base.baseWeight > 0 && totalDrops > 0) {
      const baseProf = profileById.get('base:' + base.id);
      items.push({ profile: baseProf, weight: totalDrops * 0.22 * base.baseWeight });
    }

    return Spectral.mixColors(items);
  }

  function normalizeEntries(entries) {
    if (!entries || entries.length === 0) return [];
    if (typeof entries[0] === 'string') {
      const map = new Map();
      for (const id of entries) {
        map.set(id, (map.get(id) || 0) + 1);
      }
      return Array.from(map.entries()).map(([id, drops]) => ({ id, drops }));
    }
    return entries.filter((e) => e && e.drops > 0);
  }

  function evaluateCounts(counts, activePigments, activeProfiles, baseProf, baseFactor, targetLab) {
    const profs = [];
    const weights = [];
    let totalDrops = 0;
    let distinct = 0;
    for (let i = 0; i < counts.length; i++) {
      if (counts[i] > 0) {
        profs.push(activeProfiles[i]);
        weights.push(counts[i]);
        totalDrops += counts[i];
        distinct++;
      }
    }
    if (totalDrops === 0) return { dE: 999, score: 999, hex: '#FDFCFA', totalDrops: 0, distinct: 0 };

    if (baseProf && baseFactor > 0) {
      profs.push(baseProf);
      weights.push(totalDrops * baseFactor);
    }
    const res = Spectral.mixProfilesToLabRgb(profs, weights, profs.length);
    const dE = Spectral.deltaE2000(targetLab, res.lab);
    // Parsimony preference: favor clean, kitchen-friendly 2-3 pigment formulas when accuracy is virtually identical
    const extraPigmentPenalty = distinct <= 2 ? 0.35 * (distinct - 1) : 0.35 + 0.65 * (distinct - 2);
    const score = dE + extraPigmentPenalty + 0.04 * totalDrops;
    return {
      dE,
      score,
      hex: Spectral.rgbToHex(res.r, res.g, res.b),
      totalDrops,
      distinct
    };
  }

  /**
   * Find optimal recipe for targetHex using availablePigmentIds (up to maxDrops = 10)
   */
  function solveRecipe(targetHex, availablePigmentIds, options) {
    ensureProfiles();
    const opts = options || {};
    const maxDrops = Math.min(10, Math.max(2, opts.maxDrops || 10));
    const baseId = opts.baseId || 'white';
    const base = Pigments.getBaseById(baseId);
    const baseProf = base && base.baseWeight > 0 ? profileById.get('base:' + base.id) : null;
    const baseFactor = base && base.baseWeight > 0 ? 0.22 * base.baseWeight : 0;

    const normTarget = Spectral.normalizeHex(targetHex) || '#D8A7B1';
    const targetLab = Spectral.hexToLab(normTarget);

    let activePigments = Pigments.PIGMENTS;
    if (Array.isArray(availablePigmentIds) && availablePigmentIds.length > 0) {
      const idSet = new Set(availablePigmentIds);
      const filtered = Pigments.PIGMENTS.filter((p) => idSet.has(p.id));
      if (filtered.length > 0) activePigments = filtered;
    }

    const M = activePigments.length;
    const activeProfiles = activePigments.map((p) => profileById.get(p.id));

    let bestOverall = null;
    let bestSimple = null; // Best 1-or-2 pigment solution

    function consider(counts, evalRes) {
      if (!bestOverall || evalRes.score < bestOverall.score) {
        bestOverall = { counts: counts.slice(), ...evalRes };
      }
      if (evalRes.distinct <= 2 && (!bestSimple || evalRes.score < bestSimple.score)) {
        bestSimple = { counts: counts.slice(), ...evalRes };
      }
    }

    // 1. Evaluate all single pigments (1 drop)
    const singleScores = [];
    const tmpCounts = new Int32Array(M);
    for (let i = 0; i < M; i++) {
      tmpCounts[i] = 1;
      const ev = evaluateCounts(tmpCounts, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
      consider(tmpCounts, ev);
      singleScores.push({ idx: i, dE: ev.dE });
      tmpCounts[i] = 0;
    }

    // 2. Evaluate all 2-pigment combinations with reduced integer ratios summing <= maxDrops
    const pairSeeds = [];
    // Precompute coprime ratio pairs (a, b) with a >= 1, b >= 1, a + b <= maxDrops
    const ratioPairs = [];
    for (let total = 2; total <= maxDrops; total++) {
      for (let a = 1; a < total; a++) {
        const b = total - a;
        if (gcd(a, b) === 1) ratioPairs.push([a, b]);
      }
    }

    for (let i = 0; i < M; i++) {
      for (let j = i + 1; j < M; j++) {
        let bestPairEv = null;
        let bestPairAB = null;
        for (let r = 0; r < ratioPairs.length; r++) {
          const a = ratioPairs[r][0], b = ratioPairs[r][1];
          tmpCounts[i] = a;
          tmpCounts[j] = b;
          const ev = evaluateCounts(tmpCounts, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
          consider(tmpCounts, ev);
          if (!bestPairEv || ev.dE < bestPairEv.dE) {
            bestPairEv = ev;
            bestPairAB = [a, b];
          }
        }
        tmpCounts[i] = 0;
        tmpCounts[j] = 0;
        if (bestPairEv) {
          pairSeeds.push({ i, j, a: bestPairAB[0], b: bestPairAB[1], dE: bestPairEv.dE });
        }
      }
    }

    // 3. Expand top 14 pair seeds + top 6 single seeds via hill-climbing up to 4 distinct pigments, <= maxDrops
    pairSeeds.sort((x, y) => x.dE - y.dE);
    singleScores.sort((x, y) => x.dE - y.dE);

    const seeds = [];
    for (let k = 0; k < Math.min(14, pairSeeds.length); k++) {
      const s = pairSeeds[k];
      const c = new Int32Array(M);
      c[s.i] = s.a;
      c[s.j] = s.b;
      seeds.push(c);
    }
    for (let k = 0; k < Math.min(4, singleScores.length); k++) {
      const c = new Int32Array(M);
      c[singleScores[k].idx] = 1;
      seeds.push(c);
    }

    for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
      let cur = seeds[sIdx];
      let curEv = evaluateCounts(cur, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
      consider(cur, curEv);

      // Iterative greedy refinement (add 1 drop, swap 1 drop, or remove 1 drop)
      for (let step = 0; step < 12; step++) {
        let improved = false;
        let bestNext = null;
        let bestNextEv = curEv;

        const sumDrops = curEv.totalDrops;

        // Option A: Add 1 drop of any pigment (keeping totalDrops <= maxDrops and distinct <= 4)
        if (sumDrops < maxDrops) {
          for (let p = 0; p < M; p++) {
            const newDistinct = cur[p] === 0 ? curEv.distinct + 1 : curEv.distinct;
            if (newDistinct > 4) continue;
            cur[p]++;
            const ev = evaluateCounts(cur, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
            if (ev.score < bestNextEv.score - 1e-4) {
              bestNextEv = ev;
              bestNext = cur.slice();
              improved = true;
            }
            cur[p]--;
          }
        }

        // Option B: Swap 1 drop from existing pigment i -> pigment p
        for (let i = 0; i < M; i++) {
          if (cur[i] <= 0) continue;
          cur[i]--;
          const distinctAfterDec = cur[i] === 0 ? curEv.distinct - 1 : curEv.distinct;
          for (let p = 0; p < M; p++) {
            if (p === i) continue;
            const newDistinct = cur[p] === 0 ? distinctAfterDec + 1 : distinctAfterDec;
            if (newDistinct > 4) continue;
            cur[p]++;
            const ev = evaluateCounts(cur, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
            if (ev.score < bestNextEv.score - 1e-4) {
              bestNextEv = ev;
              bestNext = cur.slice();
              improved = true;
            }
            cur[p]--;
          }
          cur[i]++;
        }

        // Option C: Remove 1 drop if totalDrops > 1
        if (sumDrops > 1) {
          for (let i = 0; i < M; i++) {
            if (cur[i] <= 0) continue;
            cur[i]--;
            const ev = evaluateCounts(cur, activePigments, activeProfiles, baseProf, baseFactor, targetLab);
            if (ev.score < bestNextEv.score - 1e-4) {
              bestNextEv = ev;
              bestNext = cur.slice();
              improved = true;
            }
            cur[i]++;
          }
        }

        if (improved && bestNext) {
          cur = bestNext;
          curEv = bestNextEv;
          consider(cur, curEv);
        } else {
          break;
        }
      }
    }

    function formatSolution(sol) {
      if (!sol) return null;
      let entries = [];
      for (let i = 0; i < M; i++) {
        if (sol.counts[i] > 0) {
          entries.push({ id: activePigments[i].id, drops: sol.counts[i] });
        }
      }
      entries = simplifyCounts(entries);
      // Sort by drops descending, then name
      entries.sort((a, b) => b.drops - a.drops);
      const totalDrops = entries.reduce((acc, e) => acc + e.drops, 0);
      const mixedHex = mixDrops(entries, baseId);
      const dE = Spectral.hexDeltaE(normTarget, mixedHex);
      const matchPercent = Spectral.matchScoreFromDeltaE(dE);

      const ingredients = entries.map((e) => {
        const p = Pigments.getPigmentById(e.id);
        return {
          id: e.id,
          pigment: p,
          drops: e.drops,
          percent: Math.round((e.drops / totalDrops) * 100)
        };
      });

      return {
        targetHex: normTarget,
        mixedHex,
        dE: Math.round(dE * 10) / 10,
        matchPercent,
        totalDrops,
        baseId,
        ingredients,
        entries
      };
    }

    const primary = formatSolution(bestOverall);
    let alternative = null;
    if (bestSimple && primary && primary.ingredients.length > 2) {
      const alt = formatSolution(bestSimple);
      // Show alternative only if it differs meaningfully and still has reasonable accuracy
      if (alt && alt.matchPercent >= 70 && alt.dE > primary.dE + 0.3) {
        alternative = alt;
      }
    }

    const tips = generateBakerTips(primary.mixedHex, primary.ingredients, baseId, primary.dE);
    return { primary, alternative, tips };
  }

  /**
   * Practical Vietnamese pastry/baking tips tailored to the mixed color & base
   */
  function generateBakerTips(resultHex, ingredients, baseId, dE) {
    const tips = [];
    const [r, g, b] = Spectral.hexToRgb(resultHex);
    const [h, s, l] = Spectral.rgbToHsl(r, g, b);

    // Deep dark colors (Red, Black, Navy, Forest)
    if (l < 30) {
      tips.push({
        icon: 'schedule',
        title: 'Màu đậm cần thời gian "nghỉ"',
        text: 'Màu gel sẽ lên đậm hơn 1–2 tông sau khi ủ kem 1–2 giờ (hoặc qua đêm). Hãy pha nhạt hơn 1 chút trước rồi đợi màu ổn định.'
      });
      if (s > 35 && (h < 20 || h > 335)) {
        tips.push({
          icon: 'bakery_dining',
          title: 'Mẹo pha Đỏ / Đen không bị đắng kem',
          text: 'Với đỏ nhung hoặc đen tuyền, bạn có thể thêm chút bột cacao tạo nền nâu trước khi nhỏ gel để giảm lượng màu và tránh vị đắng.'
        });
      }
    }

    // Very pastel / light shades
    if (l > 78) {
      tips.push({
        icon: 'colorize',
        title: 'Dùng đầu tăm cho tông Pastel',
        text: 'Màu gel rất đậm đặc — với tông sáng dịu này, hãy chấm từng xíu bằng đầu tăm sạch thay vì bóp cả giọt lớn để tránh bị đậm quá tay.'
      });
    }

    // Buttercream yellow undertone warning for cool colors (Blue, Purple, Cool Pink)
    if (baseId === 'buttercream' && h >= 185 && h <= 300) {
      tips.push({
        icon: 'auto_fix_high',
        title: 'Xử lý ánh vàng của kem bơ',
        text: 'Sắc vàng tự nhiên của bơ dễ làm xanh dương ngả ngọc hoặc tím bị xỉn. Chấm 1 xíu Tím Hoa Cà (Violet) cực nhỏ giúp trung hòa ánh vàng trước khi pha.'
      });
    }

    // Warm muted / vintage tones
    const hasBrownOrBlack = ingredients.some((ing) => ing.id === 'chocolate-brown' || ing.id === 'super-black' || ing.id === 'ivory');
    if (hasBrownOrBlack && l >= 30 && l <= 78) {
      tips.push({
        icon: 'palette',
        title: 'Bí quyết giữ tông Vintage sang mịn',
        text: 'Pha các màu chính trước cho ra tông cơ bản, sau cùng mới chấm từ từ Nâu Socola / Vàng Ngà / Đen để hạ độ chói cho thật tinh tế.'
      });
    }

    // Notice about digital vs edible color gamut
    if (typeof dE === 'number' && dE > 7) {
      tips.push({
        icon: 'info',
        title: 'Chênh lệch màn hình & thực phẩm',
        text: 'Màu này thuộc dải neon/kỹ thuật số khó đạt 100% bằng màu thực phẩm thông thường. Nếu cần rực hơn, cân nhắc dùng dòng gel Electric (AmeriColor).'
      });
    }

    // Always provide at least one helpful kitchen reminder
    if (tips.length === 0) {
      tips.push({
        icon: 'tips_and_updates',
        title: 'Nguyên tắc giữ tỉ lệ giọt',
        text: 'Bạn có thể nhân đều tỉ lệ giọt (vd x2 hoặc x3) cho mẻ kem lớn hơn, hoặc chia nhỏ bằng chấm đầu tăm cho mẻ kem ít.'
      });
    }

    return tips.slice(0, 3);
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.Solver = {
    mixDrops,
    solveRecipe,
    generateBakerTips,
    simplifyCounts
  };
})(window);
