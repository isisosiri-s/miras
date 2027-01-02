package app.gazna.archive;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.FrameMetrics;
import android.view.PixelCopy;
import android.view.Window;
import android.webkit.WebView;
import android.widget.ImageView;
import java.util.ArrayList;
import java.util.ArrayDeque;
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
    private boolean active, forwarding, swallow;   // swallow: the rest of a held finger's gesture is dropped
    private float ax, ay, aw, ah, hh;      // table area and header height in CSS px of the page
    private float[][] holes = new float[0][];
    // a picture of the page's own parts, taken when the app is left: shown under the page until the page has drawn itself again
    private boolean paused, stopped, shownForShot;
    private int lockMs = -1;               // PIN lock: after this long in the background the page locks (-1: it does not lock)
    private long leftAt;
    private final ArrayList<ImageView> shots = new ArrayList<>();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable dropShots = new Runnable() { public void run() {
        for (ImageView v : shots) back.removeView(v);
        shots.clear();
        if (shownForShot) { shownForShot = false; back.setVisibility(View.INVISIBLE); }
    } };
    // the smoothness check
    private Window.OnFrameMetricsAvailableListener meter;
    private int frames, late;
    private double sum, worst, worstAt;   // worstAt: when the longest frame began, ms after the start
    private long startedAt;
    private double[] parts;
    private double[] lateSum;   // the five parts and the whole time, added up over every late frame

    // closing a window of the page: a picture of the screen is taken, the page removes the window at once and only the picture of it moves
    private FrameLayout fly;
    private ImageView flyFull;
    private Bitmap flyBmp;
    private int flySeq;
    private boolean flying;
    private final Runnable flyEnd = new Runnable() { public void run() { flyCut(); } };

    private void flyCut() {
        flySeq++; flying = false;
        main.removeCallbacks(flyEnd);
        if (fly != null) { fly.removeAllViews(); ((ViewGroup) fly.getParent()).removeView(fly); fly = null; flyFull = null; }
    }

    @PluginMethod
    public void snap(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            final JSObject out = new JSObject();
            out.put("ok", false);
            try {
                if (Build.VERSION.SDK_INT < 26 || flying || paused) { call.resolve(out); return; }
                ensure();
                final View web = getBridge().getWebView();
                final int w = web.getWidth(), h = web.getHeight();
                if (w <= 0 || h <= 0) { call.resolve(out); return; }
                if (flyBmp == null || flyBmp.getWidth() != w || flyBmp.getHeight() != h) flyBmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                int[] at = new int[2]; web.getLocationInWindow(at);
                final int seq = ++flySeq;
                flying = true;
                main.postDelayed(flyEnd, 900);   // whatever happens, the picture does not stay
                PixelCopy.request(getActivity().getWindow(), new Rect(at[0], at[1], at[0] + w, at[1] + h), flyBmp, new PixelCopy.OnPixelCopyFinishedListener() {
                    @Override public void onPixelCopyFinished(int result) {
                        try {
                            if (seq == flySeq && result == PixelCopy.SUCCESS) {
                                fly = new FrameLayout(getContext());
                                flyFull = new ImageView(getContext());
                                flyFull.setImageBitmap(flyBmp);
                                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
                                lp.leftMargin = web.getLeft(); lp.topMargin = web.getTop();
                                fly.addView(flyFull, lp);
                                ((ViewGroup) web.getParent()).addView(fly, new ViewGroup.LayoutParams(-1, -1));
                                out.put("ok", true);
                                flyBmp.prepareToDraw();   // handed to the graphics chip ahead of the first frame that shows it
                            } else if (seq == flySeq) flyCut();
                        } catch (Exception e) { Log.w("GaznaList", e); flyCut(); }
                        call.resolve(out);
                    }
                }, main);
            } catch (Exception e) { Log.w("GaznaList", e); flyCut(); call.resolve(out); }
        } });
    }

    // kind: "sheet" slides down, "center" shrinks and fades, "drawer" slides to the left; times and curves are those of the page's styles
    @PluginMethod
    public void leave(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            call.resolve();
            if (!flying || fly == null) return;
            final int seq = flySeq;
            final WebView web = getBridge().getWebView();
            final boolean[] done = { false };
            final Runnable go = new Runnable() { public void run() {
                if (done[0] || seq != flySeq || fly == null) return;
                done[0] = true;
                try { flyGo(call, web); } catch (Exception e) { Log.w("GaznaList", e); flyCut(); }
            } };
            // the page has drawn itself without the window: only now is the still picture swapped for the moving one
            web.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                @Override public void onComplete(long id) { go.run(); }
            });
            main.postDelayed(go, 200);
        } });
    }

    private void flyGo(PluginCall call, View web) {
        final float k = d();
        String kind = call.getString("kind", "sheet");
        final int x = Math.max(0, Math.round(call.getFloat("x", 0f) * k)), y = Math.max(0, Math.round(call.getFloat("y", 0f) * k));
        final int w = Math.min(flyBmp.getWidth() - x, Math.round(call.getFloat("w", 0f) * k)), h = Math.min(flyBmp.getHeight() - y, Math.round(call.getFloat("h", 0f) * k));
        if (w <= 0 || h <= 0) { flyCut(); return; }
        final float r = call.getFloat("r", 0f) * k;
        final boolean sheet = "sheet".equals(kind), drawer = "drawer".equals(kind);

        View dim = new View(getContext());
        dim.setBackgroundColor(Color.argb(Math.round(call.getFloat("da", 0.55f) * 255), call.getInt("dr", 0), call.getInt("dg", 0), call.getInt("db", 0)));
        FrameLayout.LayoutParams all = new FrameLayout.LayoutParams(web.getWidth(), web.getHeight());
        all.leftMargin = web.getLeft(); all.topMargin = web.getTop();

        final Bitmap bmp = flyBmp;
        View box = new View(getContext()) {
            private final Rect src = new Rect(x, y, x + w, y + h), dst = new Rect(0, 0, w, h);
            @Override protected void onDraw(android.graphics.Canvas c) { c.drawBitmap(bmp, src, dst, null); }
        };
        if (r > 0) {
            box.setOutlineProvider(new android.view.ViewOutlineProvider() {
                @Override public void getOutline(View v, android.graphics.Outline o) {
                    int e = (int) Math.ceil(r);
                    if (sheet) o.setRoundRect(0, 0, w, h + e, r);           // only the top corners are round
                    else if (drawer) o.setRoundRect(-e, 0, w, h, r);       // only the right ones
                    else o.setRoundRect(0, 0, w, h, r);
                }
            });
            box.setClipToOutline(true);
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
        lp.leftMargin = web.getLeft() + x; lp.topMargin = web.getTop() + y;
        fly.addView(dim, all);
        fly.addView(box, lp);
        fly.removeView(flyFull); flyFull = null;

        long ms = drawer ? 200 : sheet ? 170 : 150, dimMs = drawer ? 200 : 170;
        android.view.animation.Interpolator in = drawer ? new android.view.animation.PathInterpolator(0.4f, 0f, 1f, 1f) : new android.view.animation.PathInterpolator(0.42f, 0f, 1f, 1f);
        if (sheet) box.animate().translationY(h).alpha(0.6f).setDuration(ms).setInterpolator(in).start();
        else if (drawer) box.animate().translationX(-w).setDuration(ms).setInterpolator(in).start();
        else box.animate().scaleX(0.95f).scaleY(0.95f).alpha(0f).setDuration(ms).setInterpolator(in).start();
        dim.animate().alpha(0f).setDuration(dimMs).setInterpolator(new android.view.animation.PathInterpolator(0.25f, 0.1f, 0.25f, 1f)).start();
        main.removeCallbacks(flyEnd);
        main.postDelayed(flyEnd, Math.max(ms, dimMs) + 30);
    }

    @PluginMethod
    public void cut(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() { flyCut(); call.resolve(); } });
    }

    private float d() { return getContext().getResources().getDisplayMetrics().density; }

    private void ensure() {
        if (back != null) return;
        final View web = getBridge().getWebView();
        ViewGroup parent = (ViewGroup) web.getParent();
        back = new FrameLayout(getContext());
        rows = new NativeRows(getContext(), new NativeRows.Listener() {
            public void event(String name, JSObject data) {
                // a long press changes the page (selection): the list moves under the finger, which must not count as scrolling
                if ("long".equals(name)) main.post(new Runnable() { public void run() {
                    if (!forwarding) return;
                    swallow = true;
                    MotionEvent c = MotionEvent.obtain(SystemClock.uptimeMillis(), SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, 0, 0, 0);
                    rows.dispatchTouchEvent(c);
                    c.recycle();
                } });
                notifyListeners(name, data);
            }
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
            swallow = false;
            forwarding = active && inside(e.getX() / d(), e.getY() / d());
            if (forwarding) notifyListeners("down", new JSObject());
        }
        if (!forwarding) return false;
        if (swallow) {
            if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) forwarding = false;
            return true;
        }
        MotionEvent copy = MotionEvent.obtain(e);
        copy.offsetLocation(web.getLeft() - back.getLeft() - rows.getLeft(), web.getTop() - back.getTop() - rows.getTop());
        rows.dispatchTouchEvent(copy);
        copy.recycle();
        if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) forwarding = false;
        return true;
    }

    // calls are applied strictly in the order the page made them: one that waits for the page to be ready holds back those behind it
    private final ArrayDeque<Object[]> waiting = new ArrayDeque<>();
    private boolean holding;

    private void drain() {
        while (!holding && !waiting.isEmpty()) {
            final Object[] next = waiting.poll();
            final Runnable now = (Runnable) next[0];
            if (!(Boolean) next[1]) { now.run(); continue; }
            holding = true;
            final boolean[] done = { false };
            final Runnable once = new Runnable() { public void run() {
                if (done[0]) return;
                done[0] = true; now.run();
                // what belongs to the same change of the page is applied with it, in the same frame
                while (!waiting.isEmpty() && (Boolean) waiting.peek()[2]) ((Runnable) waiting.poll()[0]).run();
                holding = false; drain();
            } };
            // together with the page: applied when the page's own change is ready to be drawn, so both appear in one frame
            getBridge().getWebView().postVisualStateCallback(0, new WebView.VisualStateCallback() {
                @Override public void onComplete(long id) { once.run(); }
            });
            main.postDelayed(once, 300);   // a page that is not being drawn must not stop the list
        }
    }

    private void ui(final PluginCall call, final Runnable r) {
        final Runnable now = new Runnable() {
            public void run() {
                try { ensure(); r.run(); call.resolve(); } catch (Exception e) { call.reject(String.valueOf(e)); }
            }
        };
        getActivity().runOnUiThread(new Runnable() {
            public void run() {
                waiting.add(new Object[] { now, Boolean.TRUE.equals(call.getBoolean("sync", false)), Boolean.TRUE.equals(call.getBoolean("join", false)) });
                drain();
            }
        });
    }

    // where the list is, whether it is shown and whether it takes touches
    @PluginMethod
    public void frame(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            boolean shown = Boolean.TRUE.equals(call.getBoolean("shown", false));
            active = shown && Boolean.TRUE.equals(call.getBoolean("active", false));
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
            shownForShot = false;
            back.setVisibility(View.VISIBLE);
        } });
    }

    @PluginMethod
    public void guard(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() { lockMs = call.getInt("lockMs", -1); call.resolve(); } });
    }

    // the app is left: keep a picture of the whole screen (in memory only) to show until the page has drawn itself again
    @Override protected void handleOnPause() {
        paused = true; stopped = false; leftAt = SystemClock.elapsedRealtime();
        unveil.run();
        flyCut();
        if (back == null || lockMs == 0 || Build.VERSION.SDK_INT < 26) return;
        try {
            main.removeCallbacks(dropShots); dropShots.run();
            View web = getBridge().getWebView();
            shoot(web, web.getWidth(), web.getHeight());
        } catch (Exception e) { Log.w("GaznaList", e); }
    }

    @Override protected void handleOnStop() { stopped = true; }

    // one lock colour over the whole screen while the PIN screen is being built; it never stays longer than 1.5 s
    private View veilView;
    private final Runnable unveil = new Runnable() { public void run() {
        main.removeCallbacks(this);
        if (veilView == null) return;
        ViewGroup p = (ViewGroup) veilView.getParent();
        if (p != null) p.removeView(veilView);
        veilView = null;
    } };

    private void veil() {
        unveil.run();
        ViewGroup p = (ViewGroup) getBridge().getWebView().getParent();
        if (p == null) return;
        veilView = new View(getContext());
        veilView.setBackgroundColor(0xFF4A2D17);
        veilView.setClickable(true);   // no touch reaches the page underneath
        p.addView(veilView, new ViewGroup.LayoutParams(-1, -1));
        main.postDelayed(unveil, 1500);
    }

    // the page says what it shows now is safe to see
    @PluginMethod
    public void unveil(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            if (veilView != null) getBridge().getWebView().postVisualStateCallback(0, new WebView.VisualStateCallback() {
                @Override public void onComplete(long id) { main.post(unveil); }
            });
            call.resolve();
        } });
    }

    private void shoot(View web, final int w, final int h) {
        if (w <= 0 || h <= 0) return;
        final Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        int[] at = new int[2]; web.getLocationInWindow(at);
        final int l = web.getLeft() - back.getLeft(), t = web.getTop() - back.getTop();
        PixelCopy.request(getActivity().getWindow(), new Rect(at[0], at[1], at[0] + w, at[1] + h), bmp, new PixelCopy.OnPixelCopyFinishedListener() {
            @Override public void onPixelCopyFinished(int result) {
                if (result != PixelCopy.SUCCESS || !paused) return;
                ImageView v = new ImageView(getContext());
                v.setImageBitmap(bmp);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
                lp.leftMargin = l; lp.topMargin = t;
                back.addView(v, lp);
                shots.add(v);
                if (back.getVisibility() != View.VISIBLE) { shownForShot = true; back.setVisibility(View.VISIBLE); }
            }
        }, main);
    }

    @Override protected void handleOnResume() {
        paused = false;
        if (back == null) return;
        // away for so long that the page will ask for the PIN: neither the picture nor the list may be seen
        if (stopped && lockMs >= 0 && SystemClock.elapsedRealtime() - leftAt >= Math.max(0, lockMs - 1000)) {
            getActivity().getWindow().getDecorView().setBackgroundColor(0xFF4A2D17);   // one lock colour from the very first moment (the page paints the bars again itself)
            veil();   // the page may still show its last picture from before leaving: nothing of it is seen until the PIN screen is drawn
            stopped = false; dropShots.run(); back.setVisibility(View.INVISIBLE); active = false; return;
        }
        stopped = false;
        if (shots.isEmpty()) return;
        getBridge().getWebView().postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) { main.postDelayed(dropShots, 250); }
        });
        main.postDelayed(dropShots, 1500);   // whatever happens, the picture does not stay
    }

    @PluginMethod
    public void meterStart(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            frames = late = 0; sum = worst = 0; worstAt = -1; startedAt = System.nanoTime();
            parts = new double[5];
            lateSum = new double[6];
            if (Build.VERSION.SDK_INT < 24 || meter != null) return;
            float hz = getActivity().getWindowManager().getDefaultDisplay().getRefreshRate();
            final double period = 1000.0 / (hz > 1 ? hz : 60);
            meter = new Window.OnFrameMetricsAvailableListener() {
                @Override public void onFrameMetricsAvailable(Window window, FrameMetrics m, int dropped) {
                    if (m.getMetric(FrameMetrics.FIRST_DRAW_FRAME) == 1) return;
                    double ms = m.getMetric(FrameMetrics.TOTAL_DURATION) / 1e6;
                    double limit = Build.VERSION.SDK_INT >= 31 ? m.getMetric(FrameMetrics.DEADLINE) / 1e6 : period * 1.5;
                    frames++; sum += ms;
                    if (ms > worst || ms > limit) {
                        double[] p = {
                            part(m, FrameMetrics.UNKNOWN_DELAY_DURATION),
                            part(m, FrameMetrics.INPUT_HANDLING_DURATION) + part(m, FrameMetrics.ANIMATION_DURATION) + part(m, FrameMetrics.LAYOUT_MEASURE_DURATION),
                            part(m, FrameMetrics.DRAW_DURATION) + part(m, FrameMetrics.SYNC_DURATION),
                            part(m, FrameMetrics.COMMAND_ISSUE_DURATION) + part(m, FrameMetrics.SWAP_BUFFERS_DURATION),
                            Build.VERSION.SDK_INT >= 31 ? part(m, FrameMetrics.GPU_DURATION) : 0 };
                        if (ms > worst) { worst = ms; parts = p; worstAt = Build.VERSION.SDK_INT >= 26 ? Math.max(0, m.getMetric(FrameMetrics.VSYNC_TIMESTAMP) - startedAt) / 1e6 : -1; }   // what the longest frame was made of
                        if (ms > limit) { late++; for (int i = 0; i < 5; i++) lateSum[i] += p[i]; lateSum[5] += ms; }
                    }
                }
            };
            getActivity().getWindow().addOnFrameMetricsAvailableListener(meter, main);
        } });
    }

    private static double part(FrameMetrics m, int id) { return Math.max(0, m.getMetric(id)) / 1e6; }

    @PluginMethod
    public void meterStop(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            if (meter != null) getActivity().getWindow().removeOnFrameMetricsAvailableListener(meter);
            meter = null;
            JSObject o = new JSObject();
            o.put("frames", frames); o.put("late", late); o.put("avg", frames > 0 ? sum / frames : 0); o.put("worst", worst); o.put("at", worstAt);
            JSArray split = new JSArray();
            if (parts != null) for (double v : parts) split.put(Math.round(v));
            o.put("parts", split);
            JSArray lates = new JSArray();
            if (lateSum != null) for (double v : lateSum) lates.put(Math.round(v));
            o.put("lateSum", lates);
            o.put("hz", (double) getActivity().getWindowManager().getDefaultDisplay().getRefreshRate());
            o.put("phone", Build.MODEL + ", Android " + Build.VERSION.RELEASE);
            call.resolve(o);
        } });
    }

    @PluginMethod
    public void painted(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            if (rows == null) { call.resolve(); return; }
            rows.painted(new Runnable() { public void run() { call.resolve(); } });
        } });
    }

    @PluginMethod
    public void auto(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                ensure();
                rows.auto(call.getFloat("vy", 0f), call.getFloat("vx", 0f), call.getInt("ms", 2000), Boolean.TRUE.equals(call.getBoolean("rail", false)), new Runnable() { public void run() {
                    int n = Math.max(1, rows.autoFrames);
                    JSObject o = new JSObject();
                    o.put("frames", rows.autoFrames);
                    o.put("layout", Math.round(rows.layoutNs / 1e5 / n) / 10.0);
                    o.put("draw", Math.round(rows.drawNs / 1e5 / n) / 10.0);
                    o.put("text", Math.round(rows.textNs / 1e5 / n) / 10.0);
                    call.resolve(o);
                } });
            } catch (Exception e) { call.reject(String.valueOf(e)); }
        } });
    }

    @PluginMethod
    public void probe(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                ensure();
                rows.probe(Boolean.TRUE.equals(call.getBoolean("sideways", false)), new NativeRows.Probe() {
                    public void done(boolean possible, boolean running, boolean moved, boolean opened) {
                        JSObject o = new JSObject();
                        o.put("possible", possible); o.put("running", running); o.put("moved", moved); o.put("opened", opened);
                        call.resolve(o);
                    }
                });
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

    // the PIN lock: the texts of the records and the pictures of the screen are dropped
    @PluginMethod
    public void clear(final PluginCall call) {
        ui(call, new Runnable() { public void run() {
            active = false;
            flyCut();
            if (flyBmp != null) flyBmp.eraseColor(0);   // no picture of the records stays in memory after the lock
            dropShots.run();
            back.setVisibility(View.INVISIBLE);
            rows.clear();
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

    // the smoothness check: opens and closes the real keyboard and tells whether Android shows it (-1: this Android cannot say)
    @PluginMethod
    public void keyboard(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                WebView web = getBridge().getWebView();
                android.view.inputmethod.InputMethodManager imm = (android.view.inputmethod.InputMethodManager) getActivity().getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
                String act = call.getString("act", "state");
                if ("show".equals(act)) { web.requestFocus(); imm.showSoftInput(web, 0); }
                else if ("hide".equals(act)) imm.hideSoftInputFromWindow(web.getWindowToken(), 0);
                int visible = -1;
                if (Build.VERSION.SDK_INT >= 30) {
                    android.view.WindowInsets in = getActivity().getWindow().getDecorView().getRootWindowInsets();
                    if (in != null) visible = in.isVisible(android.view.WindowInsets.Type.ime()) ? 1 : 0;
                }
                JSObject o = new JSObject();
                o.put("visible", visible);
                call.resolve(o);
            } catch (Exception e) { call.reject(String.valueOf(e)); }
        } });
    }
}
