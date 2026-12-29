package com.enisz.bitbutler;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

/**
 * Downloads a new version straight into an install session of Android and asks the user to confirm it.
 * Android itself refuses an APK that another key signed.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private static final String CANCELLED = "CANCELLED";
    private static final int TIMEOUT_MS = 20_000;
    private static final int PROGRESS_INTERVAL_MS = 200;
    private static final int ANSWER_DELAY_MS = 2000;
    private static final int NO_SESSION = -1;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Object foreground = new Object();
    private boolean inForeground = true;
    private volatile boolean interrupted;
    private AtomicBoolean cancelled = new AtomicBoolean();
    private volatile PluginCall running;
    private Intent confirmation;
    private int pendingSession = NO_SESSION;
    private int askedSession = NO_SESSION;
    private BroadcastReceiver receiver;

    @Override
    public void load() {
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                onInstallStatus(intent);
            }
        };
        IntentFilter filter = new IntentFilter(statusAction());
        ContextCompat.registerReceiver(getContext(), receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(receiver);
        stop();
        executor.shutdown();
    }

    /** Rejects with the code CANCELLED when the user stops the download or refuses the installation. */
    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        Long size = call.getData().optLong("size", -1);
        String sha256 = call.getString("sha256");
        if (!url.startsWith("https://") || size <= 0) {
            call.reject("The address or the size of the update is not valid.");
            return;
        }
        if (running != null) {
            call.reject("An update is already running.");
            return;
        }
        running = call;
        AtomicBoolean stop = new AtomicBoolean();
        cancelled = stop;
        executor.execute(() -> {
            try {
                downloadInForeground(new URL(url), size, sha256, stop);
            } catch (Exception e) {
                if (stop.get()) finish("Cancelled.", CANCELLED);
                else finish(e.getMessage() == null ? e.toString() : e.getMessage(), null);
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        stop();
        call.resolve();
    }

    private void stop() {
        synchronized (foreground) {
            cancelled.set(true);
            foreground.notifyAll();
        }
    }

    // In the background Android soon takes the network away, so the download starts again after that.
    private void downloadInForeground(URL url, long size, String sha256, AtomicBoolean stop) throws Exception {
        while (true) {
            interrupted = false;
            try {
                download(url, size, sha256, stop);
                return;
            } catch (IOException e) {
                if (stop.get() || !interrupted) throw e;
                synchronized (foreground) {
                    while (!inForeground && !stop.get()) foreground.wait();
                }
                if (stop.get()) throw e;
            }
        }
    }

    private void download(URL url, long size, String sha256, AtomicBoolean stop)
        throws IOException, NoSuchAlgorithmException {
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
            PackageInstaller.SessionParams.MODE_FULL_INSTALL
        );
        params.setAppPackageName(getContext().getPackageName());
        params.setSize(size);
        int id = installer.createSession(params);
        boolean committed = false;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            try {
                int status = connection.getResponseCode();
                if (status != 200) throw new IOException("The download failed with status " + status + ".");
                try (
                    InputStream in = connection.getInputStream();
                    OutputStream out = session.openWrite("bitbutler", 0, size)
                ) {
                    copy(in, out, digest, size, stop);
                    session.fsync(out);
                }
            } finally {
                connection.disconnect();
            }
            if (sha256 != null && !sha256.equalsIgnoreCase(toHex(digest.digest()))) {
                throw new IOException("The downloaded file is damaged.");
            }
            if (stop.get()) throw new IOException("Cancelled.");
            notifyListeners("downloaded", new JSObject());
            session.commit(statusIntent(id).getIntentSender());
            committed = true;
        } finally {
            if (!committed) installer.abandonSession(id);
        }
    }

    private void copy(InputStream in, OutputStream out, MessageDigest digest, long size, AtomicBoolean stop)
        throws IOException {
        byte[] buffer = new byte[64 * 1024];
        long done = 0;
        long reported = 0;
        for (int read; (read = in.read(buffer)) != -1;) {
            if (stop.get()) throw new IOException("Cancelled.");
            done += read;
            if (done > size) break;
            out.write(buffer, 0, read);
            digest.update(buffer, 0, read);
            long now = System.currentTimeMillis();
            if (done == size || now - reported >= PROGRESS_INTERVAL_MS) {
                reported = now;
                notifyListeners("progress", new JSObject().put("transferred", done).put("total", size));
            }
        }
        if (done != size) throw new IOException("The downloaded file does not have the expected size.");
    }

    private String statusAction() {
        return getContext().getPackageName() + ".INSTALL_STATUS";
    }

    // Mutable, because Android adds the result to it.
    private PendingIntent statusIntent(int id) {
        Intent intent = new Intent(statusAction()).setPackage(getContext().getPackageName());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getBroadcast(getContext(), id, intent, flags);
    }

    private void onInstallStatus(Intent intent) {
        askedSession = NO_SESSION;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        switch (status) {
            case PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                pendingSession = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, NO_SESSION);
                confirmation = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent.class);
                // Android lets no app open a window from the background.
                if (getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)) confirm();
            }
            // Android ends the app before it gets here; only the call is left to close.
            case PackageInstaller.STATUS_SUCCESS -> finish(null, null);
            case PackageInstaller.STATUS_FAILURE_ABORTED -> finish("Cancelled.", CANCELLED);
            default -> {
                String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                finish(message == null ? "Android could not install the update." : message, null);
            }
        }
    }

    @Override
    protected void handleOnResume() {
        synchronized (foreground) {
            inForeground = true;
            foreground.notifyAll();
        }
        if (askedSession != NO_SESSION) {
            int session = askedSession;
            // The answer comes about when the question closes. Without one Android has dropped the
            // question, as it does when the app is opened again from its icon.
            new Handler(Looper.getMainLooper()).postDelayed(() -> forget(session), ANSWER_DELAY_MS);
        }
        confirm();
    }

    private void forget(int session) {
        if (askedSession != session || !inForeground) return;
        askedSession = NO_SESSION;
        try {
            getContext().getPackageManager().getPackageInstaller().abandonSession(session);
        } catch (SecurityException e) {
            // Already gone.
        }
        finish("Cancelled.", CANCELLED);
    }

    @Override
    protected void handleOnPause() {
        synchronized (foreground) {
            inForeground = false;
            interrupted = true;
        }
    }

    private void confirm() {
        if (confirmation == null) return;
        Intent intent = confirmation;
        confirmation = null;
        askedSession = pendingSession;
        getActivity().startActivity(intent);
    }

    private synchronized void finish(String error, String code) {
        PluginCall call = running;
        running = null;
        if (call == null) return;
        if (error == null) call.resolve();
        else call.reject(error, code);
    }

    private static String toHex(byte[] bytes) {
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}
