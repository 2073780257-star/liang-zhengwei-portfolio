package com.homeform.app;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.UUID;

final class NativeVoice {
    private final Context context;
    private final WebView view;
    private TextToSpeech engine;
    private boolean ready;
    private boolean closed;
    private String pending;
    private JavaScriptReplyProxy reply;

    NativeVoice(Context context, WebView view) {
        this.context = context.getApplicationContext();
        this.view = view;
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(view, "homeformTts", new HashSet<>(Arrays.asList(
                    "https://2073780257-star.github.io",
                    "https://appassets.androidplatform.net")),
                    (webView, message, origin, mainFrame, proxy) -> {
                        if (!mainFrame || !trusted(webView.getUrl())) return;
                        try {
                            JSONObject data = new JSONObject(message.getData());
                            reply = proxy;
                            String action = data.optString("action");
                            if ("stop".equals(action)) { stop(); return; }
                            if (!"speak".equals(action)) return;
                            String text = data.optString("text").trim();
                            if (text.isEmpty() || text.length() > 240) return;
                            pending = text;
                            if (ready) speakPending();
                            else if (engine == null) initialize();
                            else report("initializing");
                        } catch (Exception ignored) { report("unavailable"); }
                    });
        }
    }

    private static boolean trusted(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme())) return false;
        return ("2073780257-star.github.io".equals(uri.getHost()) && uri.getPath() != null
                && uri.getPath().startsWith("/liang-zhengwei-portfolio/homeform/"))
                || ("appassets.androidplatform.net".equals(uri.getHost()) && uri.getPath() != null
                && uri.getPath().startsWith("/assets/"));
    }

    private void initialize() {
        try {
            engine = new TextToSpeech(context, status -> view.post(() -> {
                if (closed || engine == null) return;
                if (status != TextToSpeech.SUCCESS ||
                        engine.setLanguage(Locale.SIMPLIFIED_CHINESE) < TextToSpeech.LANG_AVAILABLE) {
                    pending = null;
                    engine.shutdown();
                    engine = null;
                    report("unavailable");
                    return;
                }
                engine.setSpeechRate(1.0f);
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { view.post(() -> report("speaking")); }
                    @Override public void onDone(String id) { view.post(() -> report("done")); }
                    @Override public void onError(String id) { view.post(() -> report("unavailable")); }
                });
                ready = true;
                speakPending();
            }));
            report("initializing");
        } catch (Exception ignored) { report("unavailable"); }
    }

    private void speakPending() {
        if (!ready || pending == null || engine == null) return;
        String text = pending;
        pending = null;
        if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), UUID.randomUUID().toString())
                == TextToSpeech.ERROR) report("unavailable");
    }

    private void report(String status) {
        if (!closed && reply != null && trusted(view.getUrl())) {
            try { reply.postMessage(status); } catch (Exception ignored) {}
        }
    }

    void stop() {
        pending = null;
        if (engine != null) engine.stop();
    }

    void close() {
        closed = true;
        stop();
        if (engine != null) { engine.shutdown(); engine = null; }
        reply = null;
    }
}
