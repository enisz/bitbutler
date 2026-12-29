package com.enisz.bitbutler;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The web view hides the version of Android from the page, and the page does not know its own build. */
@CapacitorPlugin(name = "SystemInfo")
public class SystemInfoPlugin extends Plugin {

    @PluginMethod
    public void getInfo(PluginCall call) {
        JSObject info = new JSObject();
        info.put("sdk", Build.VERSION.SDK_INT);
        info.put("version", BuildConfig.VERSION_NAME);
        info.put("developer", BuildConfig.DEVELOPER);
        call.resolve(info);
    }
}
