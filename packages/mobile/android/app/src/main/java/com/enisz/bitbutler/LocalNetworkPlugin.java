package com.enisz.bitbutler;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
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
    public void getState(PluginCall call) {
        call.resolve(new JSObject().put("state", state()));
    }

    @PluginMethod
    public void request(PluginCall call) {
        if ("granted".equals(state())) getState(call);
        else requestPermissionForAlias(ALIAS, call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        getState(call);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        call.resolve();
    }

    /** "denied" only when Android does not ask again. */
    private String state() {
        if (Build.VERSION.SDK_INT < 37) return "granted";
        return switch (getPermissionState(ALIAS)) {
            case GRANTED -> "granted";
            case DENIED -> "denied";
            default -> "prompt";
        };
    }
}
