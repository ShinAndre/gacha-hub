package com.gachahub.phone;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The pictures of the pages: downloaded when they are looked at, then kept. The rules are those of src/main/images.ts:
 * one request at a time for each site, the latest first; a picture that is not there is left alone for a day.
 */
final class Pictures {
    private static final int MAX = 64 << 20;
    private static final long MISSING_MEMORY = 24 * 3_600_000L;
    private static final long FAILURE_MEMORY = 30_000;

    private final Files files;
    private final Map<String, Long> failed = new ConcurrentHashMap<>();
    private final Map<String, Object> running = new ConcurrentHashMap<>();
    private final Map<String, Turns> sites = new HashMap<>();

    Pictures(Files files) {
        this.files = files;
    }

    /** One at a time; of those that wait the last to arrive goes first, because it is on screen now. */
    private static final class Turns {
        private boolean busy;
        private final Deque<Object> waiting = new ArrayDeque<>();

        synchronized void take() throws InterruptedException {
            if (!busy) {
                busy = true;
                return;
            }
            Object me = new Object();
            waiting.push(me);
            while (waiting.contains(me)) wait();
        }

        synchronized void give() {
            if (waiting.isEmpty()) busy = false;
            else {
                waiting.pop();
                notifyAll();
            }
        }
    }

    /** The picture and its type; null when there is none to show. */
    File get(String address) {
        try {
            URL url = new URL(address);
            if (!url.getProtocol().equals("https") || url.getHost().equals("img.game8.co")) return null;
            File file = files.at("/hub/images/" + sha1(address) + ".img");
            Object mine = running.computeIfAbsent(address, a -> new Object());
            synchronized (mine) {
                try {
                    if (file.isFile() && typeOf(file) != null) return file;
                    File missing = new File(file.getPath() + ".missing");
                    long now = System.currentTimeMillis();
                    if (Math.abs(now - missing.lastModified()) < MISSING_MEMORY) return null;
                    Long before = failed.get(address);
                    if (before != null && Math.abs(now - before) < FAILURE_MEMORY) return null;
                    if (download(url, file, missing)) return file;
                    failed.put(address, now);
                    return null;
                } finally {
                    running.remove(address, mine);
                }
            }
        } catch (IOException | InterruptedException | RuntimeException e) {
            failed.put(address, System.currentTimeMillis());
            return null;
        }
    }

    private boolean download(URL url, File file, File missing) throws IOException, InterruptedException {
        Turns turns;
        synchronized (sites) {
            turns = sites.computeIfAbsent(url.getHost(), h -> new Turns());
        }
        turns.take();
        try {
            HttpURLConnection c = Net.open(url);
            try {
                int status = c.getResponseCode();
                if (status == 404 || status == 410) files.write(missing, new byte[0]);
                // a redirect that leaves https is not followed and has no picture in it
                if (status != 200) return false;
                byte[] data;
                try (InputStream in = c.getInputStream()) {
                    data = Files.readAll(in, MAX);
                }
                if (typeOf(data) == null) return false;
                files.write(file, data);
                return true;
            } finally {
                c.disconnect();
            }
        } finally {
            turns.give();
        }
    }

    static String typeOf(File file) throws IOException {
        byte[] head = new byte[1024];
        try (InputStream in = new FileInputStream(file)) {
            int n = in.read(head);
            return n <= 0 ? null : typeOf(java.util.Arrays.copyOf(head, n));
        }
    }

    /** By its first bytes: an error page sent with status 200 is no picture. */
    static String typeOf(byte[] data) {
        String head = new String(data, 0, Math.min(1024, data.length), StandardCharsets.ISO_8859_1);
        if (head.startsWith("\u0089PNG\r\n\u001a\n")) return "image/png";
        if (head.startsWith("\u00ff\u00d8\u00ff")) return "image/jpeg";
        if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
        if (head.startsWith("RIFF") && head.startsWith("WEBP", 8)) return "image/webp";
        if (head.startsWith("ftyp", 4)) {
            int end = Math.min(head.length(), (head.charAt(2) << 8) + head.charAt(3));
            String brands = head.substring(8, Math.max(8, end));
            return brands.contains("avif") || brands.contains("avis") ? "image/avif" : null;
        }
        String text = head.replace("\u00ef\u00bb\u00bf", "").trim().toLowerCase(java.util.Locale.ROOT);
        boolean svg = text.matches("(?s)<(\\?xml|!--|!doctype svg|svg).*") && text.matches("(?s).*<svg[\\s>].*");
        return svg ? "image/svg+xml" : null;
    }

    private static String sha1(String text) {
        try {
            StringBuilder out = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-1").digest(text.getBytes(StandardCharsets.UTF_8))) {
                out.append(String.format("%02x", b));
            }
            return out.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
