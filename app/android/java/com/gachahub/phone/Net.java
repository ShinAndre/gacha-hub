package com.gachahub.phone;

import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/** Requests to the sources. The engine follows redirects, waits and tries again by itself (src/main/http.ts). */
final class Net {
    static final String USER_AGENT = "GachaHub/0.1 (personal use)";
    private static final String[] GIVEN = {"location", "retry-after", "content-length", "content-type"};

    private Net() {}

    static HttpURLConnection open(URL url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(20_000);
        c.setReadTimeout(60_000);
        c.setRequestProperty("User-Agent", USER_AGENT);
        c.setRequestProperty("Accept", "*/*");
        return c;
    }

    static WebResourceResponse ask(String address, Map<String, String> asked) {
        Map<String, String> headers = new HashMap<>();
        try {
            URL url = new URL(address);
            if (!url.getProtocol().equals("https")) throw new IOException("only https is allowed");
            HttpURLConnection c = open(url);
            c.setInstanceFollowRedirects(false);
            for (Map.Entry<String, String> h : asked.entrySet()) {
                String name = h.getKey().toLowerCase(java.util.Locale.ROOT);
                if (name.startsWith("x-h-")) c.setRequestProperty(name.substring(4), h.getValue());
            }
            int status = c.getResponseCode();
            headers.put("X-Status", String.valueOf(status));
            for (String name : GIVEN) {
                String value = c.getHeaderField(name);
                if (value != null) headers.put("X-H-" + name, value);
            }
            InputStream body = status >= 400 ? c.getErrorStream() : c.getInputStream();
            return Server.answer(200, "application/octet-stream", closing(body, c), headers);
        } catch (IOException | RuntimeException e) {
            headers.put("X-Error", String.valueOf(e.getMessage()).replaceAll("[^ -~]", " "));
            return Server.answer(200, "text/plain", null, headers);
        }
    }

    /** An animation of a skill, straight from its source while it arrives: up to 21 MB each, so none is kept. */
    static WebResourceResponse clip(String address) {
        try {
            URL url = new URL(address);
            String host = url.getHost();
            boolean known = host.endsWith(".hoyoverse.com") || host.equals("hw-media-cdn-mingchao.kurogame.com");
            if (!url.getProtocol().equals("https") || !known) {
                return Server.answer(404, "text/plain", null, new HashMap<>());
            }
            HttpURLConnection c = open(url);
            c.setInstanceFollowRedirects(false);
            if (c.getResponseCode() != 200) {
                c.disconnect();
                return Server.answer(404, "text/plain", null, new HashMap<>());
            }
            return Server.answer(200, "image/gif", closing(c.getInputStream(), c), new HashMap<>());
        } catch (IOException | RuntimeException e) {
            return Server.answer(404, "text/plain", null, new HashMap<>());
        }
    }

    private static InputStream closing(InputStream body, HttpURLConnection c) {
        return new FilterInputStream(body == null ? new ByteArrayInputStream(new byte[0]) : body) {
            @Override
            public void close() {
                // reading what is left, as closing the stream does, would download all of it
                c.disconnect();
            }
        };
    }
}
