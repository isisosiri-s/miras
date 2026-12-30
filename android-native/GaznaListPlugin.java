package app.gazna.archive;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

// trial: the records list drawn by Android itself (RecyclerView); the page only hands over the rows
@CapacitorPlugin(name = "GaznaList")
public class GaznaListPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        NativeListActivity.data = call.getData();
        startActivityForResult(call, new Intent(getContext(), NativeListActivity.class), "closed");
    }

    @ActivityCallback
    private void closed(PluginCall call, ActivityResult result) {
        NativeListActivity.data = null;
        if (call == null) return;
        JSObject o = new JSObject();
        Intent d = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && d != null) {
            if (d.getStringExtra("uuid") != null) o.put("uuid", d.getStringExtra("uuid"));
            o.put("leftAt", d.getLongExtra("leftAt", 0));
        }
        call.resolve(o);
    }
}
