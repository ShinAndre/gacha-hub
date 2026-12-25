package com.gachahub.phone;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Answers what the page asks to its own address, which exists nowhere: nothing of it goes on the network. */
final class Server {
    /** The identifier of the app: YouTube wants to know who shows its player. */
    static final String HOST = "com.gachahub.phone";
    static final String HOME = "https://" + HOST + "/index.html";

    private final AssetManager assets;
    private final Files files;
    private final Pictures pictures;
    private final Music music;
    private final Runnable hello;

    Server(AssetManager assets, Files files, Pictures pictures, Music music, Runnable hello) {
        this.assets = assets;
        this.files = files;
        this.pictures = pictures;
        this.music = music;
        this.hello = hello;
    }

    static WebResourceResponse answer(int status, String type, InputStream body, Map<String, String> headers) {
        headers.putIfAbsent("Cache-Control", "no-store");
        String reason = status == 200 ? "OK" : status == 206 ? "Partial Content" : "No";
        InputStream in = body == null ? new ByteArrayInputStream(new byte[0]) : body;
        String encoding = type.startsWith("text/") ? "utf-8" : null;
        return new WebResourceResponse(type, encoding, status, reason, headers, in);
    }

    private static WebResourceResponse no(int status) {
        return answer(status, "text/plain", null, new HashMap<>());
    }

    /** Null for the other sites: the WebView asks them itself. */
    WebResourceResponse answer(WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!HOST.equals(url.getHost())) return null;
        String path = url.getPath() == null ? "/" : url.getPath();
        if (!request.getMethod().equals("GET")) return no(405);
        switch (path) {
            case "/_img":
                return picture(url.getQueryParameter("src"));
            case "/_clip":
                return url.getQueryParameter("src") == null ? no(404) : Net.clip(url.getQueryParameter("src"));
            case "/_music":
                return music.play(String.valueOf(url.getQueryParameter("path")), header(request, "range"));
            default:
        }
        if (path.startsWith("/_")) {
            // a frame of another site could ask, but not with a header of its own
            if (!"1".equals(header(request, "x-hub"))) return no(403);
            if (path.equals("/_hello")) {
                hello.run();
                return no(200);
            }
            if (path.equals("/_net")) {
                return Net.ask(String.valueOf(url.getQueryParameter("url")), request.getRequestHeaders());
            }
            if (path.equals("/_file")) return saved(String.valueOf(url.getQueryParameter("path")));
            return no(404);
        }
        try {
            Map<String, String> headers = new HashMap<>();
            // every version has its own names for these
            if (path.startsWith("/assets/")) headers.put("Cache-Control", "max-age=31536000, immutable");
            String name = path.equals("/") ? "/index.html" : path;
            return answer(200, typeOf(name), assets.open("www" + name), headers);
        } catch (IOException e) {
            return no(404);
        }
    }

    private static String header(WebResourceRequest request, String name) {
        for (Map.Entry<String, String> h : request.getRequestHeaders().entrySet()) {
            if (h.getKey().equalsIgnoreCase(name)) return h.getValue();
        }
        return null;
    }

    private WebResourceResponse picture(String address) {
        File file = address == null ? null : pictures.get(address);
        if (file == null) return no(404);
        try {
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "max-age=3600");
            return answer(200, Pictures.typeOf(file), new FileInputStream(file), headers);
        } catch (IOException e) {
            return no(404);
        }
    }

    private WebResourceResponse saved(String path) {
        try {
            File file = files.at(path);
            if (!file.isFile()) return no(404);
            return answer(200, "application/json", new FileInputStream(file), new HashMap<>());
        } catch (IOException e) {
            return no(500);
        }
    }

    private static String typeOf(String name) {
        switch (name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "jpg": return "image/jpeg";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "mp3": return "audio/mpeg";
            default: return "application/octet-stream";
        }
    }
}
