/**
 * Curated Database of Real-World Baking Gel Food Colorings
 * Researched from AmeriColor Soft Gel Paste, Wilton Icing Color & Chefmaster Liqua-Gel standards.
 */
(function (global) {
  'use strict';

  const FROSTING_BASES = [
    {
      id: 'white',
      name: 'Kem sữa tươi (lì–mờ)',
      shortName: 'Kem sữa tươi',
      hex: '#FDFCFA',
      baseWeight: 0, // Pure pigment ratio without yellow cast
      defaultFinish: 'matte',
      description: 'Kem sữa tươi (Whipping / Topping) có bề mặt lì–mờ tự nhiên'
    },
    {
      id: 'buttercream',
      name: 'Kem bơ (bóng mịn)',
      shortName: 'Kem bơ',
      hex: '#F6E8C3',
      baseWeight: 0.9, // Subtle natural butter undertone in real buttercream mixing
      defaultFinish: 'glossy',
      description: 'Kem bơ Thụy Sĩ / kem bơ Ý có ánh vàng nhẹ và bề mặt bóng mịn'
    }
  ];

  // 24 standard gel food coloring pigments used by professional bakers
  const PIGMENTS = [
    // --- Nhóm Cơ Bản & Trung Tính ---
    {
      id: 'bright-white',
      name: 'Trắng Kem',
      enName: 'Bright White',
      brandRef: 'AmeriColor / Chefmaster',
      hex: '#F8F7F4',
      category: 'neutral',
      isBasic12: true,
      note: 'Làm dịu tông màu, pha pastel và khử ánh vàng bơ.'
    },
    {
      id: 'super-red',
      name: 'Đỏ Tươi',
      enName: 'Super Red',
      brandRef: 'AmeriColor / Wilton Red-Red',
      hex: '#D91E2A',
      category: 'red-pink',
      isBasic12: true,
      note: 'Đỏ chuẩn rực rỡ, nền pha cam, đỏ nhung, hồng dâu.'
    },
    {
      id: 'lemon-yellow',
      name: 'Vàng Chanh',
      enName: 'Lemon Yellow',
      brandRef: 'AmeriColor / Wilton',
      hex: '#F7D72C',
      category: 'yellow-orange',
      isBasic12: true,
      note: 'Vàng sáng tươi, pha xanh lá non, bơ sữa và cam tươi.'
    },
    {
      id: 'royal-blue',
      name: 'Xanh Dương Đậm',
      enName: 'Royal Blue',
      brandRef: 'AmeriColor / Wilton',
      hex: '#1B49B8',
      category: 'green-blue',
      isBasic12: true,
      note: 'Xanh dương cơ bản đậm sắc, pha tím, navy và xanh lá.'
    },
    {
      id: 'sky-blue',
      name: 'Xanh Da Trời',
      enName: 'Sky Blue',
      brandRef: 'AmeriColor / Wilton',
      hex: '#4BA3E3',
      category: 'green-blue',
      isBasic12: true,
      note: 'Xanh trong trẻo, rất dễ pha màu Tiffany, xanh mint và mây.'
    },
    {
      id: 'leaf-green',
      name: 'Xanh Lá Cây',
      enName: 'Leaf Green',
      brandRef: 'AmeriColor / Wilton',
      hex: '#3C9D4E',
      category: 'green-blue',
      isBasic12: true,
      note: 'Xanh lá tự nhiên để bắt lá hoa kem bơ và pha tông rêu.'
    },
    {
      id: 'sunset-orange',
      name: 'Cam Rực',
      enName: 'Sunset Orange',
      brandRef: 'Chefmaster / AmeriColor Orange',
      hex: '#F26419',
      category: 'yellow-orange',
      isBasic12: true,
      note: 'Cam ấm rực, nền pha màu cam đất terracotta và bí ngô.'
    },
    {
      id: 'deep-pink',
      name: 'Hồng Dâu',
      enName: 'Deep Pink / Rose',
      brandRef: 'AmeriColor / Wilton Rose',
      hex: '#E84A7F',
      category: 'red-pink',
      isBasic12: true,
      note: 'Hồng rực tông lạnh nhẹ, pha hồng đất và cánh hoa hồng.'
    },
    {
      id: 'violet',
      name: 'Tím Hoa Cà',
      enName: 'Violet',
      brandRef: 'AmeriColor / Wilton',
      hex: '#6E3BA8',
      category: 'purple',
      isBasic12: true,
      note: 'Tím đậm chuẩn, chấm cực nhỏ giúp khử vàng kem bơ.'
    },
    {
      id: 'ivory',
      name: 'Vàng Ngà',
      enName: 'Ivory',
      brandRef: 'AmeriColor / Wilton',
      hex: '#E7CF9B',
      category: 'neutral',
      isBasic12: true,
      note: 'Bí quyết pha tông Vintage, kem cổ điển và màu da tự nhiên.'
    },
    {
      id: 'chocolate-brown',
      name: 'Nâu Socola',
      enName: 'Chocolate Brown',
      brandRef: 'AmeriColor / Wilton Brown',
      hex: '#5C3824',
      category: 'neutral',
      isBasic12: true,
      note: 'Tạo chiều sâu trầm ấm (dusty / mocha / terracotta) cho mọi màu.'
    },
    {
      id: 'super-black',
      name: 'Đen Tuyền',
      enName: 'Super Black',
      brandRef: 'AmeriColor / Chefmaster Coal',
      hex: '#222124',
      category: 'neutral',
      isBasic12: true,
      note: 'Làm tối màu sang tông Navy, Đỏ rượu vang hoặc Xám khói.'
    },

    // --- 12 Màu Mở Rộng Chuyên Dụng Cho Tiệm Bánh ---
    {
      id: 'burgundy',
      name: 'Đỏ Đô Rượu Vang',
      enName: 'Burgundy / Maroon',
      brandRef: 'AmeriColor / Wilton',
      hex: '#7A1C32',
      category: 'red-pink',
      isBasic12: false,
      note: 'Đỏ trầm quý phái, lý tưởng cho bánh cưới và hoa hồng cổ điển.'
    },
    {
      id: 'soft-pink',
      name: 'Hồng Phấn',
      enName: 'Soft Pink',
      brandRef: 'AmeriColor / Wilton Pink',
      hex: '#F4A6BE',
      category: 'red-pink',
      isBasic12: false,
      note: 'Hồng baby ngọt ngào, ít lo bị quá tay khi pha kem pastel.'
    },
    {
      id: 'peach-coral',
      name: 'Cam Đào San Hô',
      enName: 'Peach / Coral',
      brandRef: 'AmeriColor Peach',
      hex: '#F48A64',
      category: 'yellow-orange',
      isBasic12: false,
      note: 'Sắc đào mềm mại, rất thịnh hành cho bánh phong cách Hàn Quốc.'
    },
    {
      id: 'golden-yellow',
      name: 'Vàng Nghệ Mật Ong',
      enName: 'Golden / Egg Yellow',
      brandRef: 'Wilton / AmeriColor',
      hex: '#F4A918',
      category: 'yellow-orange',
      isBasic12: false,
      note: 'Vàng ấm đậm sắc hơn vàng chanh, pha màu vàng mù tạt rất đẹp.'
    },
    {
      id: 'mint-green',
      name: 'Xanh Lá Non',
      enName: 'Mint / Electric Green',
      brandRef: 'AmeriColor / Chefmaster',
      hex: '#7AC954',
      category: 'green-blue',
      isBasic12: false,
      note: 'Xanh tươi trẻ, pha xanh matcha sáng và lá non mùa xuân.'
    },
    {
      id: 'moss-green',
      name: 'Xanh Bơ Rêu',
      enName: 'Avocado / Moss Green',
      brandRef: 'AmeriColor Avocado',
      hex: '#697D3D',
      category: 'green-blue',
      isBasic12: false,
      note: 'Tông xanh sage / olive tự nhiên cho lá bạch đàn và bánh vintage.'
    },
    {
      id: 'forest-green',
      name: 'Xanh Rừng Sâu',
      enName: 'Forest Green',
      brandRef: 'AmeriColor / Wilton Juniper',
      hex: '#1F5E3B',
      category: 'green-blue',
      isBasic12: false,
      note: 'Xanh thông đậm, dùng cho bánh Giáng Sinh và lá đậm.'
    },
    {
      id: 'teal',
      name: 'Xanh Mòng Két',
      enName: 'Teal',
      brandRef: 'AmeriColor / Wilton',
      hex: '#178582',
      category: 'green-blue',
      isBasic12: false,
      note: 'Xanh ngọc sâu pha giữa lam và lục, cực hợp bánh biển.'
    },
    {
      id: 'navy-blue',
      name: 'Xanh Navy',
      enName: 'Navy Blue',
      brandRef: 'AmeriColor / Chefmaster',
      hex: '#1D2E5E',
      category: 'green-blue',
      isBasic12: false,
      note: 'Xanh đêm sang trọng, đỡ tốn gel đen hơn khi pha từ Royal Blue.'
    },
    {
      id: 'lavender',
      name: 'Tím Oải Hương',
      enName: 'Lavender / Regal Purple',
      brandRef: 'AmeriColor / Chefmaster',
      hex: '#9B6CC7',
      category: 'purple',
      isBasic12: false,
      note: 'Tím dịu thanh thoát cho bánh khoai môn, bánh cưới mùa xuân.'
    },
    {
      id: 'fleshtone',
      name: 'Màu Da',
      enName: 'Fleshtone',
      brandRef: 'AmeriColor Fleshtone',
      hex: '#E6B39A',
      category: 'neutral',
      isBasic12: false,
      note: 'Chuyên dụng cho fondant tạo hình nhân vật và tông nude ấm.'
    },
    {
      id: 'warm-brown',
      name: 'Nâu Đồng Caramel',
      enName: 'Warm Brown / Copper',
      brandRef: 'AmeriColor Copper',
      hex: '#A45D35',
      category: 'neutral',
      isBasic12: false,
      note: 'Nâu đỏ ấm áp, pha màu gỉ sét, gỗ quế và trà sữa cực chuẩn.'
    }
  ];

  const CATEGORIES = [
    { id: 'all', label: 'Tất cả (24)' },
    { id: 'basic12', label: 'Bộ 12 cơ bản' },
    { id: 'red-pink', label: 'Đỏ & Hồng' },
    { id: 'yellow-orange', label: 'Vàng & Cam' },
    { id: 'green-blue', label: 'Xanh lá & Dương' },
    { id: 'purple', label: 'Tím' },
    { id: 'neutral', label: 'Trung tính & Nâu' }
  ];

  // Curated trendy cake/buttercream color presets for 1-click HEX inspiration
  const CAKE_PRESETS = [
    { name: 'Hồng Đất Vintage', hex: '#C98A92' },
    { name: 'Xanh Bơ Sage', hex: '#9BAE8C' },
    { name: 'Cam Đất Terracotta', hex: '#C96A4B' },
    { name: 'Tím Khoai Môn', hex: '#B99CD4' },
    { name: 'Xanh Tiffany', hex: '#7BC9C1' },
    { name: 'Vàng Bơ Hàn Quốc', hex: '#F3DF99' },
    { name: 'Matcha Uji', hex: '#7FA15A' },
    { name: 'Trà Sữa Mocha', hex: '#B4886B' },
    { name: 'Đỏ Nhung Velvet', hex: '#9E1F32' },
    { name: 'Xanh Khói Dusty Blue', hex: '#6F8FA8' },
    { name: 'Cam Đào Sữa', hex: '#F2B49B' },
    { name: 'Xanh Rừng Thông', hex: '#2F5D46' }
  ];

  function getPigmentById(id) {
    return PIGMENTS.find((p) => p.id === id) || null;
  }

  function getBaseById(id) {
    return FROSTING_BASES.find((b) => b.id === id) || FROSTING_BASES[0];
  }

  global.ColorLab = global.ColorLab || {};
  global.ColorLab.Pigments = {
    FROSTING_BASES,
    PIGMENTS,
    CATEGORIES,
    CAKE_PRESETS,
    getPigmentById,
    getBaseById
  };
})(window);
