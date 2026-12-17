package com.homeform.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.ValueCallback;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String APP_ASSET_HOST = "appassets.androidplatform.net";
    private static final String REMOTE_HOST = "2073780257-star.github.io";
    private static final String REMOTE_PATH = "/liang-zhengwei-portfolio/homeform/";
    private static final String REMOTE_URL = "https://2073780257-star.github.io/liang-zhengwei-portfolio/homeform/";
    private static final String LOCAL_URL = "https://appassets.androidplatform.net/assets/index.html";
    private static final int HOMEFORM_LIME = Color.rgb(210, 245, 59);
    private static final int REQUEST_CAMERA_PERMISSION = 7201;
    private static final int REQUEST_AVATAR_IMAGE = 7202;
    private WebView webView;
    private NativeVoice nativeVoice;
    private PermissionRequest pendingCameraRequest;
    private ValueCallback<Uri[]> pendingImageChooser;
    private boolean usingLocalFallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        nativeVoice = new NativeVoice(this, webView);
        webView.setBackgroundColor(Color.rgb(245, 246, 240));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " " + appVersionAgent());
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                WebResourceResponse bundled = bundledResource(request.getUrl());
                if (bundled != null) return bundled;
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                Uri uri = Uri.parse(url);
                WebResourceResponse bundled = bundledResource(uri);
                return bundled != null ? bundled : assetLoader.shouldInterceptRequest(uri);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame() && !usingLocalFallback && isRemoteHomeform(request.getUrl())) {
                    usingLocalFallback = true;
                    view.loadUrl(LOCAL_URL + "?source=android");
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return openOutsideAppIfNeeded(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openOutsideAppIfNeeded(Uri.parse(url));
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (pendingImageChooser != null) pendingImageChooser.onReceiveValue(null);
                pendingImageChooser = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*");
                try {
                    startActivityForResult(intent, REQUEST_AVATAR_IMAGE);
                } catch (ActivityNotFoundException error) {
                    pendingImageChooser.onReceiveValue(null);
                    pendingImageChooser = null;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCameraRequest == request) pendingCameraRequest = null;
            }
        });

        setContentView(webView, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (openAuthCallback(getIntent())) return;
        if (savedInstanceState != null && webView.restoreState(savedInstanceState) != null) {
            return;
        }
        webView.loadUrl(REMOTE_URL + "?source=android&launch=" + System.currentTimeMillis());
    }

    private WebResourceResponse bundledResource(Uri uri) {
        if (!isRemoteHomeform(uri) || uri.getPath() == null) return null;
        String relative = uri.getPath().substring(REMOTE_PATH.length());
        boolean runtime = relative.startsWith("pose-runtime-0.5.1675469404/");
        boolean image = "3".equals(uri.getQueryParameter("v")) &&
                relative.matches("assets/(coach|coach-male|character-(squat|lunge|pushup|plank))\\.png");
        if (!runtime && !image) return null;
        if (runtime && !relative.matches("pose-runtime-0\\.5\\.1675469404/pose[A-Za-z0-9_.-]+")) return null;
        String mime = relative.endsWith(".js") ? "application/javascript"
                : relative.endsWith(".wasm") ? "application/wasm"
                : relative.endsWith(".png") ? "image/png" : "application/octet-stream";
        try {
            return new WebResourceResponse(mime, null, 200, "OK",
                    Collections.singletonMap("Cache-Control", "public, max-age=31536000, immutable"),
                    getAssets().open(relative));
        } catch (IOException ignored) { return null; }
    }

    private String appVersionAgent() {
        String version = "0.0.0";
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException ignored) {}
        boolean debug = (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        return "HOMEFORMAndroid/" + version + " HOMEFORMBuild/" + (debug ? "debug" : "release");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_AVATAR_IMAGE || pendingImageChooser == null) return;
        Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
        boolean image = uri != null && "content".equals(uri.getScheme())
                && getContentResolver().getType(uri) != null
                && getContentResolver().getType(uri).startsWith("image/");
        pendingImageChooser.onReceiveValue(image ? new Uri[]{uri} : null);
        pendingImageChooser = null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openAuthCallback(intent);
    }

    private boolean openAuthCallback(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        if (uri == null || !"com.homeform.app".equals(uri.getScheme())
                || !"auth-callback".equals(uri.getHost())) return false;
        String code = uri.getQueryParameter("code");
        if (code == null || code.isEmpty()) {
            Toast.makeText(this, "验证链接无效或已过期，请重新申请", Toast.LENGTH_LONG).show();
            return false;
        }
        Uri destination = Uri.parse(REMOTE_URL).buildUpon()
                .appendQueryParameter("source", "android")
                .appendQueryParameter("code", code).build();
        setIntent(new Intent(this, MainActivity.class));
        webView.loadUrl(destination.toString());
        return true;
    }

    private void configureSystemBars() {
        Window window = getWindow();
        window.setStatusBarColor(HOMEFORM_LIME);
        window.setNavigationBarColor(Color.rgb(245, 246, 240));
        int flags = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            flags |= android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        window.getDecorView().setSystemUiVisibility(flags);
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        Uri origin = request.getOrigin();
        boolean trustedOrigin = origin != null && (
                ("https".equals(origin.getScheme()) && APP_ASSET_HOST.equals(origin.getHost()))
                || ("https".equals(origin.getScheme()) && REMOTE_HOST.equals(origin.getHost())));
        boolean asksForCamera = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                asksForCamera = true;
            } else {
                request.deny();
                return;
            }
        }
        if (!trustedOrigin || !asksForCamera) {
            request.deny();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            return;
        }
        if (pendingCameraRequest != null) pendingCameraRequest.deny();
        pendingCameraRequest = request;
        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA_PERMISSION);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_CAMERA_PERMISSION) return;
        PermissionRequest request = pendingCameraRequest;
        pendingCameraRequest = null;
        if (request == null) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED && !isFinishing()) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            request.deny();
            Toast.makeText(this, "需要摄像头权限才能进行动作识别", Toast.LENGTH_LONG).show();
        }
    }

    private boolean openOutsideAppIfNeeded(Uri uri) {
        if (uri != null && (("https".equals(uri.getScheme()) && APP_ASSET_HOST.equals(uri.getHost())) || isRemoteHomeform(uri))) return false;
        if (uri == null || !("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))) {
            return true;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, "没有可打开此链接的浏览器", Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    private boolean isRemoteHomeform(Uri uri) {
        return uri != null
                && "https".equals(uri.getScheme())
                && REMOTE_HOST.equals(uri.getHost())
                && uri.getPath() != null
                && uri.getPath().startsWith(REMOTE_PATH);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (nativeVoice != null) nativeVoice.stop();
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (nativeVoice != null) { nativeVoice.close(); nativeVoice = null; }
        if (pendingImageChooser != null) {
            pendingImageChooser.onReceiveValue(null);
            pendingImageChooser = null;
        }
        if (pendingCameraRequest != null) {
            pendingCameraRequest.deny();
            pendingCameraRequest = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
