/* 스마트 가계부 Android 앱(Capacitor) 전용 보조 스크립트.
   일반 웹 브라우저에서는 아무 동작도 하지 않으며, 앱에서만 뒤로가기 버튼을
   네이티브 앱처럼 동작시킵니다(열린 시트/모달 닫기 → 홈 탭 → 앱 종료). */
(function () {
  'use strict';
  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;

  function visible(id) {
    var el = document.getElementById(id);
    return !!(el && !el.classList.contains('hidden'));
  }
  function click(sel) {
    var el = document.querySelector(sel);
    if (el) { el.click(); return true; }
    return false;
  }
  function handleBack() {
    if (visible('smsOverlay')) return click('#smsOverlay [data-action="sms-close"]');
    if (visible('modalOverlay')) {
      var ov = document.getElementById('modalOverlay');
      if (ov && ov.dataset.dismissible !== '0') { ov.click(); return true; }
      return click('#modalCard [data-action="modal-close"]') || true;
    }
    if (visible('sheetOverlay')) return click('#quickSheet [data-action="sheet-close"]');
    var activeTab = document.querySelector('.tabbar .tab.active');
    if (!activeTab || activeTab.dataset.view !== 'home') {
      return click('.tabbar .tab[data-view="home"]');
    }
    return false;
  }

  var bound = false;
  function bindBackButton() {
    if (bound) return;
    var App = Cap.Plugins && Cap.Plugins.App;
    if (!App || typeof App.addListener !== 'function') return;
    bound = true;
    App.addListener('backButton', function () {
      if (!handleBack() && typeof App.exitApp === 'function') App.exitApp();
    });
  }
  bindBackButton();
  document.addEventListener('DOMContentLoaded', bindBackButton);
  window.addEventListener('load', bindBackButton);
})();
