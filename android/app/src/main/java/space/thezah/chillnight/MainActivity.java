package space.thezah.chillnight;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** A small, HTTPS-only shell. All gameplay updates come from the production site. */
public final class MainActivity extends Activity {
    private static final int MICROPHONE = 41;
    private FrameLayout root;
    private WebView web;
    private LinearLayout cover;
    private TextView status;
    private TextView help;
    private ProgressBar progress;
    private Button retry;
    private PermissionRequest pendingMicrophone;
    private Boolean microphoneDecision;
    private boolean pageFailed;
    private boolean foreground;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(7, 10, 18));
        setContentView(root);
        createWebView();
        createCover();
        // Keep interactive controls out of display cutouts in landscape.
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 28 && insets.getDisplayCutout() != null) {
                android.view.DisplayCutout cutout = insets.getDisplayCutout();
                view.setPadding(cutout.getSafeInsetLeft(), cutout.getSafeInsetTop(),
                    cutout.getSafeInsetRight(), cutout.getSafeInsetBottom());
            } else view.setPadding(0, 0, 0, 0);
            return insets;
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::confirmExit);
        }
        loadGame();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(7, 10, 18));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ChillNightAndroid/1.0.0");
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (OriginPolicy.isGame(url)) return false;
                if (request.isForMainFrame()) openBrowser(url);
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageFailed = false;
                showLoading();
                denyPendingMicrophone();
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!pageFailed && OriginPolicy.isGame(url)) cover.setVisibility(View.GONE);
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showFailure();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showFailure();
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                showFailure();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                denyPendingMicrophone();
                root.removeView(view);
                view.destroy();
                createWebView();
                showFailure();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) { progress.setProgress(value); }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> requestMicrophone(request));
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingMicrophone == request) { pendingMicrophone = null; microphoneDecision = null; }
            }
        });
        web.setDownloadListener((url, userAgent, disposition, mime, size) -> openBrowser(url));
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
    }

    private void createCover() {
        cover = new LinearLayout(this);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.CENTER);
        cover.setPadding(dp(24), dp(16), dp(24), dp(16));
        cover.setBackgroundColor(Color.rgb(7, 10, 18));
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        icon.setContentDescription(getString(R.string.app_name));
        cover.addView(icon, new LinearLayout.LayoutParams(dp(84), dp(84)));
        TextView title = new TextView(this);
        title.setText(R.string.brand_title);
        title.setTextColor(Color.rgb(255, 225, 179));
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        cover.addView(title);
        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setPadding(0, dp(10), 0, dp(10));
        status.setGravity(Gravity.CENTER);
        cover.addView(status);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        cover.addView(progress, new LinearLayout.LayoutParams(dp(220), dp(4)));
        help = new TextView(this);
        help.setText(R.string.network_help);
        help.setTextColor(Color.LTGRAY);
        help.setGravity(Gravity.CENTER);
        cover.addView(help);
        retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> loadGame());
        cover.addView(retry);
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    }

    private void loadGame() { pageFailed = false; showLoading(); web.loadUrl(OriginPolicy.GAME_URL); }

    private void showLoading() {
        if (cover == null) return;
        status.setText(R.string.loading);
        progress.setProgress(0);
        progress.setVisibility(View.VISIBLE);
        help.setVisibility(View.GONE);
        retry.setVisibility(View.GONE);
        cover.setVisibility(View.VISIBLE);
    }

    private void showFailure() {
        pageFailed = true;
        status.setText(R.string.unavailable);
        progress.setVisibility(View.GONE);
        help.setVisibility(View.VISIBLE);
        retry.setVisibility(View.VISIBLE);
        cover.setVisibility(View.VISIBLE);
        denyPendingMicrophone();
    }

    private void openBrowser(String url) {
        if (!OriginPolicy.isExternalWeb(url)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) { /* A browser is optional. */ }
    }

    private void requestMicrophone(PermissionRequest request) {
        // Never grant camera, MIDI, or future WebView resources implicitly.
        String[] resources = request.getResources();
        if (!foreground || !OriginPolicy.isGame(request.getOrigin().toString())
            || !OriginPolicy.isGame(web.getUrl()) || resources.length != 1
            || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])) {
            request.deny();
            return;
        }
        denyPendingMicrophone();
        pendingMicrophone = request;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            resolveMicrophone(true);
        } else requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MICROPHONE);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == MICROPHONE) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            // Some devices pause the Activity for the OS permission dialog.
            // Resolve after resume rather than rejecting an approval during that pause.
            if (foreground) resolveMicrophone(granted);
            else microphoneDecision = granted;
        }
    }

    private void resolveMicrophone(boolean granted) {
        microphoneDecision = null;
        PermissionRequest request = pendingMicrophone;
        pendingMicrophone = null;
        if (request == null) return;
        if (granted && foreground && OriginPolicy.isGame(web.getUrl())
            && OriginPolicy.isGame(request.getOrigin().toString())) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else request.deny();
    }

    private void denyPendingMicrophone() {
        microphoneDecision = null;
        if (pendingMicrophone != null) { pendingMicrophone.deny(); pendingMicrophone = null; }
    }

    private void confirmExit() {
        new AlertDialog.Builder(this).setTitle(R.string.exit_title).setMessage(R.string.exit_message)
            .setPositiveButton(R.string.exit, (dialog, which) -> finish())
            .setNegativeButton(R.string.stay, null).show();
    }

    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation") // API 33+ uses the dispatcher registered in onCreate; this is the API 26-32 fallback.
    @Override public void onBackPressed() { confirmExit(); }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override public void onResume() {
        super.onResume();
        foreground = true;
        if (web != null) { web.onResume(); notifyWeb("foreground"); }
        if (microphoneDecision != null) resolveMicrophone(microphoneDecision);
    }

    @Override public void onPause() {
        foreground = false;
        if (web != null) { notifyWeb("background"); web.onPause(); }
        // Keep networking timers available: a multiplayer host must not freeze the room.
        super.onPause();
    }

    private void notifyWeb(String state) {
        if (OriginPolicy.isGame(web.getUrl()))
            web.evaluateJavascript("window.dispatchEvent(new Event('chillnight:" + state + "'))", null);
    }

    @Override public void onDestroy() {
        denyPendingMicrophone();
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
