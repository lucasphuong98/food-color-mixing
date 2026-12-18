/**
 * Concise Vietnamese Baker Color Namer & 12-Season Personal Color Analyzer
 * - Generates crisp, catchy 2-3 word color names
 * - Classifies every color into the 12-Season Personal Color system via CIELAB
 */
(function (global) {
  'use strict';

  const Spectral = global.ColorLab.Spectral;

  // Curated concise (2-3 word) bakery, pastry & botanical color names
  const CURATED_COLORS = [
    // Whites, Creams & Neutrals
    { name: 'Kem Vani', en: 'Vanilla Cream', hex: '#FAF6EE', vibe: 'Mềm mịn, tinh khôi như kem tươi vừa đánh bông.' },
    { name: 'Trắng Mây', en: 'Meringue White', hex: '#F6F7FA', vibe: 'Nhẹ bẫng như bánh trứng nướng tan trên đầu lưỡi.' },
    { name: 'Sữa Tươi', en: 'Fresh Milk', hex: '#F3ECE0', vibe: 'Ấm áp, béo thơm chuẩn vị bánh bông lan Nhật.' },
    { name: 'Kem Bơ', en: 'Buttercream', hex: '#F5E7C4', vibe: 'Ngọt ngào, mộc mạc cho bánh sinh nhật ấm cúng.' },
    { name: 'Hạnh Nhân', en: 'Almond Milk', hex: '#E8D5B7', vibe: 'Thanh lịch, dịu mắt như vỏ bánh macaron chuẩn.' },
    { name: 'Bánh Quy Bơ', en: 'French Sablé', hex: '#D8BC94', vibe: 'Tông be vàng sang trọng cho bánh phong cách tối giản.' },
    { name: 'Trà Sữa', en: 'Milk Tea', hex: '#C7A98E', vibe: 'Ngọt thanh, trầm ấm chuẩn gu bánh kem Hàn Quốc.' },
    { name: 'Latte Muối', en: 'Salted Latte', hex: '#B48F73', vibe: 'Nâu sữa thời thượng, rất dễ phối hoa kem trắng.' },
    { name: 'Mocha', en: 'Mocha Mousse', hex: '#9A7258', vibe: 'Mượt mà quyến rũ như lớp mousse cà phê socola.' },
    { name: 'Caramel', en: 'Toasted Caramel', hex: '#A8673C', vibe: 'Nồng nàn hương đường thắng, ấm áp cho bánh mùa thu.' },
    { name: 'Tiramisu', en: 'Tiramisu', hex: '#7A4E33', vibe: 'Đậm đà hương cacao phủ mặt bánh cổ điển.' },
    { name: 'Socola Đen', en: 'Dark Choco', hex: '#4B2E20', vibe: 'Sâu lắng, sang trọng như lớp ganache bóng mịn.' },
    { name: 'Mè Đen', en: 'Black Sesame', hex: '#4D4B4F', vibe: 'Cá tính, hiện đại cho bánh bento tối giản.' },
    { name: 'Tro Bạc', en: 'Silver Mist', hex: '#9E9FA5', vibe: 'Xám sáng tinh tế, tôn bật chi tiết nhũ vàng.' },
    { name: 'Sương Sớm', en: 'Morning Mist', hex: '#CFD3D8', vibe: 'Dịu dàng và thanh thoát, dễ phối màu pastel.' },
    { name: 'Than Tre', en: 'Charcoal', hex: '#262529', vibe: 'Sắc nét và nổi bật trên nền bánh tối giản.' },

    // Reds & Berries
    { name: 'Dâu Tây', en: 'Strawberry', hex: '#D92638', vibe: 'Tươi tắn, mọng nước như trái dâu vừa hái.' },
    { name: 'Đỏ Nhung', en: 'Red Velvet', hex: '#9E1F32', vibe: 'Kinh điển, sang trọng và cuốn hút cho tiệc cưới.' },
    { name: 'Đỏ Rượu', en: 'Mulled Wine', hex: '#6E1D30', vibe: 'Trầm quyến rũ như ly vang đỏ trong tiệc tối.' },
    { name: 'Anh Đào', en: 'Sweet Cherry', hex: '#BC2744', vibe: 'Rực rỡ kiêu sa như quả anh đào ngâm đường.' },
    { name: 'Mâm Xôi', en: 'Raspberry', hex: '#C73866', vibe: 'Chua ngọt bắt mắt, sinh động trên lớp tráng gương.' },
    { name: 'Cà Chua Bi', en: 'Cherry Red', hex: '#E04338', vibe: 'Rực rỡ tràn năng lượng cho bánh lễ hội.' },
    { name: 'Đỏ Gạch', en: 'Roasted Brick', hex: '#A54337', vibe: 'Trầm ấm, đậm chất retro cho bánh nghệ thuật.' },
    { name: 'Táo Kẹo', en: 'Candy Apple', hex: '#E52B2B', vibe: 'Bóng bẩy vui tươi như kẹo táo đỏ mùa đông.' },

    // Pinks & Roses
    { name: 'Hồng Kẹo', en: 'Cotton Candy', hex: '#F9C6D8', vibe: 'Ngọt lịm, bay bổng như mây kẹo bông.' },
    { name: 'Hồng Dâu', en: 'Berry Milk', hex: '#F4A2BC', vibe: 'Mềm mại, dễ thương chuẩn phong cách bánh công chúa.' },
    { name: 'Hồng Đào', en: 'Peach Blossom', hex: '#F3B4C2', vibe: 'Mong manh, dịu ngọt như cánh hoa anh đào.' },
    { name: 'Hồng Macaron', en: 'Pink Macaron', hex: '#EA7BA3', vibe: 'Tươi trẻ, kiêu kỳ như hộp bánh ngọt Paris.' },
    { name: 'Hồng Quả Mọng', en: 'Berry Rose', hex: '#DE588A', vibe: 'Nổi bật nhưng mềm mượt, rất hợp bắt hoa kem bơ.' },
    { name: 'Hồng Đất', en: 'Dusty Rose', hex: '#C98A92', vibe: 'Quốc dân làng bánh cưới — thanh lịch không lỗi mốt.' },
    { name: 'Cánh Sen', en: 'Lotus Petal', hex: '#B47683', vibe: 'Dịu mắt, có chiều sâu lãng mạn cho bánh hoa nổi.' },
    { name: 'Hồng San Hô', en: 'Coral Pink', hex: '#EC7D81', vibe: 'Ấm áp, rạng rỡ như buổi chiều mùa hè.' },
    { name: 'Hồng Vải', en: 'Lychee Blush', hex: '#F6D5D9', vibe: 'Trong trẻo, ngọt thanh như mousse vải hoa hồng.' },
    { name: 'Hồng Rực', en: 'Fuchsia', hex: '#D6287C', vibe: 'Cá tính, tràn đầy sức sống cho bánh sinh nhật.' },
    { name: 'Hồng Khói', en: 'Smoky Mauve', hex: '#986375', vibe: 'Trầm dịu, quý phái và đầy chất thơ.' },

    // Oranges, Peaches & Terracottas
    { name: 'Cam Đào', en: 'Honey Peach', hex: '#F5B596', vibe: 'Mềm ngọt như miếng đào ngâm phủ kem phô mai.' },
    { name: 'Kem Mơ', en: 'Apricot Cream', hex: '#F6C79F', vibe: 'Sáng nhẹ, ấm áp và vô cùng dễ chịu.' },
    { name: 'San Hô', en: 'Fresh Coral', hex: '#F27D5B', vibe: 'Tươi tắn rạng ngời, làm sáng bừng bàn tiệc ngọt.' },
    { name: 'Cam Quýt', en: 'Tangerine', hex: '#F26B21', vibe: 'Rực rỡ, thơm nồng cảm giác vỏ cam nướng.' },
    { name: 'Cam Đất', en: 'Terracotta', hex: '#C66647', vibe: 'Tông đất boho cực tây, rất đẹp khi phối lá sage.' },
    { name: 'Bí Ngô', en: 'Pumpkin Spice', hex: '#D4732A', vibe: 'Ấm nồng hương quế hồi của bánh mùa thu.' },
    { name: 'Gỉ Sét', en: 'Vintage Rust', hex: '#9F4729', vibe: 'Đậm chất nghệ thuật, tạo điểm nhấn sâu lắng.' },
    { name: 'Trà Đào', en: 'Peach Tea', hex: '#E99464', vibe: 'Trẻ trung, mát lành như ly trà trái cây.' },
    { name: 'Nude Đào', en: 'Peach Nude', hex: '#E6B7A2', vibe: 'Tự nhiên, mịn màng cho fondant tạo hình.' },

    // Yellows & Golds
    { name: 'Vàng Bơ', en: 'Butter Yellow', hex: '#F6E299', vibe: 'Ngọt dịu, trendy hết nấc trên bánh bento Hàn.' },
    { name: 'Kem Trứng', en: 'Custard', hex: '#F8EAAB', vibe: 'Mềm mại, béo ngậy gợi nhớ nhân kem bánh su.' },
    { name: 'Chanh Yuzu', en: 'Yuzu Lemon', hex: '#F6DA3C', vibe: 'Tươi mát, rạng rỡ đầy năng lượng tích cực.' },
    { name: 'Xoài Chín', en: 'Ripe Mango', hex: '#F5B526', vibe: 'Ngọt lịm nhiệt đới như lớp mousse xoài.' },
    { name: 'Mật Ong', en: 'Wild Honey', hex: '#D99B29', vibe: 'Ấm áp, sâu sắc như mật ong rót trên bánh kếp.' },
    { name: 'Vàng Mù Tạt', en: 'Mustard', hex: '#C59A32', vibe: 'Phong cách retro tinh tế cho bánh mùa thu.' },
    { name: 'Vàng Bông Lan', en: 'Sponge Gold', hex: '#EBC968', vibe: 'Thơm lừng cảm giác bánh vừa ra lò nóng hổi.' },
    { name: 'Hoa Cúc', en: 'Chamomile', hex: '#DEC47A', vibe: 'Thanh nhã, nhẹ nhàng như tách trà hoa cúc.' },

    // Greens
    { name: 'Bạc Hà', en: 'Mint Cream', hex: '#B4E3CE', vibe: 'Mát lạnh, ngọt dịu như kem bạc hà socola chip.' },
    { name: 'Bơ Sữa', en: 'Avocado Milk', hex: '#C2D99B', vibe: 'Mịn màng, tươi mát chuẩn gu bánh trái cây.' },
    { name: 'Cốm Non', en: 'Young Rice', hex: '#9ACB68', vibe: 'Ngọt thơm hương cốm non vô cùng duyên dáng.' },
    { name: 'Matcha', en: 'Uji Matcha', hex: '#7D9E56', vibe: 'Thanh tao, chuẩn sắc trà xanh Nhật cao cấp.' },
    { name: 'Xanh Sage', en: 'Sage Green', hex: '#95AA8D', vibe: 'Tông xanh bạch đàn đình đám nhất trong bánh cưới.' },
    { name: 'Hạt Dẻ Cười', en: 'Pistachio', hex: '#A9C484', vibe: 'Béo bùi sang chảnh như kem hạt dẻ cười Ý.' },
    { name: 'Lá Xuân', en: 'Spring Leaf', hex: '#4BA356', vibe: 'Tươi tắn tràn sức sống để bắt lá hoa kem bơ.' },
    { name: 'Xanh Ô-liu', en: 'Olive', hex: '#6D7B3F', vibe: 'Trầm mộc, tự nhiên cho cành lá vintage.' },
    { name: 'Rêu Rừng', en: 'Moss Green', hex: '#49633B', vibe: 'Sâu lắng và tự nhiên như khu vườn cổ tích.' },
    { name: 'Xanh Thông', en: 'Pine Green', hex: '#235A3E', vibe: 'Đậm sang trọng cho những chiếc bánh Noel.' },
    { name: 'Ngọc Bích', en: 'Emerald', hex: '#298A68', vibe: 'Quý phái, sắc nét và đầy sức hút.' },

    // Teals, Cyans & Blues
    { name: 'Tiffany', en: 'Tiffany Mint', hex: '#7ACBC3', vibe: 'Thanh lịch, biểu tượng ngọt ngào cho bánh tiệc.' },
    { name: 'Bọt Biển', en: 'Seafoam', hex: '#9FDAD8', vibe: 'Dịu mát như bọt sóng biển ngày nắng đẹp.' },
    { name: 'Mòng Két', en: 'Deep Teal', hex: '#1B7B7E', vibe: 'Đằm thắm, hiện đại và cực hợp chi tiết nhũ vàng.' },
    { name: 'Xanh Mây', en: 'Baby Sky', hex: '#B8DCF2', vibe: 'Trong veo, êm đềm cho bánh thôi nôi và sinh nhật.' },
    { name: 'Xanh Trời', en: 'Clear Sky', hex: '#67B0E5', vibe: 'Tươi sáng, vui mắt như ngày trời không gợn mây.' },
    { name: 'Đậu Biếc', en: 'Butterfly Pea', hex: '#4F77C7', vibe: 'Tự nhiên và mộng mơ như trà hoa đậu biếc.' },
    { name: 'Xanh Khói', en: 'Dusty Blue', hex: '#718EA8', vibe: 'Tinh tế, lãng mạn chuẩn bánh cưới châu Âu.' },
    { name: 'Men Lam', en: 'Porcelain Blue', hex: '#4C739C', vibe: 'Cổ điển, thanh nhã như họa tiết men lam.' },
    { name: 'Hoàng Gia', en: 'Royal Blue', hex: '#224EB3', vibe: 'Đậm đà, sang trọng và giàu chiều sâu.' },
    { name: 'Xanh Navy', en: 'Starry Navy', hex: '#1E2E5C', vibe: 'Huyền bí, hoàn hảo cho bánh chủ đề ngân hà.' },
    { name: 'Đá Phiến', en: 'Slate Blue', hex: '#5E6E7E', vibe: 'Tối giản, hiện đại và rất có gu.' },

    // Purples & Lavenders
    { name: 'Khoai Môn', en: 'Taro Milk', hex: '#C6B0DE', vibe: 'Ngọt ngào, béo mịn như bông lan kem khoai môn.' },
    { name: 'Oải Hương', en: 'Lavender', hex: '#D8C8EA', vibe: 'Nhẹ nhàng, thơ mộng như cánh đồng hoa Pháp.' },
    { name: 'Tử Đinh', en: 'Sweet Lilac', hex: '#B48CD4', vibe: 'Dịu dàng nữ tính trên bánh kem bơ hoa nổi.' },
    { name: 'Hoa Cà', en: 'Violet', hex: '#7546AD', vibe: 'Rực rỡ, đậm sắc và đầy cảm hứng sáng tạo.' },
    { name: 'Việt Quất', en: 'Blueberry', hex: '#5D4C8A', vibe: 'Đằm thắm như sốt việt quất trên cheesecake.' },
    { name: 'Tím Mận', en: 'Ripe Plum', hex: '#6F315A', vibe: 'Quyến rũ, bí ẩn cho bánh tiệc tối.' },
    { name: 'Nho Khô', en: 'Dusty Plum', hex: '#886684', vibe: 'Trầm lắng, sang trọng và dễ phối kem trắng.' },
    { name: 'Hồ Điệp', en: 'Orchid', hex: '#B964B8', vibe: 'Tươi tắn, ngọt ngào nổi bật trên nền bánh trắng.' }
  ];

  const curatedWithLab = CURATED_COLORS.map((c) => ({
    ...c,
    lab: Spectral.hexToLab(c.hex)
  }));

  // Concise 2-word dynamic generator fallback
  const HUE_SHORT = [
    { maxH: 15,  words: ['Dâu', 'Đỏ', 'Anh Đào'], en: 'Berry' },
    { maxH: 38,  words: ['Cam', 'Đào', 'San Hô'], en: 'Peach' },
    { maxH: 65,  words: ['Vàng', 'Bơ', 'Mật Ong'], en: 'Butter' },
    { maxH: 105, words: ['Matcha', 'Cốm', 'Bơ'], en: 'Matcha' },
    { maxH: 160, words: ['Bạc Hà', 'Lá', 'Ngọc'], en: 'Mint' },
    { maxH: 198, words: ['Ngọc', 'Biển', 'Mòng Két'], en: 'Aqua' },
    { maxH: 245, words: ['Xanh', 'Mây', 'Đậu Biếc'], en: 'Sky' },
    { maxH: 295, words: ['Tím', 'Khoai Môn', 'Oải Hương'], en: 'Taro' },
    { maxH: 340, words: ['Hồng', 'Cánh Sen', 'Mâm Xôi'], en: 'Rose' },
    { maxH: 361, words: ['Đỏ', 'Dâu', 'Hồng'], en: 'Crimson' }
  ];

  const MOD_SHORT = {
    veryLight: ['Kem', 'Phấn', 'Sữa', 'Pastel'],
    light:     ['Dịu', 'Nhẹ', 'Sữa', 'Xuân'],
    muted:     ['Khói', 'Đất', 'Trầm', 'Dịu'],
    vivid:     ['Tươi', 'Mọng', 'Rực', 'Nắng'],
    dark:      ['Đậm', 'Nhung', 'Rượu', 'Đêm']
  };

  const CREATIVE_VIBES = [
    'Ngọt dịu và tinh tế, rất hợp cho bánh sinh nhật tối giản.',
    'Sắc màu giàu cảm xúc, lên đẹp khi bắt hoa kem bơ.',
    'Mềm mắt và sang trọng — điểm nhấn hoàn hảo cho tiệc trà.',
    'Tông màu chuẩn tiệm bánh Hàn Quốc, chụp ảnh lên hình cực xinh.',
    'Ấm áp và ngon mắt, phối cùng kem trắng vani rất hài hòa.'
  ];

  function hashHex(hex, salt) {
    let h = 2166136261 ^ (salt || 0);
    for (let i = 0; i < hex.length; i++) {
      h ^= hex.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function nameColor(hex, variantOffset) {
    const norm = Spectral.normalizeHex(hex) || '#FDFCFA';
    const lab = Spectral.hexToLab(norm);
    const [r, g, b] = Spectral.hexToRgb(norm);
    const [h, s, l] = Spectral.rgbToHsl(r, g, b);
    const variant = variantOffset || 0;

    let best1 = null, best2 = null;
    for (let i = 0; i < curatedWithLab.length; i++) {
      const c = curatedWithLab[i];
      const d = Spectral.deltaE2000(lab, c.lab);
      if (!best1 || d < best1.d) {
        best2 = best1; best1 = { c, d };
      } else if (!best2 || d < best2.d) {
        best2 = { c, d };
      }
    }

    if (variant === 0 && best1 && best1.d < 10.5) {
      return {
        name: best1.c.name,
        en: best1.c.en,
        vibe: best1.c.vibe,
        isExactCurated: true
      };
    }

    if (variant === 1 && best2 && best2.d < 17) {
      return {
        name: best2.c.name,
        en: best2.c.en,
        vibe: best2.c.vibe,
        isExactCurated: true
      };
    }

    const seed = hashHex(norm, variant * 131);
    if (s < 10) {
      const neutralNames =
        l > 88 ? ['Kem Vani', 'Trắng Sữa', 'Đường Mịn'] :
        l > 65 ? ['Xám Khói', 'Sương Sớm', 'Gốm Trắng'] :
        l > 35 ? ['Mè Đen', 'Đá Cuội', 'Khói Nhẹ'] :
                 ['Than Tre', 'Cacao Đậm', 'Socola Đêm'];
      return {
        name: neutralNames[seed % neutralNames.length],
        en: best1 ? best1.c.en : 'Neutral',
        vibe: best1 ? best1.c.vibe : CREATIVE_VIBES[seed % CREATIVE_VIBES.length],
        isExactCurated: false
      };
    }

    let modKey = 'vivid';
    if (l >= 80) modKey = 'veryLight';
    else if (l >= 65) modKey = s < 35 ? 'muted' : 'light';
    else if (l <= 34) modKey = 'dark';
    else if (s < 34) modKey = 'muted';

    const fam = HUE_SHORT.find((f) => h <= f.maxH) || HUE_SHORT[0];
    const baseWord = fam.words[seed % fam.words.length];
    const modWord = MOD_SHORT[modKey][(seed >> 3) % MOD_SHORT[modKey].length];
    const finalName = baseWord === modWord ? baseWord : `${baseWord} ${modWord}`;

    return {
      name: finalName,
      en: `${fam.en} Tone`,
      vibe: best1 && best1.d < 18 ? best1.c.vibe : CREATIVE_VIBES[seed % CREATIVE_VIBES.length],
      isExactCurated: false
    };
  }

  /**
   * 12-Season Personal Color Classifier (CIELAB Undertone + Value + Chroma)
   * Returns season group, 12-season sub-palette (EN & VI), traits, and 4-color harmony swatches.
   */
  const PERSONAL_PALETTES = {
    'light-spring':  { season: 'Xuân', en: 'Light Spring',  vi: 'Xuân Nhạt',  traits: 'Ấm · Sáng · Trong',    swatches: ['#FAD9C1', '#F7E396', '#B5E2B7', '#F4A9A8'] },
    'warm-spring':   { season: 'Xuân', en: 'Warm Spring',   vi: 'Xuân Ấm',    traits: 'Ấm · Vàng tươi',       swatches: ['#F6B93B', '#F38153', '#8CC665', '#4DC4B8'] },
    'bright-spring': { season: 'Xuân', en: 'Bright Spring', vi: 'Xuân Rực',   traits: 'Ấm · Rực rỡ · Tươi',   swatches: ['#FF5E5B', '#FFD23F', '#3BCEAC', '#FF8C42'] },

    'light-summer':  { season: 'Hạ',   en: 'Light Summer',  vi: 'Hạ Nhạt',    traits: 'Lạnh · Pastel · Nhẹ',  swatches: ['#F2C6DE', '#C6DEF1', '#D6C8ED', '#BFE3DB'] },
    'cool-summer':   { season: 'Hạ',   en: 'Cool Summer',   vi: 'Hạ Lạnh',    traits: 'Lạnh · Thanh mát',     swatches: ['#D27D9E', '#7AA2C9', '#9982BA', '#6EB0A8'] },
    'soft-summer':   { season: 'Hạ',   en: 'Soft Summer',   vi: 'Hạ Dịu',     traits: 'Lạnh · Khói · Dịu',    swatches: ['#B98D99', '#889FB2', '#9EA79B', '#A394AB'] },

    'soft-autumn':   { season: 'Thu',  en: 'Soft Autumn',   vi: 'Thu Dịu',    traits: 'Ấm · Trầm · Nhẹ nhàng', swatches: ['#C99582', '#A6B08E', '#D1B38A', '#B58972'] },
    'warm-autumn':   { season: 'Thu',  en: 'Warm Autumn',   vi: 'Thu Ấm',     traits: 'Ấm · Cổ điển · Đất',   swatches: ['#C66A43', '#C99738', '#6F8245', '#9E5C39'] },
    'deep-autumn':   { season: 'Thu',  en: 'Deep Autumn',   vi: 'Thu Đậm',    traits: 'Ấm · Sâu · Sang trọng', swatches: ['#8C3B2B', '#5A3A27', '#355A3E', '#946B2D'] },

    'deep-winter':   { season: 'Đông', en: 'Deep Winter',   vi: 'Đông Đậm',   traits: 'Lạnh · Sâu · Quyền lực', swatches: ['#7A1C32', '#1D2E5E', '#1F5346', '#4E2654'] },
    'cool-winter':   { season: 'Đông', en: 'Cool Winter',   vi: 'Đông Lạnh',  traits: 'Lạnh · Sắc nét',       swatches: ['#C2185B', '#1D56B8', '#5E359B', '#168582'] },
    'bright-winter': { season: 'Đông', en: 'Bright Winter', vi: 'Đông Rực',   traits: 'Lạnh · Tương phản cao', swatches: ['#E6195E', '#1B6EF3', '#00A896', '#7B2CBF'] }
  };

  function analyzePersonalColor(hex) {
    const norm = Spectral.normalizeHex(hex) || '#FDFCFA';
    const [L, a, b] = Spectral.hexToLab(norm);
    const [r, g, bl] = Spectral.hexToRgb(norm);
    const [h, s, l] = Spectral.rgbToHsl(r, g, bl);
    const C = Math.hypot(a, b);

    // Determine Warm vs Cool undertone using CIELAB b* (yellow-blue axis) & hue temperature
    // Warm hues (yellow, orange, warm green, warm brown, coral): b* positive
    // Cool hues (blue, cyan, purple, berry pink, cool gray): b* negative or low-b magenta/blue
    let warmScore = b * 0.85;
    if (h >= 12 && h <= 135) warmScore += 8;
    else if (h >= 150 && h <= 355) warmScore -= 10;
    // Slight warm bump for creamy off-whites vs cool stark whites
    if (C < 8) {
      warmScore = (b - 1.2) * 3.5;
    }

    const isWarm = warmScore >= 0;

    // Classify into 12-season Personal Color palette
    let key;
    if (isWarm) {
      // Spring (Light / Bright Warm) vs Autumn (Muted / Deep Warm)
      if (L >= 74 && C >= 18) {
        key = (C >= 46 && s >= 58) ? 'warm-spring' : 'light-spring';
      } else if (L <= 44) {
        key = 'deep-autumn';
      } else if (C >= 54 && s >= 56 && L >= 52) {
        key = (C >= 70 || s >= 78) ? 'bright-spring' : 'warm-spring';
      } else if (C <= 34 || s <= 40) {
        key = (L >= 76 && s >= 28) ? 'light-spring' : 'soft-autumn';
      } else {
        key = L >= 60 ? 'warm-spring' : 'warm-autumn';
      }
    } else {
      // Summer (Light / Soft Cool) vs Winter (Deep / Bright Cool)
      if (L >= 75) {
        key = (C <= 18 && L >= 88) ? 'cool-winter' : 'light-summer';
      } else if (L <= 40) {
        key = (C >= 48 && s >= 55) ? 'cool-winter' : 'deep-winter';
      } else if (C >= 56 && s >= 60) {
        key = (C >= 70 || s >= 78) ? 'bright-winter' : 'cool-winter';
      } else if (C <= 34 || s <= 38) {
        key = (L >= 68) ? 'light-summer' : 'soft-summer';
      } else {
        key = (L >= 52) ? 'cool-summer' : 'cool-winter';
      }
    }

    const p = PERSONAL_PALETTES[key];
    return {
      id: key,
      season: p.season,
      en: p.en,
      vi: p.vi,
      traits: p.traits,
      undertone: isWarm ? 'Warm (Ấm)' : 'Cool (Lạnh)',
      swatches: p.swatches
    };
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.Namer = {
    nameColor,
    analyzePersonalColor,
    CURATED_COLORS,
    PERSONAL_PALETTES
  };
})(window);
