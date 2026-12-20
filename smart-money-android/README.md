# 스마트 가계부 · 차계부 v3.3.0 — Android (Capacitor)

`apps/money-web/`(https://pimpistok-web.github.io/money/)의 v3.3.0 웹 앱(5개 카테고리 정비·점검표 · 수리 일지(가계부 지출 ID 연동) · 정기/종합검사 D-Day 카드 & 공식 바로가기 · `schema 321 → 330` 무손실 마이그레이션 + v3.2.1 5차종 평균·보수적 기본 교체주기 + v3.2.0 기능·위치 권한 포함)을 **Capacitor 8**으로 감싼 안드로이드 앱 프로젝트입니다.
**v3.3.0 변경:** 5개 카테고리 점검표(97항목, 5차종 필터링 · 양호/주의/정비필요/미점검 · 메모 · 수리 일지 프리필) · 수리 일지 CRUD/검색·필터 + 가계부 지출 중복 방지 ID 연동 · 정기/종합검사 D-Day(30일/7일/오늘/만료 경고) + 사이버검사소·자동차리콜센터·자동차365 공식 링크. Android 안전화: `MainActivity` 테마를 **`AppTheme.NoActionBar`**로 바꿔 API 31+ `Theme.SplashScreen` 잔류 ActionBar를 제거하고, `styles.xml` 3개 테마 모두 `windowActionBar=false`·`windowNoTitle=true`·`android:background`를 색상으로 지정해 찌그러진 `splash.png` 배경을 없앴습니다. `capacitor.config.json`의 `SplashScreen.launchShowDuration: 0`으로 플러그인 스플래시 경로를 끄고, SystemBars `insetsHandling: "css"`·`viewport-fit=cover`는 유지(웹 CSS는 `env(safe-area-inset-*)`만 사용하고 플러그인이 주입하는 `--safe-area-inset-*`는 사용하지 않으며, WebView 140+ 패스스루 / 이하 네이티브 패딩 분기로 이중 가산 없음). 위치 권한(`ACCESS_FINE_LOCATION`·`ACCESS_COARSE_LOCATION`, `MainActivity.onGeolocationPermissionsShowPrompt`) 그대로 유지.
웹 자산을 APK 안에 통째로 번들(`www/` → `android/app/src/main/assets/public`)하므로 **브라우저 주소창 없이** 네이티브 앱처럼 열리고 **오프라인에서도 동작**합니다.

| 항목 | 값 |
|---|---|
| 앱 이름 | 스마트 가계부 |
| 패키지 ID (applicationId) | `io.github.pimpistok.money` |
| 버전 | `3.3.0` (`versionCode 330`) — 2026-12-21 v3.3.0 점검표·수리 일지·검사 D-Day + v3.2.1·v3.2.0 기능 전체 반영 |
| 테마 | v3.3.0 밝은 라이트(#F2F4F6) 고정 — 첫 실행 시 라이트, 상태바/배경 모두 #F2F4F6, ActionBar 없음 |
| 아이콘 | `icon-512.png`에서 생성한 레거시(mipmap-*) + 어댑티브(그라데이션 배경 + 차·지갑 전경) 아이콘 |
| 스플래시 | `AppTheme.NoActionBar` + #F2F4F6 배경 (플러그인 스플래시 비활성, `splash.png` 배경 참조 없음) |
| 네이티브 기능 | Android 하드웨어 뒤로가기(열린 시트/모달 닫기 → 홈 → 종료), 시스템 바 라이트 스타일, **위치 권한**(`ACCESS_FINE_LOCATION`·`ACCESS_COARSE_LOCATION`, `MainActivity.onGeolocationPermissionsShowPrompt` → Android 시스템 권한 대화상자) |

## 폴더 구조

```
smart-money-android/
├─ package.json / package-lock.json   # Capacitor 8.7.1 + @capacitor/app, @capacitor/splash-screen
├─ capacitor.config.json              # appId, appName, SystemBars(LIGHT), SplashScreen(비활성 launchShowDuration 0) 설정
├─ www/                               # 웹 앱 번들 (apps/money-web 복사 + assets/capacitor-extras.js)
├─ android/                           # Capacitor Android 프로젝트 (패치 완료)
└─ README.md
```

워크플로 정의는 `ci/build-apk.yml`에 있습니다. GitHub 연결(GitHub App)에 `workflows` 권한이 없어 저장소 루트 `.github/workflows/`로 직접 푸시할 수 없을 때는 이 파일을 루트 `.github/workflows/smart-money-apk.yml`로 복사해 커밋하면 됩니다. 워크플로는 `ubuntu-latest`에서 JDK 21 + Node 22 + Android SDK(platform 36)로 빌드합니다.

## 빌드 (GitHub Actions)

`main`에 `smart-money-android/**` 변경이 푸시되거나 **Actions → 스마트 가계부 Android APK 빌드 → Run workflow**로 실행합니다.

1. `npm ci` → `npx cap sync android`
2. `./gradlew assembleDebug` → `smart-money-v3.3.0.apk` (디버그 서명, 바로 설치 가능)
3. Actions 아티팩트 업로드 + GitHub Release `v3.3.0-android`에 첨부

### 1탭 다운로드 주소

```
https://github.com/pimpistok-web/pimpistok-web.github.io/releases/download/v3.3.0-android/smart-money-v3.3.0.apk
```

- 미러(저장소에 포함된 `release/smart-money-v3.3.0.apk`, GitHub Pages): https://pimpistok-web.github.io/smart-money-android/release/smart-money-v3.3.0.apk

### 안드로이드 설치 (3단계)

1. 위 주소를 폰에서 눌러 **파일 받기**
2. 다운로드 알림/파일 앱에서 **스마트 가계부** APK **설치**
3. "출처를 알 수 없는 앱" 안내가 뜨면 **허용** 후 설치 완료 → 홈 화면에 생긴 **스마트 가계부** 아이콘으로 실행

## 서명 안내

- 지금 배포되는 APK는 **디버그 서명**이라 테스트 설치에는 문제없지만 Play Store에는 올릴 수 없습니다.
- Play Store용 서명된 `.aab`는 저장소 **Settings → Secrets and variables → Actions**에 아래 4개를 넣으면 워크플로가 자동으로 `bundleRelease`를 실행해 `smart-money-v3.3.0.aab`를 아티팩트·Release에 올립니다.

| Secret | 내용 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 릴리스 키스토어 파일을 base64로 인코딩한 값 |
| `ANDROID_KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
| `ANDROID_KEY_ALIAS` | 키 별칭 (예: `smartmoney`) |
| `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

키스토어 생성 예시:

```bash
keytool -genkeypair -v -keystore release.keystore -alias smartmoney -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.keystore > release.keystore.b64
gh secret set ANDROID_KEYSTORE_BASE64 -R pimpistok-web/pimpistok-web.github.io < release.keystore.b64
gh secret set ANDROID_KEYSTORE_PASSWORD -R pimpistok-web/pimpistok-web.github.io
gh secret set ANDROID_KEY_ALIAS -R pimpistok-web/pimpistok-web.github.io
gh secret set ANDROID_KEY_PASSWORD -R pimpistok-web/pimpistok-web.github.io
```

## 웹 앱 업데이트 시

`www/`는 `apps/money-web/`의 사본에 앱 전용 `assets/capacitor-extras.js`와 `index.html` 마지막의 스크립트 한 줄을 더한 것입니다.
웹 앱을 고친 뒤에는 `apps/money-web/`을 `smart-money-android/www/`로 다시 복사하고, `capacitor-extras.js`와 `<script src="assets/capacitor-extras.js?v=3.3.0"></script>` 한 줄을 다시 넣은 다음 버전(`package.json`, `android/app/build.gradle`의 `versionCode`/`versionName`, 워크플로의 태그)을 올려 푸시합니다.

## 로컬 빌드 (참고)

JDK 21 + Android SDK(platform 36) + Node 22가 필요합니다.

```bash
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug     # android/app/build/outputs/apk/debug/app-debug.apk
cd android && ./gradlew bundleRelease     # 서명 환경변수가 있을 때만 서명됨
```
