package com.enisz.bitbutler;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.core.content.IntentCompat;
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

/**
 * Files and texts that other apps open or share with BitButler. They wait here until the interface
 * takes them, so nothing is lost while it starts, reloads or shows the login page.
 */
@CapacitorPlugin(name = "OpenedItems")
public class OpenedItemsPlugin extends Plugin {

    // Another app decides how much it sends, so all of it together has to fit in the memory.
    private static final int MAX_ITEMS = 50;
    private static final int MAX_TEXT_LENGTH = 100_000;
    private static final int MAX_FILE_BYTES = 20 * 1024 * 1024;
    private static final int MAX_TOTAL_BYTES = 40 * 1024 * 1024;

    // Static: the items outlive an activity that Android creates again.
    private static final List<Uri> files = new ArrayList<>();
    private static final List<String> texts = new ArrayList<>();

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
        for (Uri uri : takenFiles) {
            JSObject file = new JSObject();
            fileResults.put(file);
            bytesLeft -= read(uri, file, Math.min(bytesLeft, MAX_FILE_BYTES));
        }
        JSObject result = new JSObject();
        result.put("files", fileResults);
        result.put("texts", new JSArray(takenTexts));
        call.resolve(result);
    }

    /** Fills in the name and the content or the error, and returns the size. */
    private int read(Uri uri, JSObject file, int maxBytes) {
        file.put("name", "torrent");
        try {
            requireForeignContent(uri);
            file.put("name", nameOf(uri));
            byte[] data = readBytes(uri, maxBytes);
            file.put("data", Base64.encodeToString(data, Base64.NO_WRAP));
            return data.length;
        } catch (Exception e) {
            // Whatever the other app's provider throws must not take BitButler down.
            String message = e.getMessage();
            file.put("error", message != null ? message : e.getClass().getSimpleName());
            return 0;
        }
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
                out.write(buffer, 0, count);
                if (out.size() > maxBytes) throw new IOException("The file is too large.");
            }
            return out.toByteArray();
        }
    }
}
