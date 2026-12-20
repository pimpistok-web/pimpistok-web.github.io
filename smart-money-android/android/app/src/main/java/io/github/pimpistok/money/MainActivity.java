package io.github.pimpistok.money;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.GeolocationPermissions;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * 스마트 가계부 v3.3.0 Android 브리지.
 *
 * · v3.3.0: super.onCreate() 전에 AppTheme.NoActionBar를 적용하고 ActionBar를 숨겨
 *   API 31+ Theme.SplashScreen 테마에서 남던 네이티브 ActionBar / 찌그러진 splash 배경을 제거.
 *   (Capacitor BridgeActivity 가 super.onCreate() 이후에야 테마를 바꾸는 문제 + Theme.SplashScreen 상속 문제)
 * · 「📍 내 위치」 버튼이 Android WebView 의 navigator.geolocation 을 호출하면
 *   WebChromeClient.onGeolocationPermissionsShowPrompt 가 불린다.
 *   권한이 아직 없으면 Android 시스템의 「위치 권한 허용」 대화상자를 띄우고,
 *   사용자가 허용한 뒤에만 WebView 지오로케이션을 승인한다.
 */
public class MainActivity extends BridgeActivity {

    private static final int LOCATION_PERMISSION_REQUEST = 4821;
    private static final int APP_BACKGROUND = Color.parseColor("#F2F4F6");

    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 반드시 super.onCreate() 전에: API 31+ Theme.SplashScreen 의 ActionBar 상속 차단
        setTheme(R.style.AppTheme_NoActionBar);
        super.onCreate(savedInstanceState);
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }
        if (getActionBar() != null) {
            getActionBar().hide();
        }
        if (getWindow() != null) {
            getWindow().getDecorView().setBackgroundColor(APP_BACKGROUND);
        }
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }
        bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                pendingGeoOrigin = origin;
                pendingGeoCallback = callback;
                ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[] {
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                    },
                    LOCATION_PERMISSION_REQUEST
                );
            }
        });
    }

    private boolean hasLocationPermission() {
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == LOCATION_PERMISSION_REQUEST) {
            boolean granted = hasLocationPermission();
            GeolocationPermissions.Callback callback = pendingGeoCallback;
            String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            if (callback != null) {
                callback.invoke(origin, granted, false);
            }
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }
}
