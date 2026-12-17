/* HomePlan — 데이터 (방 종류 · 가구 카탈로그 · 시작 프리셋 · 제휴 링크 슬롯)
   모든 치수 단위는 cm. 가구는 w(가로) × d(깊이) × ht(높이) 의 실측 크기입니다. */
(function () {
  "use strict";

  var PYEONG_M2 = 3.305785; // 1평 = 3.305785㎡

  /* ───────────── 🛒 구매 링크 설정 (한 곳에서 관리) ─────────────
     제휴(어필리에이트) 승인이 나면 affiliateIds 에 ID만 채우면
     모든 「구매하기」 버튼이 추적 링크로 바뀝니다.
     비어 있으면 각 쇼핑몰의 상품 검색 결과로 연결됩니다 (가짜 상품·가격은 만들지 않습니다). */
  window.HOMEPLAN_CONFIG = {
    storeName: "HomePlan",
    shop: {
      affiliateIds: { naver: "", coupang: "", ohou: "", ali: "" },
      stores: [
        { id: "naver",   name: "네이버쇼핑", color: "#03c75a", url: "https://search.shopping.naver.com/search/all?query={q}", aff: "&n_media={id}" },
        { id: "coupang", name: "쿠팡",       color: "#e0353b", url: "https://www.coupang.com/np/search?q={q}",                 aff: "&affiliate={id}" },
        { id: "ohou",    name: "오늘의집",   color: "#35c5f0", url: "https://ohou.se/search?query={q}",                       aff: "&utm_source={id}" },
        { id: "ali",     name: "AliExpress", color: "#ff6a00", url: "https://www.aliexpress.com/wholesale?SearchText={q}",    aff: "&aff_id={id}" }
      ]
    }
  };

  /* ───────────── 방 종류 · 바닥재 · 벽 색 ───────────── */
  var ROOM_TYPES = [
    { id: "living",  name: "거실",           icon: "🛋️", floor: "wood",
      floorA: "#E9C79B", floorB: "#DFB985", floorLine: "#CDA472",
      wallA: "#F3E7D6", wallB: "#E4D3BC", base: "#C8A77C", ink: "#8A6535" },
    { id: "bedroom", name: "침실",           icon: "🛏️", floor: "wood",
      floorA: "#E6C3A4", floorB: "#DBB591", floorLine: "#C79E78",
      wallA: "#EDE6F2", wallB: "#DCD2E7", base: "#BCADD0", ink: "#6D5C86" },
    { id: "kitchen", name: "주방",           icon: "🍳", floor: "tile",
      floorA: "#EFEFEA", floorB: "#E3E3DC", floorLine: "#D2D2C9",
      wallA: "#E8F1E9", wallB: "#D5E6D8", base: "#ADCDB4", ink: "#3F7252" },
    { id: "bath",    name: "화장실",         icon: "🛁", floor: "tile",
      floorA: "#E5F0F3", floorB: "#D8E8ED", floorLine: "#C3D9E0",
      wallA: "#E7F0F3", wallB: "#D4E4EA", base: "#A9C9D3", ink: "#3B6C7B" },
    { id: "entry",   name: "현관",           icon: "🚪", floor: "tile",
      floorA: "#ECEAF1", floorB: "#E0DDE8", floorLine: "#CFCBDB",
      wallA: "#EFEBF4", wallB: "#DFD8EA", base: "#BDB2CE", ink: "#5B5178" },
    { id: "study",   name: "서재",           icon: "📚", floor: "carpet",
      floorA: "#E7DFF1", floorB: "#DED4EC", floorLine: "#CDC0E0",
      wallA: "#EFEAF6", wallB: "#DFD6EC", base: "#B8A9CE", ink: "#5A4A78" },
    { id: "balcony", name: "테라스",         icon: "🌿", floor: "deck",
      floorA: "#DCC19B", floorB: "#D0B489", floorLine: "#B99A6F",
      wallA: "#EDF2E5", wallB: "#DCE6D0", base: "#B4C79A", ink: "#4F6A2E" }
  ];

  /* ───────────── 가구 · 소품 카탈로그 (실측 cm) ─────────────
     kind = 2.5D 입체로 그리는 모양, palette = 나무/패브릭 색 */
  var RAW_CATALOG = [
    /* 침실 */
    { id: "bed-single", group: "bed", cat: "bedroom", name: "싱글 침대", w: 100, d: 200, ht: 85, kind: "bed", icon: "🛏️",
      c: { frame: "#C79A6B", frame2: "#A87C50", sheet: "#FBF7F1", duvet: "#BFD3E8", duvet2: "#A9C1DA", pillow: "#FFFFFF" } },
    { id: "bed-queen", group: "bed", cat: "bedroom", name: "퀸 침대", w: 150, d: 200, ht: 90, kind: "bed", icon: "🛏️",
      c: { frame: "#C08F5F", frame2: "#9E7444", sheet: "#FCF8F3", duvet: "#CBB9E0", duvet2: "#B6A1D1", pillow: "#FFFFFF" } },
    { id: "bed-king", group: "bed", cat: "bedroom", name: "킹 침대", w: 180, d: 200, ht: 95, kind: "bed", icon: "🛏️",
      c: { frame: "#B98C5F", frame2: "#8F6A46", sheet: "#FBF7F1", duvet: "#D8C7B3", duvet2: "#C4B09A", pillow: "#FFFFFF" } },
    { id: "nightstand", group: "nightstand", cat: "bedroom", name: "협탁", w: 45, d: 45, ht: 52, kind: "cabinet", icon: "🕯️",
      c: { wood: "#C9A377", wood2: "#A9835A", face: "#D8B78D", top: "#E2C49C", knob: "#8B6A44" } },
    { id: "wardrobe", group: "wardrobe", cat: "bedroom", name: "옷장", w: 120, d: 60, ht: 210, kind: "wardrobe", icon: "🚪",
      c: { wood: "#EEE7DD", wood2: "#D8CFC2", face: "#FBF8F4", top: "#FFFDF9", knob: "#A08B72", line: "#D9D0C3" } },
    { id: "dresser", group: "dresser", cat: "bedroom", name: "화장대", w: 100, d: 45, ht: 78, kind: "cabinet", icon: "🪞",
      c: { wood: "#E9E0D4", wood2: "#CFC4B4", face: "#F8F3EB", top: "#FFFDF8", knob: "#9C886E", mirror: "#DCEBF2" } },
    /* 거실 */
    { id: "sofa-3", group: "sofa", cat: "living", name: "3인 소파", w: 220, d: 95, ht: 85, kind: "sofa", icon: "🛋️", seats: 3,
      c: { fabric: "#8FAACB", fabric2: "#7894B7", seat: "#A3BCD8", leg: "#5B4A38", cushion: "#D3E0EE" } },
    { id: "sofa-l", group: "sofa", cat: "living", name: "L자 소파", w: 280, d: 160, ht: 85, kind: "lsofa", icon: "🛋️", seats: 4,
      c: { fabric: "#9BB39A", fabric2: "#839C82", seat: "#B0C6AE", leg: "#5B4A38", cushion: "#E4EEDF" } },
    { id: "armchair", group: "sofa", cat: "living", name: "1인 체어", w: 85, d: 85, ht: 90, kind: "sofa", icon: "💺", seats: 1,
      c: { fabric: "#D9A98C", fabric2: "#C0906F", seat: "#E8BFA4", leg: "#6B4B33", cushion: "#F6E0D0" } },
    { id: "coffee", group: "table", cat: "living", name: "거실 테이블", w: 120, d: 60, ht: 42, kind: "table", icon: "🪵",
      c: { wood: "#D7AB77", wood2: "#B88D5C", top: "#E6BF8E", leg: "#A87C4E" } },
    { id: "tvconsole", group: "tv", cat: "living", name: "TV장", w: 180, d: 45, ht: 55, kind: "tvconsole", icon: "📺",
      c: { wood: "#E7DED2", wood2: "#CEC2B2", face: "#F7F1E8", top: "#FFFCF6", screen: "#22303F", screen2: "#4A6785" } },
    { id: "bookshelf", group: "shelf", cat: "living", name: "책장", w: 90, d: 35, ht: 180, kind: "bookshelf", icon: "📚",
      c: { wood: "#D9B183", wood2: "#B78C5E", top: "#E5C39A", book: ["#C1685E", "#5E88A8", "#D6A65C", "#7FA37B", "#9B7FB8"] } },
    /* 주방 · 식당 */
    { id: "dining4", group: "dining", cat: "kitchen", name: "4인 식탁", w: 160, d: 120, ht: 75, kind: "dining", icon: "🍽️", seats: 4,
      c: { wood: "#D2A473", wood2: "#B1875A", top: "#E3BB8B", leg: "#A87C4E", chair: "#C59A6A", chair2: "#A87F52" } },
    { id: "dining6", group: "dining", cat: "kitchen", name: "6인 식탁", w: 200, d: 140, ht: 75, kind: "dining", icon: "🍽️", seats: 6,
      c: { wood: "#C79A6A", wood2: "#A47B4F", top: "#DBB282", leg: "#9E7448", chair: "#BE9463", chair2: "#9E7749" } },
    { id: "fridge", group: "fridge", cat: "kitchen", name: "냉장고", w: 90, d: 75, ht: 180, kind: "fridge", icon: "🧊",
      c: { body: "#EDF1F4", body2: "#D5DDE4", face: "#F8FAFB", line: "#BCC8D2", handle: "#8A9AA8" } },
    { id: "island", group: "island", cat: "kitchen", name: "아일랜드 식탁", w: 150, d: 70, ht: 90, kind: "island", icon: "🥗",
      c: { body: "#E8E4DC", body2: "#D2CDC2", top: "#F6F3ED", wood: "#C89A66" } },
    { id: "washer", group: "washer", cat: "kitchen", name: "세탁기", w: 70, d: 70, ht: 85, kind: "washer", icon: "🌀",
      c: { body: "#F2F5F7", body2: "#DCE3E8", face: "#FFFFFF", glass: "#7FA0B8", ring: "#B9C7D2" } },
    /* 서재 */
    { id: "desk", group: "desk", cat: "etc", name: "책상", w: 140, d: 70, ht: 75, kind: "desk", icon: "🖥️",
      c: { wood: "#E1D3C0", wood2: "#C8B79F", top: "#F0E5D5", leg: "#9E9184", screen: "#2A3846", screen2: "#5B7E9E" } },
    { id: "chair", group: "chair", cat: "etc", name: "의자", w: 55, d: 55, ht: 88, kind: "chair", icon: "🪑",
      c: { fabric: "#8FA6BE", fabric2: "#748CA6", leg: "#4E5661" } },
    /* 소품 · 조명 */
    { id: "plant", group: "plant", cat: "etc", name: "화분", w: 50, d: 50, ht: 120, kind: "plant", icon: "🪴",
      c: { pot: "#D08C63", pot2: "#B4744E", soil: "#7A5237", leaf: "#6FA84F", leaf2: "#4E8A38", leaf3: "#8FC46B" } },
    { id: "lamp", group: "lamp", cat: "etc", name: "스탠드 조명", w: 40, d: 40, ht: 160, kind: "lamp", icon: "💡",
      c: { pole: "#6B6257", base: "#544C43", shade: "#FFF0C4", shade2: "#F3D890", glow: "#FFE9A8" } },
    { id: "rug", group: "rug", cat: "etc", name: "러그", w: 200, d: 150, ht: 2, kind: "rug", icon: "🧶", rug: true,
      c: { base: "#F0DCC2", base2: "#E6CFB2", border: "#CDAF8D", pattern: "#DBC0A0" } },
    { id: "mat", group: "rug", cat: "entry", name: "현관 매트", w: 90, d: 60, ht: 2, kind: "mat", icon: "🚪", rug: true,
      c: { base: "#B9B2A8", base2: "#A8A199", border: "#8E8880" } },
    /* 현관 · 수납 */
    { id: "shoe", group: "wardrobe", cat: "entry", name: "신발장", w: 120, d: 35, ht: 100, kind: "cabinet", icon: "👟",
      c: { wood: "#EFEBE4", wood2: "#D6D0C6", face: "#FBF8F3", top: "#FFFDF8", knob: "#A3968A" } },
    { id: "console", group: "wardrobe", cat: "entry", name: "현관 수납장", w: 80, d: 35, ht: 85, kind: "cabinet", icon: "🗄️",
      c: { wood: "#D9BE9C", wood2: "#BCA07E", face: "#EBD7BB", top: "#F2E2C9", knob: "#8C7558" } },
    /* 벽걸이 (wall) */
    { id: "art80", group: "art", cat: "wall", name: "벽걸이 액자 80", w: 80, d: 5, ht: 60, kind: "art", icon: "🖼️", wall: true,
      c: { frame: "#3E3228", frame2: "#5B4A3A", canvas: "#F5EFE4", art: "#C7B49A" } },
    { id: "art120", group: "art", cat: "wall", name: "벽걸이 액자 120", w: 120, d: 5, ht: 80, kind: "art", icon: "🖼️", wall: true,
      c: { frame: "#54443A", frame2: "#6E5A4C", canvas: "#F6F1E8", art: "#B7C0AE" } },
    { id: "tvwall", group: "tv", cat: "wall", name: "벽걸이 TV", w: 130, d: 8, ht: 75, kind: "tvwall", icon: "📺", wall: true,
      c: { frame: "#20262D", frame2: "#333B44", screen: "#1B2530", screen2: "#517A9E" } },
    { id: "clock", group: "art", cat: "wall", name: "벽시계", w: 40, d: 6, ht: 40, kind: "clock", icon: "🕐", wall: true,
      c: { frame: "#C7A87E", frame2: "#A98A63", face: "#FBF7EF", hand: "#4B4239" } },
    { id: "shelf", group: "shelf", cat: "wall", name: "벽선반", w: 90, d: 25, ht: 18, kind: "shelf", icon: "🗂️", wall: true,
      c: { wood: "#D9B183", wood2: "#B98F60", top: "#E6C49D", pot: "#C8836A" } }
  ];

  /* ───────────── 🛒 상품 · 가격대 (배치한 가구마다 구매 링크) ─────────────
     price: [최소, 최대] 원 — 일반적인 시중 가격대를 참고한 '예상 범위'입니다. */
  var SHOP_ITEMS = {
    "bed-single": { price: [90000, 320000],   q: "싱글 침대 프레임" },
    "bed-queen":  { price: [180000, 650000],  q: "퀸 침대 프레임 150x200" },
    "bed-king":   { price: [250000, 900000],  q: "킹 침대 프레임 180x200" },
    "nightstand": { price: [30000, 150000],   q: "침대 협탁 45cm" },
    "wardrobe":   { price: [150000, 700000],  q: "옷장 120cm" },
    "dresser":    { price: [90000, 380000],   q: "화장대 100cm" },
    "sofa-3":     { price: [250000, 900000],  q: "3인 소파 220cm" },
    "sofa-l":     { price: [450000, 1600000], q: "L자 소파 280cm" },
    "armchair":   { price: [90000, 500000],   q: "1인 체어" },
    "coffee":     { price: [60000, 300000],   q: "거실 테이블 120cm" },
    "tvconsole":  { price: [90000, 450000],   q: "TV 거실장 180cm" },
    "bookshelf":  { price: [80000, 400000],   q: "책장 90cm" },
    "dining4":    { price: [150000, 600000],  q: "4인 식탁 140cm" },
    "dining6":    { price: [250000, 900000],  q: "6인 식탁 180cm" },
    "fridge":     { price: [500000, 2200000], q: "냉장고 870리터" },
    "island":     { price: [200000, 700000],  q: "아일랜드 식탁 150cm" },
    "washer":     { price: [400000, 1500000], q: "드럼세탁기 9kg" },
    "desk":       { price: [80000, 400000],   q: "컴퓨터 책상 140cm" },
    "chair":      { price: [40000, 250000],   q: "책상 의자" },
    "plant":      { price: [15000, 120000],   q: "대형 화분 인테리어 화분" },
    "lamp":       { price: [20000, 180000],   q: "스탠드 조명" },
    "rug":        { price: [30000, 280000],   q: "거실 러그 200x150" },
    "mat":        { price: [12000, 60000],    q: "현관 매트" },
    "shoe":       { price: [50000, 320000],   q: "현관 신발장 120cm" },
    "console":    { price: [60000, 350000],   q: "현관 수납장 80cm" },
    "art80":      { price: [15000, 120000],   q: "벽걸이 액자 80x60" },
    "art120":     { price: [25000, 180000],   q: "벽걸이 액자 120x80" },
    "tvwall":     { price: [400000, 2000000], q: "벽걸이 TV 55인치" },
    "clock":      { price: [15000, 90000],    q: "벽시계 40cm" },
    "shelf":      { price: [20000, 110000],   q: "벽선반 90cm" }
  };

  var CATALOG = {};
  var CATALOG_LIST = [];
  var CAT_LABELS = { bedroom: "침실", living: "거실", kitchen: "주방 · 식당", entry: "현관 · 수납", etc: "서재 · 소품", wall: "벽걸이" };

  RAW_CATALOG.forEach(function (c) {
    var shop = SHOP_ITEMS[c.id] || { price: [30000, 300000], q: c.name };
    var item = {
      id: c.id, group: c.group, cat: c.cat, name: c.name, kind: c.kind, icon: c.icon,
      w: c.w, d: c.d, ht: c.ht,
      wall: !!c.wall, rug: !!c.rug, seats: c.seats || 1,
      kw: c.name + " " + c.w + "x" + c.d,
      priceMin: shop.price[0], priceMax: shop.price[1], shopQuery: shop.q,
      colors: c.c || {}
    };
    CATALOG[c.id] = item;
    CATALOG_LIST.push(item);
  });

  function roomType(id) {
    for (var i = 0; i < ROOM_TYPES.length; i++) if (ROOM_TYPES[i].id === id) return ROOM_TYPES[i];
    return ROOM_TYPES[0];
  }

  /* ───────────── 시작 프리셋 ─────────────
     rooms: id, type, name, x, y, w, h (절대 cm)
     openings: room, kind("door"|"window"|"main"), wall("top"|"left"|"right"|"bottom"), pos, width
     items: cat, x, y, rot — 절대 좌표(좌상단). 앱이 방 안으로 자동 배정합니다. */
  var STARTER_PRESETS = {
    apt84: {
      id: "apt84", name: "국민평형 아파트", badge: "84㎡ · 25평형", emoji: "🏢",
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
        { room: "entry",   kind: "main",   wall: "bottom", pos: 110, width: 100 },
        { room: "entry",   kind: "door",   wall: "left",   pos: 60,  width: 90 },
        { room: "living",  kind: "door",   wall: "top",    pos: 210, width: 160 },
        { room: "bed1",    kind: "door",   wall: "left",   pos: 140, width: 80 },
        { room: "bath",    kind: "door",   wall: "left",   pos: 90,  width: 70 },
        { room: "bed2",    kind: "door",   wall: "top",    pos: 180, width: 90 },
        { room: "study",   kind: "door",   wall: "left",   pos: 110, width: 80 },
        { room: "bed3",    kind: "door",   wall: "left",   pos: 40,  width: 70 },
        { room: "living",  kind: "window", wall: "left",   pos: 180, width: 180 },
        { room: "living",  kind: "window", wall: "bottom", pos: 220, width: 200 },
        { room: "kitchen", kind: "window", wall: "top",    pos: 220, width: 180 },
        { room: "kitchen", kind: "window", wall: "left",   pos: 200, width: 140 },
        { room: "bed1",    kind: "window", wall: "top",    pos: 180, width: 140 },
        { room: "bath",    kind: "window", wall: "top",    pos: 140, width: 100 },
        { room: "study",   kind: "window", wall: "right",  pos: 80,  width: 90 },
        { room: "bed2",    kind: "window", wall: "bottom", pos: 290, width: 120 },
        { room: "balcony", kind: "window", wall: "bottom", pos: 210, width: 240 }
      ],
      items: [
        { cat: "tvconsole", x: 70,  y: 470, rot: 1 },
        { cat: "rug",       x: 150, y: 540, rot: 0 },
        { cat: "coffee",    x: 230, y: 560, rot: 1 },
        { cat: "sofa-3",    x: 395, y: 520, rot: 3 },
        { cat: "plant",     x: 70,  y: 755, rot: 0 },
        { cat: "dining4",   x: 60,  y: 70,  rot: 0 },
        { cat: "fridge",    x: 400, y: 70,  rot: 0 },
        { cat: "washer",    x: 430, y: 380, rot: 0 },
        { cat: "bed-queen", x: 510, y: 70,  rot: 0 },
        { cat: "nightstand",x: 665, y: 70,  rot: 0 },
        { cat: "wardrobe",  x: 790, y: 70,  rot: 1 },
        { cat: "bed-single",x: 510, y: 490, rot: 0 },
        { cat: "nightstand",x: 620, y: 490, rot: 0 },
        { cat: "wardrobe",  x: 790, y: 490, rot: 1 },
        { cat: "shoe",      x: 500, y: 705, rot: 0 },
        { cat: "mat",       x: 560, y: 750, rot: 0 },
        { cat: "dresser",   x: 870, y: 250, rot: 0 },
        { cat: "bed-king",  x: 870, y: 410, rot: 0 },
        { cat: "nightstand",x: 1085,y: 410, rot: 0 },
        { cat: "wardrobe",  x: 870, y: 632, rot: 0 },
        { cat: "plant",     x: 730, y: 710, rot: 0 },
        { cat: "plant",     x: 1085,y: 758, rot: 0 },
        { cat: "tvwall",    x: 120, y: 460, wall: "w" },
        { cat: "art120",    x: 900, y: 240, wall: "n" }
      ]
    },

    country: {
      id: "country", name: "전원주택 단층", badge: "32평", emoji: "🏡",
      desc: "거실 · 주방 · 침실 3 · 드레스룸 · 테라스가 있는 단층 주택",
      bounds: { w: 1200, h: 1000 },
      rooms: [
        { id: "living",  type: "living",  name: "거실",      x: 60,  y: 60,  w: 500, h: 420 },
        { id: "bed1",    type: "bedroom", name: "침실 1",    x: 560, y: 60,  w: 340, h: 420 },
        { id: "kitchen", type: "kitchen", name: "주방",      x: 900, y: 60,  w: 260, h: 420 },
        { id: "entry",   type: "entry",   name: "현관",      x: 60,  y: 480, w: 300, h: 240 },
        { id: "bath",    type: "bath",    name: "화장실",    x: 360, y: 480, w: 220, h: 240 },
        { id: "study",   type: "study",   name: "드레스룸",  x: 580, y: 480, w: 280, h: 240 },
        { id: "bed2",    type: "bedroom", name: "침실 2",    x: 860, y: 480, w: 300, h: 540 },
        { id: "bed3",    type: "bedroom", name: "침실 3",    x: 60,  y: 720, w: 520, h: 300 },
        { id: "balcony", type: "balcony", name: "테라스",    x: 580, y: 720, w: 280, h: 300 }
      ],
      openings: [
        { room: "entry",   kind: "main",   wall: "left",   pos: 120, width: 90 },
        { room: "entry",   kind: "door",   wall: "top",    pos: 150, width: 120 },
        { room: "bed1",    kind: "door",   wall: "left",   pos: 210, width: 90 },
        { room: "bath",    kind: "door",   wall: "left",   pos: 120, width: 80 },
        { room: "study",   kind: "door",   wall: "top",    pos: 140, width: 80 },
        { room: "bed3",    kind: "door",   wall: "top",    pos: 150, width: 90 },
        { room: "bed2",    kind: "door",   wall: "left",   pos: 120, width: 90 },
        { room: "kitchen", kind: "door",   wall: "left",   pos: 210, width: 100 },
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
        { cat: "tvconsole", x: 220, y: 70,  rot: 0 },
        { cat: "rug",       x: 210, y: 185, rot: 0 },
        { cat: "coffee",    x: 250, y: 240, rot: 0 },
        { cat: "sofa-3",    x: 200, y: 375, rot: 2 },
        { cat: "lamp",      x: 510, y: 70,  rot: 0 },
        { cat: "plant",     x: 70,  y: 420, rot: 0 },
        { cat: "bed-queen", x: 570, y: 70,  rot: 0 },
        { cat: "nightstand",x: 725, y: 70,  rot: 0 },
        { cat: "dresser",   x: 785, y: 180, rot: 1 },
        { cat: "wardrobe",  x: 680, y: 410, rot: 0 },
        { cat: "fridge",    x: 910, y: 70,  rot: 0 },
        { cat: "dining4",   x: 940, y: 250, rot: 1 },
        { cat: "washer",    x: 910, y: 400, rot: 0 },
        { cat: "shoe",      x: 70,  y: 485, rot: 0 },
        { cat: "dresser",   x: 590, y: 490, rot: 0 },
        { cat: "bed-single",x: 870, y: 490, rot: 0 },
        { cat: "nightstand",x: 975, y: 490, rot: 0 },
        { cat: "rug",       x: 880, y: 710, rot: 0 },
        { cat: "wardrobe",  x: 870, y: 950, rot: 0 },
        { cat: "bed-king",  x: 70,  y: 730, rot: 0 },
        { cat: "nightstand",x: 255, y: 730, rot: 0 },
        { cat: "wardrobe",  x: 450, y: 730, rot: 1 },
        { cat: "plant",     x: 590, y: 730, rot: 0 },
        { cat: "plant",     x: 800, y: 960, rot: 0 },
        { cat: "art120",    x: 400, y: 60,  wall: "n" }
      ]
    },

    studio: {
      id: "studio", name: "원룸 / 오피스텔", badge: "10평", emoji: "🏠",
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
        { room: "kitchen", kind: "door",   wall: "left",   pos: 140, width: 100 },
        { room: "bath",    kind: "door",   wall: "left",   pos: 75,  width: 70 },
        { room: "entry",   kind: "main",   wall: "right",  pos: 60,  width: 90 }
      ],
      items: [
        { cat: "bed-queen",  x: 70,  y: 70,  rot: 0 },
        { cat: "nightstand", x: 225, y: 70,  rot: 0 },
        { cat: "wardrobe",   x: 330, y: 70,  rot: 1 },
        { cat: "lamp",       x: 410, y: 300, rot: 0 },
        { cat: "coffee",     x: 70,  y: 330, rot: 0 },
        { cat: "rug",        x: 70,  y: 455, rot: 0 },
        { cat: "sofa-3",     x: 70,  y: 500, rot: 0 },
        { cat: "tvconsole",  x: 405, y: 420, rot: 1 },
        { cat: "fridge",     x: 470, y: 70,  rot: 0 },
        { cat: "dining4",    x: 460, y: 230, rot: 0 }
      ]
    }
  };

  var PRESET_ORDER = ["apt84", "country", "studio"];

  window.HOMEPLAN_DATA = {
    PYEONG_M2: PYEONG_M2,
    ROOM_TYPES: ROOM_TYPES,
    roomType: roomType,
    CATALOG: CATALOG,
    CATALOG_LIST: CATALOG_LIST,
    CAT_LABELS: CAT_LABELS,
    STARTER_PRESETS: STARTER_PRESETS,
    PRESET_ORDER: PRESET_ORDER,
    WALL_H: 240
  };
})();
