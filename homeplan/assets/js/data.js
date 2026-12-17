/* HomePlan 10cm — 데이터 (방 종류 · 가구 카탈로그 · 시작 프리셋 · 제휴 링크 슬롯)
   1칸 = 10cm × 10cm, 모든 치수 단위는 cm. */
(function () {
  "use strict";

  var CM_PER_GRID = 10;
  var PYEONG_M2 = 3.305785; // 1평 = 3.305785㎡

  /* ───────────── 제휴(어필리에이트) 링크 슬롯 ─────────────
     쿠팡 파트너스 · IKEA · 오늘의집 등의 '상품 보기' 링크를 여기에 넣으면
     추천 카드의 버튼이 해당 URL로 연결됩니다. 비어 있으면 '#'(안내만 표시).
     카탈로그 id 또는 검색어(kw)를 키로 씁니다. 가짜 가격/재고는 표시하지 않습니다. */
  window.HOMEPLAN_CONFIG = {
    affiliateLinks: {
      // 'sofa-3': 'https://link.coupang.com/a/...',
      // 'bed-queen': 'https://www.ikea.com/kr/ko/...',
      // '러그 200x150': 'https://ohou.se/...'
    },
    affiliateStores: ["네이버쇼핑", "쿠팡", "오늘의집", "AliExpress"],
    defaultAffiliateUrl: "#",
    storeName: "HomePlan 10cm",

    /* ───────────── 🛒 구매 링크 설정 (한 곳에서 관리) ─────────────
       제휴(어필리에이트) 승인이 나면 아래 affiliateIds 에 ID만 채워 넣으면
       배치한 가구의 모든 「구매하기」 버튼이 추적 링크로 바뀝니다.
       (비어 있으면 각 쇼핑몰의 상품 검색 결과로 연결됩니다 — 가짜 상품/가격은 만들지 않습니다.) */
    shop: {
      affiliateIds: { naver: "", coupang: "", ohou: "", ali: "" },
      stores: [
        { id: "naver",   name: "네이버쇼핑", url: "https://search.shopping.naver.com/search/all?query={q}", aff: "&n_media={id}" },
        { id: "coupang", name: "쿠팡",       url: "https://www.coupang.com/np/search?q={q}",                 aff: "&affiliate={id}" },
        { id: "ohou",    name: "오늘의집",   url: "https://ohou.se/search?query={q}",                       aff: "&utm_source={id}" },
        { id: "ali",     name: "AliExpress", url: "https://www.aliexpress.com/wholesale?SearchText={q}",      aff: "&aff_id={id}" }
      ]
    }
  };

  /* ───────────── 방 종류 ───────────── */
  var ROOM_TYPES = [
    { id: "living",  name: "거실",          en: "Living",  icon: "🛋️", fill: "#F8F2E7", wall: "#B08A58", ink: "#7A5A2F", soft: "#EFE3CF" },
    { id: "bedroom", name: "침실",          en: "Bedroom", icon: "🛏️", fill: "#EEF2F8", wall: "#6C8BB5", ink: "#3E5875", soft: "#DCE5F0" },
    { id: "kitchen", name: "주방",          en: "Kitchen", icon: "🍳", fill: "#EBF2EC", wall: "#5F8F73", ink: "#37624A", soft: "#D9E7DE" },
    { id: "bath",    name: "화장실",        en: "Bath",    icon: "🛁", fill: "#E8F1F4", wall: "#5A8D9C", ink: "#2F6070", soft: "#D6E6EB" },
    { id: "entry",   name: "현관/복도",     en: "Entry",   icon: "🚪", fill: "#F1F0F4", wall: "#7A76A0", ink: "#4E4A72", soft: "#E3E1EC" },
    { id: "study",   name: "드레스룸/서재", en: "Study",   icon: "📚", fill: "#F1EDF6", wall: "#8672B4", ink: "#584585", soft: "#E4DCF1" },
    { id: "balcony", name: "발코니/테라스", en: "Balcony", icon: "🌿", fill: "#EFF3E6", wall: "#7B9A4C", ink: "#4F6A24", soft: "#E1EBD1" }
  ];

  /* ───────────── 가구 · 소품 카탈로그 (실측 cm) ───────────── */
  var RAW_CATALOG = [
    // 침실
    { id: "bed-single", group: "bed", cat: "bedroom", name: "싱글침대", short: "싱글침대", w: 100, h: 200, shape: "bed", icon: "🛏️", style: "미니멀", pillows: 1 },
    { id: "bed-queen",  group: "bed", cat: "bedroom", name: "퀸침대", short: "퀸침대", w: 150, h: 200, shape: "bed", icon: "🛏️", style: "북유럽", pillows: 2 },
    { id: "bed-king",   group: "bed", cat: "bedroom", name: "킹침대", short: "킹침대", w: 180, h: 200, shape: "bed", icon: "🛏️", style: "모던", pillows: 2 },
    { id: "wardrobe",   group: "wardrobe", cat: "bedroom", name: "옷장", short: "옷장", w: 120, h: 60, shape: "wardrobe", icon: "🚪", style: "미니멀" },
    { id: "dresser",    group: "dresser", cat: "bedroom", name: "화장대", short: "화장대", w: 100, h: 45, shape: "dresser", icon: "🪞", style: "우드톤" },
    { id: "nightstand", group: "nightstand", cat: "bedroom", name: "협탁", short: "협탁", w: 45, h: 45, shape: "nightstand", icon: "🕯️", style: "우드톤" },
    // 거실
    { id: "sofa-3",   group: "sofa", cat: "living", name: "3인 소파", short: "3인 소파", w: 220, h: 95, shape: "sofa", icon: "🛋️", style: "북유럽" },
    { id: "sofa-l",   group: "sofa", cat: "living", name: "L자 소파", short: "L자 소파", w: 280, h: 160, shape: "lsofa", icon: "🛋️", style: "모던" },
    { id: "tv",       group: "tv", cat: "living", name: "TV장", short: "TV장", w: 180, h: 45, shape: "tv", icon: "📺", style: "미니멀" },
    { id: "table",    group: "table", cat: "living", name: "거실 테이블", short: "테이블", w: 120, h: 60, shape: "table", icon: "🪵", style: "우드톤" },
    { id: "armchair", group: "armchair", cat: "living", name: "안마의자/1인체어", short: "1인체어", w: 85, h: 85, shape: "armchair", icon: "💺", style: "코지" },
    // 주방/식당
    { id: "dining4",  group: "dining", cat: "kitchen", name: "4인 식탁", short: "4인 식탁", w: 140, h: 80, shape: "dining4", icon: "🍽️", style: "우드톤" },
    { id: "dining6",  group: "dining", cat: "kitchen", name: "6인 식탁", short: "6인 식탁", w: 180, h: 90, shape: "dining6", icon: "🍽️", style: "우드톤" },
    { id: "fridge",   group: "fridge", cat: "kitchen", name: "냉장고", short: "냉장고", w: 90, h: 75, shape: "fridge", icon: "🧊", style: "미니멀" },
    { id: "island",   group: "island", cat: "kitchen", name: "아일랜드 식탁", short: "아일랜드", w: 150, h: 70, shape: "island", icon: "🥗", style: "모던" },
    { id: "washer",   group: "washer", cat: "kitchen", name: "세탁기/건조기", short: "세탁기", w: 70, h: 70, shape: "washer", icon: "🌀", style: "미니멀" },
    // 벽걸이 / 소품
    { id: "art80",  group: "art", cat: "decor", name: "벽걸이 액자/사진 80×5", short: "액자 80", w: 80, h: 5, shape: "art", icon: "🖼️", style: "모던", wall: true, kw: "벽걸이 액자 80x5" },
    { id: "art120", group: "art", cat: "decor", name: "벽걸이 액자/사진 120×5", short: "액자 120", w: 120, h: 5, shape: "art", icon: "🖼️", style: "모던", wall: true, kw: "벽걸이 액자 120x5" },
    { id: "lamp",   group: "lamp", cat: "decor", name: "스탠드 조명", short: "조명", w: 40, h: 40, shape: "lamp", icon: "💡", style: "코지" },
    { id: "plant",  group: "plant", cat: "decor", name: "대형 화분", short: "화분", w: 50, h: 50, shape: "plant", icon: "🪴", style: "북유럽" },
    { id: "rug",    group: "rug", cat: "decor", name: "러그", short: "러그", w: 200, h: 150, shape: "rug", icon: "🧶", style: "북유럽", rug: true },
    // 현관 · 수납
    { id: "shoe",   group: "wardrobe", cat: "entry", name: "신발장", short: "신발장", w: 120, h: 35, shape: "shoe", icon: "👟", style: "미니멀" },
    { id: "mat",    group: "rug", cat: "entry", name: "현관 매트", short: "매트", w: 90, h: 60, shape: "mat", icon: "🚪", style: "코지", rug: true }
  ];

  var STYLE_COLORS = {
    bedroom: { fill: "#F3ECE2", stroke: "#8E7050", accent: "#E0D0BC", ink: "#6A5040" },
    living:  { fill: "#E9EEF5", stroke: "#708A9E", accent: "#CBD8E4", ink: "#415970" },
    kitchen: { fill: "#EAF2EE", stroke: "#6D9078", accent: "#CFE2D6", ink: "#3D6650" },
    decor:   { fill: "#F7F0E2", stroke: "#A98A5C", accent: "#EEDCB9", ink: "#755A2E" },
    entry:   { fill: "#F1F0F4", stroke: "#7E7AA2", accent: "#E1DEEC", ink: "#4E4A72" }
  };

  /* ───────────── 🛒 상품 · 가격대 데이터 (배치한 가구마다 구매 링크) ─────────────
     price: [최소, 최대] 원 — 일반적인 시중 가격대를 참고한 예상 범위입니다.
     q: 쇼핑몰 검색어. 카탈로그 id 로 찾으므로 여기 한 곳만 고치면 됩니다. */
  var SHOP_ITEMS = {
    "bed-single": { price: [90000, 320000],   q: "싱글 침대 프레임" },
    "bed-queen":  { price: [180000, 650000],  q: "퀸 침대 프레임 150x200" },
    "bed-king":   { price: [250000, 900000],  q: "킹 침대 프레임 180x200" },
    "wardrobe":   { price: [150000, 700000],  q: "옷장 120cm" },
    "dresser":    { price: [90000, 380000],   q: "화장대 100cm" },
    "nightstand": { price: [30000, 150000],   q: "침대 협탁 45cm" },
    "sofa-3":     { price: [250000, 900000],  q: "3인 소파 220cm" },
    "sofa-l":     { price: [450000, 1600000], q: "L자 소파 280cm" },
    "tv":         { price: [90000, 450000],   q: "TV 거실장 180cm" },
    "table":      { price: [60000, 300000],   q: "거실 테이블 120cm" },
    "armchair":   { price: [90000, 500000],   q: "1인 체어 안마의자" },
    "dining4":    { price: [150000, 600000],  q: "4인 식탁 140cm" },
    "dining6":    { price: [250000, 900000],  q: "6인 식탁 180cm" },
    "fridge":     { price: [500000, 2200000], q: "냉장고 870리터" },
    "island":     { price: [200000, 700000],  q: "아일랜드 식탁 150cm" },
    "washer":     { price: [400000, 1500000], q: "드럼세탁기 9kg" },
    "art80":      { price: [15000, 120000],   q: "벽걸이 액자 80x100" },
    "art120":     { price: [25000, 180000],   q: "벽걸이 액자 120x80" },
    "lamp":       { price: [20000, 180000],   q: "스탠드 조명" },
    "plant":      { price: [15000, 120000],   q: "대형 화분 인테리어 화분" },
    "rug":        { price: [30000, 280000],   q: "거실 러그 200x150" },
    "shoe":       { price: [50000, 320000],   q: "현관 신발장 120cm" },
    "mat":        { price: [12000, 60000],    q: "현관 매트" }
  };

  var CATALOG = {};
  var CATALOG_LIST = [];
  var CAT_LABELS = { bedroom: "침실", living: "거실", kitchen: "주방 · 식당", decor: "벽걸이 · 소품", entry: "현관 · 수납" };

  RAW_CATALOG.forEach(function (c) {
    var pal = STYLE_COLORS[c.cat] || STYLE_COLORS.decor;
    var shop = SHOP_ITEMS[c.id] || { price: [30000, 300000], q: c.name };
    var item = {
      id: c.id, group: c.group, cat: c.cat, name: c.name, short: c.short, w: c.w, h: c.h,
      shape: c.shape, icon: c.icon, style: c.style,
      wall: !!c.wall, rug: !!c.rug, pillows: c.pillows || 2,
      kw: c.kw || (c.name + " " + c.w + "x" + c.h),
      priceMin: shop.price[0], priceMax: shop.price[1], shopQuery: shop.q,
      fill: c.fill || pal.fill, stroke: c.stroke || pal.stroke, accent: c.accent || pal.accent, ink: c.ink || pal.ink
    };
    // 개별 색 보정
    if (c.id === "rug") { item.fill = "#F8E8D8"; item.stroke = "#CC9C76"; item.accent = "#EBD1BA"; item.ink = "#8B5E3C"; }
    if (c.id === "table") { item.fill = "#F1E4CE"; item.stroke = "#A9865A"; item.accent = "#E4D3B7"; item.ink = "#6B5638"; }
    if (c.id === "plant") { item.fill = "#CFE6B2"; item.stroke = "#5E8F3F"; item.accent = "#8FC06A"; item.ink = "#3F6A28"; }
    if (c.id === "lamp") { item.fill = "#FFE9A8"; item.stroke = "#C4942A"; item.accent = "#FFF6D8"; item.ink = "#7A5A16"; }
    if (c.id === "tv") { item.fill = "#EDE7DD"; item.stroke = "#7D6C58"; item.accent = "#334155"; item.ink = "#4B3D2D"; }
    if (c.id === "sofa-3" || c.id === "sofa-l" || c.id === "armchair") { item.fill = "#E3EBF4"; item.stroke = "#5F7D9E"; item.accent = "#C2D2E4"; }
    if (c.id === "bed-single" || c.id === "bed-queen" || c.id === "bed-king") { item.fill = "#F4E9DA"; item.stroke = "#A17C58"; item.accent = "#CDB193"; }
    if (c.id === "fridge" || c.id === "washer") { item.fill = "#EEF2F6"; item.stroke = "#6E7F92"; item.accent = "#D6DFE8"; item.ink = "#455566"; }
    CATALOG[c.id] = item;
    CATALOG_LIST.push(item);
  });

  function roomType(id) {
    for (var i = 0; i < ROOM_TYPES.length; i++) if (ROOM_TYPES[i].id === id) return ROOM_TYPES[i];
    return ROOM_TYPES[0];
  }

  /* ───────────── 시작 프리셋 (모든 치수 cm, 10cm 격자) ─────────────
     rooms: id, type, name, x, y, w, h
     openings: room(방 id), kind("door"|"window"), wall("top"|"right"|"bottom"|"left"),
               pos(벽 시작점에서 문/창 중심까지), width, subtype("swing"|"sliding")
     items: cat(카탈로그 id), x, y(좌상단), rot(0|90|180|270) */
  var STARTER_PRESETS = {
    country: {
      id: "country",
      name: "전원주택 단층",
      badge: "32평",
      emoji: "🏡",
      summary: "105.6㎡ · 31.9평 · 방 9개",
      desc: "거실 · 주방 · 침실 3 · 드레스룸 · 테라스가 있는 단층 주택",
      bounds: { w: 1200, h: 1000 },
      rooms: [
        { id: "living",  type: "living",  name: "거실",           x: 60,  y: 60,  w: 500, h: 420 },
        { id: "bed1",    type: "bedroom", name: "침실 1",         x: 560, y: 60,  w: 340, h: 420 },
        { id: "kitchen", type: "kitchen", name: "주방",           x: 900, y: 60,  w: 260, h: 420 },
        { id: "entry",   type: "entry",   name: "현관/복도",      x: 60,  y: 480, w: 300, h: 240 },
        { id: "bath",    type: "bath",    name: "화장실",         x: 360, y: 480, w: 220, h: 240 },
        { id: "study",   type: "study",   name: "드레스룸",       x: 580, y: 480, w: 280, h: 240 },
        { id: "bed2",    type: "bedroom", name: "침실 2",         x: 860, y: 480, w: 300, h: 540 },
        { id: "bed3",    type: "bedroom", name: "침실 3",         x: 60,  y: 720, w: 520, h: 300 },
        { id: "balcony", type: "balcony", name: "테라스",         x: 580, y: 720, w: 280, h: 300 }
      ],
      openings: [
        { room: "entry",   kind: "door",   wall: "left",   pos: 120, width: 90,  subtype: "swing" },
        { room: "entry",   kind: "door",   wall: "top",    pos: 150, width: 120, subtype: "sliding" },
        { room: "bed1",    kind: "door",   wall: "left",   pos: 210, width: 90,  subtype: "swing" },
        { room: "bath",    kind: "door",   wall: "left",   pos: 120, width: 80,  subtype: "swing" },
        { room: "study",   kind: "door",   wall: "top",    pos: 140, width: 80,  subtype: "sliding" },
        { room: "bed3",    kind: "door",   wall: "top",    pos: 150, width: 90,  subtype: "swing" },
        { room: "bed2",    kind: "door",   wall: "left",   pos: 120, width: 90,  subtype: "swing" },
        { room: "kitchen", kind: "door",   wall: "left",   pos: 210, width: 100, subtype: "sliding" },
        { room: "living",  kind: "window", wall: "top",    pos: 250, width: 180 },
        { room: "living",  kind: "window", wall: "left",   pos: 330, width: 140 },
        { room: "bed1",    kind: "window", wall: "top",    pos: 170, width: 140 },
        { room: "kitchen", kind: "window", wall: "right",  pos: 210, width: 120 },
        { room: "bed2",    kind: "window", wall: "right",  pos: 270, width: 160 },
        { room: "bed3",    kind: "window", wall: "bottom", pos: 260, width: 180 },
        { room: "balcony", kind: "window", wall: "bottom", pos: 140, width: 180 },
        { room: "study",   kind: "window", wall: "bottom", pos: 140, width: 120 }
      ],
      items: [
        // 거실
        { cat: "tv",      x: 220, y: 70,  rot: 0 },
        { cat: "rug",     x: 210, y: 185, rot: 0 },
        { cat: "table",   x: 250, y: 240, rot: 0 },
        { cat: "sofa-3",  x: 200, y: 375, rot: 0 },
        { cat: "lamp",    x: 510, y: 70,  rot: 0 },
        { cat: "plant",   x: 70,  y: 420, rot: 0 },
        { cat: "art120",  x: 65,  y: 180, rot: 90 },
        // 침실 1
        { cat: "bed-queen",  x: 570, y: 70,  rot: 0 },
        { cat: "nightstand", x: 725, y: 70,  rot: 0 },
        { cat: "dresser",    x: 845, y: 180, rot: 90 },
        { cat: "wardrobe",   x: 680, y: 410, rot: 0 },
        // 주방
        { cat: "fridge",  x: 910, y: 70,  rot: 0 },
        { cat: "dining4", x: 960, y: 230, rot: 0 },
        { cat: "washer",  x: 910, y: 400, rot: 0 },
        // 현관 · 드레스룸
        { cat: "art80",   x: 150, y: 485, rot: 0 },
        { cat: "dresser", x: 590, y: 490, rot: 0 },
        // 침실 2
        { cat: "bed-single", x: 870, y: 490, rot: 0 },
        { cat: "nightstand", x: 975, y: 490, rot: 0 },
        { cat: "rug",        x: 880, y: 710, rot: 0 },
        { cat: "wardrobe",   x: 870, y: 950, rot: 0 },
        // 침실 3
        { cat: "bed-king",   x: 70,  y: 730, rot: 0 },
        { cat: "nightstand", x: 255, y: 730, rot: 0 },
        { cat: "wardrobe",   x: 450, y: 730, rot: 0 },
        // 테라스
        { cat: "plant", x: 590, y: 730, rot: 0 },
        { cat: "plant", x: 800, y: 960, rot: 0 }
      ]
    },

    apt84: {
      id: "apt84",
      name: "국민평형 아파트",
      badge: "84㎡ · 25평형",
      emoji: "🏢",
      summary: "82.1㎡ · 24.8평 · 방 10개",
      desc: "현관문이 바깥 벽에 있는 아파트 — 거실 · 주방/식당 · 침실 3 · 화장실 · 드레스룸 · 발코니",
      bounds: { w: 1200, h: 900 },
      rooms: [
        { id: "living",  type: "living",  name: "거실",      x: 60,  y: 460, w: 440, h: 360 },
        { id: "kitchen", type: "kitchen", name: "주방/식당", x: 60,  y: 60,  w: 440, h: 400 },
        { id: "bed1",    type: "bedroom", name: "침실 1",    x: 500, y: 60,  w: 360, h: 240 },
        { id: "hall",    type: "entry",   name: "복도",      x: 500, y: 300, w: 360, h: 180 },
        { id: "bed2",    type: "bedroom", name: "침실 2",    x: 500, y: 480, w: 360, h: 220 },
        { id: "entry",   type: "entry",   name: "현관",      x: 500, y: 700, w: 220, h: 120 },
        { id: "bath",    type: "bath",    name: "화장실",    x: 860, y: 60,  w: 280, h: 180 },
        { id: "study",   type: "study",   name: "드레스룸",  x: 860, y: 240, w: 280, h: 160 },
        { id: "bed3",    type: "bedroom", name: "침실 3",    x: 860, y: 400, w: 280, h: 300 },
        { id: "balcony", type: "balcony", name: "발코니",    x: 720, y: 700, w: 420, h: 120 }
      ],
      openings: [
        // 🚪 현관문 — 집 바깥(아래) 벽에 난 대문. 복도·현관으로 들어옵니다.
        { room: "entry",   kind: "door",   wall: "bottom", pos: 110, width: 100, subtype: "main" },
        // 현관 → 거실
        { room: "entry",   kind: "door",   wall: "left",   pos: 60,  width: 90,  subtype: "swing" },
        // 거실 ↔ 주방/식당 (큰 미닫이)
        { room: "living",  kind: "door",   wall: "top",    pos: 210, width: 160, subtype: "sliding" },
        { room: "bed1",    kind: "door",   wall: "left",   pos: 140, width: 80,  subtype: "swing" },
        { room: "bath",    kind: "door",   wall: "left",   pos: 90,  width: 70,  subtype: "swing" },
        { room: "bed2",    kind: "door",   wall: "top",    pos: 180, width: 90,  subtype: "swing" },
        { room: "study",   kind: "door",   wall: "left",   pos: 110, width: 80,  subtype: "swing" },
        { room: "bed3",    kind: "door",   wall: "left",   pos: 40,  width: 70,  subtype: "swing" },
        { room: "living",  kind: "window", wall: "left",   pos: 180, width: 180 },
        { room: "living",  kind: "window", wall: "bottom", pos: 220, width: 200 },
        { room: "kitchen", kind: "window", wall: "top",    pos: 220, width: 180 },
        { room: "kitchen", kind: "window", wall: "left",   pos: 200, width: 140 },
        { room: "bed1",    kind: "window", wall: "top",    pos: 180, width: 140 },
        { room: "bath",    kind: "window", wall: "top",    pos: 140, width: 100 },
        { room: "study",   kind: "window", wall: "right",  pos: 80,  width: 90 },
        { room: "bed3",    kind: "window", wall: "right",  pos: 150, width: 160 },
        { room: "bed2",    kind: "window", wall: "bottom", pos: 290, width: 120 },
        { room: "balcony", kind: "window", wall: "bottom", pos: 210, width: 240 }
      ],
      items: [
        // 거실
        { cat: "tv",      x: 70,  y: 470, rot: 90 },
        { cat: "rug",     x: 150, y: 540, rot: 0 },
        { cat: "table",   x: 230, y: 560, rot: 90 },
        { cat: "sofa-3",  x: 395, y: 520, rot: 90 },
        { cat: "plant",   x: 70,  y: 755, rot: 0 },
        // 주방/식당
        { cat: "dining4", x: 70,  y: 70,  rot: 0 },
        { cat: "fridge",  x: 400, y: 70,  rot: 0 },
        { cat: "washer",  x: 430, y: 380, rot: 0 },
        // 침실 1
        { cat: "bed-queen",  x: 510, y: 70,  rot: 0 },
        { cat: "nightstand", x: 665, y: 70,  rot: 0 },
        { cat: "wardrobe",   x: 790, y: 70,  rot: 90 },
        // 침실 2
        { cat: "bed-single", x: 510, y: 490, rot: 0 },
        { cat: "nightstand", x: 620, y: 490, rot: 0 },
        { cat: "wardrobe",   x: 790, y: 490, rot: 90 },
        // 현관 (신발장 · 매트)
        { cat: "shoe", x: 500, y: 705, rot: 0 },
        { cat: "mat",  x: 560, y: 750, rot: 0 },
        // 드레스룸
        { cat: "dresser", x: 870, y: 250, rot: 0 },
        // 침실 3
        { cat: "bed-king",   x: 870,  y: 410, rot: 0 },
        { cat: "nightstand", x: 1085, y: 410, rot: 0 },
        { cat: "wardrobe",   x: 870,  y: 632, rot: 0 },
        // 발코니
        { cat: "plant", x: 730,  y: 710, rot: 0 },
        { cat: "plant", x: 1085, y: 758, rot: 0 }
      ]
    },

    studio: {
      id: "studio",
      name: "원룸 / 오피스텔",
      badge: "10평",
      emoji: "🏠",
      summary: "33.0㎡ · 10.0평 · 방 4개",
      desc: "침실 겸 거실 · 주방 · 화장실 · 현관이 모인 10평 원룸",
      bounds: { w: 800, h: 700 },
      rooms: [
        { id: "room",    type: "living",  name: "원룸 (침실+거실)", x: 60,  y: 60,  w: 400, h: 550 },
        { id: "kitchen", type: "kitchen", name: "주방",             x: 460, y: 60,  w: 200, h: 280 },
        { id: "bath",    type: "bath",    name: "화장실",           x: 460, y: 340, w: 200, h: 150 },
        { id: "entry",   type: "entry",   name: "현관",             x: 460, y: 490, w: 200, h: 120 }
      ],
      openings: [
        { room: "room",    kind: "window", wall: "top",    pos: 200, width: 180 },
        { room: "room",    kind: "window", wall: "left",   pos: 275, width: 120 },
        { room: "kitchen", kind: "window", wall: "right",  pos: 140, width: 100 },
        { room: "kitchen", kind: "door",   wall: "left",   pos: 140, width: 100, subtype: "sliding" },
        { room: "bath",    kind: "door",   wall: "left",   pos: 75,  width: 70,  subtype: "swing" },
        { room: "entry",   kind: "door",   wall: "left",   pos: 60,  width: 100, subtype: "sliding" },
        { room: "entry",   kind: "door",   wall: "right",  pos: 60,  width: 90,  subtype: "swing" }
      ],
      items: [
        { cat: "bed-queen",  x: 70,  y: 70,  rot: 0 },
        { cat: "nightstand", x: 225, y: 70,  rot: 0 },
        { cat: "wardrobe",   x: 330, y: 70,  rot: 0 },
        { cat: "lamp",       x: 410, y: 300, rot: 0 },
        { cat: "table",      x: 70,  y: 330, rot: 0 },
        { cat: "rug",        x: 70,  y: 455, rot: 0 },
        { cat: "sofa-3",     x: 70,  y: 500, rot: 0 },
        { cat: "tv",         x: 405, y: 420, rot: 90 },
        { cat: "fridge",     x: 470, y: 70,  rot: 0 },
        { cat: "dining4",    x: 470, y: 250, rot: 0 }
      ]
    }
  };

  var PRESET_ORDER = ["country", "apt84", "studio"];

  window.HOMEPLAN_DATA = {
    CM_PER_GRID: CM_PER_GRID,
    PYEONG_M2: PYEONG_M2,
    ROOM_TYPES: ROOM_TYPES,
    roomType: roomType,
    CATALOG: CATALOG,
    CATALOG_LIST: CATALOG_LIST,
    CAT_LABELS: CAT_LABELS,
    STARTER_PRESETS: STARTER_PRESETS,
    PRESET_ORDER: PRESET_ORDER
  };
})();
