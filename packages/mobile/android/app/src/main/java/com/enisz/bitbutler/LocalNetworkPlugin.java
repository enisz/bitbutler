package com.enisz.bitbutler;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Since Android 17 an app may only reach the devices of the local network if the user allows it. */
@CapacitorPlugin(
    name = "LocalNetwork",
    permissions = @Permission(alias = LocalNetworkPlugin.ALIAS, strings = { Manifest.permission.ACCESS_LOCAL_NETWORK })
)
public class LocalNetworkPlugin extends Plugin {

    static final String ALIAS = "localNetwork";

    @PluginMethod
    public void request(PluginCall call) {
        if (isGranted()) resolve(call);
        else requestPermissionForAlias(ALIAS, call, "resolve");
    }

    @PermissionCallback
    private void resolve(PluginCall call) {
        call.resolve(new JSObject().put("granted", isGranted()));
    }

    private boolean isGranted() {
        return Build.VERSION.SDK_INT < 37 || getPermissionState(ALIAS) == PermissionState.GRANTED;
    }
}
