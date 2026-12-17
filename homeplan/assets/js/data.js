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
    affiliateStores: ["쿠팡 파트너스", "IKEA", "오늘의집"],
    defaultAffiliateUrl: "#",
    storeName: "HomePlan 10cm"
  };

  /* ───────────── 방 종류 ───────────── */
  var ROOM_TYPES = [
    { id: "living",  name: "거실",          en: "Living",  icon: "🛋️", fill: "#FDF3E1", wall: "#C28F4F", ink: "#8A5E28", soft: "#F3DFBE" },
    { id: "bedroom", name: "침실",          en: "Bedroom", icon: "🛏️", fill: "#EAF2FC", wall: "#6F90BE", ink: "#3F5F8C", soft: "#D3E1F4" },
    { id: "kitchen", name: "주방",          en: "Kitchen", icon: "🍳", fill: "#E6F5EC", wall: "#4E9573", ink: "#2E6C4F", soft: "#C8E6D5" },
    { id: "bath",    name: "화장실",        en: "Bath",    icon: "🛁", fill: "#E0F2F6", wall: "#4C93A6", ink: "#2C6B7C", soft: "#C2E2EA" },
    { id: "entry",   name: "현관/복도",     en: "Entry",   icon: "🚪", fill: "#EFEEF5", wall: "#7F7AA3", ink: "#514C78", soft: "#DAD7E8" },
    { id: "study",   name: "드레스룸/서재", en: "Study",   icon: "📚", fill: "#F2EBFB", wall: "#8B72BC", ink: "#5E478F", soft: "#DFD2F2" },
    { id: "balcony", name: "발코니/테라스", en: "Balcony", icon: "🌿", fill: "#F0F7E0", wall: "#7E9F45", ink: "#54701F", soft: "#DCEBC0" }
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
    { id: "rug",    group: "rug", cat: "decor", name: "러그", short: "러그", w: 200, h: 150, shape: "rug", icon: "🧶", style: "북유럽", rug: true }
  ];

  var STYLE_COLORS = {
    bedroom: { fill: "#F4E9DA", stroke: "#A17C58", accent: "#DBC4A8", ink: "#6E4F31" },
    living:  { fill: "#E7EEF6", stroke: "#5F7D9E", accent: "#C7D6E6", ink: "#3C5673" },
    kitchen: { fill: "#E7F3EB", stroke: "#5B9477", accent: "#C5DFD0", ink: "#366851" },
    decor:   { fill: "#FBF2DF", stroke: "#B08A54", accent: "#F2DCAA", ink: "#7A5A2C" }
  };

  var CATALOG = {};
  var CATALOG_LIST = [];
  var CAT_LABELS = { bedroom: "침실", living: "거실", kitchen: "주방 · 식당", decor: "벽걸이 · 소품" };

  RAW_CATALOG.forEach(function (c) {
    var pal = STYLE_COLORS[c.cat];
    var item = {
      id: c.id, group: c.group, cat: c.cat, name: c.name, short: c.short, w: c.w, h: c.h,
      shape: c.shape, icon: c.icon, style: c.style,
      wall: !!c.wall, rug: !!c.rug, pillows: c.pillows || 2,
      kw: c.kw || (c.name + " " + c.w + "x" + c.h),
      fill: c.fill || pal.fill, stroke: c.stroke || pal.stroke, accent: c.accent || pal.accent, ink: c.ink || pal.ink
    };
    // 개별 색 보정
    if (c.id === "rug") { item.fill = "#F8E8D8"; item.stroke = "#CC9C76"; item.accent = "#EBD1BA"; item.ink = "#8B5E3C"; }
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
      summary: "83.6㎡ · 25.3평 · 방 9개",
      desc: "거실 · 주방/식당 · 침실 3 · 화장실 · 드레스룸 · 발코니",
      bounds: { w: 1200, h: 900 },
      rooms: [
        { id: "living",  type: "living",  name: "거실",      x: 60,  y: 60,  w: 440, h: 400 },
        { id: "bed1",    type: "bedroom", name: "침실 1",    x: 500, y: 60,  w: 360, h: 300 },
        { id: "kitchen", type: "kitchen", name: "주방/식당", x: 60,  y: 460, w: 440, h: 240 },
        { id: "balcony", type: "balcony", name: "발코니",    x: 60,  y: 700, w: 440, h: 120 },
        { id: "entry",   type: "entry",   name: "현관/복도", x: 500, y: 360, w: 360, h: 140 },
        { id: "bed2",    type: "bedroom", name: "침실 2",    x: 500, y: 500, w: 360, h: 320 },
        { id: "bath",    type: "bath",    name: "화장실",    x: 860, y: 60,  w: 300, h: 180 },
        { id: "study",   type: "study",   name: "드레스룸",  x: 860, y: 240, w: 300, h: 160 },
        { id: "bed3",    type: "bedroom", name: "침실 3",    x: 860, y: 400, w: 300, h: 420 }
      ],
      openings: [
        { room: "entry",   kind: "door",   wall: "left",   pos: 70,  width: 90,  subtype: "swing" },
        { room: "bed1",    kind: "door",   wall: "bottom", pos: 180, width: 90,  subtype: "swing" },
        { room: "bed2",    kind: "door",   wall: "top",    pos: 180, width: 90,  subtype: "swing" },
        { room: "bed3",    kind: "door",   wall: "top",    pos: 90,  width: 90,  subtype: "swing" },
        { room: "bath",    kind: "door",   wall: "bottom", pos: 150, width: 80,  subtype: "swing" },
        { room: "living",  kind: "door",   wall: "bottom", pos: 150, width: 140, subtype: "sliding" },
        { room: "living",  kind: "window", wall: "left",   pos: 200, width: 180 },
        { room: "bed1",    kind: "window", wall: "top",    pos: 180, width: 150 },
        { room: "bed2",    kind: "window", wall: "bottom", pos: 180, width: 180 },
        { room: "bed3",    kind: "window", wall: "right",  pos: 210, width: 180 },
        { room: "kitchen", kind: "window", wall: "left",   pos: 120, width: 120 },
        { room: "balcony", kind: "window", wall: "bottom", pos: 220, width: 200 },
        { room: "bath",    kind: "window", wall: "top",    pos: 150, width: 120 },
        { room: "bed2",    kind: "window", wall: "left",   pos: 260, width: 60  }
      ],
      items: [
        // 거실
        { cat: "tv",     x: 70,  y: 150, rot: 90 },
        { cat: "rug",    x: 180, y: 150, rot: 0 },
        { cat: "table",  x: 230, y: 170, rot: 90 },
        { cat: "sofa-3", x: 395, y: 120, rot: 90 },
        // 침실 1
        { cat: "bed-queen",  x: 510, y: 70,  rot: 0 },
        { cat: "nightstand", x: 665, y: 70,  rot: 0 },
        { cat: "wardrobe",   x: 790, y: 70,  rot: 90 },
        // 주방/식당
        { cat: "dining4", x: 70,  y: 470, rot: 0 },
        { cat: "fridge",  x: 400, y: 470, rot: 0 },
        { cat: "washer",  x: 370, y: 620, rot: 0 },
        // 발코니
        { cat: "plant", x: 70,  y: 710, rot: 0 },
        { cat: "plant", x: 440, y: 710, rot: 0 },
        // 현관
        { cat: "art80", x: 640, y: 365, rot: 0 },
        // 침실 2
        { cat: "bed-single", x: 510, y: 510, rot: 0 },
        { cat: "nightstand", x: 615, y: 510, rot: 0 },
        { cat: "wardrobe",   x: 790, y: 690, rot: 90 },
        // 드레스룸
        { cat: "dresser", x: 870, y: 250, rot: 0 },
        // 침실 3
        { cat: "bed-king",   x: 870,  y: 410, rot: 0 },
        { cat: "nightstand", x: 1055, y: 410, rot: 0 },
        { cat: "wardrobe",   x: 870,  y: 750, rot: 0 }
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
