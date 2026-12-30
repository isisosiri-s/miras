package app.gazna.archive;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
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
    private final HashMap<Integer, JSONArray> store = new HashMap<>();   // handle -> [handle, uuid, pinned, cells...]
    private int[] order = new int[0];
    private final HashSet<Integer> sel = new HashSet<>();
    private int cur = -1, hl = -1, gen;

    private int[] type = new int[0];
    private float[] colX = new float[0], colW = new float[0];
    private boolean[] stick = new boolean[0];
    private int lastStick = -1, rowPx = 1;
    private float rowCss = 66, inl, maxX, offX;
    private int cSurface, cText, cMuted, cBorder, cBar, cOk, cOutline, cRowHl, cRowSel, cPin, cPinSel, cPinLine;
    private TextPaint text, inv, id, num;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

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
            @Override public boolean onTouchEvent(MotionEvent e) {
                // a tap on the empty space under the last row (closes the card on wide screens, like on the page)
                if (e.getActionMasked() == MotionEvent.ACTION_UP && findChildViewUnder(e.getX(), e.getY()) == null && Math.abs(e.getY() - y0) < slop) out.event("empty", new JSObject());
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
            @Override public void onScrolled(RecyclerView r, int dx, int dy) { if (user) report(); }
            @Override public void onScrollStateChanged(RecyclerView r, int state) {
                if (state == RecyclerView.SCROLL_STATE_DRAGGING) user = true;
                else if (state == RecyclerView.SCROLL_STATE_IDLE && user) { report(); user = false; }
            }
        });
        addView(list, new FrameLayout.LayoutParams(-1, -1));
    }

    private int posY() {
        int p = lm.findFirstVisibleItemPosition();
        View v = p < 0 ? null : lm.findViewByPosition(p);
        return v == null ? 0 : p * rowPx - v.getTop();
    }

    private void report() {
        JSObject o = new JSObject();
        o.put("x", (double) (offX / d));
        o.put("y", posY() * (double) rowCss / rowPx);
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
        offX = Math.max(0, Math.min(maxX, xCss * d));
        redraw();
    }

    void style(JSONObject s) {
        JSONObject c = s.optJSONObject("colors");
        cSurface = parse(c.optString("surface"), 0xFFFFFFFF); cText = parse(c.optString("text"), 0xFF2B2118);
        cMuted = parse(c.optString("muted"), 0xFF6B5A46); cBorder = parse(c.optString("border"), 0xFFDCCFB8);
        cBar = parse(c.optString("bar"), 0xFF5B3A1E); cOk = parse(c.optString("ok"), 0xFF147A33);
        cOutline = parse(c.optString("outline"), 0xFF8C7A63); cRowHl = parse(c.optString("rowHl"), 0xFFF5EBD8);
        cRowSel = parse(c.optString("rowSel"), 0xFFEFE3CC);
        boolean dark = s.optBoolean("dark");
        cPin = dark ? 0xFF4A3918 : 0xFFFFEFC2;
        cPinSel = dark ? 0xFF5A4520 : 0xFFFFE29A;
        cPinLine = dark ? 0x66FFB93C : 0x73A0690A;
        float fs = (float) s.optDouble("font", 16);
        int y = posY();
        rowCss = (float) s.optDouble("rowH", 66);
        int oldRow = rowPx;
        rowPx = Math.max(1, Math.round(rowCss * d));
        inl = (float) s.optDouble("inl", 0) * d;
        maxX = (float) s.optDouble("maxX", 0) * d;
        offX = Math.min(offX, maxX);
        text = tp(fs * 0.9f, cText, false); inv = tp(fs * 0.9f, cText, true);
        id = tp(fs * 0.8f, cMuted, false); num = tp(fs * 0.9f, cText, false);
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
        list.setAdapter(adapter);   // row height or columns may have changed: drop the cached rows
        y = y * rowPx / oldRow;
        lm.scrollToPositionWithOffset(y / rowPx, -(y % rowPx));
    }

    void data(JSONObject s) {
        if (s.optBoolean("reset")) store.clear();
        JSONArray put = s.optJSONArray("put");
        if (put != null) for (int i = 0; i < put.length(); i++) { JSONArray r = put.optJSONArray(i); store.put(r.optInt(0), r); }
        JSONArray o = s.optJSONArray("order");
        if (o != null) {
            int[] next = new int[o.length()];
            for (int i = 0; i < next.length; i++) next[i] = o.optInt(i);
            order = next;
        }
        gen = s.optInt("gen");
        user = false;
        adapter.notifyDataSetChanged();
    }

    void state(JSONObject s) {
        sel.clear();
        JSONArray a = s.optJSONArray("sel");
        if (a != null) for (int i = 0; i < a.length(); i++) sel.add(a.optInt(i));
        cur = s.optInt("cur", -1);
        hl = s.optInt("hl", -1);
        redraw();
    }

    private void redraw() { for (int i = 0; i < list.getChildCount(); i++) list.getChildAt(i).invalidate(); }

    private TextPaint tp(float css, int color, boolean bold) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(css * d);
        p.setColor(color);
        if (bold) p.setTypeface(Typeface.DEFAULT_BOLD);
        return p;
    }

    // ---------- one row ----------
    private class Row extends View {
        private JSONArray r;
        private StaticLayout[] cells = new StaticLayout[0];

        Row(Context c) { super(c); }

        void bind(JSONArray row) {
            r = row;
            cells = new StaticLayout[type.length];
            int k = 3;
            for (int i = 0; i < type.length; i++) {
                if (type[i] == CB) continue;
                int at = k++;
                if (r == null || type[i] == CHECK) continue;
                String s = r.optString(at);
                if (s.isEmpty()) continue;
                TextPaint p = type[i] == ID ? id : type[i] == INV ? inv : type[i] == NUM ? num : text;
                int w = Math.max(1, Math.round(colW[i] - 17 * d));
                cells[i] = StaticLayout.Builder.obtain(s, 0, s.length(), p, w)
                        .setMaxLines(type[i] == TEXT ? 2 : 1).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(w)
                        .setLineSpacing(0, type[i] == TEXT ? 1.06f : 1f).setIncludePad(false)
                        .setAlignment(type[i] == NUM ? Layout.Alignment.ALIGN_OPPOSITE : Layout.Alignment.ALIGN_NORMAL).build();
            }
            invalidate();
        }

        @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }

        @Override protected void onDraw(Canvas cv) {
            if (r == null) return;
            int w = getWidth(), h = getHeight(), handle = r.optInt(0);
            boolean isSel = sel.contains(handle), pinned = r.optInt(2) == 1;
            int bg = pinned ? (isSel || cur == handle ? cPinSel : cPin) : isSel ? cRowSel : (cur == handle || hl == handle || isPressed()) ? cRowHl : cSurface;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(bg);
            cv.drawRect(0, 0, w, h, paint);
            for (int pass = 0; pass < 2; pass++) {
                int k = 3;
                for (int i = 0; i < type.length; i++) {
                    int at = type[i] == CB ? -1 : k++;
                    if (stick[i] != (pass == 1)) continue;
                    float x = inl + (stick[i] ? colX[i] : colX[i] - offX);
                    if (x > w || x + colW[i] < 0) continue;
                    paint.setStyle(Paint.Style.FILL);
                    if (stick[i]) { paint.setColor(bg); cv.drawRect(x, 0, x + colW[i], h, paint); }
                    cv.save();
                    cv.clipRect(x, 0, x + colW[i], h);
                    if (type[i] == CB) box(cv, x + colW[i] / 2f, h / 2f, isSel);
                    else if (type[i] == CHECK) mark(cv, x + colW[i] / 2f, h / 2f, r.optInt(at) == 1);
                    else if (cells[i] != null) { cv.translate(x + 8 * d, (h - cells[i].getHeight()) / 2f); cells[i].draw(cv); }
                    cv.restore();
                    paint.setStyle(Paint.Style.FILL);
                    if (type[i] != CB) { paint.setColor(pinned ? cPinLine : cBorder); cv.drawRect(x + colW[i] - d, 0, x + colW[i], h, paint); }
                    if (i == lastStick) {   // soft shadow at the edge of the frozen columns
                        paint.setShader(new LinearGradient(x + colW[i], 0, x + colW[i] + 6 * d, 0, 0x14000000, 0x00000000, Shader.TileMode.CLAMP));
                        cv.drawRect(x + colW[i], 0, x + colW[i] + 6 * d, h, paint);
                        paint.setShader(null);
                    }
                }
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(pinned ? cPinLine : cBorder);
            cv.drawRect(0, h - 2 * d, w, h, paint);
            if (pinned) { paint.setColor(0xFFF2A81D); cv.drawRect(inl, 0, inl + 5 * d, h, paint); }
        }

        private void box(Canvas cv, float cx, float cy, boolean on) {
            RectF b = new RectF(cx - 9 * d, cy - 9 * d, cx + 9 * d, cy + 9 * d);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(on ? cBar : cSurface);
            cv.drawRoundRect(b, 4 * d, 4 * d, paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(2 * d);
            paint.setColor(on ? cBar : cMuted);
            cv.drawRoundRect(b, 4 * d, 4 * d, paint);
            if (on) tick(cv, cx, cy, 14 * d, Color.WHITE);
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

    private static class Holder extends RecyclerView.ViewHolder {
        Holder(View v) { super(v); }
    }

    private class Adapter extends RecyclerView.Adapter<Holder> {
        @Override public Holder onCreateViewHolder(ViewGroup parent, int viewType) {
            Row v = new Row(getContext());
            v.setLayoutParams(new RecyclerView.LayoutParams(-1, rowPx));
            final Holder h = new Holder(v);
            v.setOnClickListener(view -> send("tap", h));
            v.setOnLongClickListener(view -> { send("long", h); return true; });
            return h;
        }

        private void send(String name, Holder h) {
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

        @Override public void onBindViewHolder(Holder h, int pos) { ((Row) h.itemView).bind(store.get(order[pos])); }
        @Override public int getItemCount() { return order.length; }
    }

    // ---------- sideways scrolling of the columns ----------
    private void move(float x) {
        offX = Math.max(0, Math.min(maxX, x));
        redraw();
        report();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
            fling.forceFinished(true);
            x0 = lx = e.getX(); y0 = e.getY(); pan = false;
            if (vt != null) vt.recycle();
            vt = VelocityTracker.obtain();
        }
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
        if (e.getActionMasked() == MotionEvent.ACTION_MOVE) { move(offX + lx - e.getX()); lx = e.getX(); }
        else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
            vt.computeCurrentVelocity(1000);
            fling.fling(Math.round(offX), 0, -Math.round(vt.getXVelocity()), 0, 0, Math.round(maxX), 0, 0);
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
