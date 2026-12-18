/**
 * Generative Semantic Color Synthesizer & Design Color-Theory Harmony Engine
 * - Accepts ANY arbitrary Vietnamese/English color description or HEX code
 * - Procedurally synthesizes 2-5 matching colors using compositional HSL distributions,
 *   fuzzy matching (handles typos like "burgandy"), and phonetic-spectral hashing
 * - Generates 6 mathematical design color harmonies with freshly composed Mood, Vibe,
 *   and 60-30-10 cake-decorating guidance (zero hardcoded repetition)
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;
  const Namer = global.ColorLab.Namer;

  // =========================================================================
  // Math, Seeded PRNG & Fuzzy String Utilities
  // =========================================================================
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function wrapHue(h) {
    return ((h % 360) + 360) % 360;
  }

  function hslToHex(h, s, l) {
    return Spectral.hslToHex(wrapHue(h), clamp(s, 0, 100), clamp(l, 4, 98));
  }

  function hexToHsl(hex) {
    const [r, g, b] = Spectral.hexToRgb(hex);
    return Spectral.rgbToHsl(r, g, b);
  }

  function stripVietnamese(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9#\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fnv1a(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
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

  function pickUnique(rng, arr, count) {
    const pool = arr.slice();
    const out = [];
    while (out.length < count && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const al = a.length;
    const bl = b.length;
    if (Math.abs(al - bl) > 2) return 3;
    const dp = new Array(bl + 1);
    for (let j = 0; j <= bl; j++) dp[j] = j;
    for (let i = 1; i <= al; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= bl; j++) {
        const temp = dp[j];
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
        prev = temp;
      }
    }
    return dp[bl];
  }

  // =========================================================================
  // Compositional Semantic Knowledge Base (Parametric Distributions, NOT Fixed Lists)
  // layers: array of { h, s, l, dh, ds, dl, role } describing natural tonal facets
  // =========================================================================
  const CONCEPTS = [
    // ---- Bakery, Pastry & Drinks ----
    {
      keys: ['tiramisu', 'banh tiramisu'],
      label: 'Tiramisu',
      layers: [
        { h: 25, s: 44, l: 30, dh: 7, ds: 10, dl: 6, role: 'Bột cacao phủ mặt' },
        { h: 28, s: 38, l: 48, dh: 8, ds: 10, dl: 7, role: 'Cà phê espresso thấm cốt' },
        { h: 37, s: 46, l: 74, dh: 7, ds: 10, dl: 6, role: 'Bánh sampa nướng vàng' },
        { h: 42, s: 42, l: 91, dh: 6, ds: 10, dl: 4, role: 'Kem mascarpone béo mịn' },
        { h: 22, s: 42, l: 19, dh: 6, ds: 8, dl: 4, role: 'Đậm vị espresso rang' }
      ]
    },
    {
      keys: ['matcha', 'tra xanh', 'uji matcha', 'green tea', 'bot tra xanh'],
      label: 'Matcha',
      layers: [
        { h: 86, s: 34, l: 47, dh: 9, ds: 10, dl: 7, role: 'Matcha Uji nguyên chất' },
        { h: 82, s: 32, l: 64, dh: 9, ds: 10, dl: 6, role: 'Matcha latte sữa béo' },
        { h: 94, s: 34, l: 33, dh: 8, ds: 9, dl: 6, role: 'Lá trà tencha đậm vị' },
        { h: 74, s: 34, l: 79, dh: 8, ds: 10, dl: 5, role: 'Kem bọt matcha nhạt' },
        { h: 66, s: 26, l: 42, dh: 9, ds: 8, dl: 6, role: 'Hậu vị trà rang nhẹ' }
      ]
    },
    {
      keys: ['do ruou', 'ruou vang', 'vang do', 'burgundy', 'bordeaux', 'merlot', 'wine', 'cabernet', 'maroon', 'do do', 'do tham'],
      label: 'Đỏ rượu Burgundy',
      layers: [
        { h: 346, s: 58, l: 27, dh: 8, ds: 10, dl: 5, role: 'Rượu vang đỏ cổ điển' },
        { h: 352, s: 56, l: 37, dh: 7, ds: 10, dl: 6, role: 'Ánh ruby trong ly vang' },
        { h: 336, s: 46, l: 21, dh: 8, ds: 10, dl: 5, role: 'Vang ủ lâu năm sâu lắng' },
        { h: 344, s: 36, l: 48, dh: 8, ds: 9, dl: 6, role: 'Kem vang hồng trầm' },
        { h: 356, s: 48, l: 31, dh: 7, ds: 9, dl: 5, role: 'Đỏ mận nhung sang trọng' }
      ]
    },
    {
      keys: ['red velvet', 'do nhung', 'velvet'],
      label: 'Red Velvet',
      layers: [
        { h: 352, s: 68, l: 36, dh: 6, ds: 9, dl: 6, role: 'Cốt bánh nhung đỏ' },
        { h: 348, s: 62, l: 26, dh: 7, ds: 9, dl: 5, role: 'Đỏ cacao trầm ấm' },
        { h: 355, s: 64, l: 48, dh: 6, ds: 10, dl: 6, role: 'Kem dâu nhung rực rỡ' },
        { h: 40, s: 40, l: 93, dh: 6, ds: 10, dl: 3, role: 'Kem phô mai trắng ngà' },
        { h: 345, s: 42, l: 62, dh: 7, ds: 9, dl: 6, role: 'Hồng nhung dịu nhẹ' }
      ]
    },
    {
      keys: ['tra sua', 'milk tea', 'boba', 'hong tra sua', 'duong den', 'oolong'],
      label: 'Trà sữa',
      layers: [
        { h: 30, s: 34, l: 67, dh: 7, ds: 9, dl: 6, role: 'Trà sữa truyền thống' },
        { h: 27, s: 38, l: 55, dh: 7, ds: 9, dl: 6, role: 'Hồng trà sữa nướng' },
        { h: 35, s: 34, l: 80, dh: 6, ds: 9, dl: 5, role: 'Kem cheese béo nhẹ' },
        { h: 24, s: 48, l: 35, dh: 7, ds: 10, dl: 6, role: 'Siro đường đen caramel' },
        { h: 32, s: 25, l: 46, dh: 7, ds: 8, dl: 6, role: 'Trà ô long rang trầm' }
      ]
    },
    {
      keys: ['socola', 'chocolate', 'choco', 'cacao', 'cocoa', 'ganache', 'brownie', 'mocha'],
      label: 'Socola & Cacao',
      layers: [
        { h: 22, s: 44, l: 23, dh: 7, ds: 10, dl: 5, role: 'Socola đen ganache' },
        { h: 25, s: 48, l: 36, dh: 7, ds: 10, dl: 6, role: 'Socola sữa ngọt ngào' },
        { h: 27, s: 36, l: 50, dh: 7, ds: 9, dl: 6, role: 'Mousse mocha mịn màng' },
        { h: 30, s: 32, l: 68, dh: 7, ds: 9, dl: 6, role: 'Kem cacao pha sữa' },
        { h: 18, s: 38, l: 16, dh: 6, ds: 8, dl: 4, role: 'Cacao nguyên chất 75%' }
      ]
    },
    {
      keys: ['ca phe', 'coffee', 'espresso', 'latte', 'cappuccino', 'bac xiu'],
      label: 'Cà phê Latte',
      layers: [
        { h: 24, s: 40, l: 26, dh: 7, ds: 10, dl: 6, role: 'Espresso đậm đà' },
        { h: 28, s: 34, l: 54, dh: 7, ds: 9, dl: 6, role: 'Cà phê latte muối' },
        { h: 33, s: 35, l: 74, dh: 6, ds: 9, dl: 5, role: 'Bạc xỉu kem sữa' },
        { h: 26, s: 42, l: 40, dh: 7, ds: 9, dl: 6, role: 'Cappuccino rang vừa' },
        { h: 38, s: 32, l: 88, dh: 6, ds: 8, dl: 4, role: 'Bọt sữa mịn màng' }
      ]
    },
    {
      keys: ['caramel', 'duong thang', 'toffee', 'butterscotch', 'mat ong', 'honey'],
      label: 'Caramel & Mật ong',
      layers: [
        { h: 28, s: 60, l: 44, dh: 7, ds: 10, dl: 6, role: 'Caramel thắng hổ phách' },
        { h: 36, s: 68, l: 53, dh: 7, ds: 10, dl: 6, role: 'Mật ong rừng óng ánh' },
        { h: 33, s: 54, l: 68, dh: 7, ds: 10, dl: 6, role: 'Kem bơ caramel muối' },
        { h: 23, s: 58, l: 33, dh: 6, ds: 10, dl: 5, role: 'Đường cháy đậm vị' },
        { h: 42, s: 58, l: 79, dh: 6, ds: 9, dl: 5, role: 'Bơ mật ong ngọt dịu' }
      ]
    },
    {
      keys: ['khoai mon', 'taro', 'ube'],
      label: 'Khoai môn Taro',
      layers: [
        { h: 272, s: 40, l: 74, dh: 9, ds: 10, dl: 6, role: 'Kem khoai môn sữa' },
        { h: 276, s: 36, l: 61, dh: 9, ds: 10, dl: 6, role: 'Cốt bánh taro mềm' },
        { h: 270, s: 44, l: 45, dh: 10, ds: 10, dl: 6, role: 'Khoai môn tím ube đậm' },
        { h: 278, s: 34, l: 85, dh: 8, ds: 9, dl: 5, role: 'Sữa khoai môn pastel' },
        { h: 286, s: 28, l: 52, dh: 8, ds: 8, dl: 6, role: 'Tím môn khói dịu' }
      ]
    },
    {
      keys: ['dau tay', 'dau', 'strawberry', 'berry', 'mam xoi', 'raspberry', 'anh dao', 'cherry'],
      label: 'Dâu & Quả mọng',
      layers: [
        { h: 350, s: 72, l: 52, dh: 8, ds: 10, dl: 6, role: 'Dâu chín mọng tươi' },
        { h: 342, s: 70, l: 75, dh: 8, ds: 10, dl: 6, role: 'Kem sữa dâu ngọt' },
        { h: 338, s: 64, l: 42, dh: 9, ds: 10, dl: 6, role: 'Mứt mâm xôi đậm vị' },
        { h: 354, s: 74, l: 84, dh: 7, ds: 9, dl: 5, role: 'Hồng dâu pastel mịn' },
        { h: 346, s: 58, l: 33, dh: 7, ds: 9, dl: 5, role: 'Anh đào ngâm siro' }
      ]
    },
    {
      keys: ['viet quat', 'blueberry', 'nho', 'grape', 'man', 'plum'],
      label: 'Việt quất & Mận tím',
      layers: [
        { h: 254, s: 36, l: 44, dh: 12, ds: 10, dl: 6, role: 'Sốt việt quất đậm' },
        { h: 266, s: 34, l: 64, dh: 12, ds: 10, dl: 6, role: 'Kem sữa chua việt quất' },
        { h: 314, s: 40, l: 34, dh: 10, ds: 10, dl: 6, role: 'Mận chín trầm quyến rũ' },
        { h: 258, s: 32, l: 78, dh: 10, ds: 9, dl: 5, role: 'Tím berry phấn nhạt' },
        { h: 244, s: 40, l: 30, dh: 10, ds: 10, dl: 5, role: 'Vỏ việt quất đậm sâu' }
      ]
    },
    {
      keys: ['dao', 'peach', 'mo', 'apricot', 'tra dao'],
      label: 'Đào & Mơ ngọt',
      layers: [
        { h: 18, s: 78, l: 75, dh: 8, ds: 10, dl: 5, role: 'Kem đào sữa ngọt dịu' },
        { h: 24, s: 78, l: 64, dh: 8, ds: 10, dl: 6, role: 'Trà đào cam sả rạng rỡ' },
        { h: 10, s: 72, l: 68, dh: 7, ds: 10, dl: 6, role: 'Má đào hồng phớt' },
        { h: 30, s: 74, l: 82, dh: 7, ds: 9, dl: 4, role: 'Mơ kem sáng mịn' },
        { h: 16, s: 64, l: 54, dh: 8, ds: 10, dl: 6, role: 'Mứt đào ngâm đậm' }
      ]
    },
    {
      keys: ['xoai', 'mango', 'chanh day', 'passion fruit', 'dua', 'pineapple', 'chanh', 'lemon', 'yuzu'],
      label: 'Xoài & Chanh Yuzu',
      layers: [
        { h: 43, s: 88, l: 55, dh: 8, ds: 8, dl: 6, role: 'Mousse xoài chín mọng' },
        { h: 51, s: 86, l: 64, dh: 8, ds: 8, dl: 6, role: 'Chanh Yuzu tươi sáng' },
        { h: 47, s: 80, l: 79, dh: 7, ds: 10, dl: 5, role: 'Kem chanh bơ dịu mắt' },
        { h: 34, s: 84, l: 49, dh: 7, ds: 9, dl: 6, role: 'Sốt chanh dây đậm đà' },
        { h: 55, s: 76, l: 72, dh: 7, ds: 10, dl: 6, role: 'Kem trứng tươi sáng' }
      ]
    },
    {
      keys: ['pistachio', 'hat de cuoi', 'bo', 'avocado', 'com', 'la dua', 'pandan'],
      label: 'Pistachio & Lá dứa',
      layers: [
        { h: 88, s: 38, l: 63, dh: 10, ds: 10, dl: 6, role: 'Kem hạt dẻ cười Ý' },
        { h: 98, s: 44, l: 54, dh: 10, ds: 10, dl: 6, role: 'Lá dứa cốm non thơm' },
        { h: 82, s: 42, l: 74, dh: 9, ds: 10, dl: 5, role: 'Sinh tố bơ sữa mịn' },
        { h: 104, s: 36, l: 42, dh: 10, ds: 10, dl: 6, role: 'Cốt lá dứa đậm màu' },
        { h: 78, s: 34, l: 83, dh: 8, ds: 9, dl: 4, role: 'Kem pistachio pastel' }
      ]
    },
    {
      keys: ['dau biec', 'butterfly pea', 'hoa dau biec'],
      label: 'Hoa đậu biếc',
      layers: [
        { h: 222, s: 56, l: 54, dh: 10, ds: 10, dl: 6, role: 'Trà hoa đậu biếc tự nhiên' },
        { h: 214, s: 56, l: 74, dh: 10, ds: 10, dl: 6, role: 'Kem đậu biếc sữa tươi' },
        { h: 232, s: 54, l: 38, dh: 10, ds: 10, dl: 6, role: 'Chiết xuất đậu biếc đậm' },
        { h: 254, s: 46, l: 58, dh: 10, ds: 10, dl: 6, role: 'Đậu biếc pha chanh tím' },
        { h: 210, s: 48, l: 85, dh: 8, ds: 9, dl: 4, role: 'Sương xanh đậu biếc' }
      ]
    },
    {
      keys: ['vani', 'vanilla', 'kem bo', 'buttercream', 'sua', 'milk', 'kem', 'cream', 'custard', 'banh quy', 'cookie', 'biscuit', 'hanh nhan', 'almond', 'champagne'],
      label: 'Vani & Kem bơ',
      layers: [
        { h: 42, s: 48, l: 93, dh: 7, ds: 14, dl: 3, role: 'Kem tươi vani tinh khôi' },
        { h: 43, s: 64, l: 85, dh: 7, ds: 12, dl: 4, role: 'Kem bơ đánh bông ấm' },
        { h: 37, s: 44, l: 78, dh: 7, ds: 10, dl: 5, role: 'Hạnh nhân & champagne' },
        { h: 35, s: 46, l: 69, dh: 7, ds: 10, dl: 5, role: 'Bánh quy bơ Pháp nướng' },
        { h: 45, s: 32, l: 96, dh: 6, ds: 10, dl: 2, role: 'Trắng sữa thanh thoát' }
      ]
    },
    {
      keys: ['oreo', 'me den', 'sesame', 'than tre', 'charcoal'],
      label: 'Mè đen & Than tre',
      layers: [
        { h: 245, s: 6, l: 22, dh: 15, ds: 5, dl: 5, role: 'Than tre & bánh Oreo đen' },
        { h: 240, s: 5, l: 42, dh: 15, ds: 5, dl: 6, role: 'Kem mè đen rang mịn' },
        { h: 230, s: 6, l: 66, dh: 15, ds: 5, dl: 6, role: 'Kem cookies & cream' },
        { h: 40, s: 22, l: 92, dh: 10, ds: 8, dl: 3, role: 'Nhân kem vani tương phản' },
        { h: 250, s: 8, l: 32, dh: 15, ds: 5, dl: 5, role: 'Xám than hiện đại' }
      ]
    },
    {
      keys: ['bi do', 'bi ngo', 'pumpkin', 'que', 'cinnamon', 'gung', 'ginger', 'gach', 'terracotta', 'cam dat', 'gi set', 'rust'],
      label: 'Cam đất & Bí ngô',
      layers: [
        { h: 16, s: 54, l: 52, dh: 8, ds: 10, dl: 6, role: 'Cam đất Terracotta chuẩn' },
        { h: 26, s: 68, l: 49, dh: 8, ds: 10, dl: 6, role: 'Bí ngô nướng ấm nồng' },
        { h: 14, s: 56, l: 38, dh: 7, ds: 10, dl: 5, role: 'Gỉ sét & quế hồi trầm' },
        { h: 22, s: 48, l: 68, dh: 8, ds: 10, dl: 6, role: 'Đất nung pha kem dịu' },
        { h: 10, s: 48, l: 44, dh: 7, ds: 9, dl: 5, role: 'Đỏ gạch vintage' }
      ]
    },

    // ---- Botanical, Flowers & Nature ----
    {
      keys: ['hoa hong', 'rose', 'hong dat', 'dusty rose', 'canh sen', 'sen', 'lotus', 'mau don', 'peony'],
      label: 'Hoa hồng & Cánh sen',
      layers: [
        { h: 350, s: 36, l: 66, dh: 9, ds: 10, dl: 6, role: 'Hồng đất cưới thanh lịch' },
        { h: 345, s: 54, l: 77, dh: 8, ds: 10, dl: 5, role: 'Cánh mẫu đơn phấn mịn' },
        { h: 344, s: 36, l: 54, dh: 9, ds: 10, dl: 6, role: 'Cánh sen trầm lãng mạn' },
        { h: 352, s: 48, l: 86, dh: 8, ds: 9, dl: 4, role: 'Hồng sương sớm mong manh' },
        { h: 340, s: 38, l: 42, dh: 9, ds: 9, dl: 5, role: 'Hoa hồng khô cổ điển' }
      ]
    },
    {
      keys: ['anh dao', 'sakura', 'cherry blossom'],
      label: 'Hoa anh đào Sakura',
      layers: [
        { h: 346, s: 66, l: 84, dh: 7, ds: 10, dl: 5, role: 'Cánh sakura phấn mỏng' },
        { h: 342, s: 62, l: 74, dh: 8, ds: 10, dl: 6, role: 'Hồng anh đào ngọt ngào' },
        { h: 352, s: 52, l: 91, dh: 6, ds: 10, dl: 3, role: 'Sương hoa đào đầu xuân' },
        { h: 338, s: 48, l: 62, dh: 8, ds: 10, dl: 6, role: 'Nhụy hoa anh đào đậm' },
        { h: 12, s: 44, l: 82, dh: 7, ds: 9, dl: 5, role: 'Hồng đào ấm nắng xuân' }
      ]
    },
    {
      keys: ['oai huong', 'lavender', 'tu dinh huong', 'lilac', 'cam tu cau', 'hydrangea'],
      label: 'Oải hương & Lilac',
      layers: [
        { h: 268, s: 42, l: 78, dh: 10, ds: 10, dl: 5, role: 'Oải hương Pháp mộng mơ' },
        { h: 276, s: 42, l: 66, dh: 10, ds: 10, dl: 6, role: 'Tử đinh hương dịu dàng' },
        { h: 256, s: 38, l: 55, dh: 10, ds: 10, dl: 6, role: 'Cẩm tú cầu xanh tím' },
        { h: 270, s: 34, l: 87, dh: 9, ds: 9, dl: 4, role: 'Tím sương pastel nhẹ' },
        { h: 282, s: 30, l: 46, dh: 9, ds: 9, dl: 6, role: 'Oải hương khô trầm lắng' }
      ]
    },
    {
      keys: ['bac ha', 'mint', 'tiffany', 'bot bien', 'seafoam'],
      label: 'Bạc hà & Tiffany',
      layers: [
        { h: 158, s: 48, l: 76, dh: 10, ds: 10, dl: 5, role: 'Kem bạc hà mát lạnh' },
        { h: 173, s: 46, l: 64, dh: 9, ds: 10, dl: 6, role: 'Xanh Tiffany sang trọng' },
        { h: 164, s: 42, l: 85, dh: 9, ds: 10, dl: 4, role: 'Bọt biển pastel dịu nhẹ' },
        { h: 176, s: 46, l: 48, dh: 9, ds: 10, dl: 6, role: 'Ngọc bạc hà đậm nét' },
        { h: 148, s: 38, l: 68, dh: 10, ds: 9, dl: 6, role: 'Lá bạc hà tươi mát' }
      ]
    },
    {
      keys: ['sage', 'xo thom', 'bach dan', 'eucalyptus', 'reu', 'moss', 'rung', 'forest', 'thong', 'pine', 'o liu', 'olive'],
      label: 'Xanh Sage & Rừng thông',
      layers: [
        { h: 104, s: 18, l: 60, dh: 12, ds: 8, dl: 6, role: 'Xanh Sage bánh cưới' },
        { h: 128, s: 22, l: 48, dh: 12, ds: 9, dl: 6, role: 'Lá bạch đàn dịu mắt' },
        { h: 86, s: 28, l: 38, dh: 12, ds: 9, dl: 6, role: 'Xanh ô-liu & rêu rừng' },
        { h: 146, s: 36, l: 28, dh: 12, ds: 10, dl: 6, role: 'Rừng thông đậm cổ điển' },
        { h: 112, s: 18, l: 75, dh: 10, ds: 8, dl: 5, role: 'Sage pha kem sương' }
      ]
    },
    {
      keys: ['bien', 'ocean', 'sea', 'song', 'wave', 'nhiet doi', 'tropical', 'maldives', 'phu quoc'],
      label: 'Biển xanh & Sóng',
      layers: [
        { h: 192, s: 66, l: 50, dh: 10, ds: 10, dl: 6, role: 'Nước biển xanh ngọc' },
        { h: 182, s: 52, l: 72, dh: 10, ds: 10, dl: 6, role: 'Sóng nông trong vắt' },
        { h: 212, s: 62, l: 32, dh: 10, ds: 10, dl: 6, role: 'Đại dương sâu thẳm' },
        { h: 176, s: 44, l: 85, dh: 8, ds: 10, dl: 4, role: 'Bọt sóng trắng xanh' },
        { h: 38, s: 44, l: 80, dh: 7, ds: 10, dl: 5, role: 'Cát biển nắng ấm' }
      ]
    },
    {
      keys: ['hoang hon', 'sunset', 'binh minh', 'sunrise', 'chieu ta', 'dawn', 'chay nang'],
      label: 'Hoàng hôn & Bình minh',
      layers: [
        { h: 16, s: 82, l: 62, dh: 9, ds: 10, dl: 6, role: 'Nắng cam chân trời' },
        { h: 344, s: 66, l: 65, dh: 9, ds: 10, dl: 6, role: 'Mây hồng hoàng hôn' },
        { h: 38, s: 84, l: 68, dh: 8, ds: 9, dl: 6, role: 'Ánh vàng mật chiều tà' },
        { h: 288, s: 36, l: 48, dh: 12, ds: 10, dl: 6, role: 'Chạng vạng tím dịu' },
        { h: 4, s: 72, l: 54, dh: 8, ds: 10, dl: 6, role: 'Ráng đỏ ấm rực' }
      ]
    },
    {
      keys: ['bau troi', 'troi', 'sky', 'may', 'cloud', 'thien thanh'],
      label: 'Bầu trời & Mây',
      layers: [
        { h: 204, s: 68, l: 68, dh: 9, ds: 10, dl: 6, role: 'Xanh trời trong vắt' },
        { h: 206, s: 64, l: 83, dh: 8, ds: 10, dl: 5, role: 'Xanh mây baby dịu' },
        { h: 214, s: 58, l: 52, dh: 9, ds: 10, dl: 6, role: 'Trời cao ban trưa' },
        { h: 210, s: 26, l: 92, dh: 8, ds: 8, dl: 3, role: 'Mây trắng phớt xanh' },
        { h: 218, s: 34, l: 62, dh: 8, ds: 9, dl: 6, role: 'Trời chiều xanh khói' }
      ]
    },
    {
      keys: ['ngan ha', 'galaxy', 'vu tru', 'dem', 'night', 'midnight', 'sao', 'star', 'trang', 'moon'],
      label: 'Đêm sao & Ngân hà',
      layers: [
        { h: 230, s: 56, l: 24, dh: 10, ds: 10, dl: 5, role: 'Đêm navy sâu thẳm' },
        { h: 268, s: 48, l: 38, dh: 12, ds: 10, dl: 6, role: 'Tinh vân tím huyền bí' },
        { h: 208, s: 54, l: 42, dh: 10, ds: 10, dl: 6, role: 'Ánh xanh dải ngân hà' },
        { h: 318, s: 48, l: 52, dh: 12, ds: 10, dl: 6, role: 'Bụi sao hồng tím' },
        { h: 48, s: 62, l: 82, dh: 8, ds: 10, dl: 5, role: 'Ánh trăng vàng nhạt' }
      ]
    },
    {
      keys: ['san ho', 'coral', 'salmon', 'ca hoi'],
      label: 'San hô Coral',
      layers: [
        { h: 10, s: 82, l: 66, dh: 8, ds: 10, dl: 6, role: 'San hô tươi rạng rỡ' },
        { h: 356, s: 72, l: 71, dh: 7, ds: 10, dl: 5, role: 'Hồng san hô ngọt ngào' },
        { h: 18, s: 76, l: 77, dh: 7, ds: 9, dl: 5, role: 'Kem san hô đào sáng' },
        { h: 6, s: 70, l: 54, dh: 7, ds: 10, dl: 6, role: 'San hô đỏ đậm ấm' },
        { h: 14, s: 56, l: 62, dh: 8, ds: 9, dl: 6, role: 'San hô đất dịu mắt' }
      ]
    },
    {
      keys: ['ngoc bich', 'emerald', 'jade', 'mong ket', 'teal', 'co vit', 'turquoise', 'ngoc lam'],
      label: 'Ngọc bích & Mòng két',
      layers: [
        { h: 162, s: 54, l: 36, dh: 10, ds: 10, dl: 6, role: 'Ngọc bích quý phái' },
        { h: 182, s: 62, l: 32, dh: 10, ds: 10, dl: 6, role: 'Xanh cổ vịt mòng két' },
        { h: 174, s: 54, l: 52, dh: 10, ds: 10, dl: 6, role: 'Ngọc lam sáng hiện đại' },
        { h: 168, s: 44, l: 70, dh: 10, ds: 10, dl: 6, role: 'Cẩm thạch pha sữa' },
        { h: 188, s: 54, l: 24, dh: 9, ds: 10, dl: 5, role: 'Mòng két sâu sang trọng' }
      ]
    },
    {
      keys: ['vang kim', 'gold', 'ho phach', 'amber', 'dong', 'copper', 'bronze', 'mu tat', 'mustard', 'nghe', 'turmeric'],
      label: 'Vàng mật & Hổ phách',
      layers: [
        { h: 42, s: 62, l: 50, dh: 7, ds: 10, dl: 6, role: 'Vàng mù tạt retro' },
        { h: 35, s: 70, l: 46, dh: 7, ds: 10, dl: 6, role: 'Hổ phách ấm sâu' },
        { h: 45, s: 64, l: 66, dh: 7, ds: 10, dl: 6, role: 'Vàng champagne sang' },
        { h: 28, s: 54, l: 42, dh: 7, ds: 9, dl: 5, role: 'Ánh đồng cổ điển' },
        { h: 47, s: 62, l: 79, dh: 6, ds: 9, dl: 5, role: 'Vàng bơ dịu nhẹ' }
      ]
    },

    // ---- Seasonal & Occasion Themes ----
    {
      keys: ['giang sinh', 'noel', 'christmas', 'xmas'],
      label: 'Giáng sinh Noel',
      layers: [
        { h: 354, s: 70, l: 38, dh: 6, ds: 10, dl: 6, role: 'Đỏ Giáng sinh ấm áp' },
        { h: 146, s: 44, l: 26, dh: 10, ds: 10, dl: 6, role: 'Xanh cây thông Noel' },
        { h: 42, s: 62, l: 62, dh: 7, ds: 10, dl: 6, role: 'Vàng chuông ánh kim' },
        { h: 40, s: 34, l: 93, dh: 6, ds: 10, dl: 3, role: 'Kem tuyết trắng mịn' },
        { h: 24, s: 48, l: 40, dh: 7, ds: 9, dl: 5, role: 'Bánh gừng quế nướng' }
      ]
    },
    {
      keys: ['tet', 'lunar', 'nam moi', 'mua xuan', 'spring'],
      label: 'Xuân & Tết rực rỡ',
      layers: [
        { h: 356, s: 76, l: 46, dh: 7, ds: 9, dl: 6, role: 'Đỏ may mắn rạng rỡ' },
        { h: 45, s: 86, l: 58, dh: 7, ds: 8, dl: 6, role: 'Vàng hoa mai rực nắng' },
        { h: 346, s: 68, l: 77, dh: 7, ds: 10, dl: 5, role: 'Hồng hoa đào đầu xuân' },
        { h: 98, s: 42, l: 58, dh: 10, ds: 10, dl: 6, role: 'Lộc non xuân mới' },
        { h: 38, s: 54, l: 88, dh: 7, ds: 10, dl: 4, role: 'Kem lụa vàng nhạt' }
      ]
    },
    {
      keys: ['mua thu', 'autumn', 'fall', 'da lat'],
      label: 'Mùa thu ấm áp',
      layers: [
        { h: 20, s: 58, l: 48, dh: 8, ds: 10, dl: 6, role: 'Lá phong cam đất' },
        { h: 40, s: 58, l: 54, dh: 8, ds: 10, dl: 6, role: 'Vàng mù tạt nắng thu' },
        { h: 28, s: 38, l: 38, dh: 8, ds: 9, dl: 6, role: 'Hạt dẻ rang trầm ấm' },
        { h: 86, s: 24, l: 46, dh: 10, ds: 8, dl: 6, role: 'Rêu thu dịu mắt' },
        { h: 36, s: 38, l: 82, dh: 7, ds: 9, dl: 5, role: 'Kem yến mạch ấm' }
      ]
    },
    {
      keys: ['mua dong', 'winter', 'tuyet', 'snow', 'bang', 'ice'],
      label: 'Mùa đông băng tuyết',
      layers: [
        { h: 206, s: 42, l: 82, dh: 10, ds: 10, dl: 5, role: 'Xanh băng sương lạnh' },
        { h: 214, s: 28, l: 60, dh: 10, ds: 9, dl: 6, role: 'Xanh khói mùa đông' },
        { h: 222, s: 42, l: 34, dh: 10, ds: 10, dl: 6, role: 'Đêm đông trầm sâu' },
        { h: 215, s: 18, l: 93, dh: 8, ds: 8, dl: 3, role: 'Tuyết trắng thanh khiết' },
        { h: 252, s: 22, l: 74, dh: 10, ds: 8, dl: 5, role: 'Bạc oải hương lạnh' }
      ]
    },
    {
      keys: ['mua he', 'summer'],
      label: 'Mùa hè rực nắng',
      layers: [
        { h: 46, s: 86, l: 62, dh: 8, ds: 8, dl: 6, role: 'Vàng nắng hè chói chang' },
        { h: 12, s: 82, l: 64, dh: 8, ds: 9, dl: 6, role: 'San hô biển rực rỡ' },
        { h: 186, s: 64, l: 56, dh: 10, ds: 10, dl: 6, role: 'Xanh hồ bơi mát lành' },
        { h: 346, s: 72, l: 72, dh: 8, ds: 10, dl: 6, role: 'Hồng dưa hấu ngọt mát' },
        { h: 146, s: 52, l: 68, dh: 10, ds: 10, dl: 6, role: 'Bạc hà giải nhiệt' }
      ]
    },
    {
      keys: ['cuoi', 'wedding', 'bridal', 'co dau'],
      label: 'Bánh cưới thanh lịch',
      layers: [
        { h: 38, s: 36, l: 94, dh: 6, ds: 10, dl: 3, role: 'Trắng ngà váy cưới' },
        { h: 350, s: 34, l: 72, dh: 8, ds: 9, dl: 6, role: 'Hồng đất lãng mạn' },
        { h: 108, s: 18, l: 62, dh: 10, ds: 8, dl: 6, role: 'Lá sage tinh tế' },
        { h: 36, s: 44, l: 82, dh: 7, ds: 10, dl: 4, role: 'Champagne nhẹ nhàng' },
        { h: 210, s: 26, l: 64, dh: 8, ds: 8, dl: 6, role: 'Xanh khói cổ điển' }
      ]
    },
    {
      keys: ['han quoc', 'korean', 'bento', 'macaron'],
      label: 'Bento Hàn Quốc',
      layers: [
        { h: 48, s: 74, l: 82, dh: 8, ds: 10, dl: 5, role: 'Vàng bơ bento trendy' },
        { h: 346, s: 64, l: 82, dh: 8, ds: 10, dl: 5, role: 'Hồng phấn sữa dịu' },
        { h: 204, s: 60, l: 82, dh: 9, ds: 10, dl: 5, role: 'Xanh mây Hàn Quốc' },
        { h: 272, s: 44, l: 82, dh: 9, ds: 10, dl: 5, role: 'Tím khoai môn sữa' },
        { h: 96, s: 36, l: 78, dh: 10, ds: 9, dl: 5, role: 'Xanh bơ sữa mềm' }
      ]
    },

    // ---- Base Color Families (VN + EN) ----
    {
      keys: ['do', 'red', 'crimson', 'scarlet', 'ruby'],
      label: 'Đỏ',
      layers: [
        { h: 356, s: 74, l: 46, dh: 8, ds: 10, dl: 6, role: 'Đỏ chuẩn rực rỡ' },
        { h: 350, s: 68, l: 35, dh: 8, ds: 10, dl: 6, role: 'Đỏ ruby trầm sâu' },
        { h: 4, s: 74, l: 54, dh: 7, ds: 10, dl: 6, role: 'Đỏ cam ấm áp' },
        { h: 352, s: 58, l: 62, dh: 8, ds: 10, dl: 6, role: 'Đỏ dâu pha kem' },
        { h: 344, s: 60, l: 28, dh: 8, ds: 10, dl: 5, role: 'Đỏ mận đậm sang' }
      ]
    },
    {
      keys: ['hong', 'pink', 'blush', 'rose', 'magenta', 'fuchsia'],
      label: 'Hồng',
      layers: [
        { h: 344, s: 68, l: 74, dh: 9, ds: 10, dl: 6, role: 'Hồng phấn ngọt ngào' },
        { h: 350, s: 42, l: 66, dh: 9, ds: 10, dl: 6, role: 'Hồng đất dịu mắt' },
        { h: 336, s: 70, l: 58, dh: 9, ds: 10, dl: 6, role: 'Hồng macaron tươi' },
        { h: 348, s: 64, l: 85, dh: 8, ds: 9, dl: 4, role: 'Hồng kẹo bông mịn' },
        { h: 332, s: 54, l: 45, dh: 9, ds: 10, dl: 6, role: 'Hồng quả mọng đậm' }
      ]
    },
    {
      keys: ['cam', 'orange', 'tangerine'],
      label: 'Cam',
      layers: [
        { h: 24, s: 82, l: 56, dh: 8, ds: 9, dl: 6, role: 'Cam quýt tươi sáng' },
        { h: 18, s: 74, l: 68, dh: 8, ds: 10, dl: 6, role: 'Cam đào sữa mềm' },
        { h: 16, s: 58, l: 48, dh: 8, ds: 10, dl: 6, role: 'Cam cháy đất nung' },
        { h: 30, s: 78, l: 76, dh: 7, ds: 9, dl: 5, role: 'Kem cam mơ nhẹ' },
        { h: 20, s: 68, l: 40, dh: 7, ds: 10, dl: 5, role: 'Cam bí ngô đậm' }
      ]
    },
    {
      keys: ['vang', 'yellow', 'sunny'],
      label: 'Vàng',
      layers: [
        { h: 48, s: 84, l: 64, dh: 8, ds: 9, dl: 6, role: 'Vàng tươi rạng rỡ' },
        { h: 46, s: 74, l: 80, dh: 7, ds: 10, dl: 5, role: 'Vàng bơ dịu ngọt' },
        { h: 41, s: 74, l: 52, dh: 7, ds: 10, dl: 6, role: 'Vàng mật ong ấm' },
        { h: 52, s: 72, l: 72, dh: 7, ds: 10, dl: 5, role: 'Kem trứng custard' },
        { h: 43, s: 56, l: 46, dh: 7, ds: 9, dl: 6, role: 'Vàng mù tạt cổ điển' }
      ]
    },
    {
      keys: ['xanh la', 'xanh luc', 'green', 'la cay', 'leaf'],
      label: 'Xanh lá',
      layers: [
        { h: 124, s: 44, l: 48, dh: 12, ds: 10, dl: 6, role: 'Xanh lá tươi tự nhiên' },
        { h: 102, s: 32, l: 60, dh: 12, ds: 10, dl: 6, role: 'Xanh lá pha kem dịu' },
        { h: 142, s: 40, l: 32, dh: 12, ds: 10, dl: 6, role: 'Xanh lá rừng sâu' },
        { h: 92, s: 42, l: 72, dh: 10, ds: 10, dl: 5, role: 'Xanh cốm non sáng' },
        { h: 116, s: 24, l: 54, dh: 10, ds: 9, dl: 6, role: 'Xanh lá sage vintage' }
      ]
    },
    {
      keys: ['xanh duong', 'xanh lam', 'blue', 'navy', 'cobalt', 'indigo', 'royal blue', 'xanh nuoc bien'],
      label: 'Xanh dương',
      layers: [
        { h: 214, s: 62, l: 54, dh: 10, ds: 10, dl: 6, role: 'Xanh dương thanh mát' },
        { h: 206, s: 62, l: 76, dh: 9, ds: 10, dl: 5, role: 'Xanh trời pastel' },
        { h: 224, s: 58, l: 30, dh: 10, ds: 10, dl: 6, role: 'Xanh navy sang trọng' },
        { h: 212, s: 30, l: 58, dh: 9, ds: 9, dl: 6, role: 'Xanh khói tinh tế' },
        { h: 220, s: 66, l: 42, dh: 9, ds: 10, dl: 6, role: 'Xanh hoàng gia đậm' }
      ]
    },
    {
      keys: ['xanh ngoc', 'cyan', 'aqua', 'xanh'],
      label: 'Xanh ngọc',
      layers: [
        { h: 184, s: 56, l: 52, dh: 12, ds: 10, dl: 6, role: 'Xanh ngọc trong trẻo' },
        { h: 174, s: 48, l: 72, dh: 10, ds: 10, dl: 5, role: 'Xanh ngọc sữa dịu' },
        { h: 192, s: 58, l: 34, dh: 10, ds: 10, dl: 6, role: 'Xanh ngọc đậm sâu' },
        { h: 168, s: 46, l: 82, dh: 9, ds: 10, dl: 4, role: 'Xanh bạc hà sáng' },
        { h: 198, s: 44, l: 58, dh: 10, ds: 9, dl: 6, role: 'Xanh biển dịu mắt' }
      ]
    },
    {
      keys: ['tim', 'purple', 'violet', 'mauve'],
      label: 'Tím',
      layers: [
        { h: 274, s: 46, l: 54, dh: 12, ds: 10, dl: 6, role: 'Tím hoa cà ngọt dịu' },
        { h: 270, s: 42, l: 76, dh: 10, ds: 10, dl: 5, role: 'Tím oải hương pastel' },
        { h: 286, s: 38, l: 36, dh: 12, ds: 10, dl: 6, role: 'Tím mận trầm quyến rũ' },
        { h: 306, s: 26, l: 56, dh: 10, ds: 9, dl: 6, role: 'Tím khói mauve tinh tế' },
        { h: 264, s: 52, l: 44, dh: 10, ds: 10, dl: 6, role: 'Tím việt quất đậm' }
      ]
    },
    {
      keys: ['nau', 'brown', 'beige', 'be', 'taupe', 'khaki', 'tan', 'dat', 'go', 'wood', 'cat', 'sand', 'hat de', 'chestnut'],
      label: 'Nâu & Be đất',
      layers: [
        { h: 28, s: 36, l: 42, dh: 8, ds: 10, dl: 6, role: 'Nâu gỗ ấm mộc mạc' },
        { h: 32, s: 34, l: 64, dh: 8, ds: 9, dl: 6, role: 'Nâu sữa latte dịu' },
        { h: 36, s: 34, l: 79, dh: 7, ds: 9, dl: 5, role: 'Be cát thanh lịch' },
        { h: 24, s: 42, l: 28, dh: 7, ds: 10, dl: 5, role: 'Nâu hạt dẻ đậm sâu' },
        { h: 30, s: 22, l: 52, dh: 8, ds: 8, dl: 6, role: 'Taupe xám nâu sang' }
      ]
    },
    {
      keys: ['xam', 'gray', 'grey', 'bac', 'silver', 'khoi', 'smoke', 'slate', 'da', 'stone'],
      label: 'Xám & Bạc khói',
      layers: [
        { h: 218, s: 8, l: 64, dh: 18, ds: 5, dl: 6, role: 'Xám tro bạc tối giản' },
        { h: 215, s: 10, l: 44, dh: 18, ds: 6, dl: 6, role: 'Xám đá phiến hiện đại' },
        { h: 212, s: 8, l: 80, dh: 16, ds: 5, dl: 5, role: 'Xám sương sớm nhẹ' },
        { h: 32, s: 8, l: 56, dh: 14, ds: 5, dl: 6, role: 'Xám ấm greige tinh tế' },
        { h: 222, s: 10, l: 28, dh: 16, ds: 6, dl: 5, role: 'Xám than chì sắc nét' }
      ]
    },
    {
      keys: ['trang', 'white', 'ivory', 'ngoc trai', 'pearl', 'su'],
      label: 'Trắng & Ngọc trai',
      layers: [
        { h: 40, s: 30, l: 96, dh: 8, ds: 10, dl: 2, role: 'Trắng kem tinh khôi' },
        { h: 38, s: 38, l: 90, dh: 8, ds: 10, dl: 3, role: 'Trắng ngà ivory ấm' },
        { h: 215, s: 18, l: 94, dh: 10, ds: 8, dl: 2, role: 'Trắng sứ ánh mát' },
        { h: 24, s: 26, l: 88, dh: 8, ds: 10, dl: 3, role: 'Trắng ngọc trai phớt' },
        { h: 42, s: 22, l: 84, dh: 8, ds: 9, dl: 4, role: 'Kem sữa dịu mắt' }
      ]
    },
    {
      keys: ['den', 'black', 'ebony', 'obsidian', 'gothic', 'goth'],
      label: 'Đen & Sâu thẳm',
      layers: [
        { h: 240, s: 6, l: 15, dh: 20, ds: 5, dl: 4, role: 'Đen nhung huyền bí' },
        { h: 230, s: 10, l: 24, dh: 20, ds: 6, dl: 5, role: 'Đen than chì sang trọng' },
        { h: 345, s: 14, l: 20, dh: 14, ds: 6, dl: 4, role: 'Đen ánh rượu gothic' },
        { h: 220, s: 12, l: 34, dh: 18, ds: 6, dl: 5, role: 'Xám đen hiện đại' },
        { h: 28, s: 12, l: 22, dh: 14, ds: 6, dl: 4, role: 'Đen espresso ấm' }
      ]
    }
  ];

  // Compositional Modifiers (apply on top of ANY matched concept or generated base)
  const MODIFIERS = [
    { keys: ['pastel', 'phan', 'nhat', 'nhe', 'baby', 'pale', 'soft', 'milky', 'sua', 'bong'], dS: -14, dL: +18, tag: 'dịu nhẹ pastel' },
    { keys: ['sang', 'light', 'bright', 'airy', 'trong'], dS: -4, dL: +14, tag: 'tươi sáng' },
    { keys: ['dam', 'toi', 'sau', 'dark', 'deep', 'rich', 'intense', 'chay', 'roasted'], dS: +6, dL: -16, tag: 'đậm sâu' },
    { keys: ['tram', 'dat', 'bui', 'li', 'vintage', 'retro', 'co dien', 'dusty', 'muted', 'smoky', 'matte', 'ash', 'cu', 'tay'], dS: -20, dL: -4, tag: 'trầm cổ điển' },
    { keys: ['ruc', 'tuoi', 'noi', 'neon', 'vivid', 'vibrant', 'juicy', 'punchy', 'pop'], dS: +22, dL: +2, tag: 'rực rỡ nổi bật' },
    { keys: ['am', 'nong', 'nang', 'warm', 'cozy', 'golden', 'toasted'], shiftHTo: 30, shiftW: 0.22, dS: +4, dL: +2, tag: 'ấm áp' },
    { keys: ['lanh', 'mat', 'cool', 'icy', 'fresh', 'frosty', 'suong'], shiftHTo: 205, shiftW: 0.22, dS: -4, dL: +5, tag: 'mát lành' },
    { keys: ['sang trong', 'luxury', 'royal', 'quy phai', 'tiectoi'], dS: -6, dL: -10, tag: 'sang trọng' },
    { keys: ['ngot', 'ngot ngao', 'sweet', 'cute', 'de thuong', 'cong chua'], dS: +6, dL: +12, tag: 'ngọt ngào' },
    { keys: ['toi gian', 'minimal', 'nordic', 'bac au', 'wabi'], dS: -24, dL: +8, tag: 'tối giản' }
  ];

  // Pre-build flat lookup index for fast exact + fuzzy token matching
  const CONCEPT_KEYS = [];
  for (const c of CONCEPTS) {
    for (const k of c.keys) {
      CONCEPT_KEYS.push({ key: k, words: k.split(' ').length, concept: c });
    }
  }
  CONCEPT_KEYS.sort((a, b) => b.key.length - a.key.length);

  const MOD_KEYS = [];
  for (const m of MODIFIERS) {
    for (const k of m.keys) {
      MOD_KEYS.push({ key: k, words: k.split(' ').length, mod: m });
    }
  }
  MOD_KEYS.sort((a, b) => b.key.length - a.key.length);

  function shiftHueToward(h, target, weight) {
    let diff = ((target - h + 540) % 360) - 180;
    return wrapHue(h + diff * weight);
  }

  function extractSemantics(rawQuery) {
    const norm = stripVietnamese(rawQuery);
    const tokens = norm.split(' ').filter(Boolean);
    const matchedConcepts = [];
    const matchedModifiers = [];
    const usedConceptSet = new Set();
    const usedModSet = new Set();
    const consumedWords = new Set();

    // 1) Phrase-level exact substring match (longest first)
    const lowerRaw = String(rawQuery || '').toLowerCase();
    // Avoid false-positive Vietnamese diacritic collisions (e.g. "sinh nhật" != "nhạt", "mặt trời" != "trời" if needed)
    const blockedKeys = new Set();
    if (lowerRaw.includes('sinh nhật') || lowerRaw.includes('nhật bản')) blockedKeys.add('nhat');

    for (const entry of CONCEPT_KEYS) {
      if (usedConceptSet.has(entry.concept) || blockedKeys.has(entry.key)) continue;
      const entryWords = entry.key.split(' ');
      if (entryWords.every((w) => consumedWords.has(w))) continue;
      const padded = ` ${norm} `;
      if (padded.includes(` ${entry.key} `)) {
        usedConceptSet.add(entry.concept);
        matchedConcepts.push({ concept: entry.concept, weight: 1.0 + entry.words * 0.35, match: entry.key });
        entryWords.forEach((w) => consumedWords.add(w));
      }
    }

    for (const entry of MOD_KEYS) {
      if (usedModSet.has(entry.mod) || blockedKeys.has(entry.key)) continue;
      const entryWords = entry.key.split(' ');
      if (entryWords.every((w) => consumedWords.has(w))) continue;
      const padded = ` ${norm} `;
      if (padded.includes(` ${entry.key} `)) {
        usedModSet.add(entry.mod);
        matchedModifiers.push(entry.mod);
        entryWords.forEach((w) => consumedWords.add(w));
      }
    }

    // 2) Fuzzy single-token match (length >= 5 catches typos like "burgandy" -> "burgundy", "tiramishu" -> "tiramisu", avoids 4-letter VN false hits like "banh" vs "bang")
    for (const tok of tokens) {
      if (tok.length < 5 || consumedWords.has(tok)) continue;
      let bestDist = 3;
      let bestConcept = null;
      let bestKey = '';
      for (const entry of CONCEPT_KEYS) {
        if (entry.words > 1 || entry.key.length < 5 || usedConceptSet.has(entry.concept)) continue;
        const maxAllowed = entry.key.length >= 7 ? 2 : 1;
        const d = levenshtein(tok, entry.key);
        if (d <= maxAllowed && d < bestDist) {
          bestDist = d;
          bestConcept = entry.concept;
          bestKey = entry.key;
        }
      }
      if (bestConcept) {
        usedConceptSet.add(bestConcept);
        matchedConcepts.push({ concept: bestConcept, weight: 0.9, match: bestKey });
        consumedWords.add(tok);
        continue;
      }

      // Fuzzy modifier check
      for (const entry of MOD_KEYS) {
        if (entry.words > 1 || entry.key.length < 5 || usedModSet.has(entry.mod)) continue;
        if (levenshtein(tok, entry.key) <= 1) {
          usedModSet.add(entry.mod);
          matchedModifiers.push(entry.mod);
          consumedWords.add(tok);
          break;
        }
      }
    }

    const unknownTokens = tokens.filter((t) => !consumedWords.has(t) && t.length >= 2);
    return { norm, tokens, matchedConcepts, matchedModifiers, unknownTokens };
  }

  function applyModifiers(h, s, l, modifiers) {
    let nh = h;
    let ns = s;
    let nl = l;
    for (const m of modifiers) {
      if (m.shiftHTo !== undefined) nh = shiftHueToward(nh, m.shiftHTo, m.shiftW || 0.2);
      if (m.dS) ns += m.dS;
      if (m.dL) nl += m.dL;
    }
    return [wrapHue(nh), clamp(ns, 3, 94), clamp(nl, 11, 96)];
  }

  // Phonetic-Spectral fallback synthesizer for ANY arbitrary/poetic/unknown description
  function synthesizeFromArbitraryText(norm, unknownTokens, modifiers, rng) {
    const hash = fnv1a(norm || 'color');
    // Analyze phonetic warmth (a, o, u tend warmer; i, e, y tend cooler)
    let warmVowels = 0;
    let coolVowels = 0;
    for (let i = 0; i < norm.length; i++) {
      const ch = norm[i];
      if ('aou'.includes(ch)) warmVowels++;
      else if ('iey'.includes(ch)) coolVowels++;
    }
    const baseHashHue = (hash % 360);
    const vowelBias = warmVowels > coolVowels ? 28 : (coolVowels > warmVowels ? 215 : baseHashHue);
    const baseHue = shiftHueToward(baseHashHue, vowelBias, 0.28);
    const baseSat = 34 + ((hash >>> 8) % 38); // 34..71 — always tasteful & cake-friendly
    const baseLight = 42 + ((hash >>> 16) % 34); // 42..75

    const roles = [
      'Sắc chủ đạo theo sắc thái mô tả',
      'Biến thể pha kem sáng nhẹ',
      'Tông nhấn đậm có chiều sâu',
      'Sắc phụ hòa sắc tinh tế',
      'Nốt màu chuyển mềm mại'
    ];

    const layers = [
      { h: baseHue, s: baseSat, l: baseLight, dh: 12, ds: 10, dl: 7, role: roles[0] },
      { h: wrapHue(baseHue + randRange(rng, 14, 28)), s: clamp(baseSat - 10, 14, 78), l: clamp(baseLight + 18, 28, 90), dh: 10, ds: 8, dl: 6, role: roles[1] },
      { h: wrapHue(baseHue - randRange(rng, 14, 30)), s: clamp(baseSat + 8, 18, 84), l: clamp(baseLight - 15, 16, 72), dh: 10, ds: 9, dl: 6, role: roles[2] },
      { h: wrapHue(baseHue + randRange(rng, 32, 56)), s: clamp(baseSat - 16, 12, 70), l: clamp(baseLight + 8, 26, 86), dh: 12, ds: 9, dl: 6, role: roles[3] },
      { h: wrapHue(baseHue - randRange(rng, 28, 48)), s: clamp(baseSat - 6, 14, 76), l: clamp(baseLight + 24, 36, 92), dh: 10, ds: 8, dl: 5, role: roles[4] }
    ];

    return layers.map((ly) => {
      const [h, s, l] = applyModifiers(ly.h, ly.s, ly.l, modifiers);
      return { ...ly, h, s, l };
    });
  }

  // Generate 2-5 nuanced baking variations when the user enters a HEX code
  function generateFromHexInput(rawHex, count, seed) {
    const hex = Spectral.normalizeHex(rawHex);
    const [h, s, l] = hexToHsl(hex);
    const rng = mulberry32(fnv1a(`${hex}|${seed}`));

    const candidates = [
      { hex, role: 'Màu gốc từ mã HEX bạn nhập', exact: true },
      {
        hex: hslToHex(h + randRange(rng, -5, 5), clamp(s - randRange(rng, 6, 14), 8, 92), clamp(l + randRange(rng, 12, 20), 22, 94)),
        role: 'Phiên bản pha kem sáng dịu'
      },
      {
        hex: hslToHex(h + randRange(rng, -6, 6), clamp(s + randRange(rng, 4, 12), 10, 94), clamp(l - randRange(rng, 11, 18), 14, 82)),
        role: 'Phiên bản gel đậm sắc hơn'
      },
      {
        hex: hslToHex(h + randRange(rng, 10, 22), clamp(s - randRange(rng, 8, 18), 8, 86), clamp(l + randRange(rng, -4, 7), 18, 90)),
        role: 'Sắc biến tấu lì & trầm mắt'
      },
      {
        hex: hslToHex(h - randRange(rng, 10, 22), clamp(s + randRange(rng, -4, 10), 10, 90), clamp(l + randRange(rng, -6, 10), 18, 90)),
        role: 'Biến thể ánh sắc lân cận'
      }
    ];

    const selected = deduplicateByDeltaE(candidates, count, 6.5);
    return {
      mode: 'hex',
      query: hex,
      interpretation: `Phân tích từ mã ${hex} và sinh ${selected.length} sắc độ bánh kem liên quan (từ sáng dịu đến đậm gel).`,
      matchedTags: [hex, 'Biến thể sắc độ'],
      colors: selected.map(enrichSuggestedColor)
    };
  }

  function deduplicateByDeltaE(candidates, count, minDe) {
    const out = [];
    for (const c of candidates) {
      const lab = Spectral.hexToLab(c.hex);
      const tooClose = out.some((x) => Spectral.deltaE2000(lab, x._lab) < minDe);
      if (!tooClose) {
        out.push({ ...c, _lab: lab });
        if (out.length >= count) break;
      }
    }
    // Fill if strict threshold filtered too many
    for (const c of candidates) {
      if (out.length >= count) break;
      if (!out.some((x) => x.hex === c.hex)) out.push(c);
    }
    return out.slice(0, count).map(({ _lab, ...rest }) => rest);
  }

  function enrichSuggestedColor(item) {
    const named = Namer.nameColor(item.hex, 0);
    const pc = Namer.analyzePersonalColor(item.hex);
    return {
      hex: item.hex,
      name: named.name,
      en: named.en,
      vibe: named.vibe,
      role: item.role,
      exact: Boolean(item.exact),
      personalColor: pc
    };
  }

  /**
   * Main Entry 1: Describe any color / theme / HEX -> 2 to 5 freshly generated matching colors
   */
  function generateFromDescription(rawInput, count, variantSeed) {
    const trimmed = String(rawInput || '').trim();
    const targetCount = clamp(Number(count) || 4, 2, 5);
    const seed = Number(variantSeed) || 0;

    if (!trimmed) {
      return generateFromDescription('tiramisu', targetCount, seed);
    }

    // Check if input is a HEX code
    const maybeHex = Spectral.normalizeHex(trimmed);
    if (maybeHex && /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(trimmed)) {
      return generateFromHexInput(maybeHex, targetCount, seed);
    }

    const sem = extractSemantics(trimmed);
    const rng = mulberry32(fnv1a(`${sem.norm}|seed:${seed}|n:${targetCount}`));
    let candidateLayers = [];

    if (sem.matchedConcepts.length === 1) {
      const base = sem.matchedConcepts[0].concept;
      // Shuffle non-primary layers when seed > 0 so regenerating feels alive & varied
      const layers = base.layers.slice();
      if (seed > 0) {
        const tail = pickUnique(rng, layers.slice(1), layers.length - 1);
        layers.splice(1, layers.length - 1, ...tail);
      }
      // Subtle unknown-word flavor shift if user added extra creative words
      const extraShift = sem.unknownTokens.length > 0 ? ((fnv1a(sem.unknownTokens.join(' ')) % 21) - 10) : 0;

      candidateLayers = layers.map((ly, idx) => {
        const jScale = seed === 0 ? 0.45 : 1.0;
        const jH = randRange(rng, -ly.dh, ly.dh) * jScale + extraShift * (idx === 0 ? 0.35 : 0.7);
        const jS = randRange(rng, -ly.ds, ly.ds) * jScale;
        const jL = randRange(rng, -ly.dl, ly.dl) * jScale;
        const [h, s, l] = applyModifiers(ly.h + jH, ly.s + jS, ly.l + jL, sem.matchedModifiers);
        return { hex: hslToHex(h, s, l), role: ly.role };
      });
    } else if (sem.matchedConcepts.length >= 2) {
      // Multi-concept fusion! (e.g. "matcha tiramisu", "hoa hồng rượu vang", "biển hoàng hôn")
      // 1) Include anchor layers from each matched concept
      // 2) Synthesize circularly blended bridge tones between them!
      const cA = sem.matchedConcepts[0].concept;
      const cB = sem.matchedConcepts[1].concept;
      const lA0 = cA.layers[0];
      const lB0 = cB.layers[0];

      // Circular hue midpoint
      const radA = (lA0.h * Math.PI) / 180;
      const radB = (lB0.h * Math.PI) / 180;
      const midH = wrapHue((Math.atan2(Math.sin(radA) + Math.sin(radB), Math.cos(radA) + Math.cos(radB)) * 180) / Math.PI);
      const midS = (lA0.s + lB0.s) * 0.5;
      const midL = (lA0.l + lB0.l) * 0.5;

      const rawMix = [
        { h: midH + randRange(rng, -8, 8), s: midS + randRange(rng, -6, 6), l: midL + randRange(rng, -5, 5), role: `Pha trộn ${cA.label} × ${cB.label}` },
        { h: lA0.h + randRange(rng, -lA0.dh, lA0.dh), s: lA0.s + randRange(rng, -8, 8), l: lA0.l + randRange(rng, -6, 6), role: `Sắc chính ${cA.label}` },
        { h: lB0.h + randRange(rng, -lB0.dh, lB0.dh), s: lB0.s + randRange(rng, -8, 8), l: lB0.l + randRange(rng, -6, 6), role: `Sắc chính ${cB.label}` },
        { h: cA.layers[1].h + randRange(rng, -8, 8), s: cA.layers[1].s, l: cA.layers[1].l, role: cA.layers[1].role },
        { h: cB.layers[1].h + randRange(rng, -8, 8), s: cB.layers[1].s, l: cB.layers[1].l, role: cB.layers[1].role }
      ];

      // If 3+ concepts matched, inject the 3rd concept's signature color too
      if (sem.matchedConcepts.length >= 3) {
        const cC = sem.matchedConcepts[2].concept;
        rawMix[4] = { h: cC.layers[0].h + randRange(rng, -8, 8), s: cC.layers[0].s, l: cC.layers[0].l, role: `Điểm nhấn ${cC.label}` };
      }

      candidateLayers = rawMix.map((ly) => {
        const [h, s, l] = applyModifiers(ly.h, ly.s, ly.l, sem.matchedModifiers);
        return { hex: hslToHex(h, s, l), role: ly.role };
      });
    } else {
      // Fully generative fallback for ANY arbitrary poetic/creative text!
      const synth = synthesizeFromArbitraryText(sem.norm, sem.unknownTokens, sem.matchedModifiers, rng);
      candidateLayers = synth.map((ly) => ({
        hex: hslToHex(ly.h + randRange(rng, -ly.dh * 0.6, ly.dh * 0.6), ly.s + randRange(rng, -6, 6), ly.l + randRange(rng, -5, 5)),
        role: ly.role
      }));
    }

    // Ensure extra backup variations exist in case dedup needs them
    while (candidateLayers.length < 7) {
      const base = candidateLayers[candidateLayers.length % Math.max(1, candidateLayers.length)];
      const [bh, bs, bl] = hexToHsl(base.hex);
      candidateLayers.push({
        hex: hslToHex(bh + randRange(rng, -24, 24), clamp(bs + randRange(rng, -16, 14), 10, 88), clamp(bl + randRange(rng, -18, 22), 18, 92)),
        role: 'Sắc độ mở rộng'
      });
    }

    const chosen = deduplicateByDeltaE(candidateLayers, targetCount, 8.5);
    const matchedTags = [
      ...sem.matchedConcepts.map((m) => m.concept.label),
      ...sem.matchedModifiers.map((m) => m.tag)
    ];

    let interpretation;
    if (sem.matchedConcepts.length >= 2) {
      const names = sem.matchedConcepts.slice(0, 3).map((m) => m.concept.label).join(' + ');
      const modStr = sem.matchedModifiers.length ? ` theo sắc thái ${sem.matchedModifiers.map((m) => m.tag).join(', ')}` : '';
      interpretation = `Kết hợp cảm hứng ${names}${modStr} — sinh ra ${chosen.length} tông màu bánh hài hòa.`;
    } else if (sem.matchedConcepts.length === 1) {
      const cLabel = sem.matchedConcepts[0].concept.label;
      const modStr = sem.matchedModifiers.length ? ` (${sem.matchedModifiers.map((m) => m.tag).join(', ')})` : '';
      interpretation = `Nhận diện cảm hứng ${cLabel}${modStr} — phân tách thành ${chosen.length} lớp sắc độ đặc trưng.`;
    } else {
      const modStr = sem.matchedModifiers.length ? ` mang sắc thái ${sem.matchedModifiers.map((m) => m.tag).join(', ')}` : '';
      interpretation = `Phân tích sắc thái tự do từ "${trimmed}"${modStr} — tổng hợp ${chosen.length} gợi ý màu độc bản.`;
    }

    return {
      mode: 'description',
      query: trimmed,
      interpretation,
      matchedTags: matchedTags.length ? matchedTags : ['Sáng tạo tự do'],
      colors: chosen.map(enrichSuggestedColor)
    };
  }

  // =========================================================================
  // Mathematical Design Color Harmonies + Procedural Mood & Vibe Synthesizer
  // =========================================================================
  function getHueFamilyProfile(h, s, l) {
    if (s < 11) {
      if (l > 86) return { family: 'kem trắng tinh khôi', temp: 'neutral', feelings: ['thuần khiết', 'tối giản', 'nhẹ nhàng'] };
      if (l < 28) return { family: 'than trầm sắc nét', temp: 'neutral', feelings: ['hiện đại', 'bí ẩn', 'cá tính'] };
      return { family: 'trung tính mềm mại', temp: 'neutral', feelings: ['cân bằng', 'thanh lịch', 'đương đại'] };
    }
    if (h < 18 || h >= 342) return { family: 'đỏ ấm quyến rũ', temp: 'warm', feelings: ['nồng nàn', 'cuốn hút', 'sang trọng'] };
    if (h < 42) return { family: 'cam đào & đất nung', temp: 'warm', feelings: ['ấm áp', 'gần gũi', 'ngon mắt'] };
    if (h < 68) return { family: 'vàng mật & kem bơ', temp: 'warm', feelings: ['rạng rỡ', 'ngọt ngào', 'tràn sức sống'] };
    if (h < 155) return { family: 'xanh lá & thảo mộc', temp: 'cool-warm', feelings: ['tự nhiên', 'thư thái', 'thanh tao'] };
    if (h < 200) return { family: 'xanh ngọc & biển mát', temp: 'cool', feelings: ['trong trẻo', 'tươi mát', 'tinh tế'] };
    if (h < 252) return { family: 'xanh trời & lam sâu', temp: 'cool', feelings: ['êm dịu', 'điềm tĩnh', 'lãng mạn'] };
    if (h < 305) return { family: 'tím hoa & oải hương', temp: 'cool', feelings: ['mộng mơ', 'nghệ thuật', 'dịu dàng'] };
    return { family: 'hồng cánh hoa', temp: 'warm', feelings: ['ngọt dịu', 'nữ tính', 'thơ mộng'] };
  }

  function analyzePaletteMetrics(colors) {
    let sumL = 0;
    let sumS = 0;
    let minL = 100;
    let maxL = 0;
    let warmCount = 0;
    let coolCount = 0;

    for (const c of colors) {
      const [h, s, l] = hexToHsl(c.hex);
      sumL += l;
      sumS += s;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
      if (s >= 10) {
        if (h < 72 || h >= 315) warmCount++;
        else if (h >= 150 && h < 300) coolCount++;
      }
    }
    const n = Math.max(1, colors.length);
    return {
      avgL: sumL / n,
      avgS: sumS / n,
      contrastL: maxL - minL,
      warmCount,
      coolCount,
      isMixedTemp: warmCount > 0 && coolCount > 0
    };
  }

  // Dynamically composes a unique Mood title, 3 tags, Vibe narrative & 60-30-10 cake guide
  function composeDynamicMood(schemeType, anchorHex, colors, rng) {
    const [ah, as, al] = hexToHsl(anchorHex);
    const anchorProf = getHueFamilyProfile(ah, as, al);
    const accentHex = colors[2] ? colors[2].hex : colors[1].hex;
    const [ch, cs, cl] = hexToHsl(accentHex);
    const accentProf = getHueFamilyProfile(ch, cs, cl);
    const m = analyzePaletteMetrics(colors);
    const pc = Namer.analyzePersonalColor(anchorHex);

    // Value & chroma mood descriptors
    const lightAdj = m.avgL >= 72
      ? pick(rng, ['bay bổng', 'trong sáng', 'nhẹ bẫng', 'tinh khôi'])
      : m.avgL <= 44
        ? pick(rng, ['sâu lắng', 'trầm sang', 'quyến rũ', 'đậm chất nghệ thuật'])
        : pick(rng, ['cân bằng', 'mềm mắt', 'hài hòa', 'êm dịu']);

    const chromaAdj = m.avgS <= 28
      ? pick(rng, ['tối giản', 'mộc mạc kiểu Bắc Âu', 'tinh tế không phô trương', 'nhã nhặn'])
      : m.avgS >= 60
        ? pick(rng, ['giàu năng lượng', 'tươi tắn bắt mắt', 'sống động', 'tràn đầy sức hút'])
        : pick(rng, ['ngọt dịu chuẩn tiệm bánh', 'thanh lịch', 'ấm êm', 'dễ gây thiện cảm']);

    const tempNote = m.isMixedTemp
      ? pick(rng, ['giao thoa nóng–lạnh đầy nhịp điệu', 'cân bằng giữa nét ấm áp và hơi thở mát lành', 'tương tác nhiệt độ màu tinh tế'])
      : m.warmCount >= m.coolCount
        ? pick(rng, ['tỏa hơi ấm thân thiện và ngon mắt', 'ấm nồng như ánh đèn tiệm bánh chiều thu', 'ngọt ấm gợi cảm giác sum vầy'])
        : pick(rng, ['mang cảm giác mát dịu và thanh thoát', 'trong trẻo như làn gió sớm', 'thư thái và hiện đại']);

    const titleBank = {
      analogous: [
        `Chuyển sắc ${anchorProf.feelings[0]}`,
        `Dải màu ${lightAdj} liền mạch`,
        `Hòa âm ${anchorProf.feelings[1]}`,
        `Lớp sắc ${chromaAdj}`
      ],
      complementary: [
        `Tương phản ${lightAdj} có điểm nhấn`,
        `Đối lập ${anchorProf.feelings[0]} & ${accentProf.feelings[0]}`,
        `Bật sắc ${chromaAdj}`,
        `Nhịp điệu đối xứng cuốn hút`
      ],
      split: [
        `Phá cách ${lightAdj} tinh tế`,
        `Tam sắc chuyển nhịp mềm`,
        `Cân bằng ${anchorProf.feelings[1]} & tươi mới`,
        `Hòa phối nghệ thuật đương đại`
      ],
      triadic: [
        `Bộ ba ${chromaAdj}`,
        `Năng lượng ${lightAdj} cân đối`,
        `Bản hòa tấu ba sắc độ`,
        `Tươi vui nhưng giữ nét thanh lịch`
      ],
      monochromatic: [
        `Ombré ${anchorProf.feelings[0]} đa tầng`,
        `Chiều sâu đơn sắc ${lightAdj}`,
        `Tối giản ${chromaAdj}`,
        `Chuyển tông mượt mà một sắc`
      ],
      tetradic: [
        `Bảng phối Editorial ${lightAdj}`,
        `Tứ sắc ${chromaAdj}`,
        `Đa lớp cảm xúc ${anchorProf.feelings[2]}`,
        `Sắc tiệc ngọt phong cách Pháp`
      ]
    };

    const theoryNarrative = {
      analogous: `Kết nối các sắc lân cận quanh tông ${anchorProf.family}, tạo chuyển động thị giác mượt mà, ${lightAdj} và ${tempNote}.`,
      complementary: `Đặt ${anchorProf.family} đối diện ${accentProf.family} qua lớp kem trung hòa, vừa giữ độ bắt mắt ${chromaAdj} vừa không bị gắt mắt.`,
      split: `Giữ nét kịch tính của đối lập màu nhưng làm mềm bằng hai nhánh phụ quanh ${accentProf.family}, tạo vibe ${lightAdj} rất dễ ứng dụng.`,
      triadic: `Phân bổ ba đỉnh màu cách đều trên bánh xe màu theo tỉ lệ tiết chế, giúp tổng thể ${chromaAdj} mà vẫn ${tempNote}.`,
      monochromatic: `Khai thác trọn chiều sâu sáng–tối từ một gốc ${anchorProf.family} duy nhất, mang lại phong thái ${lightAdj}, gọn mắt và cực sang khi lên ảnh.`,
      tetradic: `Phối hai cặp đối lập đã giảm chói thành một bố cục 4 lớp giàu chiều sâu, gợi không khí tiệc ngọt ${chromaAdj} và ${tempNote}.`
    };

    const bakingIdeas = {
      analogous: `Phủ nền 60% bằng ${colors[3].name} hoặc ${colors[0].name}, bắt hoa chuyển tầng với ${colors[1].name} & ${colors[2].name} để bánh mềm mượt tự nhiên.`,
      complementary: `Dùng ${colors[3].name} làm nền dịu (60%), thân bánh ${colors[0].name} (30%), và chỉ chấm phá 10% ${colors[2].name} ở nhụy hoa, nơ hoặc viền chữ.`,
      split: `Áp dụng ${colors[3].name} cho nền kem phủ, ${colors[0].name} cho mảng chính và rải điểm xuyết hai sắc ${colors[1].name} – ${colors[2].name} ở cụm hoa góc bánh.`,
      triadic: `Giữ ${colors[3].name} sáng làm nền, chọn ${colors[0].name} làm tông chủ đạo và dùng ${colors[1].name}, ${colors[2].name} làm chi tiết trang trí nhỏ vui mắt.`,
      monochromatic: `Tuyệt đẹp cho kỹ thuật trét kem Ombré / loang màu từ nhạt (${colors[0].name}) xuống đậm (${colors[3].name}) hoặc bắt cánh hoa chuyển đậm dần vào tâm.`,
      tetradic: `Phù hợp set bánh tiệc nhiều chiếc hoặc bánh 2 tầng: nền ${colors[3].name}, mảng chính ${colors[0].name}, xen kẽ họa tiết ${colors[1].name} & ${colors[2].name}.`
    };

    const tagCandidates = [
      lightAdj.charAt(0).toUpperCase() + lightAdj.slice(1),
      m.isMixedTemp ? 'Ấm – Lạnh cân bằng' : (m.warmCount >= m.coolCount ? 'Tông ấm dễ chịu' : 'Tông mát thanh thoát'),
      m.contrastL >= 36 ? 'Tương phản rõ khối' : 'Chuyển sắc êm dịu',
      pc.vi
    ];

    return {
      moodTitle: pick(rng, titleBank[schemeType]),
      moodTags: tagCandidates.slice(0, 3),
      moodVibe: theoryNarrative[schemeType],
      bakingGuide: bakingIdeas[schemeType]
    };
  }

  /**
   * Main Entry 2: Generate 6 mathematical design color harmonies for ANY selected anchor HEX
   */
  function generateHarmonies(anchorHex, variationSeed) {
    const norm = Spectral.normalizeHex(anchorHex) || '#C98A92';
    const [h, s, l] = hexToHsl(norm);
    const seed = Number(variationSeed) || 0;
    const rng = mulberry32(fnv1a(`harm|${norm}|${seed}`));

    // Controlled variation offsets when user clicks "Biến tấu sắc độ mới"
    const vAngle = seed === 0 ? 0 : randRange(rng, -10, 10);
    const vSat = seed === 0 ? 0 : randRange(rng, -9, 9);
    const vLight = seed === 0 ? 0 : randRange(rng, -7, 7);

    // Helper for airy frosting neutralizer aligned with anchor hue
    const creamNeutral = (hueShift, lightTarget) =>
      hslToHex(h + hueShift, clamp(s * 0.28 + 8, 8, 28), clamp(lightTarget + vLight * 0.4, 86, 95));

    // When anchor is very desaturated (near neutral), give a tasteful warm/cool tint for hue-rotated schemes
    const effS = s < 14 ? 32 + vSat : s;
    const effH = s < 14 ? wrapHue(32 + seed * 47) : h;

    const buildColor = (hex, ratio, role) => {
      const named = Namer.nameColor(hex, 0);
      return { hex, name: named.name, en: named.en, ratio, role };
    };

    const defs = [
      {
        id: 'analogous',
        principle: 'Tương đồng (Analogous)',
        ruleBadge: '±28° trên vòng màu',
        colors: [
          buildColor(norm, '45%', 'Màu chủ đạo'),
          buildColor(hslToHex(effH - 26 + vAngle, clamp(effS - 4 + vSat, 14, 86), clamp(l + 8 + vLight, 24, 88)), '25%', 'Sắc lân cận ấm/dịu'),
          buildColor(hslToHex(effH + 28 + vAngle, clamp(effS + 4 + vSat, 14, 88), clamp(l - 8 + vLight, 18, 82)), '15%', 'Sắc lân cận nhấn'),
          buildColor(creamNeutral(12, 92), '15%', 'Nền kem sáng')
        ]
      },
      {
        id: 'complementary',
        principle: 'Bổ túc trực tiếp (Complementary)',
        ruleBadge: 'Đối xứng 180°',
        colors: [
          buildColor(norm, '35%', 'Màu chủ đạo'),
          buildColor(hslToHex(effH + vAngle * 0.4, clamp(effS * 0.55, 10, 62), clamp(l + 20, 42, 90)), '20%', 'Lớp chuyển dịu'),
          buildColor(hslToHex(effH + 180 + vAngle, clamp(effS * 0.78 + vSat, 18, 78), clamp(l > 68 ? l - 16 : l + 6 + vLight, 24, 78)), '10%', 'Điểm nhấn đối lập'),
          buildColor(creamNeutral(180, 93), '35%', 'Kem trung hòa')
        ]
      },
      {
        id: 'split',
        principle: 'Bổ túc phân nhánh (Split-Complementary)',
        ruleBadge: '+150° & +210°',
        colors: [
          buildColor(norm, '40%', 'Màu chủ đạo'),
          buildColor(hslToHex(effH + 150 + vAngle, clamp(effS * 0.72 + vSat, 16, 76), clamp(l + 10 + vLight, 28, 84)), '20%', 'Nhánh bổ túc 1'),
          buildColor(hslToHex(effH + 210 - vAngle, clamp(effS * 0.72 - vSat * 0.5, 16, 76), clamp(l - 6 + vLight, 22, 80)), '15%', 'Nhánh bổ túc 2'),
          buildColor(creamNeutral(0, 93), '25%', 'Nền kem kết nối')
        ]
      },
      {
        id: 'monochromatic',
        principle: 'Đơn sắc chuyển tông (Monochromatic)',
        ruleBadge: 'Ombré 4 sắc độ',
        colors: [
          buildColor(hslToHex(h, clamp(s * 0.52, 6, 60), clamp(Math.max(l + 24, 84) + vLight * 0.4, 78, 95)), '40%', 'Kem nền sáng nhất'),
          buildColor(hslToHex(h + vAngle * 0.3, clamp(s * 0.8 + vSat * 0.5, 8, 82), clamp(l + 11, 34, 86)), '25%', 'Tông chuyển giữa'),
          buildColor(norm, '25%', 'Màu chủ đạo'),
          buildColor(hslToHex(h - vAngle * 0.3, clamp(s + 8, 10, 90), clamp(Math.min(l - 18, 36) + vLight * 0.5, 14, 58)), '10%', 'Viền & nhụy đậm')
        ]
      },
      {
        id: 'triadic',
        principle: 'Bộ ba tam giác (Triadic)',
        ruleBadge: '+120° & +240°',
        colors: [
          buildColor(norm, '35%', 'Màu chủ đạo'),
          buildColor(hslToHex(effH + 120 + vAngle, clamp(effS * 0.68 + vSat, 16, 74), clamp(l + 12 + vLight, 34, 84)), '20%', 'Đỉnh tam giác 2'),
          buildColor(hslToHex(effH + 240 - vAngle, clamp(effS * 0.65 - vSat * 0.5, 16, 74), clamp(l + 4 + vLight, 28, 82)), '15%', 'Đỉnh tam giác 3'),
          buildColor(creamNeutral(40, 93), '30%', 'Kem cân bằng')
        ]
      },
      {
        id: 'tetradic',
        principle: 'Bộ tứ cân bằng (Tetradic)',
        ruleBadge: '+60° · +180° · +240°',
        colors: [
          buildColor(norm, '35%', 'Màu chủ đạo'),
          buildColor(hslToHex(effH + 58 + vAngle, clamp(effS * 0.66 + vSat, 16, 74), clamp(l + 12 + vLight, 34, 85)), '25%', 'Cặp phụ tương hỗ'),
          buildColor(hslToHex(effH + 180 + vAngle * 0.6, clamp(effS * 0.62, 16, 70), clamp(l - 4 + vLight, 24, 78)), '15%', 'Đối lập cân bằng'),
          buildColor(hslToHex(effH + 238 - vAngle * 0.6, clamp(effS * 0.45, 12, 58), clamp(Math.max(l + 18, 80), 72, 92)), '25%', 'Nền sáng kết nối')
        ]
      }
    ];

    return defs.map((d) => {
      const mood = composeDynamicMood(d.id, norm, d.colors, rng);
      return {
        ...d,
        ...mood
      };
    });
  }

  // Dynamic inspiration prompt chips (rotated freshly on request)
  const SAMPLE_PROMPTS = [
    'Tiramisu', 'Matcha latte', 'Đỏ rượu Burgundy', 'Hồng đất bánh cưới',
    'Trà sữa đường đen', 'Hoàng hôn Đà Lạt', 'Oải hương pastel', 'Xanh Sage tối giản',
    'Bánh Giáng sinh Noel', 'Kem bơ vani cổ điển', 'Hoa đậu biếc sữa', 'Bạc hà Tiffany',
    'Mùa thu bí ngô quế', 'Bento Hàn Quốc ngọt dịu', 'Ngân hà đêm sao', '#8B2635'
  ];

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.ColorDescribe = {
    generateFromDescription,
    generateHarmonies,
    SAMPLE_PROMPTS
  };
})(window);
