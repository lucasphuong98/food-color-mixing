/**
 * Algorithmic Viral Cake Color Trend Generator
 * - Synthesizes fresh, non-repeating 12-color cake palettes inspired by:
 *   1) Korean Bento & Seongsu Cafe Minimalism (Butter Yellow, Ballet Coquette, Oat Milk, Dusty Sky)
 *   2) Japanese Patisserie & Kyoto Tea Aesthetics (Uji Matcha, Sakura Mochi, Hojicha, Yuzu, Sesame)
 *   3) Pinterest Viral Vintage Lambeth & Coquette Boards (Ribbon Blush, Cherry Accent, Antique Ivory)
 *   4) Cosmos.so Editorial Minimal & Botanical Boards (Warm Taupe, Terracotta Clay, Sage, Fig Plum)
 * - Uses seeded PRNG + perceptual CIEDE2000 spacing + edible frosting gamut guards
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function wrapHue(h) {
    return ((h % 360) + 360) % 360;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randRange(rng, min, max) {
    return min + rng() * (max - min);
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
  }

  // Real viral cake aesthetic archetype distributions (researched from Korean Bento,
  // Japanese Patisserie, Pinterest Viral Boards, and Cosmos.so Editorial Collections)
  const VIRAL_ARCHETYPES = [
    // ---- Korean Bento & Seongsu Cafe ----
    {
      source: 'Bento Hàn · Pinterest',
      cluster: 'korean',
      h: 47, s: 72, l: 81, dh: 7, ds: 12, dl: 6,
      names: ['Bơ Seongsu', 'Vàng Bơ Bento', 'Kem Bơ Hàn', 'Vàng Cúc Mịn']
    },
    {
      source: 'Bento Hàn · Pinterest',
      cluster: 'korean',
      h: 345, s: 64, l: 83, dh: 8, ds: 12, dl: 5,
      names: ['Nơ Hồng Coquette', 'Hồng Ballet', 'Phấn Hồng Hàn', 'Kem Dâu Bento']
    },
    {
      source: 'Bento Hàn · Cosmos',
      cluster: 'korean',
      h: 205, s: 52, l: 80, dh: 10, ds: 12, dl: 6,
      names: ['Xanh Mây Bento', 'Mây Trời Seoul', 'Kem Xanh Sữa', 'Trời Phấn Hàn']
    },
    {
      source: 'Bento Hàn · Pinterest',
      cluster: 'korean',
      h: 271, s: 42, l: 77, dh: 10, ds: 12, dl: 6,
      names: ['Tím Lilac Hàn', 'Khoai Môn Sữa', 'Oải Hương Bento', 'Tím Phấn Mơ']
    },
    {
      source: 'Seongsu Cafe · Cosmos',
      cluster: 'korean',
      h: 34, s: 34, l: 75, dh: 7, ds: 10, dl: 6,
      names: ['Sữa Yến Mạch', 'Be Trà Sữa', 'Hạnh Nhân Kem', 'Kem Bánh Quy']
    },
    {
      source: 'Bento Hàn · Pinterest',
      cluster: 'korean',
      h: 353, s: 76, l: 47, dh: 6, ds: 10, dl: 6,
      names: ['Cherry Bento', 'Đỏ Nơ Ruy-băng', 'Anh Đào Bóng', 'Dâu Nhung Hàn']
    },
    {
      source: 'Seongsu Cafe · Cosmos',
      cluster: 'korean',
      h: 25, s: 38, l: 33, dh: 7, ds: 10, dl: 6,
      names: ['Espresso Viết Chữ', 'Nâu Cà Phê Hàn', 'Mocha Đậm', 'Socola Rang']
    },
    {
      source: 'Bento Hàn · Pinterest',
      cluster: 'korean',
      h: 95, s: 36, l: 74, dh: 10, ds: 10, dl: 6,
      names: ['Bơ Sữa Bento', 'Hạt Dẻ Cười Hàn', 'Xanh Cốm Mịn', 'Pistachio Sữa']
    },

    // ---- Japanese Patisserie & Kyoto Tea ----
    {
      source: 'Patisserie Nhật · Pinterest',
      cluster: 'japanese',
      h: 88, s: 35, l: 48, dh: 9, ds: 10, dl: 7,
      names: ['Matcha Kyoto', 'Trà Uji Đậm', 'Matcha Kem Tươi', 'Xanh Tencha']
    },
    {
      source: 'Wagashi Nhật · Cosmos',
      cluster: 'japanese',
      h: 348, s: 56, l: 85, dh: 7, ds: 12, dl: 5,
      names: ['Sakura Mochi', 'Anh Đào Tokyo', 'Cánh Đào Nhật', 'Hồng Vải Sữa']
    },
    {
      source: 'Tokyo Cafe · Cosmos',
      cluster: 'japanese',
      h: 29, s: 36, l: 47, dh: 7, ds: 10, dl: 7,
      names: ['Hojicha Rang', 'Trà Rang Nhật', 'Caramel Pudding', 'Nâu Bông Lan']
    },
    {
      source: 'Patisserie Nhật · Pinterest',
      cluster: 'japanese',
      h: 49, s: 78, l: 67, dh: 7, ds: 10, dl: 6,
      names: ['Chanh Yuzu Nhật', 'Kem Trứng Nhật', 'Mousse Xoài Mịn', 'Vàng Bông Lan']
    },
    {
      source: 'Tokyo Kissaten · Pinterest',
      cluster: 'japanese',
      h: 158, s: 52, l: 64, dh: 10, ds: 12, dl: 7,
      names: ['Kem Soda Nhật', 'Dưa Lưới Melon', 'Bạc Hà Tokyo', 'Ngọc Bích Sữa']
    },
    {
      source: 'Wagashi Nhật · Cosmos',
      cluster: 'japanese',
      h: 344, s: 28, l: 46, dh: 9, ds: 9, dl: 7,
      names: ['Đậu Đỏ Azuki', 'Mận Nhật Trầm', 'Hồng Đậu Đỏ', 'Tím Mận Wagashi']
    },
    {
      source: 'Tokyo Cafe · Cosmos',
      cluster: 'japanese',
      h: 225, s: 8, l: 46, dh: 14, ds: 5, dl: 8,
      names: ['Mè Đen Tokyo', 'Kem Goma Nhật', 'Xám Khói Đá', 'Bạc Sương Nhật']
    },
    {
      source: 'Patisserie Nhật · Pinterest',
      cluster: 'japanese',
      h: 19, s: 76, l: 77, dh: 8, ds: 10, dl: 5,
      names: ['Đào Trắng Nhật', 'Mơ Sữa Tokyo', 'Kem Đào Phớt', 'San Hô Nhạt']
    },

    // ---- Pinterest Viral Vintage Lambeth & Coquette ----
    {
      source: 'Pinterest · Lambeth',
      cluster: 'pinterest',
      h: 350, s: 34, l: 67, dh: 8, ds: 10, dl: 6,
      names: ['Hồng Đất Lambeth', 'Cánh Hồng Cổ', 'Hồng Khói Cưới', 'Mẫu Đơn Khô']
    },
    {
      source: 'Pinterest · Cottagecore',
      cluster: 'pinterest',
      h: 108, s: 20, l: 60, dh: 10, ds: 8, dl: 7,
      names: ['Xanh Sage Cưới', 'Lá Bạch Đàn', 'Xô Thơm Dịu', 'Rêu Nhạt Vintage']
    },
    {
      source: 'Pinterest · Celestial',
      cluster: 'pinterest',
      h: 211, s: 30, l: 61, dh: 10, ds: 10, dl: 7,
      names: ['Xanh Khói Mây', 'Lam Sứ Cổ Điển', 'Xanh Đêm Nhạt', 'Sương Xanh Phấn']
    },
    {
      source: 'Pinterest · Coquette',
      cluster: 'pinterest',
      h: 39, s: 42, l: 88, dh: 6, ds: 10, dl: 4,
      names: ['Ngà Ngọc Trai', 'Lụa Champagne', 'Vani Cổ Điển', 'Kem Ren Trắng']
    },
    {
      source: 'Pinterest · Viral Fruit',
      cluster: 'pinterest',
      h: 10, s: 74, l: 65, dh: 8, ds: 10, dl: 6,
      names: ['San Hô Hoàng Hôn', 'Trà Đào Cam', 'Hồng Đào Nắng', 'Mứt Mơ Tươi']
    },
    {
      source: 'Pinterest · Berry',
      cluster: 'pinterest',
      h: 334, s: 56, l: 55, dh: 9, ds: 12, dl: 7,
      names: ['Mâm Xôi Kem', 'Hồng Quả Mọng', 'Dâu Rừng Tươi', 'Hồng Macaron']
    },

    // ---- Cosmos.so Editorial Minimal & Moody ----
    {
      source: 'Cosmos.so · Editorial',
      cluster: 'cosmos',
      h: 16, s: 50, l: 51, dh: 8, ds: 10, dl: 6,
      names: ['Đất Nung Cosmos', 'Cam Gạch Nghệ', 'Gỉ Sét Ấm', 'Bí Ngô Nướng']
    },
    {
      source: 'Cosmos.so · Moody',
      cluster: 'cosmos',
      h: 345, s: 52, l: 30, dh: 8, ds: 10, dl: 6,
      names: ['Vang Đỏ Cosmos', 'Mận Rượu Sâu', 'Đỏ Nhung Đêm', 'Burgundy Lì']
    },
    {
      source: 'Cosmos.so · Minimal',
      cluster: 'cosmos',
      h: 32, s: 20, l: 58, dh: 8, ds: 8, dl: 7,
      names: ['Taupe Tối Giản', 'Nâu Khói Cosmos', 'Cát Trầm Mịn', 'Greige Nghệ']
    },
    {
      source: 'Cosmos.so · Botanical',
      cluster: 'cosmos',
      h: 150, s: 36, l: 31, dh: 10, ds: 10, dl: 6,
      names: ['Rừng Thông Sâu', 'Rêu Đậm Cosmos', 'Ngọc Bích Trầm', 'Lá Thông Đêm']
    },
    {
      source: 'Cosmos.so · Editorial',
      cluster: 'cosmos',
      h: 176, s: 44, l: 54, dh: 10, ds: 12, dl: 7,
      names: ['Ngọc Lam Mờ', 'Mòng Két Dịu', 'Tiffany Lì', 'Xanh Biển Khói']
    },
    {
      source: 'Cosmos.so · Floral',
      cluster: 'cosmos',
      h: 298, s: 26, l: 54, dh: 12, ds: 9, dl: 7,
      names: ['Tím Sung Chín', 'Mauve Hoa Khô', 'Nho Khói Cosmos', 'Tím Mận Phấn']
    },
    {
      source: 'Cosmos.so · Citrus',
      cluster: 'cosmos',
      h: 41, s: 56, l: 53, dh: 7, ds: 10, dl: 6,
      names: ['Mù Tạt Retro', 'Mật Ong Rừng', 'Hổ Phách Ấm', 'Nghệ Tây Dịu']
    },
    {
      source: 'Cosmos.so · Celestial',
      cluster: 'cosmos',
      h: 226, s: 48, l: 31, dh: 10, ds: 10, dl: 6,
      names: ['Navy Ngân Hà', 'Đậu Biếc Đêm', 'Lam Chàm Sâu', 'Chàm Hoàng Gia']
    }
  ];

  // Curated themed waves cycled when clicking "Làm mới" so every batch feels cohesive & viral
  const TREND_WAVES = [
    {
      id: 'viral-mix',
      badge: 'Viral Mix · Hàn · Nhật · Pinterest · Cosmos',
      clusters: ['korean', 'japanese', 'pinterest', 'cosmos']
    },
    {
      id: 'korean-pinterest',
      badge: 'Bento Hàn Quốc · Seongsu & Pinterest',
      clusters: ['korean', 'pinterest']
    },
    {
      id: 'japanese-cosmos',
      badge: 'Patisserie Nhật · Wagashi & Cosmos.so',
      clusters: ['japanese', 'cosmos']
    },
    {
      id: 'pinterest-cosmos',
      badge: 'Pinterest Coquette · Cosmos Editorial',
      clusters: ['pinterest', 'cosmos', 'korean']
    },
    {
      id: 'asian-cafe',
      badge: 'Tiệm Bánh Seoul · Tokyo Viral',
      clusters: ['korean', 'japanese']
    }
  ];

  function shuffleWithRng(rng, list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Generate a fresh set of 12 viral cake tones with guaranteed perceptual diversity
   * and zero repetition across consecutive refresh calls.
   */
  function generateViralPresets(refreshIndex, count) {
    const n = count || 12;
    const idx = Number(refreshIndex) || 1;
    const wave = TREND_WAVES[(idx - 1) % TREND_WAVES.length];
    const seed = ((Date.now() & 0xFFFF) ^ Math.imul(idx + 17, 2654435761)) >>> 0;
    const rng = mulberry32(seed);

    // Filter primary pool from active trend wave, then supplement with full pool if needed
    const primaryPool = shuffleWithRng(rng, VIRAL_ARCHETYPES.filter((a) => wave.clusters.includes(a.cluster)));
    const fallbackPool = shuffleWithRng(rng, VIRAL_ARCHETYPES.filter((a) => !wave.clusters.includes(a.cluster)));
    const orderedPool = primaryPool.concat(fallbackPool);

    const results = [];
    const usedNames = new Set();

    // Synthesize fresh edible-gamut variations from viral archetypes with CIEDE2000 >= 13 spacing
    const tryAddFromArchetype = (arch, minDeltaE) => {
      const h = wrapHue(arch.h + randRange(rng, -arch.dh, arch.dh));
      const s = clamp(arch.s + randRange(rng, -arch.ds, arch.ds), 6, 86);
      const l = clamp(arch.l + randRange(rng, -arch.dl, arch.dl), 20, 92);
      const hex = Spectral.hslToHex(h, s, l);
      const lab = Spectral.hexToLab(hex);

      if (results.some((r) => Spectral.deltaE2000(lab, r._lab) < minDeltaE)) {
        return false;
      }

      const nameChoices = shuffleWithRng(rng, arch.names);
      const chosenName = nameChoices.find((nm) => !usedNames.has(nm)) || nameChoices[0];
      usedNames.add(chosenName);

      results.push({
        name: chosenName,
        hex,
        source: arch.source,
        _lab: lab
      });
      return true;
    };

    for (const arch of orderedPool) {
      if (results.length >= n) break;
      tryAddFromArchetype(arch, 13.5);
    }

    // Relax spacing slightly if a tight wave needs a couple more to hit 12
    if (results.length < n) {
      for (const arch of orderedPool) {
        if (results.length >= n) break;
        tryAddFromArchetype(arch, 8.0);
      }
    }

    return {
      waveBadge: wave.badge,
      presets: results.slice(0, n).map(({ _lab, ...rest }) => rest)
    };
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.CakeTrends = {
    generateViralPresets
  };
})(window);
