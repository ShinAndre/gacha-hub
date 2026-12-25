package com.gachahub.phone;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

/** The saved data and pictures. Paths are those of the engine: "/hub/settings.json". */
final class Files {
    private final File root;

    Files(File root) {
        this.root = root;
    }

    /** Never outside our folder. */
    File at(String path) throws IOException {
        File file = new File(root, path).getCanonicalFile();
        if (!file.getPath().startsWith(new File(root, "hub").getCanonicalPath())) {
            throw new IOException("outside the data folder: " + path);
        }
        return file;
    }

    /** Beside the target, on the disk, then renamed: never half a file. */
    void write(File to, byte[] data) throws IOException {
        File dir = to.getParentFile();
        dir.mkdirs();
        File half = new File(dir, to.getName() + "." + UUID.randomUUID() + ".tmp");
        try {
            try (FileOutputStream out = new FileOutputStream(half)) {
                out.write(data);
                out.getFD().sync();
            }
            rename(half, to);
        } finally {
            half.delete();
        }
    }

    void rename(File from, File to) throws IOException {
        if (!from.exists()) throw new FileNotFoundException(from.getPath());
        to.getParentFile().mkdirs();
        if (!from.renameTo(to)) throw new IOException("not renamed: " + from);
    }

    void remove(File file) throws IOException {
        File[] inside = file.listFiles();
        if (inside != null) for (File f : inside) remove(f);
        if (!file.delete() && file.exists()) throw new IOException("not deleted: " + file);
    }

    static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] piece = new byte[32 * 1024];
        for (int n = in.read(piece); n >= 0; n = in.read(piece)) {
            out.write(piece, 0, n);
            if (out.size() > max) throw new IOException("more than " + max + " bytes");
        }
        return out.toByteArray();
    }

    static byte[] read(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            return readAll(in, 64 << 20);
        }
    }
}
