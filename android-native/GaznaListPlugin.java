package app.gazna.archive;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.FrameMetrics;
import android.view.PixelCopy;
import android.view.Window;
import android.webkit.WebView;
import android.widget.ImageView;
import java.util.ArrayList;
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
    // a picture of the page's own parts, taken when the app is left: shown under the page until the page has drawn itself again
    private boolean snapOk, paused;
    private final ArrayList<ImageView> shots = new ArrayList<>();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable dropShots = new Runnable() { public void run() {
        for (ImageView v : shots) back.removeView(v);
        shots.clear();
    } };
    // the smoothness check
    private Window.OnFrameMetricsAvailableListener meter;
    private int frames, late;
    private double sum, worst;

    // the record card, drawn above the page
    private NativeCard card;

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

    private void ensureCard() {
        if (card != null) return;
        View web = getBridge().getWebView();
        ViewGroup parent = (ViewGroup) web.getParent();
        card = new NativeCard(getActivity(), new NativeRows.Listener() {
            public void event(String name, JSObject data) { notifyListeners(name, data); }
        });
        card.setVisibility(View.GONE);
        parent.addView(card, parent.indexOfChild(web) + 1, new ViewGroup.MarginLayoutParams(0, 0));
    }

    @PluginMethod
    public void cardShow(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            ensureCard();
            View web = getBridge().getWebView();
            card.images(call.getData().optJSONObject("images"));
            card.show(call.getData().optJSONObject("spec"), call.getString("anim", "none"), web.getLeft(), web.getTop());
        } });
    }

    @PluginMethod
    public void cardHide(final PluginCall call) { ui(call, new Runnable() { public void run() { if (card != null) card.hide(call.getString("anim", "none")); } }); }

    @PluginMethod
    public void cardFocus(final PluginCall call) { ui(call, new Runnable() { public void run() { if (card != null) card.focus(call.getString("k", "")); } }); }

    @PluginMethod
    public void cardList(final PluginCall call) { ui(call, new Runnable() { public void run() { if (card != null) card.list(call.getString("k", ""), call.getData().optJSONArray("items")); } }); }

    // where the list is, whether it is shown and whether it takes touches
    @PluginMethod
    public void frame(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            boolean shown = Boolean.TRUE.equals(call.getBoolean("shown", false));
            active = shown && Boolean.TRUE.equals(call.getBoolean("active", false));
            snapOk = active && Boolean.TRUE.equals(call.getBoolean("snap", false));
            if (!shown) { dropShots.run(); back.setVisibility(View.INVISIBLE); return; }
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
            rows.setBackgroundColor(NativeRows.parse(call.getString("surface"), 0xFFFFFFFF));   // under the last row: as the page's table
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

    @Override protected void handleOnPause() {
        paused = true;
        if (back == null || !snapOk || Build.VERSION.SDK_INT < 26 || back.getVisibility() != View.VISIBLE) return;
        try {
            main.removeCallbacks(dropShots); dropShots.run();
            View web = getBridge().getWebView();
            shoot(web, 0, 0, web.getWidth(), Math.round(ay * d()));                       // everything above the list
            for (float[] h : holes) shoot(web, Math.round(h[0] * d()), Math.round(h[1] * d()), Math.round(h[2] * d()), Math.round(h[3] * d()));   // the + and jump buttons
        } catch (Exception e) { Log.w("GaznaList", e); }
    }

    private void shoot(View web, final int x, final int y, final int w, final int h) {
        if (w <= 0 || h <= 0) return;
        final Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        int[] at = new int[2]; web.getLocationInWindow(at);
        final int l = web.getLeft() - back.getLeft() + x, t = web.getTop() - back.getTop() + y;
        PixelCopy.request(getActivity().getWindow(), new Rect(at[0] + x, at[1] + y, at[0] + x + w, at[1] + y + h), bmp, new PixelCopy.OnPixelCopyFinishedListener() {
            @Override public void onPixelCopyFinished(int result) {
                if (result != PixelCopy.SUCCESS || !paused) return;
                ImageView v = new ImageView(getContext());
                v.setImageBitmap(bmp);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
                lp.leftMargin = l; lp.topMargin = t;
                back.addView(v, lp);
                shots.add(v);
            }
        }, main);
    }

    @Override protected void handleOnResume() {
        paused = false;
        if (shots.isEmpty()) return;
        getBridge().getWebView().postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) { main.postDelayed(dropShots, 250); }
        });
        main.postDelayed(dropShots, 1500);   // whatever happens, the picture does not stay
    }

    @PluginMethod
    public void meterStart(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            frames = late = 0; sum = worst = 0;
            if (Build.VERSION.SDK_INT < 24 || meter != null) return;
            float hz = getActivity().getWindowManager().getDefaultDisplay().getRefreshRate();
            final double period = 1000.0 / (hz > 1 ? hz : 60);
            meter = new Window.OnFrameMetricsAvailableListener() {
                @Override public void onFrameMetricsAvailable(Window window, FrameMetrics m, int dropped) {
                    if (m.getMetric(FrameMetrics.FIRST_DRAW_FRAME) == 1) return;
                    double ms = m.getMetric(FrameMetrics.TOTAL_DURATION) / 1e6;
                    double limit = Build.VERSION.SDK_INT >= 31 ? m.getMetric(FrameMetrics.DEADLINE) / 1e6 : period * 1.5;
                    frames++; sum += ms; worst = Math.max(worst, ms);
                    if (ms > limit) late++;
                }
            };
            getActivity().getWindow().addOnFrameMetricsAvailableListener(meter, main);
        } });
    }

    @PluginMethod
    public void meterStop(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            if (meter != null) getActivity().getWindow().removeOnFrameMetricsAvailableListener(meter);
            meter = null;
            JSObject o = new JSObject();
            o.put("frames", frames); o.put("late", late); o.put("avg", frames > 0 ? sum / frames : 0); o.put("worst", worst);
            o.put("hz", (double) getActivity().getWindowManager().getDefaultDisplay().getRefreshRate());
            o.put("phone", Build.MODEL + ", Android " + Build.VERSION.RELEASE);
            call.resolve(o);
        } });
    }

    @PluginMethod
    public void auto(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                ensure();
                rows.auto(call.getFloat("vy", 0f), call.getFloat("vx", 0f), call.getInt("ms", 2000), new Runnable() { public void run() { call.resolve(); } });
            } catch (Exception e) { call.reject(String.valueOf(e)); }
        } });
    }

    // columns, order of the rows, the rows on screen and the scroll position arrive together
    @PluginMethod
    public void apply(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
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
    public void state(final PluginCall call) { ui(call, new Runnable() { public void run() { rows.state(call.getData()); } }); }

    @PluginMethod
    public void scrollTo(final PluginCall call) { ui(call, new Runnable() { public void run() { rows.to(call.getFloat("x", 0f), call.getFloat("y", 0f)); } }); }

    @PluginMethod
    public void slide(final PluginCall call) {
        ui(call, new Runnable() { public void run() { rows.slide(call.getInt("dir", 1)); } });
    }
}
