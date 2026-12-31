/* =========================================================
   해루질 올인원 — 인근 CCTV 바로보기
   ---------------------------------------------------------
   공공기관이 실제로 공개하고 있는 CCTV·실시간 영상만 연결합니다.
   (2026-12-18 전면 보강)

   · 해양수산부 연안포털 「연안침식모니터링 영상」 — 전국 36개 해변 (2026-12-18 확인)
     https://coast.mof.go.kr/coastScene/coastMediaService.do
     ※ 페이지의 showCamera(code, 0) 가 실제로 부르는 주소를 확인해 앱에서 바로 연결합니다.
       https://coast.mof.go.kr/serviceGateway.jsp?http://10.176.62.134:9001/tilemapApi.do?url=http://220.95.232.18:8080/img/<code>_0.jpg
       (4초마다 갱신되는 최신 사진 · 실패 시 …/camera/<code>_0.jpg 5분 저장본으로 대체)
       앱 안 뷰어에서 4초마다 자동 갱신하고, 해변 좌표도 json_camera_info.do 값으로 교정했습니다.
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
     (v1.12.3) 페이지가 부르는 cctv-streaming.do?station=SF_xxxx 를 확인:
       응답 HLS(.m3u8)는 Access-Control-Allow-Origin: * 이고 Referer 없이도 재생됩니다.
       → 앱 안 뷰어에서 Hls.js로 바로 재생. 군산항(SF_0005)·부산항 신항 동측(SF_0002)은
         해양조사원이 영상 URL을 주지 않아 안내만 보여 줍니다(2026-12-18 확인).
   · KBS 재난포털 「이 시각 현장 CCTV」 (해안·해변 16곳)
     https://d.kbs.co.kr/special/cctvShare?cctvId=<번호>
     목록: https://d.kbs.co.kr/special/cctv/list (POST area=&disaster=8)
     (v1.12.3) 스트림은 kbscctv-cache.loomex.net .m3u8 이지만 Referer 가 d.kbs.co.kr 일
       때만 열려(외부 페이지 403) 앱에서 직접 재생할 수 없습니다. PC(1280px) 화면용
       페이지라 폰에서는 영상이 아주 작게 보여, KBS 공유 페이지를 1280px iframe 으로
       불러와 영상 상자(430x308)만 잘라 앱 안 뷰어에 크게 보여 줍니다.
   · 국립공원공단 실시간 영상 (해안 3곳)
     https://knps.or.kr/common/cctv/cctv22.do (학암포) · cctv12.do (조도·지리청송해변) · cctv21.do (죽막탐방로)
     목록: https://knps.or.kr/portal/main/contents.do?menuNo=8000168
   · 제주시 재난안전대책본부 「월파감시」 (19곳, v2.0.7 2026-12-31 교체)
     https://www.jejusi.go.kr/bangjae/realcctvHls/waveHlsCctv.do
     공식 페이지 지도 마커의 좌표를 그대로 옮겼습니다. 영상 주소는 클릭할 때마다 바뀌는 1회성 uid 토큰이라
     앱 안에서 바로 재생하지 않고, 누르면 공식 페이지가 새 탭으로 열려 목록에서 같은 이름을 한 번 더 고릅니다.
   · 서귀포시 재난안전 CCTV — 해변·포구 27곳 (v2.0.7 2026-12-31 교체)
     https://www.seogwipo.go.kr/field/safety/live/hls.htm
     공식 페이지에 적힌 지번·도로명 주소를 카카오 로컬 API로 좌표로 바꿔 넣었습니다(주소 기준 좌표).
     서귀포시 스트림은 http 전용 + 1회성 uid 토큰이라 앱 안 재생 대신 공식 페이지를 새 탭으로 엽니다.
   · (v2.0.7, 2026-12-31) 포항시 「안전CCTV」 해변·항구 6곳 추가
     포털: https://safecctv.pohang.go.kr/{id} · 스트림: https://safecctv.pohang.go.kr/media/api/v1/hls/vurix/192499/{id}/0/0
     HTTPS HLS 200 + Access-Control-Allow-Origin: * 확인 → 앱 안 뷰어에서 Hls.js로 바로 재생합니다.
   · 공식 유튜브 라이브 — 강원고성군 해변 라이브, KIOST 울릉도 해중전망대 수중 라이브
     https://www.youtube.com/@강원고성군/live · https://www.youtube.com/@kiost_ud_oceanresearchstation/live
     (2026-12-18 방송 중 확인. 채널의 /live 주소라 새 방송이 시작되면 그대로 이어집니다.)
   · (v2.0.4, 2026-12-30) 지자체 교통정보센터 해안 도로·교량·항만 입구 CCTV 76곳 추가 (앱 안 HLS 재생)
     부산 ITS(its.busan.go.kr) · 거제 ITS(its.geoje.go.kr) · 여수 ITS(its.yeosu.go.kr) · 경주 ITS(its.gyeongju.go.kr) ·
     울산 ITS(its.ulsan.kr) · 창원 ITS(utis.changwon.go.kr) · 안산 ITS(its.ansan.go.kr) — 공개 목록에서 OSM 해안선 300m 이내 +
     해수욕장·항구·방파제·해안 대교·해안 도로 이름이 확인되는 카메라만 골라, 브라우저에서 HLS 200+CORS 확인 후 연결.
     ※ 각 시 교통정보센터 영상은 관제 목적용이라 30초~수 분 뒤 재연결이 필요할 수 있습니다.
   · (v2.0.4) 부산 안전ON 해안 카메라 6곳 추가(영도 해양파출소·현대까멜리아 앞·동선방조제 상하·암남공원·노을정),
     KBS 재난포털 울릉 저동항(9987) 추가, YouTube 해안 라이브 10곳 추가(울산 간절곶 등대 24시(울산지방해양수산청)·
     강릉 강문해변·포항 호미곶광장·부산 광안대교·해운대·송정·속초바다·광안리·여수항).
   · (v2.1.0, 2027-01-01) 지자체 교통정보센터 해안 도로·교량 CCTV 41곳 추가 → 117곳 (전체 CCTV 421곳 · 실시간 동영상 260곳)
     포항 ITS(its.pohang.go.kr, 16곳 · wowza.pohang.go.kr/live/<번호>.stream) ·
     광양 ITS(its.gwangyang.go.kr, 11곳 · gy_wowza/site<번호>.stream) ·
     군산시 도시통합센터(smartmv.gunsan.go.kr, 14곳 · 파일명에 한글이 있어 요청 때 encodeURI로 처리).
     세 곳 모두 HTTPS HLS 200 + Access-Control-Allow-Origin: * + #EXTM3U 확인(2026-12-31~2027-01-01).
     포항 ITS는 포항시 「안전CCTV」(해변·항구 6곳)와 다른 교통 CCTV라 목록에서 ‘포항 ITS’로 구분해 표시합니다.
   · 네이버 지도 · 카카오맵 · 국가교통정보센터(ITS) · YouTube 검색 (아래 '더 보기')
   ========================================================= */
(function () {
  "use strict";

  /* 연안포털 연안침식모니터링 '해변목록' 37곳 (code = 사이트 해변 코드, 2026-12-17 확인)
     lat/lon = 해변 좌표(해외 지명 색인·공개 지도 기준, acc:1은 수백 m~수 km 오차 가능) */
  var BEACHES = [
    { code: 57, name: "공현진", city: "강원 고성", region: "동해", lat: 38.35817, lon: 128.50905 },
    { code: 58, name: "교암", city: "강원 고성", region: "동해", lat: 38.29105, lon: 128.54697 },
    { code: 59, name: "봉포", city: "강원 고성", region: "동해", lat: 38.25275, lon: 128.56629 },
    { code: 60, name: "초도", city: "강원 고성", region: "동해", lat: 38.4907, lon: 128.43038 },
    { code: 69, name: "영랑", city: "강원 속초", region: "동해", lat: 38.21346, lon: 128.5983 },
    { code: 87, name: "장사", city: "강원 속초", region: "동해", lat: 38.2193, lon: 128.592 },
    { code: 4, name: "남항진", city: "강원 강릉", region: "동해", lat: 37.76296, lon: 128.95652 },
    { code: 51, name: "강문", city: "강원 강릉", region: "동해", lat: 37.79462, lon: 128.91733 },
    { code: 52, name: "경포", city: "강원 강릉", region: "동해", lat: 37.80545, lon: 128.90784 },
    { code: 54, name: "염전", city: "강원 강릉", region: "동해", lat: 37.74198, lon: 128.98426 },
    { code: 55, name: "영진", city: "강원 강릉", region: "동해", lat: 37.86916, lon: 128.84528 },
    { code: 62, name: "하맹방", city: "강원 동해", region: "동해", lat: 37.39416, lon: 129.2254, cams: [0,1] },
    { code: 65, name: "원평", city: "강원 삼척", region: "동해", lat: 37.31988, lon: 129.27222 },
    { code: 88, name: "문암·초곡", city: "강원 삼척", region: "동해", lat: 37.31, lon: 129.2859 },
    { code: 76, name: "월송정", city: "경북 울진", region: "동해", lat: 36.74094, lon: 129.47209 },
    { code: 82, name: "봉평", city: "경북 울진", region: "동해", lat: 37.0445, lon: 129.4138 },
    { code: 84, name: "금음리", city: "경북 울진", region: "동해", lat: 36.6737, lon: 129.4408 },
    { code: 0, name: "고래불", city: "경북 영덕", region: "동해", lat: 36.59939, lon: 129.41139 },
    { code: 17, name: "전촌·나정", city: "경북 경주", region: "동해", lat: 35.78489, lon: 129.49128 },
    { code: 74, name: "정자", city: "울산", region: "동해", lat: 35.62836, lon: 129.44183 },
    { code: 75, name: "진하", city: "울산", region: "동해", lat: 35.38342, lon: 129.3461 },
    { code: 80, name: "송도", city: "부산", region: "남해", lat: 35.07545, lon: 129.01676 },
    { code: 81, name: "해운대", city: "부산", region: "남해", lat: 35.15865, lon: 129.15987 },
    { code: 2, name: "구조라", city: "경남 거제", region: "남해", lat: 34.80855, lon: 128.69067 },
    { code: 9, name: "상주", city: "경남 남해", region: "남해", lat: 34.72078, lon: 127.98805 },
    { code: 86, name: "온동", city: "전남 광양", region: "남해", lat: 34.8924, lon: 127.7269 },
    { code: 73, name: "장골", city: "인천 옹진", region: "서해", lat: 37.24888, lon: 126.31591 },
    { code: 72, name: "방아머리", city: "경기 안산", region: "서해", lat: 37.28392, lon: 126.56805 },
    { code: 78, name: "꽃지", city: "충남 태안", region: "서해", lat: 36.49694, lon: 126.33521 },
    { code: 79, name: "만리포", city: "충남 태안", region: "서해", lat: 36.78642, lon: 126.1336 },
    { code: 63, name: "대천", city: "충남 보령", region: "서해", lat: 36.30563, lon: 126.51605 },
    { code: 61, name: "선유도", city: "전북 군산", region: "서해", lat: 35.8162, lon: 126.41123 },
    { code: 71, name: "대광", city: "전남 신안", region: "서해", lat: 35.10307, lon: 126.06957 },
    { code: 85, name: "대반동", city: "전남 목포", region: "서해", lat: 34.7888, lon: 126.366 },
    { code: 66, name: "신양", city: "제주 서귀포", region: "제주", lat: 33.435, lon: 126.92313 },
    { code: 67, name: "중문", city: "제주 서귀포", region: "제주", lat: 33.24497, lon: 126.4117 }
  ];

    /* 부산 안전 ON — 바다·방파제·해수욕장·항구·어촌계만 (2026-12-18 화면 확인)
     내륙 하천(용소천·월내출장소)·체육공원 주차장·교통(도로) 카메라는 실제 화면을 보고 모두 제외했습니다. */
  var BUSAN = [
    { n:"선창마을 회관 앞 (2면)", sub:"강서구 눌차동 · 선창 포구", lat:35.065635, lon:128.835087, cd:"00-800-0003,00-800-0004", cnt:2, s:"강서구_선창마을회관_앞(고정1),강서구_선창마을회관_앞(고정2)" },
    { n:"대항마을 포구", sub:"강서구 가덕도동 · 포구", lat:35.012666, lon:128.828464, cd:"00-800-0009", cnt:1, s:"강서구_대항마을" },
    { n:"대항새바지 해안", sub:"강서구 가덕도동 · 해안", lat:35.016605, lon:128.835064, cd:"00-800-0010", cnt:1, s:"강서구_대항새바지" },
    { n:"두문 방파제", sub:"강서구 천성동 · 방파제", lat:35.033511, lon:128.809993, cd:"00-800-0013", cnt:1, s:"강서구_두문방파제" },
    { n:"천성항", sub:"강서구 천성동 · 항구", lat:35.027363, lon:128.815801, cd:"00-800-0018", cnt:1, s:"강서구_천성항" },
    { n:"공수마을 포구", sub:"기장군 기장읍 · 포구", lat:35.18363, lon:129.211782, cd:"00-800-0036", cnt:1, s:"기장군_공수마을" },
    { n:"동암마을 포구", sub:"기장군 기장읍 · 포구", lat:35.196177, lon:129.224699, cd:"00-800-0038", cnt:1, s:"기장군_동암마을" },
    { n:"두호마을 포구", sub:"기장군 기장읍 · 포구", lat:35.242008, lon:129.24676, cd:"00-800-0039", cnt:1, s:"기장군_두호마을" },
    { n:"공수 해안 (바다애펜션 옆, 2면)", sub:"기장군 기장읍 · 해안", lat:35.185738, lon:129.213223, cd:"00-800-0040,00-800-0041", cnt:2, s:"기장군_바다애펜션_옆_고1,기장군_바다애펜션_옆_고2" },
    { n:"서암 방파제", sub:"기장군 기장읍 · 방파제", lat:35.214704, lon:129.224797, cd:"00-800-0042", cnt:1, s:"기장군_서암방파제" },
    { n:"온정 방파제", sub:"기장군 일광읍 · 방파제", lat:35.282443, lon:129.258618, cd:"00-800-0043", cnt:1, s:"기장군_온정방파제" },
    { n:"이동 어촌계 포구", sub:"기장군 일광읍 · 어촌계 포구", lat:35.272584, lon:129.247161, cd:"00-800-0047", cnt:1, s:"기장군_이동어촌계" },
    { n:"임랑 방파제", sub:"기장군 장안읍 · 방파제", lat:35.320553, lon:129.266504, cd:"00-800-0049", cnt:1, s:"기장군_임랑방파제" },
    { n:"임랑 해수욕장", sub:"기장군 장안읍 · 해수욕장", lat:35.316002, lon:129.262067, cd:"00-800-0050", cnt:1, s:"기장군_임랑해수욕장1" },
    { n:"죽성 방파제", sub:"기장군 기장읍 · 방파제", lat:35.239711, lon:129.247837, cd:"00-800-0052", cnt:1, s:"기장군_죽성방파제" },
    { n:"칠암마을 포구", sub:"기장군 일광읍 · 포구", lat:35.297426, lon:129.259338, cd:"00-800-0054", cnt:1, s:"기장군_칠암마을" },
    { n:"학리 방파제 (회전형)", sub:"기장군 일광읍 · 방파제", lat:35.260641, lon:129.24738, cd:"00-800-0237", cnt:1, s:"기장군_학리방파제1(회전형)" },
    { n:"오륙도 선착장 공영주차장", sub:"남구 용호동 · 선착장", lat:35.099878, lon:129.122949, cd:"00-800-0066", cnt:1, s:"남구_오륙도선착장_공영주차장" },
    { n:"용호만 매립부두", sub:"남구 용호동 · 부두", lat:35.134875, lon:129.112779, cd:"00-800-0068", cnt:1, s:"남구_용호만매립부두" },
    { n:"용호 어촌계 포구", sub:"남구 용호동 · 어촌계 포구", lat:35.132063, lon:129.119999, cd:"00-800-0069", cnt:1, s:"남구_용호어촌계" },
    { n:"유라리광장 (남항)", sub:"중구 남포동 · 남항", lat:35.09665, lon:129.035127, cd:"00-800-0161", cnt:1, s:"중구_유라리광장_화장실_앞" },
    { n:"감천항 방파제", sub:"사하구 구평동 · 방파제", lat:35.04852, lon:129.0027, cd:"00-800-0106", cnt:1, s:"사하구_감천항방파제" },
    { n:"낫개 방파제", sub:"사하구 다대동 · 방파제", lat:35.05742, lon:128.978774, cd:"00-800-0115", cnt:1, s:"사하구_낫개방파제" },
    { n:"다대포 해수욕장 해안 (2면)", sub:"사하구 다대동 · 해수욕장", lat:35.04373, lon:128.9682, cd:"00-800-0117,00-800-0118", cnt:2, s:"사하구_다대포해수욕장(해안)_고1,사하구_다대포해수욕장(해안)_고2" },
    { n:"다대포 해수욕장 앞 (임해봉사)", sub:"사하구 다대동 · 해수욕장", lat:35.046138, lon:128.968182, cd:"00-800-0119", cnt:1, s:"사하구_다대포해수욕장_임해봉사" },
    { n:"다대항", sub:"사하구 다대동 · 항구", lat:35.057191, lon:128.973924, cd:"00-800-0120", cnt:1, s:"사하구_다대항" },
    { n:"두송 방파제 테트라포트", sub:"사하구 다대동 · 방파제", lat:35.058123, lon:128.987356, cd:"00-800-0234", cnt:1, s:"두송방파제_테트라포트_인근(2)_고2" },
    { n:"남항대교 아래 해안", sub:"서구 등대로 · 해안", lat:35.078623, lon:129.024968, cd:"00-800-0137", cnt:1, s:"서구_남항대교_아래" },
    { n:"송도 해변 (백년송도골목 앞)", sub:"서구 송도 · 해변", lat:35.077676, lon:129.021019, cd:"00-800-0140", cnt:1, s:"서구_백년송도골목_앞" },
    { n:"남항 항만관리사업소", sub:"서구 등대로 · 남항", lat:35.085707, lon:129.02635, cd:"00-800-0142", cnt:1, s:"서구_항만관리사업소" },
    { n:"광안대교 아래 해안 (2면)", sub:"수영구 남천동 · 해안", lat:35.136408, lon:129.113423, cd:"00-800-0143,00-800-0144", cnt:2, s:"수영구_광안대교_아래_고1,수영구_광안대교_아래_고2" },
    { n:"광안리 해수욕장", sub:"수영구 남천동 · 해수욕장", lat:35.14674, lon:129.11386, cd:"00-800-0145", cnt:1, s:"수영구_광안리해수욕장" },
    { n:"감지 해변", sub:"영도구 동삼동 · 해변", lat:35.060307, lon:129.077826, cd:"00-800-0149", cnt:1, s:"영도구_감지해변" },
    { n:"부산항대교 아래 (2면)", sub:"영도구 청학동 · 해안·항구", lat:35.101334, lon:129.060419, cd:"00-800-0150,00-800-0151", cnt:2, s:"영도구_부산항대교_아래_고1,영도구_부산항대교_아래_고2" },
    { n:"조도 방파제", sub:"영도구 동삼동 · 방파제", lat:35.079633, lon:129.095836, cd:"00-800-0155", cnt:1, s:"영도구_조도방파제" },
    { n:"중리 방파제", sub:"영도구 동삼동 · 방파제", lat:35.06831, lon:129.065467, cd:"00-800-0156", cnt:1, s:"영도구_중리방파제" },
    { n:"송정 방파제", sub:"해운대구 송정동 · 방파제", lat:35.179833, lon:129.206608, cd:"00-800-0168", cnt:1, s:"해운대구_송정방파제" },
    { n:"해운대 해수욕장", sub:"해운대구 우동 · 해수욕장", lat:35.159133, lon:129.160309, cd:"00-800-0177", cnt:1, s:"(재난)해운대해수욕장" },
    { n:"미포 방파제", sub:"해운대구 중동 · 방파제", lat:35.157897, lon:129.172177, cd:"00-800-0178", cnt:1, s:"(재난)미포방파제_고" },
    { n:"청사포 (회전형)", sub:"해운대구 중동 · 포구", lat:35.159717, lon:129.190121, cd:"00-800-0179", cnt:1, s:"해운대구_청사포4(회전형)" },
    { n:"청사포 테트라포트", sub:"해운대구 중동 · 해안", lat:35.160412, lon:129.192639, cd:"00-800-0180", cnt:1, s:"(재난)테트라포드_청사포1_회전" },
    { n:"구덕포 방파제", sub:"해운대구 송정동 · 방파제", lat:35.169243, lon:129.19731, cd:"00-800-0181", cnt:1, s:"(재난)구덕포방파제_고2" },
    { n:"영도 해양파출소 옥상 (2면)", sub:"영도구 동삼동 · 해안", lat:35.069954, lon:129.0817, cd:"00-800-0153,00-800-0175", cnt:2, s:"영도구_영도해양파출소_옥상_고1,영도구_영도해양파출소_옥상" },
    { n:"현대까멜리아 앞 (우동)", sub:"해운대구 우동 · 해안", lat:35.15719, lon:129.150487, cd:"00-800-0176", cnt:1, s:"(재난)현대까멜리아_앞(우동1445)_고" },
    { n:"동선 방조제 (상)", sub:"강서구 동선동 · 방조제", lat:35.06219, lon:128.847965, cd:"00-800-0011", cnt:1, s:"강서구_동선방조제_상" },
    { n:"동선 방조제 (하)", sub:"강서구 동선동 · 방조제", lat:35.054701, lon:128.847521, cd:"00-800-0012", cnt:1, s:"강서구_동선방조제_하" },
    { n:"암남공원", sub:"서구 암남동 · 해안공원", lat:35.063056, lon:129.020265, cd:"00-800-0141", cnt:1, s:"서구_암남공원" },
    { n:"노을정 휴게소 옆", sub:"사하구 다대동 · 해안", lat:35.049749, lon:128.96028, cd:"00-800-0116", cnt:1, s:"사하구_노을정_휴게소_옆" }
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
    { n:"울릉 저동항", lat:37.49132, lon:130.91219, id:"9987" }
  ];

  /* 국립해양조사원 해무종합정보 CCTV — 항만코드 + 바다누리 내부 관측소 코드(sf)
     sf = seafog.js 가 cctv-streaming.do?station=... 에 넘기는 코드 (2026-12-18 확인)
     noVideo = 해양조사원이 영상 URL을 주지 않는 항만 (현재 확인 기준, 눌러도 안내를 보여 줌) */
  var KHOA = [
    { n: "군산항", code: "gunsan", sf: "SF_0005", noVideo: true, lat: 35.978, lon: 126.560 },
    { n: "대산항", code: "daesan", sf: "SF_0006", lat: 37.017, lon: 126.377 },
    { n: "목포항", code: "mokpo", sf: "SF_0007", lat: 34.795, lon: 126.395 },
    { n: "부산항(북항)", code: "busan", sf: "SF_0001", lat: 35.115, lon: 129.052 },
    { n: "부산항(신항 동측)", code: "nbusan", sf: "SF_0002", noVideo: true, lat: 35.075, lon: 128.825 },
    { n: "부산항(신항 서측)", code: "nbusanw", sf: "SF_0012", lat: 35.075, lon: 128.800 },
    { n: "여수항", code: "yeosu", sf: "SF_0008", lat: 34.752, lon: 127.752 },
    { n: "울산항", code: "ulsan", sf: "SF_0010", lat: 35.515, lon: 129.394 },
    { n: "인천항", code: "incheon", sf: "SF_0003", lat: 37.464, lon: 126.615 },
    { n: "평택당진항", code: "ptdj", sf: "SF_0004", lat: 36.979, lon: 126.845 },
    { n: "포항항", code: "pohang", sf: "SF_0011", lat: 36.042, lon: 129.397 }
  ];

  /* 국립공원공단 실시간 영상 — 해안 3곳 (id = cctv<id>.do) */
  var KNPS = [
    { n: "태안해안(학암포)", id: "22", lat: 36.8972, lon: 126.2027, acc: 1 },
    { n: "다도해해상(조도·지리청송해변)", id: "12", lat: 34.5450, lon: 126.2800, acc: 1 },
    { n: "변산반도(죽막탐방로)", id: "21", lat: 35.6480, lon: 126.5100, acc: 1 }
  ];

  /* 제주시 재난안전대책본부 「월파감시」 — 공식 페이지(2026-12-31 확인) 19곳.
     좌표는 공식 페이지 지도 마커(addMarker) 값 그대로이고, id = 공식 페이지의 point_id.
     누르면 공식 페이지가 새 탭으로 열리고 목록에서 같은 이름을 한 번 더 고릅니다(외부 링크형). */
  var JEJU = [
    { n: "탑동서부두", id: "10001", lat: 33.517967, lon: 126.528205 },
    { n: "동한두기", id: "10002", lat: 33.517104, lon: 126.515778 },
    { n: "도두봉 북측 해안변", id: "10003", lat: 33.509412, lon: 126.468104 },
    { n: "하귀가문동 포구 입구", id: "10004", lat: 33.486454, lon: 126.392970 },
    { n: "곽지해수욕장 상황실", id: "10005", lat: 33.449911, lon: 126.305269 },
    { n: "협재해수욕장", id: "10006", lat: 33.393529, lon: 126.238468 },
    { n: "판포리 포구", id: "10007", lat: 33.365598, lon: 126.196882 },
    { n: "삼양검은모래해변 동측", id: "10008", lat: 33.530189, lon: 126.589089 },
    { n: "함덕해수욕장", id: "10009", lat: 33.544204, lon: 126.672936 },
    { n: "김녕리 포구 해안도로", id: "10010", lat: 33.557709, lon: 126.755570 },
    { n: "월정리 포구 해안도로", id: "10011", lat: 33.556437, lon: 126.795174 },
    { n: "평대공동작업장 옆", id: "10012", lat: 33.536260, lon: 126.840757 },
    { n: "추자면사무소 옥상", id: "10013", lat: 33.963593, lon: 126.296112 },
    { n: "추자면 묵리항", id: "10014", lat: 33.945045, lon: 126.312640 },
    { n: "추자면 신양항", id: "10015", lat: 33.944135, lon: 126.326629 },
    { n: "추자면 예초항", id: "10016", lat: 33.955503, lon: 126.332661 },
    { n: "우도면 하우목동항", id: "10017", lat: 33.509676, lon: 126.943093 },
    { n: "우도면 천진항", id: "10018", lat: 33.492780, lon: 126.951628 },
    { n: "이호해수욕장", id: "10019", lat: 33.497809, lon: 126.453471 }
  ];

  /* 서귀포시 재난안전 CCTV — 해변·포구 27곳 (공식 페이지 2026-12-31 확인, 82곳 중 바다 관련 해변·포구만).
     좌표는 서귀포시 공식 페이지에 적힌 지번·도로명 주소를 카카오 로컬 API로 변환한 주소 기준 좌표입니다.
     id = 공식 페이지 카드의 data-device-id — 누르면 공식 페이지가 새 탭으로 열리고 카드에서 같은 이름을 고릅니다. */
  var SEOGWIPO = [
    { n: "대포동 (대포포구)", id: "10001", lat: 33.238943, lon: 126.437884 },
    { n: "성산읍 신양리 (섭지코지)", id: "10002", lat: 33.433179, lon: 126.926965 },
    { n: "성산읍 성산리 (성산항)", id: "10003", lat: 33.472486, lon: 126.932307 },
    { n: "성산읍 신산리 (신산포구)", id: "10004", lat: 33.383217, lon: 126.881461 },
    { n: "남원읍 위미1리 (위미항)", id: "10006", lat: 33.268626, lon: 126.674179 },
    { n: "송산동 (보목포구)", id: "10007", lat: 33.239647, lon: 126.607924 },
    { n: "대정읍 하모1리 (모슬포항)", id: "10008", lat: 33.217520, lon: 126.249822 },
    { n: "안덕면 대평포구", id: "10014", lat: 33.237110, lon: 126.361408 },
    { n: "효돈동 쇠소깍", id: "10015", lat: 33.254202, lon: 126.615816 },
    { n: "성산읍 온평포구", id: "10016", lat: 33.403276, lon: 126.902835 },
    { n: "대륜동 법환포구", id: "10017", lat: 33.244587, lon: 126.501982 },
    { n: "안덕면 사계해안", id: "10018", lat: 33.224829, lon: 126.297641 },
    { n: "서귀동 (서귀포항)", id: "10021", lat: 33.241577, lon: 126.558379 },
    { n: "대정읍 신도2리 (신도포구)", id: "10024", lat: 33.276413, lon: 126.171261 },
    { n: "성산읍 성산리 (수마포구)", id: "10026", lat: 33.460865, lon: 126.933981 },
    { n: "표선면 표선리 (당케포구/어촌계)", id: "10027", lat: 33.325301, lon: 126.845958 },
    { n: "대정읍 마라리 (마라도/살레덕선착장)", id: "10028", lat: 33.122375, lon: 126.268909 },
    { n: "대정읍 마라리 (마라도/도항선선착장)", id: "10029", lat: 33.116623, lon: 126.265557 },
    { n: "대정읍 하모해수욕장", id: "10030", lat: 33.211333, lon: 126.261012 },
    { n: "안덕면 화순금모래해변", id: "10031", lat: 33.240857, lon: 126.333946 },
    { n: "대정읍 상모리 (송악산 선착장)", id: "10032", lat: 33.207064, lon: 126.290800 },
    { n: "대정읍 영락리 (영락해녀탈의장)", id: "10033", lat: 33.245861, lon: 126.204348 },
    { n: "대정읍 무릉리 (무릉해녀탈의장)", id: "10034", lat: 33.270971, lon: 126.223669 },
    { n: "대정읍 무릉리 (무릉선착장)", id: "10035", lat: 33.253682, lon: 126.194056 },
    { n: "성산읍 신산리 (신산 선착장)", id: "10036", lat: 33.383217, lon: 126.881461 },
    { n: "남원읍 태흥리 (태흥포구 동편)", id: "10037", lat: 33.288079, lon: 126.750888 },
    { n: "남원읍 태흥1리 (태흥1리어촌계옆)", id: "10038", lat: 33.282097, lon: 126.733420 }
  ];

  /* 포항시 「안전CCTV」 해변·항구 6곳 (2026-12-31 확인).
     스트림은 HTTPS HLS(200, Access-Control-Allow-Origin: *)라 앱 안 뷰어에서 Hls.js로 바로 재생하고,
     포털은 https://safecctv.pohang.go.kr/{id} 입니다. */
  var POHANG = [
    { n: "용한리해수욕장", id: "100123", lat: 36.1203, lon: 129.4069 },
    { n: "호미곶 해맞이광장", id: "100096", lat: 36.0766, lon: 129.5697 },
    { n: "영일대해수욕장", id: "100038", lat: 36.0565, lon: 129.3785 },
    { n: "구룡포해수욕장", id: "100036", lat: 35.9878, lon: 129.5552 },
    { n: "송도 형산강하구", id: "100037", lat: 36.0279, lon: 129.3775 },
    { n: "청림동 항만교", id: "100088", lat: 36.0007, lon: 129.4245 }
  ];

  /* 공식 유튜브 라이브 (채널 /live 주소) */
  var YT_LIVE = [
    { n: "고성 해변 라이브 (강원 고성군)", d: "강원 고성", lat: 38.4300, lon: 128.4700, url: "https://www.youtube.com/@%EA%B0%95%EC%9B%90%EA%B3%A0%EC%84%B1%EA%B5%B0/live" },
    { n: "울릉도 해중전망대 수중 라이브", d: "경북 울릉 · KIOST", lat: 37.5500, lon: 130.9150, url: "https://www.youtube.com/@kiost_ud_oceanresearchstation/live" },
    { n: "울산 간절곶 등대 24시", d: "울산 · 울산지방해양수산청", lat: 35.3596, lon: 129.3605, url: "https://www.youtube.com/watch?v=HX8EacYLYCg" },
    { n: "강릉 강문해변 라이브", d: "강원 강릉 · GiGAeyes", lat: 37.7946, lon: 128.9173, url: "https://www.youtube.com/watch?v=YdIEGiAV9hU" },
    { n: "포항 호미곶 광장 라이브", d: "경북 포항 · GiGAeyes", lat: 36.0765, lon: 129.5645, url: "https://www.youtube.com/watch?v=r06QHbh05qM" },
    { n: "부산 광안대교 라이브 (GiGAeyes)", d: "부산 · GiGAeyes", lat: 35.1440, lon: 129.1270, url: "https://www.youtube.com/watch?v=UYUDqPD8uCM" },
    { n: "부산 광안대교 라이브", d: "부산 · 광안대교 채널", lat: 35.1440, lon: 129.1270, url: "https://www.youtube.com/watch?v=m_EmGDe_P84" },
    { n: "부산 해운대해수욕장 라이브", d: "부산 · Busan Haeundae Live", lat: 35.1587, lon: 129.1599, url: "https://www.youtube.com/watch?v=veNquzwc_TY" },
    { n: "부산 송정해수욕장 라이브", d: "부산 · 올라호텔", lat: 35.1788, lon: 129.2006, url: "https://www.youtube.com/watch?v=NBZdNZYF1gI" },
    { n: "속초 바다 라이브", d: "강원 속초 · 속초바다", lat: 38.2090, lon: 128.5960, url: "https://www.youtube.com/watch?v=fehpiqUmdl0" },
    { n: "부산 광안리 라이브캠 4K", d: "부산 · Busan Live Cam", lat: 35.1537, lon: 129.1189, url: "https://www.youtube.com/watch?v=UmHlvx7Tspc" },
    { n: "여수항 라이브캠", d: "전남 여수 · JAYRYU", lat: 34.7400, lon: 127.7450, url: "https://www.youtube.com/watch?v=rdTs1yQbVoc" }
  ];


  /* 지자체 교통정보센터가 공개한 해안 도로·교량·항만 입구 실시간 HLS CCTV (2026-12-30 확인)
     부산 ITS(its.busan.go.kr) · 거제 ITS(its.geoje.go.kr) · 여수 ITS(its.yeosu.go.kr) · 경주 ITS(its.gyeongju.go.kr) ·
     울산 ITS(its.ulsan.kr) · 창원 ITS(utis.changwon.go.kr) · 안산 ITS(its.ansan.go.kr) — 각 시 홈페이지가 공개하는 목록을 그대로 읽어
     OSM 해안선 300m 이내이면서 해수욕장·항구·방파제·해안 대교·해안 도로 이름이 확인되는 카메라만 남겼고,
     브라우저(한국)에서 HLS(.m3u8) 200 응답 + CORS 허용을 모두 확인한 것만 넣었습니다. */
  var ROAD = [
    { n:"다대포해수욕장입구", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.04753, lon:128.96769, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_105.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안리해변", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.15425, lon:129.11935, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_119.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"우동항 삼거리", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.16269, lon:129.1342, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_309.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"달맞이 어울마당", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.16024, lon:129.18393, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_401.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"미포교차로", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.16103, lon:129.17206, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_402.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"남항_(1터널시작)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.09808, lon:129.056, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_519.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"남항_(3터널끝)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.09349, lon:129.0458, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_521.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"남항_2383m", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.08194, lon:129.03853, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_525.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"다대포강변로", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.06728, lon:128.95439, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_135.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"5부두", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.12686, lon:129.05489, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_138.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 주탑2)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.14479, lon:129.1276, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_169.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 앵커리지2)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.14624, lon:129.12913, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_170.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 롯데아파트)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.1593, lon:129.1355, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_171.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 벡스코합류)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.16152, lon:129.13406, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_176.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 MP23)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.14188, lon:129.12467, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_181.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 이기대분기)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.13607, lon:129.11343, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_182.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(상부 49호 진출)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.13653, lon:129.11498, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_183.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(하부 49호 진입)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.13547, lon:129.11219, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_187.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"송정해수욕장입구", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.18138, lon:129.20603, url:"https://its-stream2.busan.go.kr:8443/rtplive/2026-EC-03-014.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산진역 철도 CY(4부두)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.12477, lon:129.04914, url:"https://its-stream3.busan.go.kr:8443/rtplive/cctv_52.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광어골", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.18048, lon:129.19864, url:"https://its-stream3.busan.go.kr:8443/rtplive/cctv_68.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"해운대바다", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.15962, lon:129.16179, url:"https://its-stream3.busan.go.kr:8443/rtplive/cctv_86.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산항(사장교 중앙)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.10601, lon:129.06492, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_701.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산항(사장교 종점)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.10923, lon:129.06874, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_702.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산항(감만동 굴곡)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.11009, lon:129.07276, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_703.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산항(영도 접속교 시점)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.10059, lon:129.05894, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_704.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산항(영도 진입램프)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.10227, lon:129.0608, url:"https://its-stream5.busan.go.kr:8443/rtplive/cctv_705.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"북항", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.11073, lon:129.04332, url:"https://its-stream2.busan.go.kr:8443/rtplive/2026-EC-04-1300.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안대교(하부 광안리합류)", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.13628, lon:129.11592, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_190.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"동명부두입구", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.11054, lon:129.09282, url:"https://its-stream4.busan.go.kr:8443/rtplive/cctv_200.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"부산신항", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.08318, lon:128.83478, url:"https://its-stream2.busan.go.kr:8443/rtplive/2026-EC-04-151.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"광안리해수욕장교차로", sub:"부산 · 해안 도로·교량", city:"부산", lat:35.1551, lon:129.11804, url:"https://its-stream6.busan.go.kr:8443/rtplive/cctv_2022228.stream/playlist.m3u8", src:"busanits", region:"남해" },
    { n:"신오1교-유로방면", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.89711, lon:128.62577, url:"https://637bef0325205.streamlock.net/live/webcam02.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"신오1교-한내방면", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.89693, lon:128.62565, url:"https://637bef0325205.streamlock.net/live/webcam03.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"신오1교-버스터미널방면", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.89725, lon:128.62568, url:"https://637bef0325205.streamlock.net/live/webcam01.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"남부면 도장포마을교차로", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.74025, lon:128.66076, url:"https://637bef0325205.streamlock.net/live/cctv29.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"남부면 함목삼거리", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.74165, lon:128.65072, url:"https://637bef0325205.streamlock.net/live/cctv42.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"동부면 학동삼거리", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.77465, lon:128.64095, url:"https://637bef0325205.streamlock.net/live/cctv48.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"동부면 학동삼거리1", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.77489, lon:128.64099, url:"https://637bef0325205.streamlock.net/live/cctv22.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"동부면 학동삼거리2", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.77509, lon:128.64121, url:"https://637bef0325205.streamlock.net/live/cctv23.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"사등면 구거제대교", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.8834, lon:128.47688, url:"https://637bef0325205.streamlock.net/live/cctv31.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"사등면 사곡램프", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.89797, lon:128.57049, url:"https://637bef0325205.streamlock.net/live/cctv34.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"사등면 신거제대교입구", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.88688, lon:128.48441, url:"https://637bef0325205.streamlock.net/live/cctv35.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"일운면 구조라해수욕장", sub:"경남 거제 · 해안 도로·교량", city:"경남 거제", lat:34.80931, lon:128.69105, url:"https://637bef0325205.streamlock.net/live/cctv26.stream/playlist.m3u8", src:"geoje", region:"남해" },
    { n:"거북선대교", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.73094, lon:127.74739, url:"https://itsstream.yeosu.go.kr:443/live/camera46.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"낭만포차 입구", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.73676, lon:127.7492, url:"https://itsstream.yeosu.go.kr:443/live/camera60.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"돌산대교입구", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.73088, lon:127.73188, url:"https://itsstream.yeosu.go.kr:443/live/camera23.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"만성리 해수욕장", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.77459, lon:127.74511, url:"https://itsstream.yeosu.go.kr:443/live/camera32.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"선소대교입구", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.7488, lon:127.6574, url:"https://itsstream.yeosu.go.kr:443/live/camera76.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"소호소제마을 삼거리", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.7367, lon:127.64852, url:"https://itsstream.yeosu.go.kr:443/live/camera36.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"오동도입구", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.7413, lon:127.75337, url:"https://itsstream.yeosu.go.kr:443/live/camera31.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"장성 삼거리", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.7555, lon:127.65714, url:"https://itsstream.yeosu.go.kr:443/live/camera45.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"진모교차로-돌산(남)", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.70543, lon:127.7591, url:"https://its.yeosu.go.kr/stream/304.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"진모교차로-돌산대교(북)", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.70707, lon:127.75955, url:"https://its.yeosu.go.kr/stream/303.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"향일암주차장", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.59446, lon:127.80434, url:"https://itsstream.yeosu.go.kr:443/live/camera51.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"화양대교앞", sub:"전남 여수 · 해안 도로·교량", city:"전남 여수", lat:34.63674, lon:127.57531, url:"https://itsstream.yeosu.go.kr:443/live/camera56.stream/playlist.m3u8", src:"yeosu", region:"남해" },
    { n:"나산초등삼거리신호대", sub:"경북 경주 · 해안 도로·교량", city:"경북 경주", lat:35.69866, lon:129.47124, url:"https://streamits.gyeongju.go.kr:1935/live/live52.stream/playlist.m3u8", src:"gyeongju", region:"남해" },
    { n:"양남하서네거리", sub:"경북 경주 · 해안 도로·교량", city:"경북 경주", lat:35.67765, lon:129.46152, url:"https://streamits.gyeongju.go.kr:1935/live/live50.stream/playlist.m3u8", src:"gyeongju", region:"남해" },
    { n:"읍천항 입구 삼거리", sub:"경북 경주 · 해안 도로·교량", city:"경북 경주", lat:35.68956, lon:129.47394, url:"https://streamits.gyeongju.go.kr:1935/live/live51.stream/playlist.m3u8", src:"gyeongju", region:"남해" },
    { n:"진리마을삼거리", sub:"경북 경주 · 해안 도로·교량", city:"경북 경주", lat:35.68117, lon:129.46633, url:"https://streamits.gyeongju.go.kr:1935/live/live71.stream/playlist.m3u8", src:"gyeongju", region:"남해" },
    { n:"일산해수욕장", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.49699, lon:129.42784, url:"https://webcctv.its.ulsan.kr:7083/server1/live/A0007_01/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"정자회전교차로", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.61504, lon:129.4478, url:"https://webcctv.its.ulsan.kr:7083/server2/live/T2253-02/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"처용암삼거리", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.46841, lon:129.35131, url:"https://webcctv.its.ulsan.kr:7083/server2/live/T2163_02/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"해안문", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.52375, lon:129.39137, url:"https://webcctv.its.ulsan.kr:7083/server1/live/A0008_01/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"해양개발(문현3)", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.49675, lon:129.40732, url:"https://webcctv.its.ulsan.kr:7083/server2/live/T2187_02/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"해양개발(성내3)", sub:"울산 · 해안 도로·교량", city:"울산", lat:35.49659, lon:129.40738, url:"https://webcctv.its.ulsan.kr:7083/server2/live/B0013_02/visumy.m3u8", src:"ulsan", region:"남해" },
    { n:"마산세관삼거리", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.1878, lon:128.564, url:"https://utis.changwon.go.kr/live/video74.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"마창대교마산측", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.15991, lon:128.58593, url:"https://utis.changwon.go.kr/live2/video101.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"마창대교창원측", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.16582, lon:128.59907, url:"https://utis.changwon.go.kr/live2/video100.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"반월사거리", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.1881, lon:128.56249, url:"https://utis.changwon.go.kr/live2/video147-hls.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"수출정문사거리", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.2108, lon:128.586, url:"https://utis.changwon.go.kr/live/video78.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"해안로동남주유소", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.2111, lon:128.6, url:"https://utis.changwon.go.kr/live/video82.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"해운동삼거리", sub:"경남 창원 · 해안 도로·교량", city:"경남 창원", lat:35.18171, lon:128.56515, url:"https://utis.changwon.go.kr/live/video129.stream/playlist.m3u8", src:"changwon", region:"남해" },
    { n:"시화방조제", sub:"경기 안산 · 해안 도로·교량", city:"경기 안산", lat:37.3101, lon:126.60715, url:"https://its.ansan.go.kr:50004/live/1240_FHD.stream/playlist.m3u8", src:"ansan", region:"서해" },
    { n:"방아머리", sub:"경기 안산 · 해안 도로·교량", city:"경기 안산", lat:37.29118, lon:126.57854, url:"https://its.ansan.go.kr:50004/live/1250_FHD.stream/playlist.m3u8", src:"ansan", region:"서해" },
    { n:"탄도항", sub:"경기 안산 · 해안 도로·교량", city:"경기 안산", lat:37.1929, lon:126.64694, url:"https://its.ansan.go.kr:50004/live/1280_FHD.stream/playlist.m3u8", src:"ansan", region:"서해" },
    { n:"구룡포수협교차로", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:35.9899, lon:129.5552, url:"https://wowza.pohang.go.kr/live/109.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"송도해변삼거리2", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.04037, lon:129.37763, url:"https://wowza.pohang.go.kr/live/143.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"송도해변삼거리1", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.04007, lon:129.37773, url:"https://wowza.pohang.go.kr/live/44.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"송도해수욕장", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.03184, lon:129.38262, url:"https://wowza.pohang.go.kr/live/45.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"구룡포일본인가옥거리", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:35.9905, lon:129.5604, url:"https://wowza.pohang.go.kr/live/110.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"영일전망대삼거리1", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.063, lon:129.38172, url:"https://wowza.pohang.go.kr/live/67.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"포항여객선터미널1", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.0524, lon:129.37743, url:"https://wowza.pohang.go.kr/live/23.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"포항여객선터미널2", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.0527, lon:129.3775, url:"https://wowza.pohang.go.kr/live/144.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"구룡포해수욕장", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:35.99757, lon:129.56523, url:"https://wowza.pohang.go.kr/live/83.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"송도수협사거리", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.04585, lon:129.37596, url:"https://wowza.pohang.go.kr/live/505.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"영일전망대삼거리2", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.06304, lon:129.38122, url:"https://wowza.pohang.go.kr/live/8.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"두호동롯데아파트", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.05811, lon:129.37758, url:"https://wowza.pohang.go.kr/live/61.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"대보1교차로", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.06494, lon:129.57008, url:"https://wowza.pohang.go.kr/live/50.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"영일대교차로2", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.05348, lon:129.37592, url:"https://wowza.pohang.go.kr/live/150.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"영일대교차로1", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:36.05353, lon:129.37565, url:"https://wowza.pohang.go.kr/live/149.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"약전교차로", sub:"경북 포항 · 해안 도로·교량", city:"경북 포항", lat:35.9901, lon:129.45348, url:"https://wowza.pohang.go.kr/live/116.stream/playlist.m3u8", src:"pohangits", region:"동해" },
    { n:"광영동 부영1차 앞 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.96203, lon:127.72898, url:"https://its.gwangyang.go.kr/gy_wowza/site035.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"광영동 부영2차 앞 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.95976, lon:127.72963, url:"https://its.gwangyang.go.kr/gy_wowza/site034.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"시추대 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.93172, lon:127.73806, url:"https://its.gwangyang.go.kr/gy_wowza/site033.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"중마교 앞 사거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.92401, lon:127.68935, url:"https://its.gwangyang.go.kr/gy_wowza/site015.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"중마교 앞 사거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.9241, lon:127.68944, url:"https://its.gwangyang.go.kr/gy_wowza/site031.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"제철 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.93147, lon:127.73746, url:"https://its.gwangyang.go.kr/gy_wowza/site059.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"금호교차로", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.94875, lon:127.72235, url:"https://its.gwangyang.go.kr/gy_wowza/site021.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"길호 먹거리 타운 앞 사거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.9286, lon:127.69845, url:"https://its.gwangyang.go.kr/gy_wowza/site063.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"태인동 1664-1번지 앞 사거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.9348, lon:127.74705, url:"https://its.gwangyang.go.kr/gy_wowza/site060.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"도이마을 앞 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.93274, lon:127.67179, url:"https://its.gwangyang.go.kr/gy_wowza/site018.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"도이마을 앞 삼거리", sub:"전남 광양 · 해안 도로·교량", city:"전남 광양", lat:34.93276, lon:127.67184, url:"https://its.gwangyang.go.kr/gy_wowza/site041.stream/playlist.m3u8", src:"gwangyang", region:"남해" },
    { n:"무녀1교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.80718, lon:126.43812, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0411무녀1교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"월명터널입구", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.98816, lon:126.69675, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0031월명터널삼거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"신시3교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.81765, lon:126.45369, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0421신시3교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"신역사진입로삼거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.99784, lon:126.75206, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0501신역사진입로삼거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"장자회전교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.81115, lon:126.3974, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0371장자회전교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"신시2교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.82343, lon:126.46136, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0431신시2교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"외고삼거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.98254, lon:126.68315, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0351외고삼거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"선유1교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.80909, lon:126.41406, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0391선유1교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"선유2교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.81041, lon:126.40784, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0381선유2교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"내항사거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.98951, lon:126.71339, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0041내항사거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"무녀2교차로", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.803, lon:126.42563, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0401무녀2교차로.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"하구둑사거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:36.00974, lon:126.7591, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0511하구둑사거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"경암사거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.98155, lon:126.72397, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0061경암사거리.stream/playlist.m3u8", src:"gunsan", region:"서해" },
    { n:"자유무역삼거리", sub:"전북 군산 · 해안 도로·교량", city:"전북 군산", lat:35.97213, lon:126.56679, url:"https://smartmv.gunsan.go.kr/live/_definst_/A0641자유무역삼거리.stream/playlist.m3u8", src:"gunsan", region:"서해" }
  ];
  var ROAD_PORTAL = { busanits:"https://its.busan.go.kr/", geoje:"https://its.geoje.go.kr/", yeosu:"https://its.yeosu.go.kr/", gyeongju:"https://its.gyeongju.go.kr/", ulsan:"https://its.ulsan.kr/", changwon:"https://utis.changwon.go.kr/", ansan:"https://its.ansan.go.kr/", pohangits:"https://its.pohang.go.kr/trafficMap/cctvMap", gwangyang:"https://its.gwangyang.go.kr/cctv-info", gunsan:"https://its.gunsan.go.kr/" };
  /* v2.1.0 — 새로 붙인 3개 제공처 표시명(목록 행·뷰어 부제·포털 버튼에 사용).
     포항 ITS는 포항시 「안전CCTV」(해변·항구 6곳)와 다른 시스템이라 ‘포항 ITS’로 구분해 보여 줍니다. */
  var ROAD_LABEL = { pohangits:"포항 ITS", gwangyang:"광양 ITS", gunsan:"군산 도시통합센터" };
  /* 군산 도시통합센터는 스트림 파일명에 한글(예: A0411무녀1교차로.stream)이 있어
     HLS 요청·링크 href에 넣기 전에 encodeURI로 퍼센트 인코딩합니다. 이미 ASCII인 주소는 그대로 둡니다. */
  function roadUrl(u) {
    u = String(u == null ? "" : u);
    if (!/[^\x00-\x7F]/.test(u)) return u;
    try { return encodeURI(u); } catch (e) { return u; }
  }
  function roadLabelOf(rd) { return rd && ROAD_LABEL[rd.src] ? ROAD_LABEL[rd.src] : ""; }
  var REGIONS = ["전체", "동해", "남해", "서해", "제주"];
  /* 해변목록을 지역 순서대로 묶어 보여 줄 때 쓰는 시·군 순서 (북 → 남) */
  var CITY_ORDER = [
    "강원 고성", "강원 속초", "강원 강릉", "강원 동해", "강원 삼척", "경북 울진", "경북 영덕", "경북 경주", "울산",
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
    jeju: "https://www.jejusi.go.kr/bangjae/realcctvHls/waveHlsCctv.do",
    seogwipo: "https://www.seogwipo.go.kr/field/safety/live/hls.htm",
    pohang: "https://safecctv.pohang.go.kr/"
  };
  /* YouTube '라이브' 필터 (검색 필터 코드) */
  var YT_LIVE_FILTER = "&sp=EgJAAQ%3D%3D";

  /* 제공처 메타 */
  var SRC = {
    coast: { label: "연안포털", icon: "🏖", mode: "실시간 사진(4초)" },
    busan: { label: "부산 안전ON", icon: "🌊", mode: "실시간 영상" },
    kma: { label: "기상청", icon: "📷", mode: "최근 사진(10분)" },
    khoa: { label: "해양조사원", icon: "🌫", mode: "실시간 영상" },
    kbs: { label: "KBS 재난포털", icon: "📺", mode: "실시간 영상" },
    knps: { label: "국립공원", icon: "🌲", mode: "실시간 영상" },
    jeju: { label: "제주시 월파감시", icon: "🏝", mode: "공식 페이지에서 선택" },
    seogwipo: { label: "서귀포시 재난안전", icon: "🏝", mode: "공식 페이지에서 선택" },
    pohang: { label: "포항시 안전CCTV", icon: "📹", mode: "실시간 영상" },
    yt: { label: "유튜브 라이브", icon: "▶", mode: "라이브" },
    road: { label: "지자체 교통CCTV", icon: "🚗", mode: "실시간 영상" }
  };

  /* 연안포털 연안침식모니터링 카메라 직접 이미지 주소
     showCamera(code,0) 가 쓰는 주소 그대로입니다. /img 는 4초마다 바뀌는 최신 캡처(2048x1536),
     /camera 는 5분 저장본(640x480) 폴백입니다. Referer·쿠키 없이도 이미지가 열립니다(2026-12-18 확인). */
  var COAST_IMG = "https://coast.mof.go.kr/serviceGateway.jsp?http://10.176.62.134:9001/tilemapApi.do?url=http://220.95.232.18";
  function coastImgUrl(code, cam, fallback) {
    return COAST_IMG + (fallback ? "/camera/" : ":8080/img/") + code + "_" + (cam || 0) + ".jpg";
  }

  var TABS = [
    { key: "near", label: "📍 가까운 곳" },
    { key: "busan", label: "🌊 부산 안전ON", n: function () { return BUSAN.length; } },
    { key: "kma", label: "📷 기상청", n: function () { return KMA.length; } },
    { key: "khoa", label: "🌫 해양조사원", n: function () { return KHOA.length; } },
    { key: "kbs", label: "📺 KBS", n: function () { return KBS.length; } },
    { key: "knps", label: "🌲 국립공원", n: function () { return KNPS.length; } },
    { key: "jeju", label: "🏝 제주시 월파감시", n: function () { return JEJU.length; } },
    { key: "seogwipo", label: "🏝 서귀포 재난CCTV", n: function () { return SEOGWIPO.length; } },
    { key: "coast", label: "🏖 연안포털", n: function () { return BEACHES.length; } },
    { key: "road", label: "🚗 해안도로·교량", n: function () { return ROAD.length; } },
    { key: "pohang", label: "📹 포항 안전CCTV", n: function () { return POHANG.length; } },
    { key: "yt", label: "▶ 유튜브", n: function () { return YT_LIVE.length; } }
  ];

  /* v2.1.0 — 3단 세그먼트 필터 (v2.0.9의 1버튼 '🎥 실시간 동영상만' 토글을 확장)
     · 전체   : 모든 CCTV 421곳 = 사진형 161(기상청 최근 사진 125 + 연안포털 실시간 사진 36) + 실시간 동영상 260
     · 실시간 : 사진형 161곳을 숨기고 실시간 동영상(HLS·라이브·공식 페이지 영상) 260곳만
     · 사진   : 실시간 동영상 260곳을 숨기고 사진형(기상청·연안포털) 161곳만
     기본은 '전체'. 시트를 닫으면 다시 '전체'로 돌아가므로 다음에 열었을 때 일부가 갑자기 사라져 헷갈리지 않습니다
     (같은 시트 안에서는 검색·탭 전환에도 유지). */
  var PHOTO_SRC = { kma: 1, coast: 1 };
  function isPhotoSrc(src) { return !!PHOTO_SRC[src]; }
  function photoCount() { return BEACHES.length + KMA.length; }
  function liveCount() { return BUSAN.length + KHOA.length + KBS.length + KNPS.length + JEJU.length + SEOGWIPO.length + POHANG.length + YT_LIVE.length + ROAD.length; }
  function allCount() { return liveCount() + photoCount(); }
  var FILTERS = [
    { key: "all", ico: "📋", label: "전체", w: "전체" },
    { key: "live", ico: "🎥", label: "실시간", w: "실시간 동영상" },
    { key: "photo", ico: "📷", label: "사진", w: "사진" }
  ];
  function filterMeta(k) { for (var i = 0; i < FILTERS.length; i++) { if (FILTERS[i].key === k) return FILTERS[i]; } return FILTERS[0]; }
  function filterCount(k) { return k === "live" ? liveCount() : k === "photo" ? photoCount() : allCount(); }
  function matchFilter(it) { return ui.filter === "all" || (ui.filter === "photo" ? isPhotoSrc(it.src) : !isPhotoSrc(it.src)); }
  /* 탭이 지금 필터에서 숨겨지는지: 실시간 필터에서는 사진형 탭(기상청·연안포털),
     사진 필터에서는 실시간 탭(가까운 곳·부산 안전ON·해양조사원·KBS·국립공원·제주·서귀포·도로·포항·유튜브)이 0곳으로 흐려집니다. */
  function isTabDim(key) {
    if (ui.filter === "live") return isPhotoSrc(key);
    if (ui.filter === "photo") return key !== "near" && !isPhotoSrc(key);
    return false;
  }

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
  /* 기상청 API가 주는 img_file(경로 또는 전체 URL)을 실제 사진 주소로 */
  function kmaImageUrl(file) {
    if (!file) return "";
    if (/^https?:\/\//i.test(file)) return file;
    return "https://marine.kma.go.kr" + (file.charAt(0) === "/" ? "" : "/") + file;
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
      add({ src: "coast", name: b.name, sub: b.city + " · 해변", lat: b.lat, lon: b.lon, acc: b.acc, url: coastImgUrl(b.code, 0), beach: b });
    }
    for (i = 0; i < BUSAN.length; i++) {
      var bu = BUSAN[i];
      add({ src: "busan", name: bu.n, sub: bu.sub, lat: bu.lat, lon: bu.lon, url: busanUrl(bu) });
    }
    for (i = 0; i < KMA.length; i++) {
      var km = KMA[i], f = kmaFileOf(km);
      add({ src: "kma", name: km.n, sub: regionOf(km) + " 해양기상", lat: km.lat, lon: km.lon, kma: km, url: kmaDetailUrl(km, f) });
    }
    for (i = 0; i < KHOA.length; i++) {
      var kh = KHOA[i];
      add({ src: "khoa", name: kh.n, sub: "항만 해무 관측", lat: kh.lat, lon: kh.lon, url: khoaUrl(kh.code), kh: kh });
    }
    for (i = 0; i < KBS.length; i++) {
      var kb = KBS[i];
      add({ src: "kbs", name: kb.n, sub: regionOf(kb) + " 해안", lat: kb.lat, lon: kb.lon, url: kbsUrl(kb.id), kb: kb });
    }
    for (i = 0; i < KNPS.length; i++) {
      var kn = KNPS[i];
      add({ src: "knps", name: kn.n, sub: regionOf(kn) + " 해안 국립공원", lat: kn.lat, lon: kn.lon, acc: kn.acc, url: knpsUrl(kn.id) });
    }
    for (i = 0; i < JEJU.length; i++) {
      var je = JEJU[i];
      add({ src: "jeju", name: je.n, sub: "제주시 해안", lat: je.lat, lon: je.lon, url: URLS.jeju, jejuName: je.n, jejuPage: "jeju", listOnly: true });
    }
    for (i = 0; i < SEOGWIPO.length; i++) {
      var sg = SEOGWIPO[i];
      add({ src: "seogwipo", name: sg.n, sub: "제주 서귀포 · 해변·포구", lat: sg.lat, lon: sg.lon, url: URLS.seogwipo, jejuName: sg.n, jejuPage: "seogwipo", listOnly: true });
    }
    for (i = 0; i < POHANG.length; i++) {
      var po = POHANG[i];
      add({ src: "pohang", name: po.n, sub: "경북 포항 · 해변·항구", lat: po.lat, lon: po.lon, url: URLS.pohang + po.id, po: po });
    }
    for (i = 0; i < YT_LIVE.length; i++) {
      var yt = YT_LIVE[i];
      add({ src: "yt", name: yt.n, sub: yt.d, lat: yt.lat, lon: yt.lon, url: yt.url });
    }
    for (i = 0; i < ROAD.length; i++) {
      var rd = ROAD[i];
      add({ src: "road", name: rd.n, sub: rd.sub, lat: rd.lat, lon: rd.lon, url: rd.url, road: rd, region: rd.region });
    }
    return out;
  }

  function sortKey(it) {
    var k = it.km == null ? 1e9 : it.km;
    return k + (it.listOnly ? 3 : 0);   /* 목록에서 한 번 더 골라야 하는 곳은 바로 열리는 곳 뒤로 */
  }
  function byDistance(a, b) {
    return sortKey(a) - sortKey(b) || (a.name < b.name ? -1 : 1);
  }

  /* ---------------- sheet 렌더 ---------------- */
  var ui = { tab: "near", coastRegion: "", roadRegion: "", roadCity: "", limit: 0, shown: 0, query: "", filter: "all" };

  /* 행에 보여 줄 제공처 이름: 도로 CCTV 중 새로 붙인 3개 제공처는 전용 표시명을 씁니다 */
  function srcLabelOf(it) {
    if (it && it.src === "road" && it.road && ROAD_LABEL[it.road.src]) return ROAD_LABEL[it.road.src];
    return (SRC[it.src] && SRC[it.src].label) || "";
  }

  function rowHtml(it) {
    var meta = SRC[it.src] || { label: "", icon: "📹", mode: "" };
    var dist = it.km == null ? "" : (it.acc ? "~" : "") + fmtKm(it.km);
    var sub = [srcLabelOf(it), it.sub, meta.mode].filter(Boolean).join(" · ");
    var go = (it.src === "coast" || it.src === "kma" || it.src === "khoa" || it.src === "kbs" || it.src === "road" || it.src === "pohang") ? "바로보기 ›" : "열기 ›";
    return '<a class="cctv-row" data-src="' + esc(it.src) + '"' +
      (it.kma ? ' data-kmastn="' + esc(it.kma.stn) + '"' : '') +
      (it.kh ? ' data-khsf="' + esc(it.kh.sf) + '"' : '') +
      (it.kb ? ' data-kbsid="' + esc(it.kb.id) + '"' : '') +
      (it.road ? ' data-road="' + esc(it.road.url) + '" data-roadcity="' + esc(it.road.city) + '"' : '') +
      (it.po ? ' data-poid="' + esc(it.po.id) + '"' : '') +
      (it.jejuName ? ' data-jeju="' + esc(it.jejuName) + '" data-listpage="' + esc(it.jejuPage || "jeju") + '"' : '') +
      (it.beach ? ' data-beach="' + esc(it.beach.name) + '" data-coast="' + it.beach.code + '"' : '') +
      (it.listOnly ? ' data-listonly="1"' : '') +
      ' href="' + esc((it.src === "road" ? roadUrl(it.url) : it.url) || "#") + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="cctv-ico" aria-hidden="true">' + meta.icon + '</span>' +
      '<span class="cctv-txt"><b>' + esc(it.name) + (dist ? '<em class="cctv-dist">' + esc(dist) + '</em>' : '') +
      (it.listOnly ? '<em class="cctv-tag">공식 페이지</em>' : '') +
      (it.kh && it.kh.noVideo ? '<em class="cctv-tag">영상 미제공</em>' : '') + '</b>' +
      '<small>' + esc(sub) + '</small></span>' +
      '<span class="cctv-go">' + go + '</span></a>';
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
        return '<a class="chip cctv-beach-chip' + (isMatch ? " is-match" : "") + '" href="' + esc(coastImgUrl(b.code, 0)) +
          '" target="_blank" rel="noopener noreferrer" data-beach="' + esc(b.name) + '" data-coast="' + b.code + '">' +
          (isMatch ? "📍 " : "") + esc(b.name) + "</a>";
      }).join("");
      return '<div class="cctv-group"><span class="cctv-group-name">' + esc(city) + "</span>" +
        '<div class="cctv-group-chips">' + chips + "</div></div>";
    }).join("");

    var matchBtn = match
      ? '<button type="button" class="btn btn-primary cctv-open-match" data-coast="' + match.code + '" data-beach="' + esc(match.name) + '">📍 ' +
        esc(match.name) + " 실시간 사진 바로 보기</button>"
      : "";
    var note = match
      ? "이 지점과 가까운 연안포털 해변은 <b>" + esc(match.name) + "</b>입니다. 누르면 해양수산부 연안침식모니터링 실시간 사진이 앱에서 바로 열리고 4초마다 자동 갱신됩니다."
      : "해변 이름을 누르면 해양수산부 연안침식모니터링 실시간 사진이 앱에서 바로 열리고 4초마다 자동 갱신됩니다.";

    return '<section class="cctv-beach" id="cctvBeach">' +
      '<div class="chips cctv-regions" id="cctvRegions" role="group" aria-label="권역 선택">' + regionChips + "</div>" +
      matchBtn +
      '<div class="cctv-groups" id="cctvGroups">' + groupHtml + "</div>" +
      '<p class="cctv-note muted small" id="cctvBeachNote">' + note + "</p>" +
    "</section>";
  }

  function roadBlockHtml(spot) {
    var region = ui.roadRegion || "전체";
    if (REGIONS.indexOf(region) === -1) region = "전체";
    var all = allItems(spot).filter(function (it) { return it.src === "road"; });
    function inRegion(it, r) { return r === "전체" || regionOf(it) === r; }
    var regionChips = REGIONS.map(function (r) {
      var n = all.filter(function (it) { return inRegion(it, r); }).length;
      return '<button type="button" class="chip' + (r === region ? " is-active" : "") + '" data-roadregion="' + r + '"' +
        (r === region ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + r + " " + n + "</button>";
    }).join("");
    var cities = [];
    var byCity = {};
    all.forEach(function (it) {
      if (!inRegion(it, region)) return;
      var c = it.road.city;
      if (!byCity[c]) { byCity[c] = []; cities.push(c); }
      byCity[c].push(it);
    });
    var selCity = ui.roadCity && byCity[ui.roadCity] ? ui.roadCity : "";
    var cityOrder = ["경북 포항", "경북 경주", "울산", "부산", "경남 창원", "경남 거제", "전남 광양", "전남 여수", "전북 군산", "경기 안산"];
    cities.sort(function (a, b) { return cityOrder.indexOf(a) - cityOrder.indexOf(b); });
    var cityChips = '<button type="button" class="chip' + (!selCity ? " is-active" : "") + '" data-roadcity=""' + (!selCity ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">전체 " + (cities.reduce(function (s, c) { return s + byCity[c].length; }, 0)) + "</button>" +
      cities.map(function (c) {
        var on = selCity === c;
        return '<button type="button" class="chip' + (on ? " is-active" : "") + '" data-roadcity="' + esc(c) + '"' + (on ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + esc(c) + " " + byCity[c].length + "</button>";
      }).join("");
    var items = [];
    cities.forEach(function (c) { if (!selCity || selCity === c) items = items.concat(byCity[c]); });
    items.sort(function (a, b) { return (a.road.city < b.road.city ? -1 : a.road.city > b.road.city ? 1 : 0) || a.name.localeCompare(b.name); });
    return '<div class="chips cctv-regions" id="cctvRoadRegions" role="group" aria-label="권역 선택">' + regionChips + "</div>" +
      '<div class="chips cctv-providers" id="cctvRoadCities" role="group" aria-label="지역 선택">' + cityChips + "</div>" +
      listHtml(items, { limit: 60, step: 30 });
  }

  function noteFor(tab) {
    switch (tab) {
      case "near": return "거리순으로 모든 제공처의 바다·방파제·항구 CCTV를 모았습니다. 연안포털 해변은 앱 안에서 4초마다 자동 갱신되는 실시간 사진으로 바로 보고, 나머지는 누르면 실시간 영상이 열립니다. 제주시 월파감시·서귀포시 재난안전은 누르면 공식 페이지가 새 탭으로 열립니다.";
      case "busan": return "부산광역시 부산 안전 ON 해안 CCTV입니다. 실제 화면을 확인해 바다·방파제·해수욕장·항구·어촌계만 남겼고(하천·도로·주차장 카메라 제외), 누르면 실시간 영상이 열립니다.";
      case "kma": return "기상청 해양기상기후정보포털 해양 CCTV입니다. 약 10분 간격으로 갱신되는 최근 사진을 엽니다.";
      case "khoa": return "국립해양조사원 해무종합정보입니다. 항만을 누르면 앱 안에서 실시간 영상이 바로 재생됩니다. 군산항·부산항(신항 동측)은 해양조사원이 영상을 제공하지 않아 안내만 보여 줍니다.";
      case "kbs": return "KBS 재난포털 ‘이 시각 현장 CCTV’입니다. KBS는 PC 화면 기준 페이지라 폰에서는 영상이 작게 보였지만, 누르면 앱 안에서 화면에 맞게 크게 보여 줍니다(KBS 정책상 30초마다 ‘보기’를 한 번 눌러 이어 봅니다).";
      case "knps": return "국립공원공단 실시간 영상(해안)입니다. 현장 통신 사정에 따라 잠시 멈출 수 있습니다.";
      case "jeju": return "제주시 재난안전대책본부 ‘월파감시’ 19곳입니다. 영상 주소가 열 때마다 바뀌는 1회성 토큰이라 앱 안에서 바로 재생하지 않고, 누르면 제주시 공식 페이지가 새 탭으로 열립니다. 그 목록에서 같은 이름을 한 번 더 누르면 영상이 나옵니다.";
      case "seogwipo": return "서귀포시 재난안전 CCTV 해변·포구 27곳입니다. 서귀포시 영상은 보안 연결(HTTPS)을 지원하지 않아 앱 안에서는 재생하지 않고, 누르면 서귀포시 공식 페이지가 새 탭으로 열립니다. 그 페이지 카드에서 같은 이름을 한 번 더 누르면 영상이 나옵니다.";
      case "pohang": return "포항시 ‘안전CCTV’ 해변·항구 6곳입니다. 누르면 앱 안 뷰어에서 실시간 영상(HLS)이 바로 재생됩니다.";
      case "coast": return "해양수산부 연안침식모니터링입니다. 해변을 누르면 앱 안에서 실시간 사진이 바로 열리고 4초마다 자동 갱신됩니다.";
      case "road": return "부산·울산·창원·거제·여수·경주·안산·포항·광양·군산 교통정보센터가 공개한 해안 도로·대교·항만 입구 실시간 CCTV " + ROAD.length + "곳입니다. 해수욕장·항구·방파제·해안 대교 인근 카메라만 골랐고, 누르면 앱 안에서 실시간 영상(HLS)이 바로 재생됩니다.";
      case "yt": return "기관 공식 유튜브 라이브입니다. 채널의 /live 주소라 방송 중일 때 바로 이어집니다.";
      default: return "";
    }
  }

  function listHtml(items, opts) {
    opts = opts || {};
    if (!items.length) { ui.shown = 0; return '<p class="cctv-note muted small">표시할 CCTV가 없습니다.</p>'; }
    var limit = ui.limit || opts.limit || 12;
    var view = items.slice(0, limit);
    /* 지금 실제로 그린 개수를 기억해 둡니다. '더 보기'는 0이 아니라 이 값에 step을 더해야
       첫 클릭부터(기본 60개 탭에서도, 12개 탭에서도) 목록이 반드시 늘어납니다. */
    ui.shown = view.length;
    var html = '<div class="cctv-rows">' + view.map(rowHtml).join("") + "</div>";
    if (items.length > view.length) {
      html += '<button type="button" class="btn btn-ghost btn-sm cctv-more-btn" data-more="' + (opts.step || 12) + '">' +
        "더 보기 (" + (items.length - view.length) + "곳)</button>";
    }
    return html;
  }

  /* 필터 때문에 결과가 비었을 때의 친절한 안내 + 전체 보기 복귀 버튼 (+ 반대편 필터로 바로 가는 버튼) */
  function filterEmptyHtml(extra) {
    var f = ui.filter;
    var msg = f === "live"
      ? "🎥 <b>실시간 동영상만</b> 보기 중이라 사진형(기상청·연안포털 " + photoCount() + "곳)은 숨겨졌어요."
      : "📷 <b>사진만</b> 보기 중이라 실시간 동영상 " + liveCount() + "곳은 숨겨졌어요.";
    var jump = f === "live"
      ? '<button type="button" class="btn btn-ghost btn-sm cctv-filter-jump" data-setfilter="photo" data-settab="kma">📷 사진 CCTV 보기</button>'
      : '<button type="button" class="btn btn-ghost btn-sm cctv-filter-jump" data-setfilter="live" data-settab="near">🎥 실시간 CCTV 보기</button>';
    return '<div class="cctv-liveonly-empty">' +
      '<p class="cctv-liveonly-msg">' + msg +
      (extra ? ' <span class="cctv-liveonly-sub">' + extra + "</span>" : "") + "</p>" +
      '<div class="cctv-filter-empty-btns">' +
        '<button type="button" class="btn btn-primary btn-sm cctv-liveonly-off" data-setfilter="all">전체 보기로 돌아가기</button>' +
        jump +
      "</div>" +
    "</div>";
  }

  function bodyHtml(spot) {
    var all = allItems(spot);
    var items = all.filter(matchFilter);
    var q = String(ui.query || "").trim().toLowerCase();

    if (q) {
      function matchQ(it) {
        return (it.name + " " + it.sub + " " + srcLabelOf(it)).toLowerCase().indexOf(q) !== -1;
      }
      var allHit = all.filter(matchQ);
      var hit = items.filter(matchQ).sort(byDistance);
      var hiddenHit = allHit.length - hit.length;
      var headQ = '<div class="cctv-sec-head"><b>🔎 ‘' + esc(q) + "’ 검색 결과</b><span>" + hit.length + "곳</span></div>";
      if (!hit.length && ui.filter !== "all") {
        var hidWhat = ui.filter === "live" ? "사진형 " : "실시간 동영상 ";
        return headQ + filterEmptyHtml(hiddenHit > 0 ? "검색어 ‘" + esc(q) + "’에 맞는 " + hidWhat + hiddenHit + "곳도 숨겨져 있어요." : "");
      }
      var hidNote = "";
      if (ui.filter !== "all" && hiddenHit > 0) {
        hidNote = ui.filter === "live"
          ? '<p class="cctv-note muted small cctv-liveonly-state">🎥 실시간 동영상만 보기 중이라 사진형 ' + hiddenHit + "곳은 숨겼어요.</p>"
          : '<p class="cctv-note muted small cctv-liveonly-state">📷 사진만 보기 중이라 실시간 동영상 ' + hiddenHit + "곳은 숨겼어요.</p>";
      }
      return headQ + hidNote + listHtml(hit, { limit: 40, step: 40 });
    }

    var meta = null;
    var head, body;
    if (isTabDim(ui.tab)) {
      var dimTab = TABS.filter(function (t) { return t.key === ui.tab; })[0];
      head = '<div class="cctv-sec-head"><b>' + esc(dimTab ? dimTab.label : "") + "</b><span>0곳</span></div>";
      if (ui.filter === "live") {
        body = filterEmptyHtml("‘" + (ui.tab === "kma" ? "기상청" : "연안포털") + "’은 모두 사진형이라 지금은 숨겨져 있어요.");
      } else {
        body = filterEmptyHtml("‘" + (dimTab ? dimTab.label.replace(/^[^가-힣A-Za-z0-9]+\s*/, "") : "") + "’은 실시간 동영상이라 사진만 보기에서는 숨겨져 있어요.");
      }
      return head + body;
    }
    if (ui.tab === "coast") {
      head = '<div class="cctv-sec-head"><b>🏖 연안포털 해변·해수욕장 CCTV</b><span>전국 ' + BEACHES.length + "곳</span></div>";
      body = coastBlockHtml(spot);
    } else if (ui.tab === "road") {
      head = '<div class="cctv-sec-head"><b>🚗 해안 도로·교량·항만 입구 CCTV</b><span>전국 ' + ROAD.length + "곳</span></div>";
      body = roadBlockHtml(spot);
    } else if (ui.tab === "near") {
      var nearNote = ui.filter === "live"
        ? "실시간 동영상만 보기 중입니다. 사진형(기상청·연안포털) " + photoCount() + "곳은 숨기고, 실시간 동영상 " + items.length + "곳만 거리순으로 보여 줍니다. 누르면 실시간 영상이 열리거나 공식 페이지로 연결됩니다."
        : ui.filter === "photo"
          ? "사진만 보기 중입니다. 실시간 동영상 " + liveCount() + "곳은 숨기고, 기상청 최근 사진·연안포털 실시간 사진 " + items.length + "곳만 거리순으로 보여 줍니다. 누르면 앱 안 뷰어에서 사진이 열립니다."
          : noteFor("near");
      head = '<div class="cctv-sec-head"><b>📍 ' + esc(String(spot && spot.name || "이 지점")) +
        " 가까운 CCTV</b><span>" + (ui.filter === "live" ? "실시간 동영상 " : ui.filter === "photo" ? "사진 " : "전체 ") + items.length + "곳</span></div>" +
        '<p class="cctv-note muted small">' + esc(nearNote) + "</p>";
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

  function tabCount(t) {
    if (!t.n) return null;
    if (isTabDim(t.key)) return 0;
    return t.n();
  }

  function filterHintText() {
    if (ui.filter === "live") return "실시간 " + liveCount() + "곳만 보기 중 · 사진형 " + photoCount() + "곳 숨김";
    if (ui.filter === "photo") return "사진 " + photoCount() + "곳만 보기 중 · 실시간 " + liveCount() + "곳 숨김";
    return "전체 " + allCount() + "곳 표시 중 · 사진형 " + photoCount() + "곳 포함";
  }

  function toolsHtml() {
    var chips = TABS.map(function (t) {
      var n = t.n ? " " + tabCount(t) : "";
      var dim = isTabDim(t.key);
      return '<button type="button" class="chip cctv-prov-chip' + (ui.tab === t.key ? " is-active" : "") + (dim ? " is-dim" : "") + '" data-tab="' + t.key + '"' +
        (ui.tab === t.key ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + t.label + n + "</button>";
    }).join("");
    var segs = FILTERS.map(function (f) {
      var on = ui.filter === f.key;
      return '<button type="button" class="cctv-filter-btn' + (on ? " is-active" : "") + '" data-filter="' + f.key + '" role="tab" aria-selected="' + (on ? "true" : "false") + '" aria-label="' + f.w + " " + filterCount(f.key) + '곳 보기">' +
        '<span class="cctv-fl-ico" aria-hidden="true">' + f.ico + '</span><span class="cctv-fl-txt">' + f.label + '</span><span class="cctv-lo-n">' + filterCount(f.key) + "</span></button>";
    }).join("");
    return '<div class="cctv-search">' +
        '<span class="cctv-search-ico" aria-hidden="true">🔎</span>' +
        '<input id="cctvSearch" type="search" inputmode="search" autocomplete="off" placeholder="CCTV 이름 검색 (예: 송정, 감천항)" value="' + esc(ui.query) + '" aria-label="CCTV 이름 검색">' +
      "</div>" +
      '<div class="cctv-filter-row">' +
        '<div class="cctv-filter-seg" id="cctvFilterSeg" role="tablist" aria-label="CCTV 종류 필터 (전체 · 실시간 동영상 · 사진)">' + segs + "</div>" +
        '<span class="cctv-lo-hint" id="cctvFilterHint">' + filterHintText() + "</span>" +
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
      var key = b.getAttribute("data-tab");
      var on = key === ui.tab;
      var dim = isTabDim(key);
      b.classList.toggle("is-active", on);
      b.classList.toggle("is-dim", dim);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var t = TABS.filter(function (x) { return x.key === key; })[0];
      if (t && t.n) b.textContent = t.label + " " + (dim ? 0 : t.n());
    });
    $$("#cctvFilterSeg .cctv-filter-btn").forEach(function (b) {
      var on = b.getAttribute("data-filter") === ui.filter;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var hint = $("#cctvFilterHint");
    if (hint) hint.textContent = filterHintText();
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
        var l = $("#cctvList");
        if (l) l.scrollTop = 0;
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
    $$("#cctvFilterSeg .cctv-filter-btn").forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-filter");
        if (k === ui.filter) return;
        ui.filter = k;
        ui.limit = 0;
        renderBody(spot);
        var l = $("#cctvList");
        if (l) l.scrollTop = 0;
      };
    });
    renderBody(spot);
  }

  function bindBody(spot) {
    $$("#cctvBody [data-setfilter]").forEach(function (b) {
      b.onclick = function () {
        ui.filter = b.getAttribute("data-setfilter") || "all";
        var tt = b.getAttribute("data-settab");
        if (tt) ui.tab = tt;
        ui.limit = 0;
        renderBody(spot);
        var l = $("#cctvList");
        if (l) l.scrollTop = 0;
      };
    });
    $$("#cctvBody [data-more]").forEach(function (b) {
      b.onclick = function () {
        var step = Number(b.getAttribute("data-more")) || 12;
        ui.limit = (ui.shown || 0) + step;
        renderBody(spot);
      };
    });
    $$("#cctvBody #cctvRoadRegions [data-roadregion]").forEach(function (b) {
      b.onclick = function () {
        ui.roadRegion = b.getAttribute("data-roadregion");
        ui.roadCity = "";
        ui.limit = 0;
        renderBody(spot);
      };
    });
    $$("#cctvBody #cctvRoadCities [data-roadcity]").forEach(function (b) {
      b.onclick = function () {
        ui.roadCity = b.getAttribute("data-roadcity");
        ui.limit = 0;
        renderBody(spot);
      };
    });
    $$("#cctvBody .cctv-row[data-src='pohang']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        var id = a.getAttribute("data-poid");
        var po = null;
        for (var i = 0; i < POHANG.length; i++) { if (POHANG[i].id === id) { po = POHANG[i]; break; } }
        if (po) openPohangViewer(po);
      });
    });
    $$("#cctvBody .cctv-row[data-src='road']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        var u = a.getAttribute("data-road");
        var rd = null;
        for (var i = 0; i < ROAD.length; i++) { if (ROAD[i].url === u) { rd = ROAD[i]; break; } }
        if (rd) openRoadViewer(rd);
      });
    });
    $$("#cctvBody #cctvRegions [data-region]").forEach(function (b) {
      b.onclick = function () {
        ui.coastRegion = b.dataset.region;
        renderBody(spot);
      };
    });
    /* 연안포털 해변: 누르면 앱 안 실시간 사진 뷰어로 바로 엽니다 */
    $$("#cctvBody .cctv-row[data-src='coast'], #cctvBody .cctv-beach-chip, #cctvBody .cctv-open-match").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (a.target && a.target.tagName === "A" && e.metaKey) return;
        e.preventDefault();
        var code = Number(a.getAttribute("data-coast"));
        if (code || code === 0) openCoastViewer(code, 0);
      });
    });
    $$("#cctvBody .cctv-row[data-jeju]").forEach(function (a) {
      a.addEventListener("click", function () {
        var nm = a.dataset.jeju;
        var page = a.getAttribute("data-listpage") === "seogwipo" ? "서귀포시 재난안전 CCTV 페이지" : "제주시 월파감시 페이지";
        toast("새 탭에서 " + page + "가 열립니다. 그 목록에서 ‘" + nm + "’" + josa(nm, "을", "를") + " 한 번 더 눌러 주세요.");
      });
    });
    /* 기상청 CCTV: 새 창·메인 페이지 이동 대신 앱 안 뷰어에서 바로 최신 사진을 띄웁니다.
       (사진 경로를 아직 못 받았거나 그 지점 사진이 없어도 marine.kma.go.kr 메인으로 보내지 않음) */
    $$("#cctvBody .cctv-row[data-src='kma']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        var stn = a.getAttribute("data-kmastn");
        var k = kmaByStn[stn];
        if (!k) return;
        openKmaViewer(k);
      });
    });
    /* 국립해양조사원 해무 CCTV: 앱 안 뷰어에서 실제 HLS 실시간 영상을 재생 */
    $$("#cctvBody .cctv-row[data-src='khoa']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        var sf = a.getAttribute("data-khsf");
        var kh = khoaBySf[sf];
        if (!kh) return;
        openKhoaViewer(kh);
      });
    });
    /* KBS 재난포털: 앱 안 뷰어에서 KBS 공유 페이지의 영상 상자만 잘라 크게 보여 줌 */
    $$("#cctvBody .cctv-row[data-src='kbs']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        var id = a.getAttribute("data-kbsid");
        var kb = kbsById[id];
        if (!kb) return;
        openKbsViewer(kb);
      });
    });
  }

  var khoaBySf = {};
  KHOA.forEach(function (k) { khoaBySf[k.sf] = k; });
  var kbsById = {};
  KBS.forEach(function (k) { kbsById[k.id] = k; });

  /* 기상청 최근 사진 경로(img_file) 조회 — CORS 허용 확인(2026-12-18)
     사진이 없는 응답(9003)은 캐시하지 않아 새로고침 때 다시 확인합니다. */
  function kmaFetch(k, force) {
    if (!force && kmaCache[k.stn]) return Promise.resolve(kmaCache[k.stn]);
    var url = URLS.kmaImg + "?stn_id=" + encodeURIComponent(k.stn) +
      (k.eng ? "&eng_cd=" + encodeURIComponent(k.eng) : "") +
      "&_=" + Date.now();
    if (typeof fetch !== "function") return Promise.resolve(null);
    return fetch(url, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      var f = d && d.data && d.data.img_file;
      if (f) kmaCache[k.stn] = f; else delete kmaCache[k.stn];
      return f || null;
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

  /* ---------------- 앱 안 뷰어 (연안포털 사진 · 기상청 사진 · 해양조사원 HLS · KBS 영상) ---------------- */
  var viewer = { kind: null, code: null, cam: 0, timer: null, fallback: false, token: 0, kma: null, khoa: null, kbs: null, road: null, po: null, hls: null };

  function beachByCode(code) {
    for (var i = 0; i < BEACHES.length; i++) if (BEACHES[i].code === Number(code)) return BEACHES[i];
    return null;
  }

  function viewerMsg(text) {
    var m = $("#cctvViewerMsg");
    if (!m) return;
    if (text) { m.textContent = text; m.hidden = false; }
    else m.hidden = true;
  }

  /* 뷰어 안의 사진·영상·KBS iframe 을 모두 초기 상태로 되돌립니다(다른 제공처를 열 때 섞임 방지). */
  function resetViewerMedia() {
    viewer.road = null;
    viewer.po = null;
    var st = $("#cctvViewerStage");
    if (st) st.classList.remove("is-video", "is-kbs");
    var img = $("#cctvViewerImg");
    if (img) { img.hidden = true; img.removeAttribute("src"); }
    var video = $("#cctvViewerVideo");
    if (video) {
      video.onplaying = null;
      video.onerror = null;
      try { video.pause(); } catch (e) {}
      video.removeAttribute("src");
      try { video.load(); } catch (e) {}
      video.hidden = true;
    }
    if (viewer.hls) { try { viewer.hls.destroy(); } catch (e) {} viewer.hls = null; }
    /* KBS iframe 은 열 때마다 새로 만들고 닫을 때 통째로 지웁니다.
       (빈 about:blank iframe 을 남기면 브라우저 방문 기록을 늘려 뒤로가기 모달 처리가 어긋남) */
    var kbs = $("#cctvKbsEmbed");
    if (kbs) { kbs.hidden = true; kbs.innerHTML = ""; }
  }

  /* 최신 사진 1장을 미리 받아와 정상일 때만 바꿔 끼웁니다(깜빡임·검은 화면 방지).
     /img 실패 시 5분 저장본(/camera)으로 한 번 바꿔 시도합니다. */
  function loadCoastFrame() {
    var b = beachByCode(viewer.code);
    var img = $("#cctvViewerImg");
    if (!b || !img) return;
    var token = ++viewer.token;
    var url = coastImgUrl(b.code, viewer.cam, viewer.fallback) + "?t=" + Date.now();
    var loader = new Image();
    loader.onload = function () {
      if (token !== viewer.token) return;
      img.src = url;
      img.hidden = false;
      viewerMsg("");
    };
    loader.onerror = function () {
      if (token !== viewer.token) return;
      if (!viewer.fallback) { viewer.fallback = true; loadCoastFrame(); return; }
      viewerMsg("사진을 불러오지 못했어요. 새로고침하거나 연안포털에서 열어 보세요.");
    };
    loader.src = url;
  }

  function startCoastTimer() {
    if (viewer.timer) clearInterval(viewer.timer);
    viewer.timer = setInterval(loadCoastFrame, 4000);
  }

  function openCoastViewer(code, cam) {
    var b = beachByCode(code);
    if (!b) return;
    var v = $("#cctvViewer");
    if (!v) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "coast";
    viewer.kma = null;
    viewer.khoa = null;
    viewer.kbs = null;
    viewer.code = b.code;
    viewer.cam = cam == null ? 0 : cam;
    viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub"), img = $("#cctvViewerImg");
    if (title) title.textContent = "🏖 " + b.name + " 실시간 사진";
    if (sub) sub.textContent = b.city + " · 해변 · 4초마다 자동 갱신 · 해양수산부 연안침식모니터링";
    if (img) { img.alt = b.name + " 해변 실시간 사진"; img.removeAttribute("src"); img.hidden = true; }
    viewerMsg("최신 사진 불러오는 중…");

    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = beachUrl(b.code); portal.textContent = "연안포털에서 열기 ›"; }

    var camsBox = $("#cctvViewerCams");
    if (camsBox) {
      if (b.cams && b.cams.length > 1) {
        camsBox.innerHTML = b.cams.map(function (c, idx) {
          return '<button type="button" class="chip cctv-cam-chip' + (c === viewer.cam ? " is-active" : "") +
            '" data-cam="' + c + '" aria-pressed="' + (c === viewer.cam ? "true" : "false") + '">카메라 ' + (idx + 1) + "</button>";
        }).join("");
        camsBox.hidden = false;
        $$(".cctv-cam-chip", camsBox).forEach(function (btn) {
          btn.onclick = function () {
            viewer.cam = Number(btn.getAttribute("data-cam"));
            viewer.fallback = false;
            $$(".cctv-cam-chip", camsBox).forEach(function (x) {
              var on = x === btn;
              x.classList.toggle("is-active", on);
              x.setAttribute("aria-pressed", on ? "true" : "false");
            });
            viewerMsg("최신 사진 불러오는 중…");
            loadCoastFrame();
          };
        });
      } else {
        camsBox.innerHTML = "";
        camsBox.hidden = true;
      }
    }

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadCoastFrame();
    startCoastTimer();
  }

  function closeCoastViewer(fromPop) {
    var v = $("#cctvViewer");
    if (v) v.hidden = true;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    viewer.token++;
    resetViewerMedia();
    viewer.kind = null;
    viewer.kma = null;
    viewer.khoa = null;
    viewer.kbs = null;
    viewer.po = null;
    if (fromPop !== true && window.HJ && HJ.modalClosed) HJ.modalClosed("cctvViewer");
  }

  /* ---- 기상청 해양 CCTV: 앱 안 뷰어에서 최근 사진(약 10분 간격)을 바로 표시 ---- */
  function openKmaViewer(k) {
    var v = $("#cctvViewer");
    if (!v || !k) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "kma";
    viewer.kma = k;
    viewer.khoa = null;
    viewer.kbs = null;
    viewer.code = null;
    viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub"), img = $("#cctvViewerImg");
    if (title) title.textContent = "📷 " + k.n + " 기상청 최근 사진";
    if (sub) sub.textContent = [regionOf(k), "해양기상기후정보포털 · 최근 사진(약 10분 간격)"].filter(Boolean).join(" · ");
    if (img) { img.alt = k.n + " 기상청 CCTV 최근 사진"; img.removeAttribute("src"); img.hidden = true; }
    var camsBox = $("#cctvViewerCams");
    if (camsBox) { camsBox.innerHTML = ""; camsBox.hidden = true; }
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = kmaDetailUrl(k, kmaFileOf(k)); portal.textContent = "기상청에서 열기 ›"; }
    viewerMsg("기상청 최신 사진 불러오는 중…");

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadKmaFrame(k, false);
  }

  /* ---- 국립해양조사원 해무종합정보 CCTV: 실제 HLS(.m3u8)를 앱 안에서 바로 재생 ----
     페이지가 부르는 cctv-streaming.do?station=SF_xxxx 응답(JSON 문자열 URL)은
     Access-Control-Allow-Origin: * 이고 m3u8·ts 도 Referer 없이 열립니다(2026-12-18 확인).
     군산항·부산항(신항 동측)은 URL 대신 빈 응답이 와서 안내만 보여 줍니다. */
  var KHOA_STREAM_API = "https://www.khoa.go.kr/oceandata/oceaninfo/seafog/cctv-streaming.do?station=";

  function openKhoaViewer(kh) {
    var v = $("#cctvViewer");
    if (!v || !kh) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "khoa";
    viewer.khoa = kh;
    viewer.kbs = null;
    viewer.kma = null;
    viewer.code = null;
    viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub");
    if (title) title.textContent = "🌫 " + kh.n + " 실시간 영상";
    if (sub) sub.textContent = "항만 해무 관측 · 국립해양조사원 바다누리 · 실시간 영상";
    var camsBox = $("#cctvViewerCams");
    if (camsBox) { camsBox.innerHTML = ""; camsBox.hidden = true; }
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = khoaUrl(kh.code); portal.textContent = "해양조사원에서 열기 ›"; }
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadKhoaStream(kh);
  }

  function loadKhoaStream(kh) {
    var token = ++viewer.token;
    var video = $("#cctvViewerVideo");
    if (!video) return;
    if (viewer.hls) { try { viewer.hls.destroy(); } catch (e) {} viewer.hls = null; }
    video.onplaying = null;
    video.onerror = null;
    try { video.pause(); } catch (e) {}
    video.removeAttribute("src");
    video.hidden = true;
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");
    if (typeof fetch !== "function") {
      viewerMsg("이 브라우저에서는 실시간 영상을 재생할 수 없어요.\n‘해양조사원에서 열기’를 눌러 주세요.");
      return;
    }
    var api = KHOA_STREAM_API + encodeURIComponent(kh.sf || "") + "&_=" + Date.now();
    fetch(api, { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (url) {
        if (token !== viewer.token || viewer.kind !== "khoa") return;
        if (!url || typeof url !== "string" || !/^https?:\/\//.test(url)) { showKhoaNoVideo(kh); return; }
        playKhoaStream(video, url, token);
      })
      .catch(function () {
        if (token !== viewer.token || viewer.kind !== "khoa") return;
        /* 영상이 없는 항만은 응답에 CORS 헤더가 없어 fetch 가 실패로 끝납니다 */
        if (kh.noVideo) { showKhoaNoVideo(kh); return; }
        viewerMsg("해양조사원 영상을 불러오지 못했어요.\n잠시 뒤 ‘새로고침’을 누르거나 ‘해양조사원에서 열기’로 확인해 주세요.");
      });
  }

  function showKhoaNoVideo(kh) {
    var video = $("#cctvViewerVideo");
    if (video) { video.hidden = true; video.removeAttribute("src"); }
    viewerMsg("‘" + kh.n + "’은(는) 국립해양조사원이 실시간 영상을 제공하지 않는 항만이에요.\n해양조사원 페이지에서도 영상이 나오지 않아요.\n다른 항만 영상은 해양조사원 목록에서 골라 보세요.");
  }

  function playKhoaStream(video, url, token) {
    video.hidden = false;
    video.muted = true;
    video.playsInline = true;
    video.onplaying = function () { if (token === viewer.token) viewerMsg(""); };
    video.onerror = function () {
      if (token !== viewer.token) return;
      viewerMsg("실시간 영상을 재생하지 못했어요.\n잠시 뒤 ‘새로고침’을 누르거나 ‘해양조사원에서 열기’로 확인해 주세요.");
    };
    if (window.Hls && Hls.isSupported()) {
      var hls = new Hls({ liveSyncDurationCount: 2, manifestLoadingTimeOut: 12000, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 3, fragLoadingMaxRetry: 3 });
      viewer.hls = hls;
      var failed = function () {
        if (token !== viewer.token) return;
        viewerMsg("실시간 영상을 재생하지 못했어요.\n잠시 뒤 ‘새로고침’을 누르거나 ‘해양조사원에서 열기’로 확인해 주세요.");
      };
      hls.on(Hls.Events.MANIFEST_PARSED, function () {
        if (token !== viewer.token) return;
        try { video.play().catch(function () {}); } catch (e) {}
      });
      hls.on(Hls.Events.ERROR, function (evt, data) {
        if (token !== viewer.token || !data || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          try { hls.recoverMediaError(); } catch (e) { failed(); }
        } else {
          failed();
        }
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (video.canPlayType && video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      try { video.play().catch(function () {}); } catch (e) {}
    } else {
      video.hidden = true;
      viewerMsg("이 브라우저에서는 실시간 HLS 영상을 재생할 수 없어요.\n‘해양조사원에서 열기’를 눌러 주세요.");
    }
  }

  /* ---- 지자체 교통정보센터 해안 도로·교량 CCTV: 공개 HLS(.m3u8)를 앱 안 뷰어에서 바로 재생 ---- */
  function openRoadViewer(rd) {
    var v = $("#cctvViewer");
    if (!v || !rd) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "road";
    viewer.road = rd;
    viewer.khoa = null; viewer.kma = null; viewer.kbs = null;
    viewer.code = null; viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub");
    if (title) title.textContent = "🚗 " + rd.n;
    var prov = roadLabelOf(rd);
    if (sub) sub.textContent = rd.city + " · 해안 도로·교량 CCTV · " + (prov ? prov + " 실시간 영상" : "지자체 교통정보센터 실시간 영상");
    var camsBox = $("#cctvViewerCams");
    if (camsBox) { camsBox.innerHTML = ""; camsBox.hidden = true; }
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = ROAD_PORTAL[rd.src] || "#"; portal.textContent = (prov || "교통정보센터") + "에서 열기 ›"; }
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadRoadStream(rd);
  }

  function loadRoadStream(rd) {
    var token = ++viewer.token;
    var video = $("#cctvViewerVideo");
    if (!video) return;
    if (viewer.hls) { try { viewer.hls.destroy(); } catch (e) {} viewer.hls = null; }
    video.onplaying = null; video.onerror = null;
    try { video.pause(); } catch (e) {}
    video.removeAttribute("src"); video.hidden = true;
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");

    video.hidden = false;
    video.muted = true;
    video.playsInline = true;
    var failMsg = "실시간 영상을 재생하지 못했어요.\n잠시 뒤 ‘새로고침’을 누르거나 ‘교통정보센터에서 열기’로 확인해 주세요.";
    video.onplaying = function () { if (token === viewer.token && viewer.kind === "road") viewerMsg(""); };
    video.onerror = function () { if (token === viewer.token && viewer.kind === "road") viewerMsg(failMsg); };
    if (window.Hls && Hls.isSupported()) {
      var hls = new Hls({ liveSyncDurationCount: 3, manifestLoadingTimeOut: 20000, manifestLoadingMaxRetry: 3, levelLoadingTimeOut: 20000, levelLoadingMaxRetry: 4, fragLoadingTimeOut: 30000, fragLoadingMaxRetry: 4 });
      viewer.hls = hls;
      var failed = function () { if (token === viewer.token && viewer.kind === "road") viewerMsg(failMsg); };
      hls.on(Hls.Events.MANIFEST_PARSED, function () {
        if (token !== viewer.token || viewer.kind !== "road") return;
        try { video.play().catch(function () {}); } catch (e) {}
      });
      hls.on(Hls.Events.ERROR, function (evt, data) {
        if (token !== viewer.token || !data || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); } catch (e) { failed(); } }
        else failed();
      });
      hls.loadSource(roadUrl(rd.url));
      hls.attachMedia(video);
    } else if (video.canPlayType && video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = roadUrl(rd.url);
      try { video.play().catch(function () {}); } catch (e) {}
    } else {
      video.hidden = true;
      viewerMsg("이 브라우저에서는 실시간 HLS 영상을 재생할 수 없어요.\n‘교통정보센터에서 열기’를 눌러 주세요.");
    }
  }

  /* ---- 포항시 안전CCTV: 공개 HLS(.m3u8)를 앱 안 뷰어에서 바로 재생 (v2.0.7) ----
     스트림: https://safecctv.pohang.go.kr/media/api/v1/hls/vurix/192499/{id}/0/0
     HTTPS 200 · application/x-mpegURL · Access-Control-Allow-Origin: * 확인(2026-12-31).
     포털: https://safecctv.pohang.go.kr/{id} */
  function pohangStreamUrl(id) {
    return "https://safecctv.pohang.go.kr/media/api/v1/hls/vurix/192499/" + encodeURIComponent(id) + "/0/0";
  }

  function openPohangViewer(po) {
    var v = $("#cctvViewer");
    if (!v || !po) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "pohang";
    viewer.po = po;
    viewer.khoa = null; viewer.kma = null; viewer.kbs = null;
    viewer.code = null; viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub");
    if (title) title.textContent = "📹 " + po.n + " 실시간 영상";
    if (sub) sub.textContent = "경북 포항 · 포항시 안전CCTV · 해변·항구 실시간 영상";
    var camsBox = $("#cctvViewerCams");
    if (camsBox) { camsBox.innerHTML = ""; camsBox.hidden = true; }
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = URLS.pohang + po.id; portal.textContent = "포항시 안전CCTV에서 열기 ›"; }
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadPohangStream(po);
  }

  function loadPohangStream(po) {
    var token = ++viewer.token;
    var video = $("#cctvViewerVideo");
    if (!video) return;
    if (viewer.hls) { try { viewer.hls.destroy(); } catch (e) {} viewer.hls = null; }
    video.onplaying = null; video.onerror = null;
    try { video.pause(); } catch (e) {}
    video.removeAttribute("src"); video.hidden = true;
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-video");
    viewerMsg("실시간 영상 연결 중…");

    var url = pohangStreamUrl(po.id);
    video.hidden = false;
    video.muted = true;
    video.playsInline = true;
    var failMsg = "실시간 영상을 재생하지 못했어요.\n잠시 뒤 ‘새로고침’을 누르거나 ‘포항시 안전CCTV에서 열기’로 확인해 주세요.";
    video.onplaying = function () { if (token === viewer.token && viewer.kind === "pohang") viewerMsg(""); };
    video.onerror = function () { if (token === viewer.token && viewer.kind === "pohang") viewerMsg(failMsg); };
    if (window.Hls && Hls.isSupported()) {
      var hls = new Hls({ liveSyncDurationCount: 3, manifestLoadingTimeOut: 20000, manifestLoadingMaxRetry: 3, levelLoadingTimeOut: 20000, levelLoadingMaxRetry: 4, fragLoadingTimeOut: 30000, fragLoadingMaxRetry: 4 });
      viewer.hls = hls;
      var failed = function () { if (token === viewer.token && viewer.kind === "pohang") viewerMsg(failMsg); };
      hls.on(Hls.Events.MANIFEST_PARSED, function () {
        if (token !== viewer.token || viewer.kind !== "pohang") return;
        try { video.play().catch(function () {}); } catch (e) {}
      });
      hls.on(Hls.Events.ERROR, function (evt, data) {
        if (token !== viewer.token || !data || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); } catch (e) { failed(); } }
        else failed();
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (video.canPlayType && video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      try { video.play().catch(function () {}); } catch (e) {}
    } else {
      video.hidden = true;
      viewerMsg("이 브라우저에서는 실시간 HLS 영상을 재생할 수 없어요.\n‘포항시 안전CCTV에서 열기’를 눌러 주세요.");
    }
  }

  /* ---- KBS 재난포털: 공유 페이지(PC 1280px 기준)를 iframe 으로 불러와 영상 상자만 잘라 크게 보여 줌 ----
     KBS m3u8 은 Referer 가 d.kbs.co.kr 일 때만 열려 앱에서 직접 재생할 수 없습니다.
     1280px 레이아웃에서 #cctvPop 의 재생 상자는 왼쪽 위 (490,477) 462x364 입니다(16곳 모두 동일).
     안쪽 좌표: LIVE 배지 (511,539,40x20) · 영상 (511,560,420x250) · 출처 글씨 (510,814~835).
     제목·닫기(∧) 버튼은 빼고 LIVE 배지~출처까지(506,534,430x308)만 잘라 화면 너비에 맞춥니다. */
  var KBS_SHARE = "https://d.kbs.co.kr/special/cctvShare?cctvId=";
  var KBS_BOX = { x: 506, y: 534, w: 430, h: 308 };

  function openKbsViewer(kb) {
    var v = $("#cctvViewer");
    if (!v || !kb) return;
    if (viewer.timer) { clearInterval(viewer.timer); viewer.timer = null; }
    resetViewerMedia();
    viewer.kind = "kbs";
    viewer.kbs = kb;
    viewer.khoa = null;
    viewer.kma = null;
    viewer.code = null;
    viewer.fallback = false;

    var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub");
    if (title) title.textContent = "📺 " + kb.n + " 실시간 영상";
    if (sub) sub.textContent = "KBS 재난포털 ‘이 시각 현장 CCTV’ · 실시간 · 30초마다 ‘보기’를 눌러야 이어집니다";
    var camsBox = $("#cctvViewerCams");
    if (camsBox) { camsBox.innerHTML = ""; camsBox.hidden = true; }
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = kbsUrl(kb.id); portal.textContent = "KBS에서 열기 ›"; }
    var st = $("#cctvViewerStage");
    if (st) st.classList.add("is-kbs");

    v.hidden = false;
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvViewer", function (fromPop) { closeCoastViewer(fromPop); });
    loadKbsFrame(kb);
  }

  function loadKbsFrame(kb) {
    var embed = $("#cctvKbsEmbed");
    if (!embed) return;
    var token = ++viewer.token;
    embed.hidden = false;
    embed.innerHTML = "";
    var fr = document.createElement("iframe");
    fr.id = "cctvKbsFrame";
    fr.title = "KBS 재난포털 실시간 CCTV";
    fr.setAttribute("scrolling", "no");
    fr.setAttribute("allow", "autoplay; fullscreen");
    fr.onload = function () {
      if (token !== viewer.token || viewer.kind !== "kbs") return;
      layoutKbsFrame();
      viewerMsg("");
    };
    fr.src = KBS_SHARE + encodeURIComponent(kb.id) + "&_=" + Date.now();
    embed.appendChild(fr);
    viewerMsg("KBS 영상 불러오는 중…");
    layoutKbsFrame();
  }

  function layoutKbsFrame() {
    if (viewer.kind !== "kbs") return;
    var st = $("#cctvViewerStage"), fr = $("#cctvKbsFrame");
    if (!st || !fr) return;
    var w = st.clientWidth;
    if (!w) return;
    var s = w / KBS_BOX.w;
    fr.style.transform = "scale(" + s + ") translate(-" + KBS_BOX.x + "px,-" + KBS_BOX.y + "px)";
  }

  function kmaNearbyList(k) {
    var list = [];
    for (var i = 0; i < KMA.length; i++) {
      var o = KMA[i];
      if (o.stn === k.stn || !isFinite(o.lat) || !isFinite(o.lon)) continue;
      var km = haversine(k.lat, k.lon, o.lat, o.lon);
      if (km <= 30) list.push({ k: o, km: km });
    }
    list.sort(function (a, b) { return a.km - b.km; });
    return list.slice(0, 4);
  }

  function showKmaPhoto(k, file, token, alt) {
    if (token !== viewer.token || viewer.kind !== "kma") return;
    var img = $("#cctvViewerImg");
    if (!img) return;
    var base = kmaImageUrl(file);
    if (!base) { showKmaEmpty(alt ? alt.forK : k, token); return; }
    var url = base + (base.indexOf("?") === -1 ? "?" : "&") + "t=" + Date.now();
    var loader = new Image();
    loader.onload = function () {
      if (token !== viewer.token || viewer.kind !== "kma") return;
      img.src = url;
      img.hidden = false;
      viewerMsg("");
      var title = $("#cctvViewerTitle"), sub = $("#cctvViewerSub"), portal = $("#cctvViewerPortal");
      if (alt) {
        if (title) title.textContent = "📷 " + alt.forK.n + " · 인근 기상청 사진";
        if (sub) sub.textContent = "가장 가까운 기상청 ‘" + alt.k.n + "’ 지점 " + fmtKm(alt.km) +
          " · " + alt.forK.n + " 사진은 지금 기상청에서 제공되지 않음 · 약 10분 간격";
        if (portal) { portal.href = kmaDetailUrl(alt.k, alt.file); portal.textContent = "기상청에서 열기 ›"; }
      } else {
        if (title) title.textContent = "📷 " + k.n + " 기상청 최근 사진";
        if (sub) sub.textContent = [regionOf(k), "해양기상기후정보포털 · 최근 사진(약 10분 간격)"].filter(Boolean).join(" · ");
        if (portal) { portal.href = kmaDetailUrl(k, file); portal.textContent = "기상청에서 열기 ›"; }
        updateKmaAnchors(k.stn, file);
      }
    };
    loader.onerror = function () {
      if (token !== viewer.token || viewer.kind !== "kma") return;
      viewerMsg("사진을 불러오지 못했어요. 잠시 뒤 새로고침하거나 ‘기상청에서 열기’로 상세 페이지를 확인해 주세요.");
    };
    loader.src = url;
  }

  function showKmaEmpty(k, token) {
    if (token !== viewer.token || viewer.kind !== "kma") return;
    var img = $("#cctvViewerImg");
    if (img) { img.hidden = true; img.removeAttribute("src"); }
    viewerMsg("‘" + k.n + "’의 최근 사진이 지금은 기상청에서 제공되지 않아요.\n잠시 뒤 새로고침하거나 ‘기상청에서 열기’로 상세 페이지를 확인해 주세요.");
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = kmaDetailUrl(k, null); portal.textContent = "기상청에서 열기 ›"; }
  }

  function tryKmaNearby(k, token) {
    var cand = kmaNearbyList(k), i = 0;
    function next() {
      if (token !== viewer.token || viewer.kind !== "kma") return;
      if (i >= cand.length) { showKmaEmpty(k, token); return; }
      var c = cand[i++];
      kmaFetch(c.k).then(function (f) {
        if (token !== viewer.token || viewer.kind !== "kma") return;
        if (f) showKmaPhoto(c.k, f, token, { k: c.k, km: c.km, file: f, forK: k });
        else next();
      });
    }
    next();
  }

  function loadKmaFrame(k, force) {
    var token = ++viewer.token;
    var img = $("#cctvViewerImg");
    if (img) { img.hidden = true; img.removeAttribute("src"); }
    viewerMsg("기상청 최신 사진 불러오는 중…");
    var portal = $("#cctvViewerPortal");
    if (portal) { portal.href = kmaDetailUrl(k, kmaFileOf(k)); portal.textContent = "기상청에서 열기 ›"; }
    kmaFetch(k, force).then(function (file) {
      if (token !== viewer.token || viewer.kind !== "kma") return;
      if (file) showKmaPhoto(k, file, token, null);
      else tryKmaNearby(k, token);
    });
  }

  /* ---------------- sheet ---------------- */
  var current = null;

  function closeSheet(fromPop) {
    closeCoastViewer();
    var sheet = $("#cctvSheet");
    if (sheet) { sheet.hidden = true; sheet.classList.remove("kb-open"); }
    document.body.style.overflow = "";
    current = null;
    ui.tab = "near"; ui.coastRegion = ""; ui.roadRegion = ""; ui.roadCity = ""; ui.limit = 0; ui.query = ""; ui.filter = "all";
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
    closeCoastViewer();
    current = spot || (window.HJ && HJ.state ? HJ.state.spot : {}) || {};
    ui.tab = "near"; ui.coastRegion = ""; ui.limit = 0; ui.query = ""; ui.filter = "all";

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
    syncViewport();
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvSheet", closeSheet);
  }

  function init() {
    $$("[data-close]").forEach(function (b) {
      if (b.dataset.close === "cctvSheet") b.onclick = function () { closeSheet(); };
    });
    var sheet = $("#cctvSheet");
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    var v = $("#cctvViewer");
    if (v) v.addEventListener("click", function (e) { if (e.target === v) closeCoastViewer(); });
    var vc = $("#cctvViewerClose");
    if (vc) vc.onclick = function () { closeCoastViewer(); };
    var vr = $("#cctvViewerReload");
    if (vr) vr.onclick = function () {
      if (viewer.kind === "kma" && viewer.kma) { loadKmaFrame(viewer.kma, true); return; }
      if (viewer.kind === "khoa" && viewer.khoa) { loadKhoaStream(viewer.khoa); return; }
      if (viewer.kind === "kbs" && viewer.kbs) { loadKbsFrame(viewer.kbs); return; }
      if (viewer.kind === "pohang" && viewer.po) { loadPohangStream(viewer.po); return; }
      if (viewer.kind === "coast") { viewer.fallback = false; viewerMsg("최신 사진 불러오는 중…"); loadCoastFrame(); }
    };
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (v && !v.hidden) { closeCoastViewer(); return; }
      if (sheet && !sheet.hidden) closeSheet();
    });

    /* 모바일 소프트 키보드: visualViewport 높이에 시트를 맞춰 검색창·결과가 키보드에 가리지 않게 함 */
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleViewportSync);
      window.visualViewport.addEventListener("scroll", scheduleViewportSync);
    }
    window.addEventListener("resize", scheduleViewportSync);
    window.addEventListener("orientationchange", scheduleViewportSync);
    document.addEventListener("focusin", function (e) {
      if (e.target && e.target.id === "cctvSearch") scheduleViewportSync();
    });
    document.addEventListener("focusout", function (e) {
      if (e.target && e.target.id === "cctvSearch") scheduleViewportSync();
    });
  }

  var vvTimers = [];
  function scheduleViewportSync() {
    for (var i = 0; i < vvTimers.length; i++) clearTimeout(vvTimers[i]);
    vvTimers = [];
    syncViewport();
    [60, 180, 350].forEach(function (ms) { vvTimers.push(setTimeout(syncViewport, ms)); });
  }

  function syncViewport() {
    var root = document.documentElement;
    var vv = window.visualViewport;
    var full = window.innerHeight || root.clientHeight || 0;
    var h = vv ? vv.height : full;
    var top = vv ? vv.offsetTop : 0;
    if (!h || !isFinite(h)) return;
    root.style.setProperty("--vvh", Math.round(h) + "px");
    root.style.setProperty("--vvtop", Math.max(0, Math.round(top || 0)) + "px");
    layoutKbsFrame();
    var sheet = $("#cctvSheet");
    if (!sheet) return;
    if (sheet.hidden) { sheet.classList.remove("kb-open"); return; }
    var focused = document.activeElement && document.activeElement.id === "cctvSearch";
    var shrunk = !!(vv && full && full - h > 100);
    var shortVp = h < 560;
    var kb = shrunk || shortVp || !!(focused && window.innerWidth <= 700 && h < 640);
    sheet.classList.toggle("kb-open", kb);
  }

  window.HJ_CCTV = {
    openSheet: openSheet, close: closeSheet, links: links, queryFor: queryFor,
    matchBeach: matchBeach, beaches: BEACHES, regionOf: regionOf,
    openCoast: openCoastViewer, closeCoast: closeCoastViewer, coastImgUrl: coastImgUrl,
    openKhoa: openKhoaViewer, openKbs: openKbsViewer, openRoad: openRoadViewer, openPohang: openPohangViewer,
    liveOnlyCounts: { live: liveCount(), photo: photoCount() }, isPhotoSrc: isPhotoSrc,
    filterCounts: { all: allCount(), live: liveCount(), photo: photoCount() },
    get filter() { return ui.filter; },
    sources: { busan: BUSAN, kma: KMA, khoa: KHOA, kbs: KBS, knps: KNPS, jeju: JEJU, seogwipo: SEOGWIPO, yt: YT_LIVE, road: ROAD, pohang: POHANG },
    urlFor: { busan: busanUrl, kma: kmaDetailUrl, khoa: function (c) { return khoaUrl(c); }, kbs: kbsUrl, knps: knpsUrl }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
