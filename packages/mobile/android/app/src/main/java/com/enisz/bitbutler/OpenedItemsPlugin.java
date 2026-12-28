package com.enisz.bitbutler;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.core.content.IntentCompat;
import androidx.core.os.BundleCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Files and texts that other apps open or share with BitButler. They wait here until the interface
 * takes them, so nothing is lost while it starts, reloads or shows the login page.
 */
@CapacitorPlugin(name = "OpenedItems")
public class OpenedItemsPlugin extends Plugin {

    // Another app decides how much it sends, so all of it together has to fit in the memory.
    private static final int MAX_ITEMS = 50;
    private static final int MAX_TEXT_LENGTH = 20_000;
    private static final int MAX_FILE_BYTES = 10 * 1024 * 1024;
    private static final int MAX_TOTAL_BYTES = 15 * 1024 * 1024;
    // Android allows about 1 MB for the state of a whole app.
    private static final int MAX_SAVED_LENGTH = 100_000;
    private static final int READ_TIMEOUT_SECONDS = 30;
    private static final String STATE_FILES = "openedFiles";
    private static final String STATE_TEXTS = "openedTexts";

    // Static: the items outlive an activity that Android creates again.
    private static final List<Uri> files = new ArrayList<>();
    private static final List<String> texts = new ArrayList<>();

    // The provider of a file can be slow or never answer, and Capacitor runs every plugin on one thread.
    private static final ExecutorService executor = Executors.newCachedThreadPool();

    /** Keeps what still waits, in case Android ends the app in the background. */
    static void save(Bundle state) {
        synchronized (files) {
            int length = 0;
            ArrayList<Uri> savedFiles = new ArrayList<>();
            for (Uri uri : files) {
                length += uri.toString().length();
                if (length <= MAX_SAVED_LENGTH) savedFiles.add(uri);
            }
            ArrayList<String> savedTexts = new ArrayList<>();
            for (String text : texts) {
                length += text.length();
                if (length <= MAX_SAVED_LENGTH) savedTexts.add(text);
            }
            state.putParcelableArrayList(STATE_FILES, savedFiles);
            state.putStringArrayList(STATE_TEXTS, savedTexts);
        }
    }

    static void restore(Bundle state) {
        synchronized (files) {
            // Not a new process: they are still here, or were taken since.
            if (restorable) {
                List<Uri> savedFiles = BundleCompat.getParcelableArrayList(state, STATE_FILES, Uri.class);
                List<String> savedTexts = state.getStringArrayList(STATE_TEXTS);
                if (savedFiles != null) files.addAll(savedFiles);
                if (savedTexts != null) texts.addAll(savedTexts);
            }
        }
    }

    // Only until the first activity of this process exists.
    private static boolean restorable = true;

    @Override
    public void load() {
        restorable = false;
    }

    /** Also called with the intent that started the app. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        // Reopened from the recent apps: Android sends the old intent again.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (collect(intent)) notifyListeners("opened", new JSObject());
    }

    private boolean collect(Intent intent) {
        String action = intent.getAction();
        if (action == null) return false;

        synchronized (files) {
            int before = files.size() + texts.size();
            switch (action) {
                case Intent.ACTION_VIEW -> {
                    Uri uri = intent.getData();
                    if (uri != null && "magnet".equalsIgnoreCase(uri.getScheme())) addText(uri.toString());
                    else addFile(uri);
                }
                case Intent.ACTION_SEND -> {
                    Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                    CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                    if (uri != null) addFile(uri);
                    else if (text != null) addText(text.toString());
                }
                case Intent.ACTION_SEND_MULTIPLE -> {
                    List<Uri> uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                    if (uris != null) uris.forEach(this::addFile);
                }
                default -> {
                    return false;
                }
            }
            return files.size() + texts.size() > before;
        }
    }

    private void addFile(Uri uri) {
        if (uri != null && files.size() < MAX_ITEMS) files.add(uri);
    }

    private void addText(String text) {
        if (texts.size() < MAX_ITEMS) texts.add(text.substring(0, Math.min(text.length(), MAX_TEXT_LENGTH)));
    }

    @PluginMethod
    public void take(PluginCall call) {
        executor.execute(() -> takeAll(call));
    }

    private void takeAll(PluginCall call) {
        List<Uri> takenFiles;
        List<String> takenTexts;
        synchronized (files) {
            takenFiles = new ArrayList<>(files);
            takenTexts = new ArrayList<>(texts);
            files.clear();
            texts.clear();
        }

        JSArray fileResults = new JSArray();
        int bytesLeft = MAX_TOTAL_BYTES;
        long deadline = SystemClock.elapsedRealtime() + TimeUnit.SECONDS.toMillis(READ_TIMEOUT_SECONDS);
        for (Uri uri : takenFiles) {
            long timeLeft = deadline - SystemClock.elapsedRealtime();
            JSObject file = timeLeft > 0 ? readInTime(uri, Math.min(bytesLeft, MAX_FILE_BYTES), timeLeft) : tooLate(uri);
            fileResults.put(file);
            // 4 characters of base64 for every 3 bytes.
            bytesLeft -= file.getString("data", "").length() / 4 * 3;
        }
        JSObject result = new JSObject();
        result.put("files", fileResults);
        result.put("texts", new JSArray(takenTexts));
        call.resolve(result);
    }

    private JSObject readInTime(Uri uri, int maxBytes, long milliseconds) {
        Future<JSObject> reading = executor.submit(() -> read(uri, maxBytes));
        try {
            return reading.get(milliseconds, TimeUnit.MILLISECONDS);
        } catch (Exception e) {
            reading.cancel(true);
            return tooLate(uri);
        }
    }

    private JSObject tooLate(Uri uri) {
        String name = uri.getLastPathSegment();
        return new JSObject().put("name", name != null ? name : "torrent").put("error", "The file did not arrive in time.");
    }

    /** The name with the content or the error. */
    private JSObject read(Uri uri, int maxBytes) {
        JSObject file = new JSObject().put("name", "torrent");
        try {
            requireForeignContent(uri);
            file.put("name", nameOf(uri));
            file.put("data", Base64.encodeToString(readBytes(uri, maxBytes), Base64.NO_WRAP));
        } catch (Exception | OutOfMemoryError e) {
            // Whatever the other app's provider throws must not take BitButler down.
            String message = e.getMessage();
            file.put("error", message != null ? message : e.getClass().getSimpleName());
        }
        return file;
    }

    /** Another app must not be able to make BitButler open its own private files. */
    private void requireForeignContent(Uri uri) throws IOException {
        String authority = uri.getAuthority();
        // "user@authority" names a provider of another Android user, and hides the name after it.
        String provider = authority == null ? "" : authority.substring(authority.lastIndexOf('@') + 1);
        if (
            !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) ||
            provider.isEmpty() ||
            provider.startsWith(getContext().getPackageName())
        ) {
            throw new IOException("This address cannot be opened.");
        }
    }

    private String nameOf(Uri uri) {
        String[] columns = { OpenableColumns.DISPLAY_NAME };
        try (Cursor cursor = getContext().getContentResolver().query(uri, columns, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) return cursor.getString(0);
        }
        String last = uri.getLastPathSegment();
        return last != null ? last : "torrent";
    }

    private byte[] readBytes(Uri uri, int maxBytes) throws IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("The file cannot be read.");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[64 * 1024];
            for (int count = in.read(buffer); count != -1; count = in.read(buffer)) {
                // Given up: nobody waits for the rest.
                if (Thread.currentThread().isInterrupted()) throw new IOException("Cancelled.");
                out.write(buffer, 0, count);
                if (out.size() > maxBytes) throw new IOException("The file is too large.");
            }
            return out.toByteArray();
        }
    }
}
