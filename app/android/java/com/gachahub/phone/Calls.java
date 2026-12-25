package com.gachahub.phone;

import android.webkit.WebMessage;
import android.webkit.WebMessagePort;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** What the worker of the page asks for by name (src/phone/native.ts), one thing at a time. */
final class Calls extends WebMessagePort.WebMessageCallback {
    /** An answer that comes later, after the person has chosen. */
    interface Later {
        void done(Object value);
    }

    private final MainActivity activity;
    private final Files files;
    private final Music music;

    Calls(MainActivity activity, Files files, Music music) {
        this.activity = activity;
        this.files = files;
        this.music = music;
    }

    @Override
    public void onMessage(WebMessagePort port, WebMessage message) {
        int id = 0;
        try {
            JSONObject call = new JSONObject(message.getData());
            id = call.getInt("id");
            int mine = id;
            run(call.getString("name"), call.getJSONArray("args"), value -> reply(port, mine, value));
        } catch (FileNotFoundException e) {
            fail(port, id, e, "ENOENT");
        } catch (Exception e) {
            fail(port, id, e, "EIO");
        }
    }

    private static void reply(WebMessagePort port, int id, Object value) {
        try {
            JSONObject out = new JSONObject().put("id", id).put("value", value == null ? JSONObject.NULL : value);
            port.postMessage(new WebMessage(out.toString()));
        } catch (JSONException e) {
            fail(port, id, e, "EIO");
        }
    }

    private static void fail(WebMessagePort port, int id, Exception e, String code) {
        try {
            JSONObject out = new JSONObject().put("id", id).put("error", String.valueOf(e)).put("code", code);
            port.postMessage(new WebMessage(out.toString()));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static List<String> strings(JSONArray all) throws JSONException {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) out.add(all.getString(i));
        return out;
    }

    private void run(String name, JSONArray args, Later later) throws JSONException, IOException {
        switch (name) {
            case "write":
                files.write(files.at(args.getString(0)), args.getString(1).getBytes(StandardCharsets.UTF_8));
                break;
            case "copy":
                files.write(files.at(args.getString(1)), Files.read(files.at(args.getString(0))));
                break;
            case "rename":
                files.rename(files.at(args.getString(0)), files.at(args.getString(1)));
                break;
            case "remove":
                files.remove(files.at(args.getString(0)));
                break;
            case "mkdir":
                files.at(args.getString(0)).mkdirs();
                break;
            case "list": {
                String[] names = files.at(args.getString(0)).list();
                if (names == null) throw new FileNotFoundException(args.getString(0));
                later.done(new JSONArray(java.util.Arrays.asList(names)));
                return;
            }
            case "stat": {
                File file = files.at(args.getString(0));
                if (!file.exists()) throw new FileNotFoundException(args.getString(0));
                later.done(new JSONObject().put("mtimeMs", file.lastModified())
                        .put("size", file.length()).put("file", file.isFile()));
                return;
            }
            case "background":
                activity.background(args.getString(0));
                break;
            case "openExternal":
                activity.openExternal(args.getString(0));
                break;
            case "pickFolder":
                activity.pickFolder(later);
                return;
            case "openFile":
                activity.openFile(later);
                return;
            case "saveFile":
                activity.saveFile(args.getString(0), args.getString(1), later);
                return;
            case "tracks": {
                List<String> found = music.tracks(args.getString(0));
                later.done(found == null ? null : new JSONArray(found));
                return;
            }
            case "makeFolders":
                music.makeFolders(strings(args.getJSONArray(0)));
                break;
            case "keepPlaying":
                activity.keepPlaying(args.isNull(0) ? null : args.getString(0));
                break;
            default:
                throw new IOException(name + " is not known");
        }
        later.done(null);
    }
}
