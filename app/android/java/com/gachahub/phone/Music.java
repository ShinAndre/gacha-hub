package com.gachahub.phone;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.webkit.WebResourceResponse;

import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The person's own music, in the one folder this app has been given: a subfolder for each game. */
final class Music {
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("mp3", "audio/mpeg");
        TYPES.put("flac", "audio/flac");
        TYPES.put("ogg", "audio/ogg");
        TYPES.put("m4a", "audio/mp4");
        TYPES.put("wav", "audio/wav");
    }

    private final ContentResolver resolver;
    private final SharedPreferences saved;

    Music(Context context) {
        resolver = context.getContentResolver();
        saved = context.getSharedPreferences("music", Context.MODE_PRIVATE);
    }

    private Uri tree() {
        String address = saved.getString("tree", null);
        return address == null ? null : Uri.parse(address);
    }

    /** Remembers the folder, also after a restart; its name as "/Music/GachaHub". */
    String choose(Uri folder) {
        int both = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        resolver.takePersistableUriPermission(folder, both);
        Uri before = tree();
        if (before != null && !before.equals(folder)) {
            try {
                resolver.releasePersistableUriPermission(before, both);
            } catch (SecurityException e) {
                // it had been taken back already
            }
        }
        saved.edit().putString("tree", folder.toString()).apply();
        String id = DocumentsContract.getTreeDocumentId(folder);
        return "/" + id.substring(id.indexOf(':') + 1);
    }

    /** Name and document of what is in a folder; null when it cannot be read. */
    private Map<String, String[]> inside(String document) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree(), document);
        String[] columns = {Document.COLUMN_DISPLAY_NAME, Document.COLUMN_DOCUMENT_ID, Document.COLUMN_MIME_TYPE};
        try (Cursor c = resolver.query(children, columns, null, null, null)) {
            if (c == null) return null;
            Map<String, String[]> out = new LinkedHashMap<>();
            while (c.moveToNext()) out.put(c.getString(0), new String[] {c.getString(1), c.getString(2)});
            return out;
        } catch (RuntimeException e) {
            // the folder was deleted, its card taken out, or the permission taken back
            return null;
        }
    }

    private static String typeOf(String name) {
        return TYPES.get(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
    }

    /** Null when the folder cannot be read; empty when it has nothing for this game. */
    java.util.List<String> tracks(String game) {
        if (tree() == null) return null;
        Map<String, String[]> games = inside(DocumentsContract.getTreeDocumentId(tree()));
        if (games == null) return null;
        java.util.List<String> out = new java.util.ArrayList<>();
        String[] folder = games.get(game);
        if (folder == null) return out;
        Map<String, String[]> songs = inside(folder[0]);
        if (songs == null) return null;
        for (String name : songs.keySet()) if (typeOf(name) != null) out.add(name);
        return out;
    }

    void makeFolders(java.util.List<String> names) throws IOException {
        if (tree() == null) return;
        String root = DocumentsContract.getTreeDocumentId(tree());
        Map<String, String[]> there = inside(root);
        if (there == null) throw new IOException("the music folder cannot be read");
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree(), root);
        for (String name : names) {
            if (!there.containsKey(name)) {
                DocumentsContract.createDocument(resolver, parent, Document.MIME_TYPE_DIR, name);
            }
        }
    }

    /**
     * "hsr/song.mp3", or the part asked for: without it nobody could move in a song. The WebView skips what comes before
     * the part by itself, so the file always starts from its beginning.
     */
    WebResourceResponse play(String path, String range) {
        Map<String, String> headers = new HashMap<>();
        try {
            int slash = path.indexOf('/');
            Map<String, String[]> games = inside(DocumentsContract.getTreeDocumentId(tree()));
            Map<String, String[]> songs = inside(games.get(path.substring(0, slash))[0]);
            String name = path.substring(slash + 1);
            Uri song = DocumentsContract.buildDocumentUriUsingTree(tree(), songs.get(name)[0]);
            AssetFileDescriptor file = resolver.openAssetFileDescriptor(song, "r");
            long size = file.getLength();
            long from = 0;
            long to = size - 1;
            Matcher m = Pattern.compile("bytes=(\\d*)-(\\d*)").matcher(range == null ? "" : range.trim());
            boolean part = m.matches() && !(m.group(1).isEmpty() && m.group(2).isEmpty());
            if (part) {
                if (m.group(1).isEmpty()) from = Math.max(0, size - Long.parseLong(m.group(2)));
                else {
                    from = Long.parseLong(m.group(1));
                    if (!m.group(2).isEmpty()) to = Math.min(to, Long.parseLong(m.group(2)));
                }
                if (from > to) {
                    file.close();
                    headers.put("Content-Range", "bytes */" + size);
                    return Server.answer(416, "text/plain", null, headers);
                }
                headers.put("Content-Range", "bytes " + from + "-" + to + "/" + size);
            }
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Length", String.valueOf(to - from + 1));
            FileInputStream in = file.createInputStream();
            in.getChannel().position(file.getStartOffset());
            return Server.answer(part ? 206 : 200, typeOf(name), limited(in, to + 1, file), headers);
        } catch (IOException | RuntimeException e) {
            return Server.answer(404, "text/plain", null, new HashMap<>());
        }
    }

    private static InputStream limited(InputStream in, long length, AssetFileDescriptor file) {
        return new InputStream() {
            private long left = length;

            @Override
            public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
            }

            @Override
            public int read(byte[] to, int at, int max) throws IOException {
                if (left <= 0) return -1;
                int n = in.read(to, at, (int) Math.min(max, left));
                if (n > 0) left -= n;
                return n;
            }

            @Override
            public long skip(long count) throws IOException {
                long n = in.skip(Math.min(count, left));
                left -= n;
                return n;
            }

            /** the WebView takes it for the length of the file */
            @Override
            public int available() {
                return (int) Math.min(left, Integer.MAX_VALUE);
            }

            @Override
            public void close() throws IOException {
                in.close();
                file.close();
            }
        };
    }
}
