/* =========================================================
   해루질 올인원 — 인근 CCTV 바로보기
   ---------------------------------------------------------
   공공기관이 실제로 공개하고 있는 CCTV·실시간 영상만 연결합니다.
   (2026-12-18 전면 보강)

   · 해양수산부 연안포털 「연안침식모니터링 영상」 — 전국 37개 해변 (코드·목록 확인)
     https://coast.mof.go.kr/coastScene/coastMediaService.do
     ※ 주소의 ?code= 값은 서버가 읽지 않습니다. 해변 칩을 누르면 연안포털을 열고,
       화면의 해변목록에서 같은 이름을 한 번 더 누르도록 안내합니다.
   · 부산광역시 「부산 안전 ON」 (도시침수 통합정보시스템 재난감시·교통 CCTV)
     https://safecity.busan.go.kr/#/cctv?cnt=<면수>&cctv_cd=<코드>&sensorName=<이름>
     목록은 https://safecity.busan.go.kr/iots/vmap/sensor_cctv2.do 에서 받아 해안·방파제·
     항구·해수욕장만 골랐습니다. PC 웹의 「CCTV 지도에서 보기」가 여는 주소와 같은 형식이며,
     2026-12-18 브라우저에서 송정방파제 실시간 영상(HLS) 재생을 확인했습니다.
   · 기상청 「해양기상기후정보포털」 해양 CCTV
     https://marine.kma.go.kr/mmis/detailCctv?file=<최근사진경로>&eqp_ty_cd=..&eng_cd=..&stn_id=..&type=cctv&kor_nm=..
     지점 목록·최근 사진 경로: https://marine.kma.go.kr/mmis_marine_api/v1/kma/obs/vs?vs_ty_cd=cctv
     (최근 사진은 약 10분 간격 갱신. 열 때마다 지금 사진 경로를 조회해 연결합니다.)
   · 국립해양조사원 「바다누리」 해무종합정보 CCTV (11개 항만)
     https://www.khoa.go.kr/oceandata/oceaninfo/map.do?oceaninfoId=seafog-total-info-<항만코드>
     2026-12-18 브라우저에서 부산항(북항) 영상 재생을 확인했습니다.
   · KBS 재난포털 「이 시각 현장 CCTV」 (해안·해변 16곳)
     https://d.kbs.co.kr/special/cctvShare?cctvId=<번호>
     목록: https://d.kbs.co.kr/special/cctv/list (POST area=&disaster=8)
   · 국립공원공단 실시간 영상 (해안 3곳)
     https://knps.or.kr/common/cctv/cctv22.do (학암포) · cctv12.do (조도·지리청송해변) · cctv21.do (죽막탐방로)
     목록: https://knps.or.kr/portal/main/contents.do?menuNo=8000168
   · 제주특별자치도 재난안전대책본부 재난 CCTV (해안 12곳)
     https://bangjae.jeju.go.kr/realtimeinfor/cctv/danger.htm
     (한 화면 모달 목록이라 주소는 공통이고, 열면 목록에서 지점 이름을 한 번 더 누릅니다.)
   · 공식 유튜브 라이브 — 강원고성군 해변 라이브, KIOST 울릉도 해중전망대 수중 라이브
     https://www.youtube.com/@강원고성군/live · https://www.youtube.com/@kiost_ud_oceanresearchstation/live
     (2026-12-18 방송 중 확인. 채널의 /live 주소라 새 방송이 시작되면 그대로 이어집니다.)
   · 네이버 지도 · 카카오맵 · 국가교통정보센터(ITS) · YouTube 검색 (아래 '더 보기')
   ========================================================= */
(function () {
  "use strict";

  /* 연안포털 연안침식모니터링 '해변목록' 37곳 (code = 사이트 해변 코드, 2026-12-17 확인)
     lat/lon = 해변 좌표(해외 지명 색인·공개 지도 기준, acc:1은 수백 m~수 km 오차 가능) */
  var BEACHES = [
    { code: 57, name: "공현진", city: "강원 고성", region: "동해", lat: 38.3573, lon: 128.4980 },
    { code: 58, name: "교암", city: "강원 고성", region: "동해", lat: 38.2927, lon: 128.5480 },
    { code: 59, name: "봉포", city: "강원 고성", region: "동해", lat: 38.2545, lon: 128.5640 },
    { code: 60, name: "초도", city: "강원 고성", region: "동해", lat: 38.4855, lon: 128.4270, acc: 1 },
    { code: 69, name: "영랑", city: "강원 속초", region: "동해", lat: 38.2130, lon: 128.5980, acc: 1 },
    { code: 87, name: "장사", city: "강원 속초", region: "동해", lat: 38.2360, lon: 128.5770, acc: 1 },
    { code: 4, name: "남항진", city: "강원 강릉", region: "동해", lat: 37.7637, lon: 128.9560 },
    { code: 51, name: "강문", city: "강원 강릉", region: "동해", lat: 37.7958, lon: 128.9180 },
    { code: 52, name: "경포", city: "강원 강릉", region: "동해", lat: 37.8039, lon: 128.9100 },
    { code: 53, name: "소돌", city: "강원 강릉", region: "동해", lat: 37.9042, lon: 128.8300 },
    { code: 54, name: "염전", city: "강원 강릉", region: "동해", lat: 37.7499, lon: 128.9740 },
    { code: 55, name: "영진", city: "강원 강릉", region: "동해", lat: 37.8662, lon: 128.8430 },
    { code: 62, name: "하맹방", city: "강원 삼척", region: "동해", lat: 37.3854, lon: 129.2100, acc: 1 },
    { code: 65, name: "원평", city: "강원 삼척", region: "동해", lat: 37.3196, lon: 129.2720 },
    { code: 88, name: "문암·초곡", city: "강원 삼척", region: "동해", lat: 37.3091, lon: 129.2890 },
    { code: 76, name: "월송정", city: "경북 울진", region: "동해", lat: 37.0600, lon: 129.4250, acc: 1 },
    { code: 82, name: "봉평", city: "경북 울진", region: "동해", lat: 37.0439, lon: 129.4130 },
    { code: 84, name: "금음리", city: "경북 울진", region: "동해", lat: 36.6677, lon: 129.4170, acc: 1 },
    { code: 0, name: "고래불", city: "경북 영덕", region: "동해", lat: 36.5973, lon: 129.4120 },
    { code: 17, name: "전촌·나정", city: "경북 경주", region: "동해", lat: 35.7905, lon: 129.4850 },
    { code: 74, name: "정자", city: "울산", region: "동해", lat: 35.6163, lon: 129.4510 },
    { code: 75, name: "진하", city: "울산", region: "동해", lat: 35.3829, lon: 129.3460 },
    { code: 80, name: "송도", city: "부산", region: "남해", lat: 35.0756, lon: 129.0190 },
    { code: 81, name: "해운대", city: "부산", region: "남해", lat: 35.1576, lon: 129.1620 },
    { code: 2, name: "구조라", city: "경남 거제", region: "남해", lat: 34.8081, lon: 128.6900 },
    { code: 9, name: "상주", city: "경남 남해", region: "남해", lat: 34.7373, lon: 128.0010 },
    { code: 86, name: "온동", city: "전남 광양", region: "남해", lat: 34.9200, lon: 127.7500, acc: 1 },
    { code: 73, name: "장골", city: "인천 옹진", region: "서해", lat: 37.2400, lon: 126.1300, acc: 1 },
    { code: 72, name: "방아머리", city: "경기 안산", region: "서해", lat: 37.2876, lon: 126.5730 },
    { code: 78, name: "꽃지", city: "충남 태안", region: "서해", lat: 36.4877, lon: 126.3340 },
    { code: 79, name: "만리포", city: "충남 태안", region: "서해", lat: 36.7884, lon: 126.1400 },
    { code: 63, name: "대천", city: "충남 보령", region: "서해", lat: 36.3113, lon: 126.5110 },
    { code: 61, name: "선유도", city: "전북 군산", region: "서해", lat: 35.8182, lon: 126.4110 },
    { code: 71, name: "대광", city: "전남 신안", region: "서해", lat: 34.9500, lon: 126.0300, acc: 1 },
    { code: 85, name: "대반동", city: "전남 목포", region: "서해", lat: 34.7900, lon: 126.4300, acc: 1 },
    { code: 66, name: "신양", city: "제주 서귀포", region: "제주", lat: 33.4348, lon: 126.9230 },
    { code: 67, name: "중문", city: "제주 서귀포", region: "제주", lat: 33.2448, lon: 126.4100 }
  ];

  /* 부산 안전 ON — 재난감시(00-800-*)·교통(00-810-*) 해안 CCTV */
  var BUSAN = [
    { n:"선창마을회관 앞 (2면)", d:"강서구", lat:35.065635, lon:128.835087, cd:"00-800-0003,00-800-0004", cnt:2, s:"강서구_선창마을회관_앞(고정1),강서구_선창마을회관_앞(고정2)" },
    { n:"대항마을", d:"강서구", lat:35.012666, lon:128.828464, cd:"00-800-0009", cnt:1, s:"강서구_대항마을" },
    { n:"대항새바지", d:"강서구", lat:35.016605, lon:128.835064, cd:"00-800-0010", cnt:1, s:"강서구_대항새바지" },
    { n:"두문방파제", d:"강서구", lat:35.033511, lon:128.809993, cd:"00-800-0013", cnt:1, s:"강서구_두문방파제" },
    { n:"천성항", d:"강서구", lat:35.027363, lon:128.815801, cd:"00-800-0018", cnt:1, s:"강서구_천성항" },
    { n:"공수마을", d:"기장군", lat:35.183630, lon:129.211782, cd:"00-800-0036", cnt:1, s:"기장군_공수마을" },
    { n:"동암마을", d:"기장군", lat:35.196177, lon:129.224699, cd:"00-800-0038", cnt:1, s:"기장군_동암마을" },
    { n:"두호마을", d:"기장군", lat:35.242008, lon:129.246760, cd:"00-800-0039", cnt:1, s:"기장군_두호마을" },
    { n:"바다애펜션 옆 (2면)", d:"기장군", lat:35.185738, lon:129.213223, cd:"00-800-0040,00-800-0041", cnt:2, s:"기장군_바다애펜션_옆_고1,기장군_바다애펜션_옆_고2" },
    { n:"서암방파제", d:"기장군", lat:35.214704, lon:129.224797, cd:"00-800-0042", cnt:1, s:"기장군_서암방파제" },
    { n:"온정방파제", d:"기장군", lat:35.282443, lon:129.258618, cd:"00-800-0043", cnt:1, s:"기장군_온정방파제" },
    { n:"용소천 하구", d:"기장군", lat:35.343931, lon:129.245759, cd:"00-800-0044", cnt:1, s:"기장군_용소천" },
    { n:"월내출장소 인근", d:"기장군", lat:35.324757, lon:129.277001, cd:"00-800-0045", cnt:1, s:"기장군_월내출장소_인근" },
    { n:"이동어촌계", d:"기장군", lat:35.272584, lon:129.247161, cd:"00-800-0047", cnt:1, s:"기장군_이동어촌계" },
    { n:"임랑방파제", d:"기장군", lat:35.320553, lon:129.266504, cd:"00-800-0049", cnt:1, s:"기장군_임랑방파제" },
    { n:"임랑해수욕장", d:"기장군", lat:35.316002, lon:129.262067, cd:"00-800-0050", cnt:1, s:"기장군_임랑해수욕장1" },
    { n:"죽성방파제", d:"기장군", lat:35.239711, lon:129.247837, cd:"00-800-0052", cnt:1, s:"기장군_죽성방파제" },
    { n:"칠암마을", d:"기장군", lat:35.297426, lon:129.259338, cd:"00-800-0054", cnt:1, s:"기장군_칠암마을" },
    { n:"학리방파제(회전형)", d:"기장군", lat:35.260641, lon:129.247380, cd:"00-800-0237", cnt:1, s:"기장군_학리방파제1(회전형)" },
    { n:"오륙도선착장 공영주차장", d:"남구", lat:35.099878, lon:129.122949, cd:"00-800-0066", cnt:1, s:"남구_오륙도선착장_공영주차장" },
    { n:"용호만매립부두", d:"남구", lat:35.134875, lon:129.112779, cd:"00-800-0068", cnt:1, s:"남구_용호만매립부두" },
    { n:"용호어촌계", d:"남구", lat:35.132063, lon:129.119999, cd:"00-800-0069", cnt:1, s:"남구_용호어촌계" },
    { n:"백운포체육공원", d:"남구", lat:35.102765, lon:129.112015, cd:"00-800-0063", cnt:1, s:"남구_백운포체육공원" },
    { n:"유라리광장", d:"중구", lat:35.096650, lon:129.035127, cd:"00-800-0161", cnt:1, s:"중구_유라리광장_화장실_앞" },
    { n:"감천항방파제", d:"사하구", lat:35.048520, lon:129.002700, cd:"00-800-0106", cnt:1, s:"사하구_감천항방파제" },
    { n:"낫개방파제", d:"사하구", lat:35.057420, lon:128.978774, cd:"00-800-0115", cnt:1, s:"사하구_낫개방파제" },
    { n:"다대포해수욕장 해안 (2면)", d:"사하구", lat:35.043730, lon:128.968200, cd:"00-800-0117,00-800-0118", cnt:2, s:"사하구_다대포해수욕장(해안)_고1,사하구_다대포해수욕장(해안)_고2" },
    { n:"다대포해수욕장 임해봉사", d:"사하구", lat:35.046138, lon:128.968182, cd:"00-800-0119", cnt:1, s:"사하구_다대포해수욕장_임해봉사" },
    { n:"다대항", d:"사하구", lat:35.057191, lon:128.973924, cd:"00-800-0120", cnt:1, s:"사하구_다대항" },
    { n:"두송방파제 테트라포트", d:"사하구", lat:35.058123, lon:128.987356, cd:"00-800-0234", cnt:1, s:"두송방파제_테트라포트_인근(2)_고2" },
    { n:"남항대교 아래", d:"서구", lat:35.078623, lon:129.024968, cd:"00-800-0137", cnt:1, s:"서구_남항대교_아래" },
    { n:"백년송도골목 앞", d:"서구", lat:35.077676, lon:129.021019, cd:"00-800-0140", cnt:1, s:"서구_백년송도골목_앞" },
    { n:"항만관리사업소", d:"서구", lat:35.085707, lon:129.026350, cd:"00-800-0142", cnt:1, s:"서구_항만관리사업소" },
    { n:"광안대교 아래 (2면)", d:"수영구", lat:35.136408, lon:129.113423, cd:"00-800-0143,00-800-0144", cnt:2, s:"수영구_광안대교_아래_고1,수영구_광안대교_아래_고2" },
    { n:"광안리해수욕장", d:"수영구", lat:35.146740, lon:129.113860, cd:"00-800-0145", cnt:1, s:"수영구_광안리해수욕장" },
    { n:"감지해변", d:"영도구", lat:35.060307, lon:129.077826, cd:"00-800-0149", cnt:1, s:"영도구_감지해변" },
    { n:"부산항대교 아래 (2면)", d:"영도구", lat:35.101334, lon:129.060419, cd:"00-800-0150,00-800-0151", cnt:2, s:"영도구_부산항대교_아래_고1,영도구_부산항대교_아래_고2" },
    { n:"조도방파제", d:"영도구", lat:35.079633, lon:129.095836, cd:"00-800-0155", cnt:1, s:"영도구_조도방파제" },
    { n:"중리방파제", d:"영도구", lat:35.068310, lon:129.065467, cd:"00-800-0156", cnt:1, s:"영도구_중리방파제" },
    { n:"송정방파제", d:"해운대구", lat:35.179833, lon:129.206608, cd:"00-800-0168", cnt:1, s:"해운대구_송정방파제" },
    { n:"해운대해수욕장", d:"해운대구", lat:35.159133, lon:129.160309, cd:"00-800-0177", cnt:1, s:"(재난)해운대해수욕장" },
    { n:"미포방파제", d:"해운대구", lat:35.157897, lon:129.172177, cd:"00-800-0178", cnt:1, s:"(재난)미포방파제_고" },
    { n:"청사포(회전형)", d:"해운대구", lat:35.159717, lon:129.190121, cd:"00-800-0179", cnt:1, s:"해운대구_청사포4(회전형)" },
    { n:"청사포 테트라포드", d:"해운대구", lat:35.160412, lon:129.192639, cd:"00-800-0180", cnt:1, s:"(재난)테트라포드_청사포1_회전" },
    { n:"구덕포방파제", d:"해운대구", lat:35.169243, lon:129.197310, cd:"00-800-0181", cnt:1, s:"(재난)구덕포방파제_고2" },
    { n:"해운대바다 (교통)", d:"부산 교통 CCTV", lat:35.159734, lon:129.162135, cd:"00-810-0083", cnt:1, s:"086_해운대바다" },
    { n:"광안리해변 (교통)", d:"부산 교통 CCTV", lat:35.154254, lon:129.119354, cd:"00-810-0116", cnt:1, s:"119_광안리해변" },
    { n:"다대포 (교통)", d:"부산 교통 CCTV", lat:35.047525, lon:128.967687, cd:"00-810-0102", cnt:1, s:"105_다대포" },
    { n:"송도 (교통)", d:"부산 교통 CCTV", lat:35.078565, lon:129.018855, cd:"00-810-0056", cnt:1, s:"057_송도" },
    { n:"민락교 (교통)", d:"부산 교통 CCTV", lat:35.159915, lon:129.128136, cd:"00-810-0053", cnt:1, s:"054_민락교" },
    { n:"부산신항 (교통)", d:"부산 교통 CCTV", lat:35.083178, lon:128.834777, cd:"00-810-0142", cnt:1, s:"151_부산신항" },
  ];
  var KMA = [
    { n:"송도항", lat:35.04321, lon:126.20373, stn:"44007", eqp:"0016", eng:"" },
    { n:"묵호", lat:37.55387, lon:129.11861, stn:"6010263", eqp:"0017", eng:"MUKH" },
    { n:"낙월항", lat:35.20198, lon:126.13494, stn:"44073", eqp:"0016", eng:"" },
    { n:"삼동항", lat:34.33472, lon:127.07556, stn:"44019", eqp:"0016", eng:"" },
    { n:"울산남신항", lat:35.43111, lon:129.37389, stn:"44101", eqp:"0016", eng:"" },
    { n:"독도", lat:37.23833, lon:131.86863, stn:"6020132", eqp:"0017", eng:"DOKD" },
    { n:"격렬비열도", lat:36.63180, lon:125.55570, stn:"668", eqp:"0017", eng:"YEOD" },
    { n:"소연평도", lat:37.60444, lon:125.71778, stn:"44026", eqp:"0016", eng:"" },
    { n:"선진포항", lat:37.82967, lon:124.71650, stn:"44027", eqp:"0016", eng:"" },
    { n:"주문도", lat:37.65667, lon:126.23667, stn:"44029", eqp:"0016", eng:"" },
    { n:"어유정항", lat:37.64500, lon:126.34167, stn:"44030", eqp:"0016", eng:"" },
    { n:"신도", lat:37.54111, lon:126.47667, stn:"44031", eqp:"0016", eng:"" },
    { n:"광명항", lat:37.37222, lon:126.43583, stn:"44032", eqp:"0016", eng:"" },
    { n:"소초지도", lat:37.31389, lon:126.27542, stn:"44033", eqp:"0016", eng:"" },
    { n:"덕적도", lat:37.22743, lon:126.15006, stn:"6010268", eqp:"0017", eng:"DEUK" },
    { n:"안면도", lat:36.53870, lon:126.33000, stn:"6020136", eqp:"0017", eng:"ANME" },
    { n:"서천동백정", lat:36.14640, lon:126.48860, stn:"6010269", eqp:"0017", eng:"SEON" },
    { n:"묵통도", lat:37.27417, lon:126.27733, stn:"44034", eqp:"0016", eng:"" },
    { n:"덕적도항", lat:37.25278, lon:126.12306, stn:"44035", eqp:"0016", eng:"" },
    { n:"굴업도", lat:37.17972, lon:125.98639, stn:"44036", eqp:"0016", eng:"" },
    { n:"울도항", lat:37.02978, lon:126.00658, stn:"44037", eqp:"0016", eng:"" },
    { n:"월암두", lat:37.23617, lon:126.31800, stn:"44038", eqp:"0016", eng:"" },
    { n:"광여등표", lat:37.17117, lon:126.28633, stn:"44039", eqp:"0016", eng:"" },
    { n:"부도", lat:37.14967, lon:126.34725, stn:"44040", eqp:"0016", eng:"" },
    { n:"진두항", lat:37.25217, lon:126.49850, stn:"44041", eqp:"0016", eng:"" },
    { n:"행낭곡", lat:37.19089, lon:126.56383, stn:"44042", eqp:"0016", eng:"" },
    { n:"제부도항", lat:37.17947, lon:126.62208, stn:"44043", eqp:"0016", eng:"" },
    { n:"궁평항", lat:37.10986, lon:126.68436, stn:"44044", eqp:"0016", eng:"" },
    { n:"도리도", lat:37.11872, lon:126.61267, stn:"44045", eqp:"0016", eng:"" },
    { n:"입파도", lat:37.10856, lon:126.53967, stn:"44046", eqp:"0016", eng:"" },
    { n:"국화도항", lat:37.06053, lon:126.56067, stn:"44047", eqp:"0016", eng:"" },
    { n:"풍도", lat:37.11594, lon:126.38558, stn:"44048", eqp:"0016", eng:"" },
    { n:"평택당진항", lat:36.96842, lon:126.82167, stn:"44049", eqp:"0016", eng:"" },
    { n:"대난지도항", lat:37.05371, lon:126.45143, stn:"44050", eqp:"0016", eng:"" },
    { n:"수인여", lat:36.98380, lon:126.30120, stn:"44051", eqp:"0016", eng:"" },
    { n:"안도", lat:36.95870, lon:126.16800, stn:"44052", eqp:"0016", eng:"" },
    { n:"닭섬", lat:36.80360, lon:126.13930, stn:"44053", eqp:"0016", eng:"" },
    { n:"궁시도", lat:36.66440, lon:125.85830, stn:"44054", eqp:"0016", eng:"" },
    { n:"안흥신항", lat:36.67600, lon:126.12730, stn:"44055", eqp:"0016", eng:"" },
    { n:"몽산포항", lat:36.66960, lon:126.27050, stn:"44056", eqp:"0016", eng:"" },
    { n:"울미도", lat:36.59510, lon:126.19880, stn:"44057", eqp:"0016", eng:"" },
    { n:"궁리항", lat:36.58850, lon:126.45550, stn:"44058", eqp:"0016", eng:"" },
    { n:"외도", lat:36.45410, lon:126.30780, stn:"44059", eqp:"0016", eng:"" },
    { n:"고대도", lat:36.39290, lon:126.37040, stn:"44060", eqp:"0016", eng:"" },
    { n:"영목항", lat:36.40030, lon:126.42790, stn:"44061", eqp:"0016", eng:"" },
    { n:"녹도", lat:36.26990, lon:126.26830, stn:"44062", eqp:"0016", eng:"" },
    { n:"외범현서", lat:36.19670, lon:126.06390, stn:"44063", eqp:"0016", eng:"" },
    { n:"비인항", lat:36.12950, lon:126.50870, stn:"44064", eqp:"0016", eng:"" },
    { n:"장서", lat:36.02630, lon:126.55790, stn:"44065", eqp:"0016", eng:"" },
    { n:"장항항", lat:36.00880, lon:126.66080, stn:"44066", eqp:"0016", eng:"" },
    { n:"소청도", lat:37.77750, lon:124.74567, stn:"44028", eqp:"0016", eng:"" },
    { n:"불무기도", lat:34.75917, lon:126.22360, stn:"44001", eqp:"0016", eng:"" },
    { n:"삼도", lat:34.77111, lon:126.05060, stn:"44003", eqp:"0016", eng:"" },
    { n:"홍도항", lat:34.68083, lon:125.19780, stn:"44004", eqp:"0016", eng:"" },
    { n:"우이도항", lat:34.62111, lon:125.85920, stn:"44005", eqp:"0016", eng:"" },
    { n:"목포구", lat:34.76222, lon:126.29750, stn:"44006", eqp:"0016", eng:"" },
    { n:"장도", lat:34.62250, lon:126.22110, stn:"44008", eqp:"0016", eng:"" },
    { n:"송도", lat:34.70889, lon:125.90560, stn:"44009", eqp:"0016", eng:"" },
    { n:"장병도", lat:34.66861, lon:126.04690, stn:"44010", eqp:"0016", eng:"" },
    { n:"전장포항", lat:35.13820, lon:126.14420, stn:"44002", eqp:"0016", eng:"" },
    { n:"가사도", lat:34.46039, lon:126.04280, stn:"44023", eqp:"0016", eng:"" },
    { n:"하조도", lat:34.31172, lon:126.08780, stn:"44024", eqp:"0016", eng:"" },
    { n:"서거차도", lat:34.25650, lon:125.92630, stn:"44025", eqp:"0016", eng:"" },
    { n:"흑산도", lat:34.68727, lon:125.45005, stn:"6020137", eqp:"0017", eng:"HEUK" },
    { n:"목포", lat:34.75722, lon:126.28583, stn:"6010260", eqp:"0017", eng:"MOKP" },
    { n:"소횡경도", lat:35.85480, lon:126.39500, stn:"44067", eqp:"0016", eng:"" },
    { n:"도토머리도", lat:35.83180, lon:126.44100, stn:"44068", eqp:"0016", eng:"" },
    { n:"무녀도", lat:35.79310, lon:126.41810, stn:"44069", eqp:"0016", eng:"" },
    { n:"위도항", lat:35.62050, lon:126.30100, stn:"44071", eqp:"0016", eng:"" },
    { n:"계마항", lat:35.38970, lon:126.40460, stn:"44072", eqp:"0016", eng:"" },
    { n:"황달서", lat:34.86750, lon:126.18300, stn:"44074", eqp:"0016", eng:"" },
    { n:"하태도", lat:34.39480, lon:125.29950, stn:"44075", eqp:"0016", eng:"" },
    { n:"비안도", lat:35.73573, lon:126.46054, stn:"44070", eqp:"0016", eng:"" },
    { n:"호리도", lat:34.58706, lon:127.67620, stn:"44011", eqp:"0016", eng:"" },
    { n:"청산도항", lat:34.17933, lon:126.85781, stn:"44017", eqp:"0016", eng:"" },
    { n:"초도항", lat:34.24067, lon:127.23970, stn:"44012", eqp:"0016", eng:"" },
    { n:"함구미", lat:34.53900, lon:127.69690, stn:"44013", eqp:"0016", eng:"" },
    { n:"낭도항", lat:34.59981, lon:127.53120, stn:"44014", eqp:"0016", eng:"" },
    { n:"나로도", lat:34.45536, lon:127.45210, stn:"44015", eqp:"0016", eng:"" },
    { n:"여수신항", lat:34.75114, lon:127.76100, stn:"44016", eqp:"0016", eng:"" },
    { n:"각씨여", lat:34.21600, lon:126.64670, stn:"44018", eqp:"0016", eng:"" },
    { n:"완도항", lat:34.32567, lon:126.75320, stn:"44020", eqp:"0016", eng:"" },
    { n:"공고지산", lat:34.36817, lon:126.94800, stn:"44021", eqp:"0016", eng:"" },
    { n:"완도", lat:34.31556, lon:126.76639, stn:"6010261", eqp:"0017", eng:"WAND" },
    { n:"추자도", lat:33.95869, lon:126.30560, stn:"6020138", eqp:"0017", eng:"CHUJ" },
    { n:"넙도항", lat:34.19878, lon:126.51808, stn:"44022", eqp:"0016", eng:"" },
    { n:"영도", lat:35.05225, lon:129.09216, stn:"6020144", eqp:"0017", eng:"YEDO" },
    { n:"서이말", lat:34.78787, lon:128.73875, stn:"6020143", eqp:"0017", eng:"SEOY" },
    { n:"가덕도", lat:34.98950, lon:128.82905, stn:"6010266", eqp:"0017", eng:"KADU" },
    { n:"해운대", lat:35.15890, lon:129.15700, stn:"6010264", eqp:"0017", eng:"HAEU" },
    { n:"감천항", lat:35.04903, lon:129.00692, stn:"44091", eqp:"0016", eng:"" },
    { n:"석문도", lat:34.69350, lon:128.59883, stn:"44092", eqp:"0016", eng:"" },
    { n:"작도", lat:34.70333, lon:128.48400, stn:"44093", eqp:"0016", eng:"" },
    { n:"동강", lat:34.84100, lon:128.23617, stn:"44094", eqp:"0016", eng:"" },
    { n:"향기도", lat:34.94650, lon:127.96617, stn:"44095", eqp:"0016", eng:"" },
    { n:"고도", lat:34.67925, lon:128.06275, stn:"44096", eqp:"0016", eng:"" },
    { n:"욕지항", lat:34.63100, lon:128.27533, stn:"44097", eqp:"0016", eng:"" },
    { n:"울진", lat:36.99000, lon:129.41000, stn:"6020145", eqp:"0017", eng:"ULJI" },
    { n:"축산", lat:36.50833, lon:129.45166, stn:"6010262", eqp:"0017", eng:"CHUK" },
    { n:"간절곶", lat:35.35862, lon:129.36025, stn:"6010265", eqp:"0017", eng:"KANJ" },
    { n:"저동항", lat:37.49783, lon:130.91417, stn:"44082", eqp:"0016", eng:"" },
    { n:"죽변", lat:37.05819, lon:129.42950, stn:"44083", eqp:"0016", eng:"" },
    { n:"후포", lat:36.68075, lon:129.46214, stn:"44084", eqp:"0016", eng:"" },
    { n:"방석항", lat:36.23119, lon:129.38339, stn:"44085", eqp:"0016", eng:"" },
    { n:"영일만항", lat:36.11269, lon:129.44008, stn:"44086", eqp:"0016", eng:"" },
    { n:"강사1항", lat:36.03911, lon:129.58078, stn:"44087", eqp:"0016", eng:"" },
    { n:"양포항", lat:35.87572, lon:129.52794, stn:"44088", eqp:"0016", eng:"" },
    { n:"읍천항", lat:35.68978, lon:129.47750, stn:"44089", eqp:"0016", eng:"" },
    { n:"울릉도", lat:37.43110, lon:130.89860, stn:"6020146", eqp:"0017", eng:"ULLD" },
    { n:"속초", lat:38.25090, lon:128.56470, stn:"6020147", eqp:"0017", eng:"SUKC" },
    { n:"연곡", lat:37.85000, lon:128.85000, stn:"6020134", eqp:"0017", eng:"YEON" },
    { n:"초곡항", lat:37.31167, lon:129.29231, stn:"44081", eqp:"0016", eng:"" },
    { n:"고성대진항", lat:38.49969, lon:128.42967, stn:"44076", eqp:"0016", eng:"" },
    { n:"오호항", lat:38.32492, lon:128.53083, stn:"44077", eqp:"0016", eng:"" },
    { n:"속초항", lat:38.20350, lon:128.60319, stn:"44078", eqp:"0016", eng:"" },
    { n:"수산항", lat:38.07892, lon:128.68019, stn:"44079", eqp:"0016", eng:"" },
    { n:"삼척항", lat:37.43228, lon:129.19711, stn:"44080", eqp:"0016", eng:"" },
    { n:"제주항", lat:33.51443, lon:126.52960, stn:"6020139", eqp:"0017", eng:"JEJU" },
    { n:"마라도", lat:33.11686, lon:126.26940, stn:"6020142", eqp:"0017", eng:"MARA" },
    { n:"서귀포", lat:33.24645, lon:126.56530, stn:"6020141", eqp:"0017", eng:"SEOG" },
    { n:"우도", lat:33.49181, lon:126.96530, stn:"6020140", eqp:"0017", eng:"UIDO" },
    { n:"표선", lat:33.32508, lon:126.84580, stn:"6010267", eqp:"0017", eng:"POUS" },
    { n:"함덕항", lat:33.54825, lon:126.66153, stn:"44099", eqp:"0016", eng:"" },
    { n:"애월항", lat:33.47189, lon:126.32939, stn:"44100", eqp:"0016", eng:"" },
    { n:"모슬포항", lat:33.21383, lon:126.25036, stn:"44098", eqp:"0016", eng:"" },
  ];
  var KBS = [
    { n:"주문진방파제", lat:37.89341, lon:128.83350, id:"9995" },
    { n:"속초 등대전망대", lat:38.21339, lon:128.60010, id:"9986" },
    { n:"마산항 여객선터미널", lat:35.19785, lon:128.57600, id:"9985" },
    { n:"포항 두호동 해안", lat:36.06269, lon:129.38959, id:"9988" },
    { n:"독도", lat:37.23936, lon:131.86860, id:"9957" },
    { n:"부산 수영만", lat:35.15376, lon:129.13121, id:"9991" },
    { n:"목포 북항", lat:34.80420, lon:126.36520, id:"9992" },
    { n:"가거도", lat:34.05293, lon:125.12927, id:"9983" },
    { n:"여수 거문도", lat:34.02316, lon:127.30738, id:"9993" },
    { n:"여수 오동도", lat:34.74098, lon:127.75570, id:"9994" },
    { n:"완도항", lat:34.32091, lon:126.74886, id:"9984" },
    { n:"군산 비응항", lat:35.93531, lon:126.52654, id:"9979" },
    { n:"마라도", lat:33.11392, lon:126.26838, id:"9982" },
    { n:"태안 신진항", lat:36.67788, lon:126.13653, id:"9980" },
    { n:"연평도", lat:37.66200, lon:125.69450, id:"9958" },
    { n:"인천 연안부두", lat:37.45414, lon:126.59862, id:"9981" },
  ];

  /* 국립해양조사원 해무종합정보 CCTV — 항만코드 */
  var KHOA = [
    { n: "군산항", code: "gunsan", lat: 35.978, lon: 126.560 },
    { n: "대산항", code: "daesan", lat: 37.017, lon: 126.377 },
    { n: "목포항", code: "mokpo", lat: 34.795, lon: 126.395 },
    { n: "부산항(북항)", code: "busan", lat: 35.115, lon: 129.052 },
    { n: "부산항(신항 동측)", code: "nbusan", lat: 35.075, lon: 128.825 },
    { n: "부산항(신항 서측)", code: "nbusanw", lat: 35.075, lon: 128.800 },
    { n: "여수항", code: "yeosu", lat: 34.752, lon: 127.752 },
    { n: "울산항", code: "ulsan", lat: 35.515, lon: 129.394 },
    { n: "인천항", code: "incheon", lat: 37.464, lon: 126.615 },
    { n: "평택당진항", code: "ptdj", lat: 36.979, lon: 126.845 },
    { n: "포항항", code: "pohang", lat: 36.042, lon: 129.397 }
  ];

  /* 국립공원공단 실시간 영상 — 해안 3곳 (id = cctv<id>.do) */
  var KNPS = [
    { n: "태안해안(학암포)", id: "22", lat: 36.8972, lon: 126.2027, acc: 1 },
    { n: "다도해해상(조도·지리청송해변)", id: "12", lat: 34.5450, lon: 126.2800, acc: 1 },
    { n: "변산반도(죽막탐방로)", id: "21", lat: 35.6480, lon: 126.5100, acc: 1 }
  ];

  /* 제주 재난안전대책본부 재난 CCTV — 해안 12곳 (한 페이지 모달 목록) */
  var JEJU = [
    { n: "탑동", lat: 33.5170, lon: 126.5270, acc: 1 },
    { n: "서귀항", lat: 33.2398, lon: 126.5645 },
    { n: "법환포구", lat: 33.2372, lon: 126.5161 },
    { n: "법환어촌계", lat: 33.2357, lon: 126.5186, acc: 1 },
    { n: "온평어촌계", lat: 33.4048, lon: 126.9042 },
    { n: "구좌읍사무소", lat: 33.5226, lon: 126.8520 },
    { n: "옹포항", lat: 33.5216, lon: 126.4670, acc: 1 },
    { n: "중문해수욕장", lat: 33.2449, lon: 126.4125, acc: 1 },
    { n: "산방산", lat: 33.2416, lon: 126.3133 },
    { n: "평화교", lat: 33.3421, lon: 126.8464 },
    { n: "남원어촌계", lat: 33.2768, lon: 126.7180, acc: 1 },
    { n: "신창리포구", lat: 33.3488, lon: 126.1740, acc: 1 }
  ];

  /* 공식 유튜브 라이브 (채널 /live 주소) */
  var YT_LIVE = [
    { n: "고성 해변 라이브 (강원 고성군)", d: "강원 고성", lat: 38.4300, lon: 128.4700, url: "https://www.youtube.com/@%EA%B0%95%EC%9B%90%EA%B3%A0%EC%84%B1%EA%B5%B0/live" },
    { n: "울릉도 해중전망대 수중 라이브", d: "경북 울릉 · KIOST", lat: 37.5500, lon: 130.9150, url: "https://www.youtube.com/@kiost_ud_oceanresearchstation/live" }
  ];

  var REGIONS = ["전체", "동해", "남해", "서해", "제주"];
  /* 해변목록을 지역 순서대로 묶어 보여 줄 때 쓰는 시·군 순서 (북 → 남) */
  var CITY_ORDER = [
    "강원 고성", "강원 속초", "강원 강릉", "강원 삼척", "경북 울진", "경북 영덕", "경북 경주", "울산",
    "부산", "경남 거제", "경남 남해", "전남 광양",
    "인천 옹진", "경기 안산", "충남 태안", "충남 보령", "전북 군산", "전남 신안", "전남 목포",
    "제주 서귀포"
  ];

  var URLS = {
    coast: "https://coast.mof.go.kr/coastScene/coastMediaService.do",
    naver: "https://m.map.naver.com/map",
    kakao: "https://map.kakao.com/link/map/",
    khoa: "https://www.khoa.go.kr/oceandata/oceaninfo/map.do?oceaninfoId=portsafety",
    its: "https://www.its.go.kr/",
    yt: "https://www.youtube.com/results?search_query=",
    kma: "https://marine.kma.go.kr/",
    kmaDetail: "https://marine.kma.go.kr/mmis/detailCctv",
    kmaImg: "https://marine.kma.go.kr/mmis_marine_api/v1/kma/obs/vs/cctv/img",
    busan: "https://safecity.busan.go.kr/#/cctv",
    khoaSeafog: "https://www.khoa.go.kr/oceandata/oceaninfo/map.do?oceaninfoId=seafog-total-info-",
    kbs: "https://d.kbs.co.kr/special/cctvShare?cctvId=",
    knps: "https://knps.or.kr/common/cctv/cctv",
    knpsList: "https://knps.or.kr/portal/main/contents.do?menuNo=8000168",
    jeju: "https://bangjae.jeju.go.kr/realtimeinfor/cctv/danger.htm"
  };
  /* YouTube '라이브' 필터 (검색 필터 코드) */
  var YT_LIVE_FILTER = "&sp=EgJAAQ%3D%3D";

  /* 제공처 메타 */
  var SRC = {
    coast: { label: "연안포털", icon: "🏖", mode: "실시간 사진" },
    busan: { label: "부산 안전ON", icon: "🌊", mode: "실시간" },
    kma: { label: "기상청", icon: "📷", mode: "최근 사진" },
    khoa: { label: "해양조사원", icon: "🌫", mode: "실시간" },
    kbs: { label: "KBS 재난포털", icon: "📺", mode: "실시간" },
    knps: { label: "국립공원", icon: "🌲", mode: "실시간" },
    jeju: { label: "제주 재난CCTV", icon: "🏝", mode: "실시간" },
    yt: { label: "유튜브 라이브", icon: "▶", mode: "라이브" }
  };

  var TABS = [
    { key: "near", label: "📍 가까운 곳" },
    { key: "busan", label: "🌊 부산 안전ON", n: function () { return BUSAN.length; } },
    { key: "kma", label: "📷 기상청", n: function () { return KMA.length; } },
    { key: "khoa", label: "🌫 해양조사원", n: function () { return KHOA.length; } },
    { key: "kbs", label: "📺 KBS", n: function () { return KBS.length; } },
    { key: "knps", label: "🌲 국립공원", n: function () { return KNPS.length; } },
    { key: "jeju", label: "🏝 제주", n: function () { return JEJU.length; } },
    { key: "coast", label: "🏖 연안포털", n: function () { return BEACHES.length; } },
    { key: "yt", label: "▶ 유튜브", n: function () { return YT_LIVE.length; } }
  ];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return window.HJ && HJ.esc ? HJ.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function toast(msg) { if (window.HJ && HJ.toast) HJ.toast(msg); }

  function norm(s) {
    return String(s || "")
      .replace(/[\s·・,]/g, "")
      .replace(/해수욕장|해수욕|해변|해빈|바닷가|백사장|방파제|선착장/g, "");
  }

  function hits(needle, hay) {
    if (!needle || !hay) return false;
    if (needle === hay) return true;
    return needle.length >= 3 && hay.indexOf(needle) !== -1;
  }

  function matchBeach(spot) {
    var name = norm(spot && spot.name);
    var i, b;
    if (name.length >= 2) {
      for (i = 0; i < BEACHES.length; i++) {
        b = norm(BEACHES[i].name);
        if (hits(name, b) || hits(b, name)) return { name: BEACHES[i].name, city: BEACHES[i].city, code: BEACHES[i].code, exact: true };
      }
    }
    var areaParts = String((spot && spot.area) || "").split(/\s+/).filter(Boolean);
    for (var p = 0; p < areaParts.length; p++) {
      var a = norm(areaParts[p]);
      if (a.length < 2) continue;
      for (i = 0; i < BEACHES.length; i++) {
        b = norm(BEACHES[i].name);
        if (hits(a, b) || hits(b, a)) return { name: BEACHES[i].name, city: BEACHES[i].city, code: BEACHES[i].code, exact: false };
      }
    }
    return null;
  }

  /* 권역: 지점에 적힌 권역(서해·남해·동해·제주)을 먼저 쓰고, 없으면 좌표로 판단 */
  function regionOf(spot) {
    var r = String((spot && spot.region) || "");
    if (REGIONS.indexOf(r) > 0) return r;
    var lat = Number(spot && spot.lat), lon = Number(spot && spot.lon);
    if (!isFinite(lat) || !isFinite(lon)) return "전체";
    if (lat < 33.8 && lon < 127.2) return "제주";
    if (lat >= 35.3 && lon >= 128.3) return "동해";
    if (lon <= 126.9) return "서해";
    return "남해";
  }

  function cityOf(spot) {
    var t = tokensOf(spot && spot.area);
    return t.length > 1 ? t[1] : (t[0] || "");
  }

  var NOISE = /^(내|위치|지도에서|찍은|공유|지점|부근|선택한|GPS|바다|해변|해수욕장|약|약간)$/;

  function tokensOf(s) {
    return String(s || "").split(/[\s·・,()]+/).filter(function (t) {
      if (!t) return false;
      if (NOISE.test(t)) return false;
      if (/^[\d.,±+\-]+$/.test(t)) return false;
      if (/^[\d.]+(km|m)$/i.test(t)) return false;
      return true;
    });
  }

  function isGenericName(n) {
    return !n || /^[\d.,\s±]+$/.test(n) || /선택한 위치|공유 지점|내 위치|지도에서/.test(n);
  }

  function queryFor(spot) {
    var rawName = String((spot && spot.name) || "").trim();
    var nameToks = isGenericName(rawName) ? [] : tokensOf(rawName.replace(/[·・]/g, " "));
    var city = cityOf(spot);

    var toks = [];
    if (city) toks.push(city);
    nameToks.forEach(function (t) { if (toks.indexOf(t) === -1) toks.push(t); });
    toks = toks.slice(0, 2);
    if (!toks.length) toks.push("바다");

    var q = toks.join(" ");
    return /바다$/.test(q) ? q + " 실시간" : q + " 바다 실시간";
  }

  function coordsOf(spot) {
    spot = spot || {};
    var lat = Number(spot.lat), lon = Number(spot.lon);
    if (!isFinite(lat) || !isFinite(lon)) return null;
    return { lat: lat, lon: lon };
  }

  function mapName(spot) {
    var n = String((spot && spot.name) || "").replace(/[,]/g, " ").trim();
    return n || "선택한 지점";
  }

  function beachUrl(code) {
    return URLS.coast + "?code=" + encodeURIComponent(code);
  }
  function busanUrl(b) {
    return URLS.busan + "?cnt=" + encodeURIComponent(b.cnt || 1) +
      "&cctv_cd=" + encodeURIComponent(b.cd) +
      "&sensorName=" + encodeURIComponent(b.s);
  }
  function kmaDetailUrl(k, file) {
    var q = "file=" + encodeURIComponent(file || "") +
      "&eqp_ty_cd=" + encodeURIComponent(k.eqp || "") +
      "&eng_cd=" + encodeURIComponent(k.eng || "") +
      "&stn_id=" + encodeURIComponent(k.stn || "") +
      "&type=cctv&kor_nm=" + encodeURIComponent(k.n || "");
    return URLS.kmaDetail + "?" + q;
  }
  function khoaUrl(code) { return URLS.khoaSeafog + code; }
  function kbsUrl(id) { return URLS.kbs + encodeURIComponent(id); }
  function knpsUrl(id) { return URLS.knps + encodeURIComponent(id) + ".do"; }

  function coordsLinks(spot) {
    var c = coordsOf(spot);
    if (!c) return [];
    var lat = c.lat.toFixed(6), lon = c.lon.toFixed(6);
    return [
      {
        key: "naver", icon: "🟢", title: "네이버 지도로 보기", src: "NAVER Map",
        url: URLS.naver + "?lng=" + lon + "&lat=" + lat + "&zoom=15", hint: "이 지점 좌표로 지도 열기"
      },
      {
        key: "kakao", icon: "🟡", title: "카카오맵으로 보기", src: "Kakao Map",
        url: URLS.kakao + encodeURIComponent(mapName(spot)) + "," + lat + "," + lon, hint: "이 지점 좌표로 지도 열기"
      }
    ];
  }

  function links(spot) {
    spot = spot || {};
    var q = queryFor(spot);
    var area = String(spot.area || "").replace(/\s+/g, " ").trim();
    var region = area ? area + " 부근" : "이 지점";

    return coordsLinks(spot).concat([
      {
        key: "khoa", icon: "🌊", title: "바다누리 · 항계안전 지도", src: "국립해양조사원",
        url: URLS.khoa, hint: "항구별 조위·해무 관측과 해양CCTV 지도"
      },
      {
        key: "road", icon: "🛣", title: "도로 · 해안도로 CCTV", src: "국토교통부 국가교통정보센터",
        url: URLS.its, hint: region + " 지도 확대 → CCTV 표시"
      },
      {
        key: "yt", icon: "▶", title: "유튜브 라이브 · 영상", src: "YouTube",
        url: URLS.yt + encodeURIComponent(q), hint: "‘" + q + "’ 검색 결과",
        alt: { label: "지금 방송 중인 것만", url: URLS.yt + encodeURIComponent(q) + YT_LIVE_FILTER }
      }
    ]);
  }

  /* ---------------- 거리·목록 ---------------- */
  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function fmtKm(km) {
    if (km == null) return "";
    if (km < 1) return Math.max(10, Math.round(km * 1000 / 10) * 10) + "m";
    if (km < 10) return km.toFixed(1) + "km";
    return Math.round(km) + "km";
  }

  var kmaByStn = {};
  KMA.forEach(function (k) { kmaByStn[k.stn] = k; });
  var kmaCache = {};   /* stn_id -> img_file | null */

  function kmaFileOf(k) {
    return Object.prototype.hasOwnProperty.call(kmaCache, k.stn) ? kmaCache[k.stn] : null;
  }

  function allItems(spot) {
    var sp = coordsOf(spot);
    var out = [];
    function add(o) {
      if (sp && o.lat != null && o.lon != null) o.km = haversine(sp.lat, sp.lon, o.lat, o.lon);
      out.push(o);
    }
    var i;
    for (i = 0; i < BEACHES.length; i++) {
      var b = BEACHES[i];
      add({ src: "coast", name: b.name, sub: b.city + " · 해변", lat: b.lat, lon: b.lon, acc: b.acc, url: beachUrl(b.code), beach: b });
    }
    for (i = 0; i < BUSAN.length; i++) {
      var bu = BUSAN[i];
      add({ src: "busan", name: bu.n, sub: bu.d, lat: bu.lat, lon: bu.lon, url: busanUrl(bu) });
    }
    for (i = 0; i < KMA.length; i++) {
      var km = KMA[i], f = kmaFileOf(km);
      add({ src: "kma", name: km.n, sub: "해양 기상 CCTV", lat: km.lat, lon: km.lon, kma: km, url: kmaDetailUrl(km, f) });
    }
    for (i = 0; i < KHOA.length; i++) {
      var kh = KHOA[i];
      add({ src: "khoa", name: kh.n, sub: "해무 관측소", lat: kh.lat, lon: kh.lon, url: khoaUrl(kh.code) });
    }
    for (i = 0; i < KBS.length; i++) {
      var kb = KBS[i];
      add({ src: "kbs", name: kb.n, sub: "현장 CCTV", lat: kb.lat, lon: kb.lon, url: kbsUrl(kb.id) });
    }
    for (i = 0; i < KNPS.length; i++) {
      var kn = KNPS[i];
      add({ src: "knps", name: kn.n, sub: "실시간 영상", lat: kn.lat, lon: kn.lon, acc: kn.acc, url: knpsUrl(kn.id) });
    }
    for (i = 0; i < JEJU.length; i++) {
      var je = JEJU[i];
      add({ src: "jeju", name: je.n, sub: "재난 CCTV", lat: je.lat, lon: je.lon, acc: je.acc, url: URLS.jeju, jejuName: je.n });
    }
    for (i = 0; i < YT_LIVE.length; i++) {
      var yt = YT_LIVE[i];
      add({ src: "yt", name: yt.n, sub: yt.d, lat: yt.lat, lon: yt.lon, url: yt.url });
    }
    return out;
  }

  function byDistance(a, b) {
    var ka = a.km == null ? 1e9 : a.km, kb = b.km == null ? 1e9 : b.km;
    return ka - kb || (a.name < b.name ? -1 : 1);
  }

  /* ---------------- sheet 렌더 ---------------- */
  var ui = { tab: "near", coastRegion: "", limit: 0, query: "" };

  function rowHtml(it) {
    var meta = SRC[it.src] || { label: "", icon: "📹", mode: "" };
    var dist = it.km == null ? "" : (it.acc ? "~" : "") + fmtKm(it.km);
    return '<a class="cctv-row" data-src="' + esc(it.src) + '"' +
      (it.kma ? ' data-kmastn="' + esc(it.kma.stn) + '"' : '') +
      (it.jejuName ? ' data-jeju="' + esc(it.jejuName) + '"' : '') +
      (it.beach ? ' data-beach="' + esc(it.beach.name) + '"' : '') +
      ' href="' + esc(it.url || "#") + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="cctv-ico" aria-hidden="true">' + meta.icon + '</span>' +
      '<span class="cctv-txt"><b>' + esc(it.name) + (dist ? '<em class="cctv-dist">' + esc(dist) + '</em>' : '') + '</b>' +
      '<small>' + esc(meta.label) + ' · ' + esc(it.sub || meta.mode) + '</small></span>' +
      '<span class="cctv-go">열기 ›</span></a>';
  }

  function regionCount(region) {
    if (region === "전체") return BEACHES.length;
    return BEACHES.filter(function (b) { return b.region === region; }).length;
  }

  function coastBlockHtml(spot) {
    var match = matchBeach(spot);
    var region = ui.coastRegion || regionOf(spot);
    if (REGIONS.indexOf(region) === -1) region = "전체";

    var regionChips = REGIONS.map(function (r) {
      return '<button type="button" class="chip' + (r === region ? " is-active" : "") + '" data-region="' + r + '"' +
        (r === region ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + r + " " + regionCount(r) + "</button>";
    }).join("");

    var groups = {}, order = [];
    BEACHES.forEach(function (b) {
      if (region !== "전체" && b.region !== region) return;
      if (!groups[b.city]) { groups[b.city] = []; order.push(b.city); }
      groups[b.city].push(b);
    });
    order.sort(function (a, b) {
      var ia = CITY_ORDER.indexOf(a), ib = CITY_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || (a < b ? -1 : 1);
    });

    var groupHtml = order.map(function (city) {
      var chips = groups[city].map(function (b) {
        var isMatch = match && match.name === b.name;
        return '<a class="chip cctv-beach-chip' + (isMatch ? " is-match" : "") + '" href="' + esc(beachUrl(b.code)) +
          '" target="_blank" rel="noopener noreferrer" data-beach="' + esc(b.name) + '">' +
          (isMatch ? "📍 " : "") + esc(b.name) + "</a>";
      }).join("");
      return '<div class="cctv-group"><span class="cctv-group-name">' + esc(city) + "</span>" +
        '<div class="cctv-group-chips">' + chips + "</div></div>";
    }).join("");

    var note = match
      ? "이 지점과 가까운 연안포털 해변은 <b>" + esc(match.name) + "</b>입니다. 해변을 누르면 연안포털이 열리고, 그 화면 해변목록에서 같은 이름을 한 번 더 누르면 실시간 사진이 나옵니다."
      : "해변을 누르면 연안포털이 열립니다. 그 화면의 해변목록에서 고른 해변 이름을 한 번 더 누르면 실시간 사진이 나옵니다.";

    return '<section class="cctv-beach" id="cctvBeach">' +
      '<div class="chips cctv-regions" id="cctvRegions" role="group" aria-label="권역 선택">' + regionChips + "</div>" +
      '<div class="cctv-groups" id="cctvGroups">' + groupHtml + "</div>" +
      '<p class="cctv-note muted small" id="cctvBeachNote">' + note + "</p>" +
    "</section>";
  }

  function noteFor(tab) {
    switch (tab) {
      case "near": return "거리순으로 모든 제공처의 바다·방파제·항구 CCTV를 모았습니다.";
      case "busan": return "부산광역시 부산 안전 ON(재난감시·교통) 해안 CCTV입니다. 누르면 실시간 영상이 열립니다.";
      case "kma": return "기상청 해양기상기후정보포털 해양 CCTV입니다. 약 10분 간격으로 갱신되는 최근 사진을 엽니다.";
      case "khoa": return "국립해양조사원 해무종합정보입니다. 열면 해당 항만이 선택된 지도에서 실시간 영상을 봅니다(10초 후 흐려짐).";
      case "kbs": return "KBS 재난포털 ‘이 시각 현장 CCTV’입니다. 누르면 해당 지점의 실시간 영상이 열립니다.";
      case "knps": return "국립공원공단 실시간 영상(해안)입니다. 현장 통신 사정에 따라 잠시 멈출 수 있습니다.";
      case "jeju": return "제주특별자치도 재난안전대책본부 재난 CCTV입니다. 페이지가 열리면 오른쪽 목록에서 같은 지점 이름을 누르세요.";
      case "yt": return "기관 공식 유튜브 라이브입니다. 채널의 /live 주소라 방송 중일 때 바로 이어집니다.";
      default: return "";
    }
  }

  function listHtml(items, opts) {
    opts = opts || {};
    if (!items.length) return '<p class="cctv-note muted small">표시할 CCTV가 없습니다.</p>';
    var limit = ui.limit || opts.limit || 12;
    var view = items.slice(0, limit);
    var html = '<div class="cctv-rows">' + view.map(rowHtml).join("") + "</div>";
    if (items.length > view.length) {
      html += '<button type="button" class="btn btn-ghost btn-sm cctv-more-btn" data-more="' + (opts.step || 12) + '">' +
        "더 보기 (" + (items.length - view.length) + "곳)</button>";
    }
    return html;
  }

  function bodyHtml(spot) {
    var items = allItems(spot);
    var q = String(ui.query || "").trim().toLowerCase();

    if (q) {
      var hit = items.filter(function (it) {
        return (it.name + " " + it.sub + " " + (SRC[it.src] ? SRC[it.src].label : "")).toLowerCase().indexOf(q) !== -1;
      }).sort(byDistance);
      return '<div class="cctv-sec-head"><b>🔎 ‘' + esc(q) + "’ 검색 결과</b><span>" + hit.length + "곳</span></div>" +
        listHtml(hit, { limit: 40, step: 40 });
    }

    var meta = null;
    var head, body;
    if (ui.tab === "coast") {
      head = '<div class="cctv-sec-head"><b>🏖 연안포털 해변·해수욕장 CCTV</b><span>전국 ' + BEACHES.length + "곳</span></div>";
      body = coastBlockHtml(spot);
    } else if (ui.tab === "near") {
      head = '<div class="cctv-sec-head"><b>📍 ' + esc(String(spot && spot.name || "이 지점")) +
        " 가까운 CCTV</b><span>전체 " + items.length + "곳</span></div>" +
        '<p class="cctv-note muted small">' + esc(noteFor("near")) + "</p>";
      body = listHtml(items.slice().sort(byDistance), { limit: 12, step: 12 });
    } else {
      var tabMeta = TABS.filter(function (t) { return t.key === ui.tab; })[0];
      var srcItems = items.filter(function (it) { return it.src === ui.tab; }).sort(byDistance);
      head = '<div class="cctv-sec-head"><b>' + esc(tabMeta ? tabMeta.label : "") + "</b><span>" + srcItems.length + "곳</span></div>";
      body = '<p class="cctv-note muted small">' + esc(noteFor(ui.tab)) + "</p>" +
        listHtml(srcItems, { limit: ui.tab === "kma" ? 24 : 60, step: 24 });
      if (ui.tab === "knps") {
        body += '<a class="cctv-alt" href="' + esc(URLS.knpsList) + '" target="_blank" rel="noopener noreferrer">국립공원 실시간 영상 전체 목록 ›</a>';
      }
    }
    return head + body;
  }

  function toolsHtml() {
    var chips = TABS.map(function (t) {
      var n = t.n ? " " + t.n() : "";
      return '<button type="button" class="chip cctv-prov-chip' + (ui.tab === t.key ? " is-active" : "") + '" data-tab="' + t.key + '"' +
        (ui.tab === t.key ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + t.label + n + "</button>";
    }).join("");
    return '<div class="cctv-search">' +
        '<span class="cctv-search-ico" aria-hidden="true">🔎</span>' +
        '<input id="cctvSearch" type="search" inputmode="search" autocomplete="off" placeholder="CCTV 이름 검색 (예: 송정, 감천항)" value="' + esc(ui.query) + '" aria-label="CCTV 이름 검색">' +
      "</div>" +
      '<div class="chips cctv-providers" id="cctvProviders" role="group" aria-label="제공처 선택">' + chips + "</div>";
  }

  function extraHtml(spot) {
    return '<details class="cctv-extra"><summary>지도 · 도로 CCTV · 유튜브 검색 더 보기</summary>' +
      '<div class="cctv-extra-list">' + links(spot).map(function (it) {
        return '<a class="cctv-item" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer" data-cctv="' + esc(it.key) + '">' +
          '<span class="cctv-ico" aria-hidden="true">' + it.icon + "</span>" +
          '<span class="cctv-txt"><b>' + esc(it.title) + "</b><small>" + esc(it.hint) + "</small>" +
          "<em>" + esc(it.src) + "</em></span>" +
          '<span class="cctv-go" aria-hidden="true">열기 ›</span></a>' +
          (it.alt ? '<a class="cctv-alt" href="' + esc(it.alt.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.alt.label) + " ›</a>" : "");
      }).join("") + "</div></details>";
  }

  function updateChips() {
    $$("#cctvProviders .cctv-prov-chip").forEach(function (b) {
      var on = b.getAttribute("data-tab") === ui.tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function renderBody(spot) {
    var box = $("#cctvBody");
    if (!box) return;
    box.innerHTML = bodyHtml(spot);
    bindBody(spot);
    updateChips();
    prefetchKmaInView(spot);
  }

  function renderSheet(spot) {
    var list = $("#cctvList");
    if (!list) return;
    list.innerHTML = '<div class="cctv-tools" id="cctvTools">' + toolsHtml() + "</div>" +
      '<div class="cctv-body" id="cctvBody"></div>' +
      '<div id="cctvExtra">' + extraHtml(spot) + "</div>";

    var search = $("#cctvSearch");
    if (search) {
      search.addEventListener("input", function () {
        ui.query = search.value;
        ui.limit = 0;
        renderBody(spot);
      });
    }
    $$("#cctvProviders .cctv-prov-chip").forEach(function (b) {
      b.onclick = function () {
        ui.tab = b.getAttribute("data-tab");
        ui.limit = 0;
        ui.query = "";
        if (search) search.value = "";
        renderBody(spot);
      };
    });
    renderBody(spot);
  }

  function bindBody(spot) {
    $$("#cctvBody [data-more]").forEach(function (b) {
      b.onclick = function () {
        var step = Number(b.getAttribute("data-more")) || 12;
        ui.limit = (ui.limit || 0) + step;
        renderBody(spot);
      };
    });
    $$("#cctvBody #cctvRegions [data-region]").forEach(function (b) {
      b.onclick = function () {
        ui.coastRegion = b.dataset.region;
        renderBody(spot);
      };
    });
    $$("#cctvBody .cctv-beach-chip").forEach(function (a) {
      a.addEventListener("click", function () {
        toast("연안포털이 열리면 해변목록에서 ‘" + a.dataset.beach + "’" + josa(a.dataset.beach, "을", "를") + " 눌러 주세요.");
      });
    });
    $$("#cctvBody .cctv-row[data-jeju]").forEach(function (a) {
      a.addEventListener("click", function () {
        toast("목록에서 ‘" + a.dataset.jeju + "’" + josa(a.dataset.jeju, "을", "를") + " 눌러 주세요.");
      });
    });
    $$("#cctvBody .cctv-row[data-src='kma']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        var href = a.getAttribute("href") || "";
        if (/[?&]file=[^&]+/.test(href)) return;      /* 최근 사진 경로를 이미 붙였으면 그대로 새 창에 연다 */
        e.preventDefault();
        var stn = a.getAttribute("data-kmastn");
        var k = kmaByStn[stn];
        if (!k) return;
        var win = window.open("", "_blank");
        toast("기상청 최신 사진을 불러오는 중…");
        kmaFetch(k).then(function (file) {
          var u = file ? kmaDetailUrl(k, file) : URLS.kma;
          if (win && !win.closed) { try { win.opener = null; } catch (err) { /* noop */ } win.location.href = u; }
          else window.open(u, "_blank");
          if (!file) toast("최신 사진을 불러오지 못해 기상청 해양포털을 엽니다.");
        });
      });
    });
  }

  /* 기상청 최근 사진 경로(img_file) 조회 — CORS 허용 확인(2026-12-18) */
  function kmaFetch(k) {
    if (Object.prototype.hasOwnProperty.call(kmaCache, k.stn)) return Promise.resolve(kmaCache[k.stn]);
    var url = URLS.kmaImg + "?stn_id=" + encodeURIComponent(k.stn) +
      (k.eng ? "&eng_cd=" + encodeURIComponent(k.eng) : "");
    if (typeof fetch !== "function") return Promise.resolve(null);
    return fetch(url, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      var f = d && d.data && d.data.img_file;
      kmaCache[k.stn] = f || null;
      return kmaCache[k.stn];
    }).catch(function () { return null; });
  }

  function updateKmaAnchors(stn, file) {
    if (!file) return;
    var k = kmaByStn[stn];
    if (!k) return;
    var u = kmaDetailUrl(k, file);
    $$(".cctv-row[data-kmastn='" + stn.replace(/'/g, "") + "']").forEach(function (a) {
      a.setAttribute("href", u);
      a.classList.add("is-ready");
    });
  }

  var kmaPrefetching = {};
  function prefetchKmaInView(spot) {
    var box = $("#cctvBody");
    if (!box) return;
    var seen = {};
    $$(".cctv-row[data-kmastn]", box).forEach(function (a) {
      var stn = a.getAttribute("data-kmastn");
      if (!stn || seen[stn]) return;
      seen[stn] = 1;
      if (a.classList.contains("is-ready")) return;
      var k = kmaByStn[stn];
      if (!k) return;
      if (Object.prototype.hasOwnProperty.call(kmaCache, stn)) {
        if (kmaCache[stn]) updateKmaAnchors(stn, kmaCache[stn]);
        return;
      }
      if (kmaPrefetching[stn]) return;
      kmaPrefetching[stn] = 1;
      kmaFetch(k).then(function (file) {
        delete kmaPrefetching[stn];
        if (file) updateKmaAnchors(stn, file);
      }, function () { delete kmaPrefetching[stn]; });
    });
  }

  /* ---------------- sheet ---------------- */
  var current = null;

  function closeSheet(fromPop) {
    var sheet = $("#cctvSheet");
    if (sheet) sheet.hidden = true;
    document.body.style.overflow = "";
    current = null;
    ui.tab = "near"; ui.coastRegion = ""; ui.limit = 0; ui.query = "";
    if (fromPop !== true && window.HJ && HJ.modalClosed) HJ.modalClosed("cctvSheet");
  }

  function josa(word, withBatchim, noBatchim) {
    var s = String(word || "").trim();
    if (!s) return noBatchim;
    var code = s.charCodeAt(s.length - 1) - 0xAC00;
    if (code < 0 || code > 11171) return noBatchim;
    return (code % 28) !== 0 ? withBatchim : noBatchim;
  }

  function openSheet(spot) {
    var sheet = $("#cctvSheet");
    if (!sheet) return;
    current = spot || (window.HJ && HJ.state ? HJ.state.spot : {}) || {};
    ui.tab = "near"; ui.coastRegion = ""; ui.limit = 0; ui.query = "";

    var name = String(current.name || "").trim() || "선택한 지점";
    var sub = String(current.area || "").trim();
    var coords = (isFinite(current.lat) && isFinite(current.lon))
      ? Number(current.lat).toFixed(5) + ", " + Number(current.lon).toFixed(5)
      : "";

    $("#cctvSheetTitle").textContent = "📹 " + name + " 인근 CCTV";
    $("#cctvSheetSub").textContent = [sub, coords].filter(Boolean).join(" · ") || "지금 바다·도로 상황 보기";
    renderSheet(current);

    var copy = $("#cctvCopy");
    if (copy) {
      copy.hidden = !coords;
      copy.onclick = function () {
        var done = function () { toast("좌표 " + coords + " 를 복사했습니다. CCTV 사이트 검색창에 붙여 넣으세요."); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(coords).then(done).catch(function () { toast(coords); });
        } else {
          toast(coords);
        }
      };
    }

    sheet.hidden = false;
    document.body.style.overflow = "hidden";
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvSheet", closeSheet);
  }

  function init() {
    $$("[data-close]").forEach(function (b) {
      if (b.dataset.close === "cctvSheet") b.onclick = function () { closeSheet(); };
    });
    var sheet = $("#cctvSheet");
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet();
    });
  }

  window.HJ_CCTV = {
    openSheet: openSheet, close: closeSheet, links: links, queryFor: queryFor,
    matchBeach: matchBeach, beaches: BEACHES, regionOf: regionOf,
    sources: { busan: BUSAN, kma: KMA, khoa: KHOA, kbs: KBS, knps: KNPS, jeju: JEJU, yt: YT_LIVE },
    urlFor: { busan: busanUrl, kma: kmaDetailUrl, khoa: function (c) { return khoaUrl(c); }, kbs: kbsUrl, knps: knpsUrl }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
