package app.gazna.archive;

import android.content.Context;
import android.graphics.Bitmap;
import android.view.Choreographer;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.BoringLayout;
import android.text.Layout;
import android.os.SystemClock;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.util.LruCache;
import android.widget.FrameLayout;
import android.widget.OverScroller;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.getcapacitor.JSObject;
import java.util.HashMap;
import java.util.HashSet;
import org.json.JSONArray;
import org.json.JSONObject;

// draws the rows like .tr of the page (style.css): same widths, row height, fonts, colours, frozen columns, checkbox, check marks, pinned rows
class NativeRows extends FrameLayout {
    interface Listener { void event(String name, JSObject data); }

    static int parse(String s, int fallback) {
        try {
            s = s.trim();
            if (s.length() == 4) s = "#" + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3);
            return Color.parseColor(s);
        } catch (Exception e) { return fallback; }
    }

    private static final int CB = 0, ID = 1, INV = 2, TEXT = 3, NUM = 4, CHECK = 5;

    private final float d;
    private final Listener out;
    private final HashMap<Integer, HashMap<Integer, JSONArray>> sets = new HashMap<>();   // column set -> handle -> [handle, uuid, pinned, cells...]
    private HashMap<Integer, JSONArray> store = new HashMap<>();   // the set on screen
    private int cid;
    private float wantX;           // where the finger is (offX: what is drawn)
    private int[] order = new int[0];
    private final HashSet<Integer> sel = new HashSet<>();
    private int cur = -1, hl = -1, gen;

    private int[] type = new int[0];
    private float[] colX = new float[0], colW = new float[0];
    private boolean[] stick = new boolean[0];
    private int lastStick = -1, rowPx = 1;
    private float rowCss = 66, inl, maxX, offX;
    private int cChip, cSurface, cText, cMuted, cBorder, cBar, cOk, cOutline, cRowHl, cRowSel, cPin, cPinSel, cPinLine, cPinBottom, cAccent, cAccentText;
    private int level = 2;
    private long hlStart, lastScroll;
    private boolean longFired;
    private final LruCache<String, Layout> made = new LruCache<>(3000);   // prepared cell texts
    long layoutNs, drawNs, textNs;  // the smoothness check: time spent on rows while the slider runs (textNs: the part of drawNs that prepares texts)
    int autoFrames;
    private final PathInterpolator ease = new PathInterpolator(.25f, .1f, .25f, 1f), easeOut = new PathInterpolator(0f, 0f, .58f, 1f);
    private final Runnable longPress = new Runnable() { public void run() { fireLong(); } };
    private TextPaint text, inv, id, num;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean dark, slow;

    // header of the table: labels and marks as the page has them (the page keeps taking its touches)
    private final Head head;
    private int headPx;
    private String[] hLabel = new String[0];
    private int[] hFlags = new int[0];
    private float hFont = 12;

    // fast scroll slider of the right edge (.srail of the page), px in this view
    private final Rail rail;
    private boolean railShown;
    private float rx, ry, rw, rh, railFont = 14, railK, railOnT, pdx, pdy;
    private boolean caughtRun, strayed;   // this touch stopped a running list; it has moved since
    private int railMode, lastPos = -1;   // 0 none, 1 finger down, 2 dragging, 3 ignored
    private boolean railEdge;
    private long railT;

    private final RecyclerView list;
    private final LinearLayoutManager lm;
    private final Adapter adapter = new Adapter();

    private final OverScroller fling;
    private final int slop;
    private float x0, y0, lx;
    private boolean pan, user;
    private VelocityTracker vt;

    NativeRows(Context c, Listener listener) {
        super(c);
        this.out = listener;
        d = c.getResources().getDisplayMetrics().density;
        fling = new OverScroller(c);
        slop = ViewConfiguration.get(c).getScaledTouchSlop();
        list = new RecyclerView(c) {
            @Override protected void onLayout(boolean changed, int l, int t, int r, int b) {
                long t0 = System.nanoTime();
                super.onLayout(changed, l, t, r, b);
                layoutNs += System.nanoTime() - t0;
            }
            @Override public boolean onTouchEvent(MotionEvent e) {
                // a tap on the empty space under the last row (closes the card on wide screens, like on the page)
                if (e.getActionMasked() == MotionEvent.ACTION_UP && findChildViewUnder(e.getX(), e.getY()) == null && Math.abs(e.getY() - (y0 - headPx)) < slop) out.event("empty", new JSObject());
                return super.onTouchEvent(e);
            }
        };
        lm = new LinearLayoutManager(c);
        list.setLayoutManager(lm);
        list.setHasFixedSize(true);
        list.setItemViewCacheSize(20);
        list.setItemAnimator(null);
        list.setClipToPadding(false);
        list.setAdapter(adapter);
        list.addOnScrollListener(new RecyclerView.OnScrollListener() {
            @Override public void onScrolled(RecyclerView r, int dx, int dy) { if (user) { lastScroll = SystemClock.uptimeMillis(); report(); checkSoon(60); } }
            @Override public void onScrollStateChanged(RecyclerView r, int state) {
                if (state == RecyclerView.SCROLL_STATE_DRAGGING) { user = true; removeCallbacks(longPress); }
                else if (state == RecyclerView.SCROLL_STATE_IDLE && user) { report(); user = false; }
            }
        });
        list.addItemDecoration(new Glow());
        head = new Head(c);
        rail = new Rail(c);
        addView(list, new FrameLayout.LayoutParams(-1, -1));
        addView(head, new FrameLayout.LayoutParams(-1, 0));
        addView(rail, new FrameLayout.LayoutParams(-1, -1));
        // the thumb follows the list in the same frame, however the list was moved
        list.getViewTreeObserver().addOnPreDrawListener(() -> {
            int y = posY();
            if (y != lastPos) { lastPos = y; rail.invalidate(); }
            return true;
        });
    }

    // header height, and where the slider is (px of this view; h <= 0: no slider)
    void frame(int headHeight, float x, float y, float w, float h) {
        if (headHeight != headPx) {
            headPx = headHeight;
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) head.getLayoutParams();
            lp.height = headPx; head.setLayoutParams(lp);
            lp = (FrameLayout.LayoutParams) list.getLayoutParams();
            lp.topMargin = headPx; list.setLayoutParams(lp);
        }
        railShown = h > 0; rx = x; ry = y; rw = w; rh = h;
        head.invalidate(); rail.invalidate();
    }

    // flags: 1 sorted, 2 filtered, 4 right aligned, 8 centred, 16 has a resize handle, 32 the handle is held
    void head(JSONObject s) {
        JSONArray a = s.optJSONArray("cells");
        int n = a == null ? 0 : a.length();
        hLabel = new String[n]; hFlags = new int[n];
        for (int i = 0; i < n; i++) {
            JSONArray c = a.optJSONArray(i);
            hLabel[i] = c.optString(0); hFlags[i] = c.optInt(1);
        }
        hFont = (float) s.optDouble("font", 12) * d;
        railFont = (float) s.optDouble("rail", 14) * d;
        head.invalidate();
    }

    void slide(int dir) {
        for (View v : new View[] { list, head }) {
            v.animate().cancel();
            v.setTranslationX((dir < 0 ? -28 : 28) * d);
            v.setAlpha(0.6f);
            v.animate().translationX(0).alpha(1f).setDuration(220).setStartDelay(0).setInterpolator(new PathInterpolator(.2f, .8f, .2f, 1f)).start();
        }
    }

    // tells when rows with contents are really on the screen (the lock screen waits for this)
    void painted(final Runnable done) {
        final int[] left = { 60, 2 };   // give up after, frames to let pass once they are there
        Choreographer.getInstance().postFrameCallback(new Choreographer.FrameCallback() {
            @Override public void doFrame(long now) {
                View v = list.getChildAt(0);
                boolean there = v != null && ((Row) v).r != null && isShown() && !list.isLayoutRequested();
                if (there) left[1]--;
                if (left[1] <= 0 || --left[0] <= 0) done.run();
                else Choreographer.getInstance().postFrameCallback(this);
            }
        });
    }

    // the smoothness check: the list runs by itself (down and sideways, turning back at the ends), css px per second
    void auto(float vy, float vx, final int ms, final boolean slider, final Runnable done) {   // slider: as if the finger pulled it down and up
        final float[] v = { vy * d, vx * d };
        final long[] t = { 0, 0 };   // start, previous frame
        fling.forceFinished(true); list.stopScroll();
        layoutNs = drawNs = textNs = 0; autoFrames = 0;
        if (slider) railMark(true);   // the page behaves as when the finger holds the slider
        Choreographer.getInstance().postFrameCallback(new Choreographer.FrameCallback() {
            @Override public void doFrame(long now) {
                autoFrames++;
                if (t[0] == 0) { t[0] = now; t[1] = now; }
                float dt = Math.min(0.05f, (now - t[1]) / 1e9f); t[1] = now;
                if (slider) {
                    float k = Math.min(1f, (now - t[0]) / 1e6f / ms);
                    railTo(k < .5f ? k * 2 : (1 - k) * 2); rail.invalidate();
                }
                if (v[0] != 0) {
                    if (!list.canScrollVertically(v[0] > 0 ? 1 : -1)) v[0] = -v[0];
                    user = true; list.scrollBy(0, Math.round(v[0] * dt));
                }
                if (v[1] != 0 && maxX > 0) {
                    if ((v[1] > 0 && wantX >= maxX) || (v[1] < 0 && wantX <= 0)) v[1] = -v[1];
                    offX = wantX = Math.max(0, Math.min(maxX, wantX + v[1] * dt));
                    redraw(); report();
                }
                if ((now - t[0]) / 1000000 < ms) Choreographer.getInstance().postFrameCallback(this);
                else { user = false; if (slider) railMark(false); done.run(); }
            }
        });
    }

    // the smoothness check: the list is set running, then a made-up finger either pulls it sideways or only touches it
    interface Probe { void done(boolean possible, boolean running, boolean moved, boolean opened); }
    private boolean probing;
    private int probeTaps;

    void probe(final boolean sideways, final Probe done) {
        fling.forceFinished(true); list.stopScroll();
        final int w = getWidth(), h = getHeight();
        if (w <= 0 || h <= headPx || order.length == 0 || (sideways && maxX <= 2 * slop)) { done.done(false, false, false, false); return; }
        user = true;   // the page follows, as when a finger threw the list
        list.fling(0, (list.canScrollVertically(1) ? 1 : -1) * Math.round(4000 * d));
        postDelayed(() -> {
            final boolean running = list.getScrollState() == RecyclerView.SCROLL_STATE_SETTLING;
            final float start = wantX, y = headPx + (h - headPx) / 2f;
            final boolean left = wantX < maxX / 2;   // pulled towards the side that has room
            final float from = !sideways ? w * 0.5f : left ? w * 0.8f : w * 0.2f;
            final float travel = !sideways ? 0 : left ? -w * 0.5f : w * 0.5f;
            final long down = SystemClock.uptimeMillis();
            probing = true; probeTaps = 0;
            finger(down, MotionEvent.ACTION_DOWN, from, y);
            final int[] step = { 0 };
            post(new Runnable() { public void run() {
                if (sideways && step[0] < 6) {
                    step[0]++;
                    finger(down, MotionEvent.ACTION_MOVE, from + travel * step[0] / 6f, y);
                    postDelayed(this, 16);
                    return;
                }
                finger(down, MotionEvent.ACTION_UP, from + travel, y);
                postDelayed(() -> {
                    final boolean moved = Math.abs(wantX - start) > slop;
                    fling.forceFinished(true); list.stopScroll();
                    probing = false; user = false;
                    done.done(true, running, moved, probeTaps > 0);
                }, 300);
            } });
        }, 200);
    }

    private void finger(long down, int action, float x, float y) {
        MotionEvent e = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
        dispatchTouchEvent(e);
        e.recycle();
    }

    private int posY() {
        int p = lm.findFirstVisibleItemPosition();
        View v = p < 0 ? null : lm.findViewByPosition(p);
        return v == null ? 0 : p * rowPx - v.getTop();
    }

    private void report() { report(posY()); }

    private void report(int y) {
        JSObject o = new JSObject();
        o.put("x", (double) (wantX / d));
        o.put("y", y * (double) rowCss / rowPx);
        o.put("gen", gen);
        out.event("scroll", o);
    }

    // scroll position set by the page (slider, jump button, restored place, header swipe)
    void to(float xCss, float yCss) {
        user = false;
        fling.forceFinished(true);
        list.stopScroll();
        int y = Math.max(0, Math.round(yCss * rowPx / rowCss));
        lm.scrollToPositionWithOffset(y / rowPx, -(y % rowPx));
        offX = wantX = Math.max(0, Math.min(maxX, xCss * d));
        redraw();
        checkSoon(60);
    }

    void style(JSONObject s) {
        JSONObject c = s.optJSONObject("colors");
        cSurface = parse(c.optString("surface"), 0xFFFFFFFF); cText = parse(c.optString("text"), 0xFF2B2118);
        cMuted = parse(c.optString("muted"), 0xFF6B5A46); cBorder = parse(c.optString("border"), 0xFFDCCFB8);
        cBar = parse(c.optString("bar"), 0xFF5B3A1E); cOk = parse(c.optString("ok"), 0xFF147A33);
        cOutline = parse(c.optString("outline"), 0xFF8C7A63); cRowHl = parse(c.optString("rowHl"), 0xFFF5EBD8);
        cRowSel = parse(c.optString("rowSel"), 0xFFEFE3CC);
        cChip = parse(c.optString("chip"), 0xFFE4D7C3);
        cAccent = parse(c.optString("accent"), 0xFF5B3A1E); cAccentText = parse(c.optString("accentText"), 0xFFFFFFFF);
        level = s.optInt("level", 2);
        dark = s.optBoolean("dark");
        slow = s.optBoolean("slow");
        cPin = dark ? 0xFF4A3918 : 0xFFFFEFC2;
        cPinSel = dark ? 0xFF5A4520 : 0xFFFFE29A;
        cPinLine = dark ? 0x66FFB93C : 0x73A0690A;
        cPinBottom = dark ? 0x4CFFB93C : 0x59A0690A;
        float fs = (float) s.optDouble("font", 16);
        int y = posY();
        rowCss = (float) s.optDouble("rowH", 66);
        int oldRow = rowPx;
        rowPx = Math.max(1, Math.round(rowCss * d));
        inl = (float) s.optDouble("inl", 0) * d;
        maxX = (float) s.optDouble("maxX", 0) * d;
        offX = Math.min(offX, maxX);
        wantX = Math.min(wantX, maxX);
        text = tp(fs * 0.9f, cText, false); inv = tp(fs * 0.9f, cText, true);
        id = tp(fs * 0.8f, cMuted, false); num = tp(fs * 0.9f, cText, false);
        made.evictAll();   // made with the paints above
        JSONArray cols = s.optJSONArray("cols");
        int n = cols.length();
        type = new int[n]; colX = new float[n]; colW = new float[n]; stick = new boolean[n]; lastStick = -1;
        float x = 0;
        for (int i = 0; i < n; i++) {
            JSONObject col = cols.optJSONObject(i);
            type[i] = col.optInt("t"); colW[i] = (float) col.optDouble("w") * d; colX[i] = x; x += colW[i];
            stick[i] = col.optBoolean("s");
            if (stick[i]) lastStick = i;
        }
        list.setPadding(0, 0, 0, Math.round((float) s.optDouble("padBottom", 0) * d));
        if (rowPx != oldRow) list.setAdapter(adapter);   // new row height: new row views
        else adapter.notifyDataSetChanged();           // keeps the views: no empty frame
        y = y * rowPx / oldRow;
        lm.scrollToPositionWithOffset(y / rowPx, -(y % rowPx));
        head.invalidate(); rail.invalidate();
    }

    // a row on screen without contents is asked for, again and again until it is there
    private boolean checking;
    private final Runnable check = new Runnable() {
        public void run() {
            checking = false;
            int a = lm.findFirstVisibleItemPosition(), b = lm.findLastVisibleItemPosition(), from = -1, to = -1;
            for (int p = a; a >= 0 && p <= b && p < order.length; p++) {
                if (store.get(order[p]) != null) continue;
                if (from < 0) from = p;
                to = p;
            }
            if (from >= 0) {
                JSObject o = new JSObject();
                o.put("from", from); o.put("to", to); o.put("gen", gen);
                out.event("need", o);
                checkSoon(400);
            } else {
                for (int i = 0; i < list.getChildCount(); i++) refresh(list.getChildAt(i));
            }
        }
    };

    private void checkSoon(long ms) {
        if (checking) return;
        checking = true;
        postDelayed(check, ms);
    }

    private HashMap<Integer, JSONArray> put(JSONObject s) {
        HashMap<Integer, JSONArray> set = sets.get(s.optInt("cid"));
        if (set == null) { set = new HashMap<>(); sets.put(s.optInt("cid"), set); }
        JSONArray put = s.optJSONArray("put");
        if (put != null) for (int i = 0; i < put.length(); i++) { JSONArray r = put.optJSONArray(i); set.put(r.optInt(0), r); }
        return set;
    }

    void data(JSONObject s) {
        store = put(s);
        cid = s.optInt("cid");
        JSONArray o = s.optJSONArray("order");
        if (o != null) {
            int[] next = new int[o.length()];
            for (int i = 0; i < next.length; i++) next[i] = o.optInt(i);
            order = next;
        }
        gen = s.optInt("gen");
        user = false;
        adapter.notifyDataSetChanged();
        checkSoon(60);
    }

    // forget every record: nothing of them stays in memory while the app is locked
    void clear() {
        fling.forceFinished(true); list.stopScroll();
        removeCallbacks(longPress);
        sets.clear(); store = new HashMap<>(); cid = 0; order = new int[0];
        sel.clear(); cur = hl = -1;
        made.evictAll();
        list.setAdapter(null); list.getRecycledViewPool().clear(); list.setAdapter(adapter);   // row views keep texts: new ones
        rail.invalidate();
    }

    // rows that follow later (the rest of the tab, or changed ones)
    void more(JSONObject s) {
        put(s);
        if (s.optInt("cid") != cid) return;
        for (int i = 0; i < list.getChildCount(); i++) refresh(list.getChildAt(i));
    }

    private void refresh(View v) {
        int p = list.getChildAdapterPosition(v);
        if (p < 0 || p >= order.length) return;
        JSONArray r = store.get(order[p]);
        if (r != ((Row) v).r) ((Row) v).bind(r);
    }

    void state(JSONObject s) {
        sel.clear();
        JSONArray a = s.optJSONArray("sel");
        if (a != null) for (int i = 0; i < a.length(); i++) sel.add(a.optInt(i));
        cur = s.optInt("cur", -1);
        int next = s.optInt("hl", -1);
        if (next != hl) hlStart = SystemClock.uptimeMillis();
        hl = next;
        redraw();
    }

    private void redraw() {
        for (int i = 0; i < list.getChildCount(); i++) list.getChildAt(i).invalidate();
        list.invalidate(); head.invalidate(); rail.invalidate();
    }

    // the list appears like #rows.listin of the page: a short fade; level 3: the first ten rows come up one after another
    void appear(final boolean wave) {
        post(new Runnable() { public void run() {
            for (int i = 0; i < list.getChildCount(); i++) {
                View v = list.getChildAt(i);
                calm(v);
                boolean w = wave && i < 10;
                v.setAlpha(w ? .35f : .6f);
                if (w) { v.setTranslationY(14 * d); v.setScaleX(.985f); v.setScaleY(.985f); }
                v.animate().alpha(1f).translationY(0).scaleX(1f).scaleY(1f)
                        .setStartDelay(w ? 30L * i : 0L).setDuration(w ? 420 : 200)
                        .setInterpolator(w ? new PathInterpolator(.2f, .9f, .3f, 1.1f) : ease).start();
            }
        } });
    }

    private static void calm(View v) {
        v.animate().cancel();
        v.setAlpha(1f); v.setTranslationY(0); v.setScaleX(1f); v.setScaleY(1f);
    }

    // bold of the phone's chosen font (DEFAULT_BOLD can stay the factory one)
    private static final Typeface BOLD = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

    private static int mix(int a, int b, float f) {
        return Color.argb(Math.round(Color.alpha(a) + (Color.alpha(b) - Color.alpha(a)) * f), Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * f),
                Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * f), Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * f));
    }

    // some phone fonts have no real bold: then it is drawn thickened, so bold text is bold whatever font is chosen
    private static Boolean thin;
    private static void bold(Paint p, Typeface face) {
        if (thin == null) thin = ink(BOLD) < ink(Typeface.DEFAULT) * 1.08;
        p.setTypeface(face);
        p.setFakeBoldText(thin);
    }
    private static double ink(Typeface face) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(face); p.setTextSize(48); p.setColor(0xFF000000);
        Bitmap b = Bitmap.createBitmap(360, 80, Bitmap.Config.ALPHA_8);
        new Canvas(b).drawText("10268 Инв", 4, 60, p);
        int[] px = new int[360 * 80]; b.getPixels(px, 0, 360, 0, 0, 360, 80);
        double sum = 0; for (int v : px) sum += v >>> 24;
        b.recycle();
        return sum;
    }

    private TextPaint tp(float css, int color, boolean bold) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(css * d);
        p.setColor(color);
        if (bold) bold(p, BOLD);
        return p;
    }

    private Shader edgeShade;
    private void edge(Canvas cv, float x, float h) {
        if (edgeShade == null) edgeShade = new LinearGradient(0, 0, 5 * d, 0, 0x14000000, 0x00000000, Shader.TileMode.CLAMP);
        paint.setColor(0xFF000000);
        paint.setShader(edgeShade);
        cv.save();
        cv.translate(x, 0);
        cv.drawRect(0, 0, 5 * d, h, paint);
        cv.restore();
        paint.setShader(null);
    }

    // ---------- one row ----------
    private class Row extends View {
        private JSONArray r;
        private Layout[] cells = new Layout[0];
        private int shownBg, fromBg, toBg;
        private long bgStart;
        private boolean fresh = true;

        Row(Context c) { super(c); }

        void bind(JSONArray row) {
            r = row;
            fresh = true;
            calm(this);
            cells = new Layout[type.length];
            invalidate();
        }

        // laid out when the column is first drawn: columns off the screen cost nothing
        private Layout cell(int i, int at) {
            if (cells[i] != null) return cells[i];
            String s = r.optString(at);
            if (s.isEmpty()) return null;
            TextPaint p = type[i] == ID ? id : type[i] == INV ? inv : type[i] == NUM ? num : text;
            int w = Math.max(1, Math.round(colW[i] - 17 * d));
            Layout.Alignment side = type[i] == NUM ? Layout.Alignment.ALIGN_OPPOSITE : Layout.Alignment.ALIGN_NORMAL;
            // a text prepared once serves every row that shows it (and the row when it comes back)
            String key = type[i] + " " + w + " " + s;
            Layout kept = made.get(key);
            if (kept == null) {
                long t0 = System.nanoTime();
                made.put(key, kept = prepare(s, p, w, side, type[i] == TEXT));
                textNs += System.nanoTime() - t0;
            }
            return cells[i] = kept;
        }

        private Layout prepare(String s, TextPaint p, int w, Layout.Alignment side, boolean two) {
            // most cells are one short line: the light layout draws them the same and is made much faster
            BoringLayout.Metrics one = BoringLayout.isBoring(s, p);
            if (one != null && one.width <= w) return BoringLayout.make(s, p, w, side, 1f, 0f, one, false);
            return StaticLayout.Builder.obtain(s, 0, s.length(), p, w)
                    .setMaxLines(two ? 2 : 1).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(w)
                    .setLineSpacing(0, two ? 1.06f : 1f).setIncludePad(false)
                    .setTextDirection(TextDirectionHeuristics.LTR)
                    .setAlignment(side).build();
        }

        @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }

        @Override protected void onDraw(Canvas cv) {
            if (r == null) return;
            long started = System.nanoTime();
            paintRow(cv, getWidth(), getHeight());
            drawNs += System.nanoTime() - started;
        }

        private void paintRow(Canvas cv, int w, int h) {
            int handle = r.optInt(0);
            float inner = h - 2 * d;   // the cells end above the 2px bottom line of the row
            boolean isSel = sel.contains(handle), pinned = r.optInt(2) == 1;
            int target = pinned ? (isSel || cur == handle ? cPinSel : cPin) : cur == handle ? cRowHl : isSel ? cRowSel : isPressed() ? cRowHl : cSurface;
            long now = SystemClock.uptimeMillis();
            if (fresh || pinned || level == 1) { fresh = false; shownBg = fromBg = toBg = target; bgStart = 0; }
            else {   // .tr{transition:background-color .15s}
                if (target != toBg) { fromBg = shownBg; toBg = target; bgStart = now; }
                float t = Math.min(1f, (now - bgStart) / 150f);
                shownBg = t >= 1f ? toBg : mix(fromBg, toBg, ease.getInterpolation(t));
                if (t < 1f) postInvalidateOnAnimation();
            }
            int bg = shownBg;
            float flash = 0;   // the new record (@keyframes rphl)
            if (hl == handle && level > 1) {
                float t = (now - hlStart) / 2200f;
                if (t < 1f) {
                    flash = t < .6f ? 1f : 1f - easeOut.getInterpolation((t - .6f) / .4f);
                    if (!pinned) bg = mix(bg, cRowSel, flash);
                    postInvalidateOnAnimation();
                }
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(bg);
            cv.drawRect(0, 0, w, h, paint);
            for (int pass = 0; pass < 2; pass++) {
                int k = 4;
                for (int i = 0; i < type.length; i++) {
                    int at = type[i] == CB ? -1 : k++;
                    if (stick[i] != (pass == 1)) continue;
                    float x = inl + (stick[i] ? colX[i] : colX[i] - offX);
                    if (x > w || x + colW[i] < 0) continue;
                    paint.setStyle(Paint.Style.FILL);
                    if (stick[i]) { paint.setColor(bg); cv.drawRect(x, 0, x + colW[i], h, paint); }
                    cv.save();
                    cv.clipRect(x, 0, x + colW[i], h);
                    if (type[i] == CB) box(cv, x + colW[i] / 2f, inner / 2f, isSel);
                    else if (type[i] == CHECK) mark(cv, x + colW[i] / 2f, inner / 2f, r.optInt(at) == 1);
                    else { Layout c = cell(i, at); if (c != null) { cv.translate(x + 8 * d, (inner - c.getHeight()) / 2f); c.draw(cv); } }
                    cv.restore();
                    paint.setStyle(Paint.Style.FILL);
                    paint.setColor(pinned ? cPinLine : cBorder);
                    cv.drawRect(x + colW[i] - d, 0, x + colW[i], inner, paint);
                    if (pinned) { paint.setColor(cPinBottom); cv.drawRect(x, inner - d, x + colW[i], inner, paint); }
                    if (i == lastStick && level > 1) edge(cv, x + colW[i], inner);   // soft shadow at the edge of the frozen columns
                }
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(cBorder);
            cv.drawRect(0, inner, w, h, paint);
            if (pinned && level > 1 && !slow) {
                int glow = dark ? 0x4DFFAA28 : 0x7AFFAA28;
                fade(cv, 0, 0, w, 7 * d, glow, 0x00FFAA28);
                fade(cv, 0, inner - 7 * d, w, inner, 0x00FFAA28, glow);
            }
            // box-shadows are off at animation level 1, on the page too
            if (pinned && level > 1) { paint.setColor(0xFFF2A81D); cv.drawRect(inl, 0, inl + 5 * d, inner - d, paint); }
            if (flash > 0) {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(2 * d * flash);
                paint.setColor(mix(cAccent & 0x00FFFFFF, cAccent, flash));
                cv.drawRect(d, d, w - d, inner - d, paint);
                paint.setStyle(Paint.Style.FILL);
            }
        }

        private void box(Canvas cv, float cx, float cy, boolean on) {
            RectF b = new RectF(cx - 9 * d, cy - 9 * d, cx + 9 * d, cy + 9 * d);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(on ? cAccent : cSurface);
            cv.drawRoundRect(b, 4 * d, 4 * d, paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(2 * d);
            paint.setColor(on ? cAccent : cMuted);
            cv.drawRoundRect(b, 4 * d, 4 * d, paint);
            if (on) tick(cv, cx, cy, 14 * d, cAccentText);
        }

        // the same path as IC.ok of the page (24 x 24 box)
        private void tick(Canvas cv, float cx, float cy, float size, int color) {
            float u = size / 24f, l = cx - size / 2, t = cy - size / 2;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(3 * u);
            paint.setColor(color);
            cv.drawLine(l + 4 * u, t + 12.5f * u, l + 9 * u, t + 17.5f * u, paint);
            cv.drawLine(l + 9 * u, t + 17.5f * u, l + 20 * u, t + 6 * u, paint);
        }

        private void mark(Canvas cv, float cx, float cy, boolean yes) {
            if (yes) { tick(cv, cx, cy, 20 * d, cOk); return; }
            float u = 20 * d / 24f;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(2.2f * u);
            paint.setColor(cOutline);
            cv.drawCircle(cx, cy, 8 * u, paint);
        }
    }

    private void fade(Canvas cv, float l, float t, float r, float b, int top, int bottom) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFF000000);
        paint.setShader(new LinearGradient(0, t, 0, b, top, bottom, Shader.TileMode.CLAMP));
        cv.drawRect(l, t, r, b, paint);
        paint.setShader(null);
    }

    // the outer light of a pinned row falls on its neighbours
    private class Glow extends RecyclerView.ItemDecoration {
        @Override public void onDrawOver(Canvas cv, RecyclerView parent, RecyclerView.State state) {
            if (level <= 1 || slow) return;
            for (int i = 0; i < parent.getChildCount(); i++) {
                Row v = (Row) parent.getChildAt(i);
                if (v.r == null || v.r.optInt(2) != 1) continue;
                float t = v.getTop() + v.getTranslationY(), b = v.getBottom() + v.getTranslationY();
                fade(cv, 0, t - 8 * d, v.getWidth(), t, 0x00FFB93C, 0x52FFB93C);
                fade(cv, 0, b, v.getWidth(), b + 8 * d, 0x52FFB93C, 0x00FFB93C);
            }
        }
    }

    private class Head extends View {
        private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final RectF bar = new RectF();

        Head(Context c) { super(c); }

        @Override protected void onDraw(Canvas cv) {
            int w = getWidth(), h = getHeight();
            if (type.length == 0 || h == 0) return;
            float inner = h - d;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(cChip);
            cv.drawRect(0, 0, w, h, paint);
            for (int pass = 0; pass < 2; pass++) {
                for (int i = 0; i < type.length; i++) {
                    if (stick[i] != (pass == 1)) continue;
                    float x = inl + (stick[i] ? colX[i] : colX[i] - offX), cw = colW[i];
                    if (x > w || x + cw < 0) continue;
                    paint.setStyle(Paint.Style.FILL);
                    if (stick[i]) { paint.setColor(cChip); cv.drawRect(x, 0, x + cw, h, paint); }
                    cv.save();
                    cv.clipRect(x, 0, x + cw, inner);
                    if (i < hLabel.length) label(cv, x, cw, inner, hLabel[i], hFlags[i]);
                    cv.restore();
                    paint.setStyle(Paint.Style.FILL);
                    paint.setColor(cBorder);
                    cv.drawRect(x + cw - d, 0, x + cw, inner, paint);
                    if (i == lastStick && level > 1) {
                        paint.setColor(0xFF000000);
                        paint.setShader(new LinearGradient(x + cw, 0, x + cw + 5 * d, 0, 0x14000000, 0x00000000, Shader.TileMode.CLAMP));
                        cv.drawRect(x + cw, 0, x + cw + 5 * d, inner, paint);
                        paint.setShader(null);
                    }
                }
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(cBorder);
            cv.drawRect(0, inner, w, h, paint);
        }

        private void label(Canvas cv, float x, float cw, float inner, String s, int f) {
            boolean sorted = (f & 1) != 0;
            tp.setTextSize(hFont);
            bold(tp, sorted && Build.VERSION.SDK_INT >= 28 ? Typeface.create(Typeface.DEFAULT, 800, false) : BOLD);
            String dot = (f & 2) != 0 ? "\u25CF " : "";
            float dw = dot.isEmpty() ? 0 : tp.measureText(dot), avail = Math.max(0, cw - 17 * d);
            CharSequence text = TextUtils.ellipsize(s, tp, Math.max(0, avail - dw), TextUtils.TruncateAt.END);
            float tw = dw + tp.measureText(text, 0, text.length());
            float at = x + (cw - d - tw) / 2f;   // every name stands in the middle of its column
            float base = inner / 2f - (tp.ascent() + tp.descent()) / 2f;
            if (dw > 0) { tp.setColor(cAccent); cv.drawText(dot, at, base, tp); }
            tp.setColor(sorted ? cAccent : cMuted);
            cv.drawText(text, 0, text.length(), at + dw, base, tp);
            if ((f & 16) != 0) {
                boolean held = (f & 32) != 0;
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(held ? cAccent : (cMuted & 0x00FFFFFF) | 0x66000000);
                bar.set(x + cw - 8 * d, inner * .28f, x + cw - 5 * d, inner * .72f);
                cv.drawRoundRect(bar, 2 * d, 2 * d, paint);
            }
        }
    }

    // ---------- the slider ----------
    private int maxY() { return Math.max(0, order.length * rowPx + list.getPaddingBottom() - list.getHeight()); }

    private class Rail extends View {
        private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final Paint soft = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF box = new RectF();

        Rail(Context c) { super(c); }

        @Override protected void onDraw(Canvas cv) {
            if (!railShown || order.length == 0) return;
            boolean on = railMode == 2;
            float want = on ? 1 : 0;
            long now = SystemClock.uptimeMillis();
            if (railOnT != want) {
                float step = level > 1 ? Math.max(1, now - railT) / 120f : 1;
                railOnT = want > railOnT ? Math.min(want, railOnT + step) : Math.max(want, railOnT - step);
                if (railOnT != want) postInvalidateOnAnimation();
            }
            railT = now;
            float th = 52 * d, max = maxY();
            float k = on ? railK : max > 0 ? Math.max(0, Math.min(1, posY() / max)) : 0;
            float top = ry + k * (rh - th), width = (4 + 10 * railOnT) * d, right = rx + rw - 4 * d;
            soft.setColor(cAccent);
            soft.setAlpha(Math.round((.55f + .45f * railOnT) * 255));
            box.set(right - width, top, right, top + th);
            float round = Math.min(4 * d, width / 2);
            cv.drawRoundRect(box, round, round, soft);
            if (!on) return;
            int i = Math.round(k * Math.max(0, order.length - 1));
            JSONArray r = store.get(order[i]);
            if (r == null) { checkSoon(60); return; }
            String s = r.optString(3);
            if (s.isEmpty()) return;
            tp.setTextSize(railFont);
            bold(tp, BOLD);
            tp.setColor(cAccentText);
            float bw = tp.measureText(s) + 28 * d, br = rx + rw - 26 * d, bt = top + th / 2 - 17 * d;
            soft.setColor(cAccent);
            soft.setShadowLayer(8 * d, 0, 3 * d, 0x4D000000);
            box.set(br - bw, bt, br, bt + 34 * d);
            cv.drawRoundRect(box, 17 * d, 17 * d, soft);
            soft.clearShadowLayer();
            cv.drawText(s, br - bw + 14 * d, bt + 17 * d - (tp.ascent() + tp.descent()) / 2f, tp);
        }
    }

    private void railTo(float k) {
        int y = Math.round(Math.max(0, Math.min(1, k)) * maxY());
        lastScroll = SystemClock.uptimeMillis();
        lm.scrollToPositionWithOffset(y / rowPx, -(y % rowPx));
        report(y);
        checkSoon(60);
    }

    private void drag(float y) {
        float th = 52 * d;
        railK = Math.max(0, Math.min(1, (y - ry - th / 2) / Math.max(1, rh - th)));
        railTo(railK);
        rail.invalidate();
    }

    private void railMark(boolean on) {
        JSObject o = new JSObject();
        o.put("on", on);
        out.event("rail", o);
    }

    // the slider wakes up only when the finger moves along it; a short tap jumps there (not at the very screen edge)
    private boolean railTouch(MotionEvent e) {
        int a = e.getActionMasked();
        float x = e.getX(), y = e.getY();
        if (a == MotionEvent.ACTION_DOWN) {
            railMode = 0;
            if (!railShown || x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
            railMode = 1; pdx = x; pdy = y; railEdge = x > getWidth() - 24 * d;
            removeCallbacks(longPress);
            fling.forceFinished(true);
            list.stopScroll();
            user = false;
            return true;
        }
        if (railMode == 0) return false;
        if (a == MotionEvent.ACTION_MOVE) {
            if (railMode == 1) {
                float dx = Math.abs(x - pdx), dy = Math.abs(y - pdy);
                if (dy > 6 * d && dy > dx * 1.5f) { railMode = 2; railT = SystemClock.uptimeMillis(); railMark(true); }
                else if (dx > 10 * d) railMode = 3;
            }
            if (railMode == 2) drag(y);
        } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
            if (railMode == 2) { railMode = 0; railT = SystemClock.uptimeMillis(); railMark(false); }
            else if (railMode == 1 && a == MotionEvent.ACTION_UP && !railEdge) { float th = 52 * d; railTo((pdy - ry - th / 2) / Math.max(1, rh - th)); }
            railMode = 0;
            rail.invalidate();
        }
        return true;
    }

    private static class Holder extends RecyclerView.ViewHolder {
        Holder(View v) { super(v); }
    }

    private class Adapter extends RecyclerView.Adapter<Holder> {
        @Override public Holder onCreateViewHolder(ViewGroup parent, int viewType) {
            Row v = new Row(getContext());
            v.setLayoutParams(new RecyclerView.LayoutParams(-1, rowPx));
            final Holder h = new Holder(v);
            v.setOnClickListener(view -> send("tap", h));
            v.setSoundEffectsEnabled(false);
            v.setLongClickable(false);
            return h;
        }

        void send(String name, Holder h) {
            if (probing) { probeTaps++; return; }   // the check's own touch opens nothing
            int p = h.getBindingAdapterPosition();
            if (p < 0 || p >= order.length) return;
            JSONArray r = store.get(order[p]);
            if (r == null) return;
            // a tap on the checkbox column selects, like on the page
            boolean cb = type.length > 0 && type[0] == CB && x0 < inl + colW[0];
            JSObject o = new JSObject();
            o.put("uuid", r.optString(1));
            o.put("cb", cb);
            out.event(name, o);
        }

        // a row kept aside by the list may have received its contents meanwhile
        @Override public void onViewAttachedToWindow(Holder h) { refresh(h.itemView); }

        @Override public void onBindViewHolder(Holder h, int pos) { ((Row) h.itemView).bind(store.get(order[pos])); }
        @Override public int getItemCount() { return order.length; }
    }

    private void fireLong() {
        View v = list.findChildViewUnder(x0, y0 - headPx);
        if (v == null) return;
        longFired = true;
        v.setPressed(false);
        adapter.send("long", (Holder) list.getChildViewHolder(v));
    }

    // ---------- sideways scrolling of the columns ----------
    private void move(float x) {
        lastScroll = SystemClock.uptimeMillis();
        offX = wantX = Math.max(0, Math.min(maxX, x));   // header and rows are both drawn here: one frame
        redraw();
        report();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent e) {
        if (railTouch(e)) return true;
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
            // a touch on a list still running by itself only stops it; the finger then chooses the direction anew, as on the page
            // (left running, the list would take the touch as more of the up-and-down scrolling and never let it go sideways)
            caughtRun = list.getScrollState() == RecyclerView.SCROLL_STATE_SETTLING || !fling.isFinished();
            strayed = false;
            list.stopScroll();
            fling.forceFinished(true);
            x0 = lx = e.getX(); y0 = e.getY(); pan = false;
            if (vt != null) vt.recycle();
            vt = VelocityTracker.obtain();
            longFired = false;
            removeCallbacks(longPress);
            if (SystemClock.uptimeMillis() - lastScroll >= 200) postDelayed(longPress, 480);
        }
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_MOVE && (Math.abs(e.getX() - x0) > 8 * d || Math.abs(e.getY() - y0) > 8 * d)) removeCallbacks(longPress);
        if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL || a == MotionEvent.ACTION_POINTER_DOWN) removeCallbacks(longPress);
        if (a == MotionEvent.ACTION_MOVE && (Math.abs(e.getX() - x0) > slop || Math.abs(e.getY() - y0) > slop)) strayed = true;
        if (a == MotionEvent.ACTION_UP && (longFired || (caughtRun && !strayed))) e.setAction(MotionEvent.ACTION_CANCEL);   // a long press, or stopping the list, is not also a tap
        if (vt != null) vt.addMovement(e);
        return super.dispatchTouchEvent(e);
    }

    @Override public boolean onInterceptTouchEvent(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_MOVE && maxX > 0 && list.getScrollState() != RecyclerView.SCROLL_STATE_DRAGGING) {
            float dx = Math.abs(e.getX() - x0), dy = Math.abs(e.getY() - y0);
            if (dx > slop && dx > dy * 1.3f) { pan = true; lx = e.getX(); return true; }
        }
        return false;
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!pan) return true;
        if (e.getActionMasked() == MotionEvent.ACTION_MOVE) { move(wantX + lx - e.getX()); lx = e.getX(); }
        else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
            vt.computeCurrentVelocity(1000);
            fling.fling(Math.round(wantX), 0, -Math.round(vt.getXVelocity()), 0, 0, Math.round(maxX), 0, 0);
            postInvalidateOnAnimation();
        }
        return true;
    }

    @Override public void computeScroll() {
        if (fling.computeScrollOffset()) { move(fling.getCurrX()); postInvalidateOnAnimation(); }
    }

    // the plugin resizes this view inside a page that never asks for a new layout by itself
    private final Runnable relayout = new Runnable() {
        public void run() {
            measure(MeasureSpec.makeMeasureSpec(getWidth(), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(getHeight(), MeasureSpec.EXACTLY));
            layout(getLeft(), getTop(), getRight(), getBottom());
        }
    };

    @Override public void requestLayout() {
        super.requestLayout();
        if (relayout != null) post(relayout);
    }
}
