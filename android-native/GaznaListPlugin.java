package app.gazna.archive;

import android.graphics.Color;
import android.util.Log;
import android.webkit.WebView;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

// trial: the rows of the records list are drawn by Android (RecyclerView) UNDER the transparent page, so menus and dialogs of the page stay on top.
// The page tells where the list is and which spots belong to its own buttons; touches inside the list are handed to the native view.
@CapacitorPlugin(name = "GaznaList")
public class GaznaListPlugin extends Plugin {
    private FrameLayout back;
    private NativeRows rows;
    private boolean active, forwarding;
    private float ax, ay, aw, ah, hh;      // table area and header height in CSS px of the page
    private float[][] holes = new float[0][];

    private float d() { return getContext().getResources().getDisplayMetrics().density; }

    private void ensure() {
        if (back != null) return;
        final View web = getBridge().getWebView();
        ViewGroup parent = (ViewGroup) web.getParent();
        back = new FrameLayout(getContext());
        rows = new NativeRows(getContext(), new NativeRows.Listener() {
            public void event(String name, JSObject data) { notifyListeners(name, data); }
        });
        back.addView(rows, new FrameLayout.LayoutParams(0, 0));
        back.setVisibility(View.INVISIBLE);
        parent.addView(back, parent.indexOfChild(web), new ViewGroup.LayoutParams(-1, -1));
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) { return route(v, e); }
        });
    }

    private boolean inside(float x, float y) {
        if (x < ax || y < ay + hh || x >= ax + aw || y >= ay + ah) return false;   // the header's touches stay with the page
        for (float[] h : holes) if (x >= h[0] && y >= h[1] && x < h[0] + h[2] && y < h[1] + h[3]) return false;
        return true;
    }

    private boolean route(View web, MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) {
            forwarding = active && inside(e.getX() / d(), e.getY() / d());
            if (forwarding) notifyListeners("down", new JSObject());
        }
        if (!forwarding) return false;
        MotionEvent copy = MotionEvent.obtain(e);
        copy.offsetLocation(web.getLeft() - back.getLeft() - rows.getLeft(), web.getTop() - back.getTop() - rows.getTop());
        rows.dispatchTouchEvent(copy);
        copy.recycle();
        if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) forwarding = false;
        return true;
    }

    private void ui(final PluginCall call, final Runnable r) {
        getActivity().runOnUiThread(new Runnable() {
            public void run() {
                try { ensure(); r.run(); call.resolve(); } catch (Exception e) { call.reject(String.valueOf(e)); }
            }
        });
    }

    // where the list is, whether it is shown and whether it takes touches
    @PluginMethod
    public void frame(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            boolean shown = Boolean.TRUE.equals(call.getBoolean("shown", false));
            active = shown && Boolean.TRUE.equals(call.getBoolean("active", false));
            if (!shown) { back.setVisibility(View.INVISIBLE); return; }
            ax = call.getFloat("x", 0f); ay = call.getFloat("y", 0f); aw = call.getFloat("w", 0f); ah = call.getFloat("h", 0f);
            JSArray hs = call.getArray("holes", new JSArray());
            float[][] out = new float[hs.length()][4];
            for (int i = 0; i < hs.length(); i++) {
                JSONArray h = hs.optJSONArray(i);
                for (int k = 0; k < 4; k++) out[i][k] = (float) h.optDouble(k);
            }
            holes = out;
            hh = call.getFloat("head", 0f);
            JSONObject rl = call.getData().optJSONObject("rail");
            if (rl == null) rows.frame(Math.round(hh * d()), 0, 0, 0, 0);
            else rows.frame(Math.round(hh * d()), (float) rl.optDouble("x") * d(), (float) rl.optDouble("y") * d(), (float) rl.optDouble("w") * d(), (float) rl.optDouble("h") * d());
            View web = getBridge().getWebView();
            back.setBackgroundColor(NativeRows.parse(call.getString("bg"), 0xFFF6F1E9));
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) rows.getLayoutParams();
            int l = web.getLeft() - back.getLeft() + Math.round(ax * d()), t = web.getTop() - back.getTop() + Math.round(ay * d());
            int w = Math.round(aw * d()), h = Math.round(ah * d());
            if (lp.width != w || lp.height != h || lp.leftMargin != l || lp.topMargin != t) {
                lp.width = w; lp.height = h; lp.leftMargin = l; lp.topMargin = t;
                rows.setLayoutParams(lp);
            }
            back.setVisibility(View.VISIBLE);
        } });
    }

    // runs after the page has painted what it shows now: header and rows change in the same frame. Calls keep their order.
    private void painted(final PluginCall call, final Runnable r) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                ensure();
                getBridge().getWebView().postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long id) {
                        try { r.run(); call.resolve(); } catch (Exception e) { Log.w("GaznaList", e); call.reject(String.valueOf(e)); }
                    }
                });
            } catch (Exception e) { call.reject(String.valueOf(e)); }
        } });
    }

    // columns, order of the rows, the rows on screen and the scroll position arrive together
    @PluginMethod
    public void apply(final PluginCall call) {
        painted(call, new Runnable() { public void run() {
            JSObject m = call.getData();
            JSONObject s = m.optJSONObject("style"), data = m.optJSONObject("data"), to = m.optJSONObject("scroll"), hd = m.optJSONObject("head");
            if (s != null) rows.style(s);
            if (hd != null) rows.head(hd);
            if (data != null) rows.data(data);
            if (to != null) rows.to((float) to.optDouble("x", 0), (float) to.optDouble("y", 0));
            String a = m.optString("appear");
            if (a.length() > 0) rows.appear("wave".equals(a));
        } });
    }

    @PluginMethod
    public void rows(final PluginCall call) { ui(call, new Runnable() { public void run() { rows.more(call.getData()); } }); }

    @PluginMethod
    public void state(final PluginCall call) { painted(call, new Runnable() { public void run() { rows.state(call.getData()); } }); }

    @PluginMethod
    public void scrollTo(final PluginCall call) { painted(call, new Runnable() { public void run() { rows.to(call.getFloat("x", 0f), call.getFloat("y", 0f)); } }); }

    @PluginMethod
    public void slide(final PluginCall call) {
        painted(call, new Runnable() { public void run() { rows.slide(call.getInt("dir", 1)); } });
    }
}
