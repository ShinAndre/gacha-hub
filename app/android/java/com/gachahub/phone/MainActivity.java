package com.gachahub.phone;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** One window with the pages of Gacha Hub in it. */
public final class MainActivity extends Activity {
    private interface Chosen {
        void with(Uri file) throws IOException;
    }

    private FrameLayout frame;
    private WebView web;
    private Files files;
    private Music music;
    private Server server;
    private Handler work;
    private final Map<Integer, Chosen> choices = new HashMap<>();
    private int lastChoice = 1;
    /** the person's own music that is playing */
    private String song;
    /** the line to the page; kept, or it would be closed when nothing refers to it any more */
    private WebMessagePort line;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // a page for a hand stays upright; a tablet turns
        boolean small = getResources().getConfiguration().smallestScreenWidthDp < 600;
        if (small) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        HandlerThread thread = new HandlerThread("calls");
        thread.start();
        work = new Handler(thread.getLooper());
        files = new Files(getFilesDir());
        music = new Music(this);
        server = new Server(getAssets(), files, new Pictures(files), music, () -> runOnUiThread(this::connect));

        PlayingService.onPause = () -> web.evaluateJavascript("window.phone && window.phone.pause()", null);

        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.ground));
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            pad(insets);
            return insets;
        });
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else frame.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        open();
    }

    /** The page stays clear of the bars of the system, of the camera and of the keyboard. */
    @SuppressWarnings("deprecation")
    private void pad(WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            frame.setPadding(i.left, i.top, i.right, i.bottom);
        } else {
            frame.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
        }
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // the size of the text is that of the pages: a larger one would break them
        s.setTextZoom(100);
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debug);
        web.setWebChromeClient(new WebChromeClient() {
            /** Without the address of the page, which says nothing to a person. */
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, which) -> result.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, which) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return server.answer(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = String.valueOf(url.getHost());
                boolean youtube = "https".equals(url.getScheme())
                        && (host.equals("youtube.com") || host.endsWith(".youtube.com"));
                if (!request.isForMainFrame()) {
                    return !(youtube || host.equals("www.youtube-nocookie.com") || url.toString().equals("about:blank"));
                }
                if (Server.HOST.equals(host)) return false;
                // a link of the player; nothing else can take the place of the pages
                if (youtube && request.hasGesture()) openExternal(url.toString());
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Android takes the memory back when it needs it: the pages start again
                keepPlaying(null);
                frame.removeView(view);
                view.destroy();
                open();
                return true;
            }
        });
        frame.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(Server.HOME);
    }

    /** Gives the page its line to this side: only the main page gets it, never a frame. */
    private void connect() {
        WebMessagePort[] ends = web.createWebMessageChannel();
        line = ends[0];
        line.setWebMessageCallback(new Calls(this, files, music), work);
        web.postWebMessage(new WebMessage("native", new WebMessagePort[] {ends[1]}), Uri.parse("https://" + Server.HOST));
    }

    void background(String colour) {
        runOnUiThread(() -> {
            int c = Color.parseColor(colour);
            frame.setBackgroundColor(c);
            boolean light = Color.luminance(c) > 0.4;
            if (Build.VERSION.SDK_INT >= 30) {
                int dark = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                getWindow().getInsetsController().setSystemBarsAppearance(light ? dark : 0, dark);
            }
        });
    }

    void openExternal(String address) {
        Uri url = Uri.parse(address);
        if (!"https".equals(url.getScheme())) return;
        runOnUiThread(() -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException e) {
                // a phone without a browser
            }
        });
    }

    void keepPlaying(String title) {
        runOnUiThread(() -> {
            song = title;
            Intent service = new Intent(this, PlayingService.class).putExtra(PlayingService.TITLE, title);
            if (title == null) {
                stopService(service);
                return;
            }
            // once: the music plays without the notification too
            if (Build.VERSION.SDK_INT >= 33 && !getPreferences(MODE_PRIVATE).getBoolean("asked", false)
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
                requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
            }
            try {
                startForegroundService(service);
            } catch (IllegalStateException e) {
                // started from the background: the song goes on as long as Android lets it
            }
        });
    }

    /** The notification of a song that started before the answer could not be shown. */
    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (song != null) keepPlaying(song);
    }

    // ---- choosing files ----

    private void choose(Intent intent, Calls.Later later, Chosen then) {
        runOnUiThread(() -> {
            int code = ++lastChoice;
            choices.put(code, file -> {
                if (file == null) later.done(null);
                else then.with(file);
            });
            try {
                startActivityForResult(intent, code);
            } catch (ActivityNotFoundException e) {
                choices.remove(code);
                later.done(null);
            }
        });
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        Chosen chosen = choices.remove(code);
        if (chosen == null) return;
        Uri file = result == RESULT_OK && data != null ? data.getData() : null;
        work.post(() -> {
            try {
                chosen.with(file);
            } catch (IOException | RuntimeException e) {
                try {
                    chosen.with(null);
                } catch (IOException impossible) {
                    // nothing was chosen: nothing to read
                }
            }
        });
    }

    void pickFolder(Calls.Later later) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        choose(intent, later, folder -> later.done(music.choose(folder)));
    }

    void openFile(Calls.Later later) {
        // some file managers do not know what a .json is
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        choose(intent, later, file -> {
            try (InputStream in = getContentResolver().openInputStream(file)) {
                later.done(new String(Files.readAll(in, 8 << 20), StandardCharsets.UTF_8));
            }
        });
    }

    void saveFile(String name, String text, Calls.Later later) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
        choose(intent, value -> later.done(value != null), file -> {
            try (OutputStream out = getContentResolver().openOutputStream(file, "wt")) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            later.done(true);
        });
    }

    // ---- going back ----

    @SuppressWarnings({"deprecation", "GestureBackNavigation"})
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("Boolean(window.phone && window.phone.back())", done -> {
            if (!"true".equals(done)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        PlayingService.onPause = () -> {};
        stopService(new Intent(this, PlayingService.class));
        web.destroy();
        work.getLooper().quitSafely();
        super.onDestroy();
    }
}
