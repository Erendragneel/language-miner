package io.github.erendragneel.languageminer;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

public final class MainActivity extends ComponentActivity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String START = ORIGIN + "/assets/index.html";
    private WebView web;
    private PlayBilling billing;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingExport;
    private final ActivityResultLauncher<String[]> importFile = registerForActivityResult(
        new ActivityResultContracts.OpenDocument(), uri -> {
            if (fileCallback != null) { fileCallback.onReceiveValue(uri == null ? null : new Uri[]{uri}); fileCallback = null; }
        });
    private final ActivityResultLauncher<String> exportFile = registerForActivityResult(
        new ActivityResultContracts.CreateDocument("application/json"), uri -> {
            String json = pendingExport; pendingExport = null;
            if (uri == null || json == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new java.io.IOException("No output stream");
                out.write(json.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Backup saved", Toast.LENGTH_SHORT).show();
            } catch (Exception error) { showMessage("Backup was not saved. Your game progress is still on this device."); }
        });

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16, 21, 34));
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 21, 34));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        WindowCompat.getInsetsController(getWindow(), root).setAppearanceLightNavigationBars(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // User-selected JSON backups only.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setGeolocationEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClientCompat() {
            @Override public void onPageFinished(WebView view, String url) {
                if (isLocal(Uri.parse(url)) && billing != null) billing.emit();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse local = isLocal(request.getUrl()) ? loader.shouldInterceptRequest(request.getUrl()) : null;
                if (local != null) return local;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view); view.destroy(); web = null;
                new AlertDialog.Builder(MainActivity.this).setTitle("Reopen Language Miner")
                    .setMessage("The game display stopped. Your saved progress is still on this device.")
                    .setPositiveButton("Reopen", (dialog, which) -> recreate()).setCancelable(false).show();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                importFile.launch(new String[]{"application/json", "text/plain", "application/octet-stream"});
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("OK", (d, w) -> result.confirm()).setOnCancelListener(d -> result.cancel()).show(); return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("Continue", (d, w) -> result.confirm()).setNegativeButton("Cancel", (d, w) -> result.cancel()).setOnCancelListener(d -> result.cancel()).show(); return true;
            }
        });
        web.addJavascriptInterface(new BackupBridge(), "LanguageMinerAndroid");
        billing = new PlayBilling(this, json -> {
            if (web != null) web.evaluateJavascript("window.LanguageMinerPlayBilling?.receive(" + json + ")", null);
        });
        web.setDownloadListener((url, agent, disposition, mime, length) -> {
            if (url.startsWith("blob:" + ORIGIN)) web.evaluateJavascript("fetch(" + JSONObject.quote(url) + ").then(r=>r.text()).then(t=>LanguageMinerAndroid.saveBackup(t)).catch(()=>alert('Backup could not be prepared.'))", null);
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (web == null) { finish(); return; }
                web.evaluateJavascript("Boolean(window.LanguageMinerPlay?.back?.())", handled -> {
                    if ("true".equals(handled)) return;
                    if (web.canGoBack()) web.goBack();
                    else new AlertDialog.Builder(MainActivity.this).setTitle("Close Language Miner?").setMessage("Your progress is saved on this device.").setPositiveButton("Close", (d,w) -> finish()).setNegativeButton("Keep playing", null).show();
                });
            }
        });
        web.loadUrl(START);
    }
    private boolean isLocal(Uri uri) { return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost()) && uri.getPath() != null && uri.getPath().startsWith("/assets/"); }
    private void showMessage(String message) { runOnUiThread(() -> new AlertDialog.Builder(this).setMessage(message).setPositiveButton("OK", null).show()); }
    private final class BackupBridge {
        @JavascriptInterface public void updatePracticeStreak(String json) {
            runOnUiThread(() -> PracticeStreakWidget.updateSnapshot(MainActivity.this, json));
        }
        @JavascriptInterface public void clearPracticeStreak() {
            runOnUiThread(() -> PracticeStreakWidget.clearSnapshot(MainActivity.this));
        }
        @JavascriptInterface public void billingRefresh() { runOnUiThread(() -> billing.refresh()); }
        @JavascriptInterface public void billingBuy(String product) { runOnUiThread(() -> billing.buy(product)); }
        @JavascriptInterface public void billingManage() { runOnUiThread(() -> billing.manage()); }
        @JavascriptInterface public void saveBackup(String json) {
            if (json == null || json.length() > 16 * 1024 * 1024) { showMessage("Backup exceeds the 16 MB limit."); return; }
            try { new JSONObject(json); } catch (Exception error) { showMessage("Only JSON game backups can be saved."); return; }
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                pendingExport = json;
                exportFile.launch("language-miner-backup.json");
            });
        }
    }
    @Override protected void onPause() { if (web != null) { web.evaluateJavascript("window.LanguageMinerPlay?.save?.();window.LanguageMinerPronunciation?.cancel();window.LanguageMinerMusic?.engine.halt(true);document.querySelectorAll('audio,video').forEach(m=>m.pause())", null); web.onPause(); } super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); if (billing != null) billing.refresh(); PracticeStreakWidget.refreshAll(this); }
    @Override protected void onDestroy() { if (billing != null) billing.close(); if (fileCallback != null) fileCallback.onReceiveValue(null); if (web != null) { web.removeJavascriptInterface("LanguageMinerAndroid"); web.destroy(); } super.onDestroy(); }
}
