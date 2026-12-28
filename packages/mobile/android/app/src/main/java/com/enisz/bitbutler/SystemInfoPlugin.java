package com.enisz.bitbutler;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The web view hides the version of Android from the page. */
@CapacitorPlugin(name = "SystemInfo")
public class SystemInfoPlugin extends Plugin {

    @PluginMethod
    public void getInfo(PluginCall call) {
        call.resolve(new JSObject().put("sdk", Build.VERSION.SDK_INT));
    }
}
