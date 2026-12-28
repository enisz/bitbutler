package com.enisz.bitbutler;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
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
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Capacitor stores every cookie by host and adds it to later requests. BitButler keeps the
        // session of each server itself: this would send old ones, and mix up two servers on one host.
        CookieHandler.setDefault(null);
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        OpenedItemsPlugin.save(outState);
    }
}
