package com.enisz.bitbutler;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.net.CookieHandler;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Created again after Android closed it: what the old intent opened was handled back then.
        if (savedInstanceState != null) {
            setIntent(new Intent(Intent.ACTION_MAIN));
            OpenedItemsPlugin.restore(savedInstanceState);
        }

        registerPlugin(OpenedItemsPlugin.class);
        registerPlugin(LocalNetworkPlugin.class);
        registerPlugin(SystemInfoPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Lets Chrome on a computer inspect the page (chrome://inspect).
        if (BuildConfig.DEVELOPER) WebView.setWebContentsDebuggingEnabled(true);
        EdgeToEdge.enable(this);
        keepClearOfButtons();

        // Capacitor stores every cookie by host and adds it to later requests. BitButler keeps the
        // session of each server itself: this would send old ones, and mix up two servers on one host.
        CookieHandler.setDefault(null);
    }

    /**
     * Gives the back, home and recents buttons a black bar of their own beside the page. Android draws
     * them over the page, and its switch against that is gone since Android 16. The gesture handle has
     * nothing to tap, so the page still goes under it.
     */
    private void keepClearOfButtons() {
        if (getBridge() == null) return;
        View container = (View) getBridge().getWebView().getParent();
        container.setBackgroundColor(Color.BLACK);
        ViewCompat.setOnApplyWindowInsetsListener(container, (view, insets) -> {
            // What the keyboard covers is no longer in the system bars here.
            Insets buttons = Insets.min(
                insets.getInsets(WindowInsetsCompat.Type.tappableElement()),
                insets.getInsets(WindowInsetsCompat.Type.systemBars())
            );
            view.setPadding(buttons.left, 0, buttons.right, buttons.bottom);
            return insets.inset(buttons.left, 0, buttons.right, buttons.bottom);
        });
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        OpenedItemsPlugin.save(outState);
    }
}
