package app.gazna.archive;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.OverScroller;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import org.json.JSONArray;
import org.json.JSONObject;

public class NativeListActivity extends Activity {
    static JSONObject data;

    private JSONArray cols, rows;
    private float d;                 // px per dp (= CSS px of the page)
    private int rowH, total, offX;
    private float[] colX, colW;
    private String[] kinds, keys;
    private int cBg, cSurface, cText, cMuted, cBorder, cBar, cBarText, cOk, cBad, cPin;
    private TextPaint text, bold, head;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private RecyclerView list;
    private LinearLayoutManager lm;
    private View header, thumb;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        JSONObject in = data;
        if (in == null) { finish(); return; }
        if (in.optBoolean("secure")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d = getResources().getDisplayMetrics().density;
        cols = in.optJSONArray("cols");
        rows = in.optJSONArray("rows");
        if (cols == null || rows == null) { finish(); return; }
        JSONObject c = in.optJSONObject("colors");
        cBg = color(c, "bg", 0xFFF6F1E9); cSurface = color(c, "surface", 0xFFFFFFFF); cText = color(c, "text", 0xFF2B2118);
        cMuted = color(c, "muted", 0xFF6B5A46); cBorder = color(c, "border", 0xFFDCCFB8); cBar = color(c, "bar", 0xFF5B3A1E);
        cBarText = color(c, "barText", 0xFFFFFFFF); cOk = color(c, "ok", 0xFF147A33); cBad = color(c, "bad", 0xFFB3261E);
        cPin = color(c, "pin", 0xFFF5EBD8);
        float fs = (float) in.optDouble("font", 16);
        rowH = Math.round((float) in.optDouble("rowH", 66) * d);
        text = tp(fs * 0.92f, cText, false);
        bold = tp(fs * 0.95f, cText, true);
        head = tp(fs * 0.78f, cMuted, true);

        int n = cols.length();
        colX = new float[n]; colW = new float[n]; kinds = new String[n]; keys = new String[n];
        float x = 0;
        for (int i = 0; i < n; i++) {
            JSONObject col = cols.optJSONObject(i);
            colX[i] = x; colW[i] = (float) col.optDouble("w", 100) * d; x += colW[i];
            kinds[i] = col.optString("kind"); keys[i] = col.optString("key");
        }
        total = Math.round(x);
        build(in.optString("title", "Gazna"), fs, Math.max(0, in.optInt("start", 0)));
    }

    private void build(String title, float fs, int start) {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        final LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(cSurface);

        final TextPaint titlePaint = tp(fs * 1.1f, cBarText, true);
        final String titleText = "\u2190  " + title + " \u00b7 " + rows.length();
        final View bar = new View(this) {
            @Override protected void onDraw(Canvas cv) {
                float y = getPaddingTop() + (getHeight() - getPaddingTop()) / 2f - (titlePaint.ascent() + titlePaint.descent()) / 2f;
                cv.drawText(titleText, getPaddingLeft() + 16 * d, y, titlePaint);
            }
        };
        bar.setBackgroundColor(cBar);
        bar.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { finish(); } });
        page.addView(bar, new LinearLayout.LayoutParams(-1, Math.round(52 * d)));

        header = new View(this) {
            @Override protected void onDraw(Canvas cv) { drawHead(cv, getWidth(), getHeight()); }
        };
        header.setBackgroundColor(cBg);
        page.addView(header, new LinearLayout.LayoutParams(-1, Math.round(34 * d)));

        list = new RecyclerView(this);
        lm = new LinearLayoutManager(this);
        list.setLayoutManager(lm);
        list.setHasFixedSize(true);
        list.setItemViewCacheSize(20);
        list.setItemAnimator(null);
        list.setClipToPadding(false);
        list.setAdapter(new Adapter());
        lm.scrollToPositionWithOffset(start, 0);

        FrameLayout body = new FrameLayout(this);
        body.addView(list, new FrameLayout.LayoutParams(-1, -1));
        thumb = new Thumb(this);
        body.addView(thumb, new FrameLayout.LayoutParams(-1, -1));
        list.addOnScrollListener(new RecyclerView.OnScrollListener() {
            @Override public void onScrolled(RecyclerView r, int dx, int dy) { thumb.invalidate(); }
        });
        page.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));

        Pan root = new Pan(this);
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        final int barH = Math.round(52 * d);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets s = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            bar.setPadding(s.left, s.top, s.right, 0);
            ViewGroup.LayoutParams lp = bar.getLayoutParams(); lp.height = barH + s.top; bar.setLayoutParams(lp);
            list.setPadding(0, 0, 0, s.bottom);
            thumb.setPadding(0, 0, s.right, s.bottom);
            return insets;
        });
    }

    // ---------- drawing ----------
    private boolean sticky(int i) {
        return ("id".equals(kinds[i]) || "inv".equals(keys[i])) && (i == 0 || (i == 1 && "id".equals(kinds[0])));
    }

    private void drawHead(Canvas cv, int w, int h) {
        for (int pass = 0; pass < 2; pass++) {
            for (int i = 0; i < kinds.length; i++) {
                if (sticky(i) != (pass == 1)) continue;
                float x = pass == 1 ? colX[i] : colX[i] - offX;
                if (x > w || x + colW[i] < 0) continue;
                paint.setColor(cBg); cv.drawRect(x, 0, x + colW[i], h, paint);
                String s = TextUtils.ellipsize(cols.optJSONObject(i).optString("name"), head, colW[i] - 12 * d, TextUtils.TruncateAt.END).toString();
                cv.drawText(s, x + 6 * d, h / 2f - (head.ascent() + head.descent()) / 2f, head);
            }
        }
        paint.setColor(cBorder); cv.drawRect(0, h - d, w, h, paint);
    }

    private class Row extends View {
        private JSONArray r;
        private StaticLayout[] cells;

        Row(Context c) { super(c); }

        void bind(JSONArray row) {
            r = row;
            cells = new StaticLayout[kinds.length];
            for (int i = 0; i < kinds.length; i++) {
                if ("check".equals(kinds[i])) continue;
                String s = r.optString(i + 2);
                if (s.isEmpty()) continue;
                TextPaint p = "inv".equals(keys[i]) ? bold : text;
                int w = Math.max(1, Math.round(colW[i] - 12 * d));
                cells[i] = StaticLayout.Builder.obtain(s, 0, s.length(), p, w)
                        .setMaxLines(2).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(w)
                        .setAlignment(Layout.Alignment.ALIGN_NORMAL).build();
            }
            invalidate();
        }

        @Override protected void onDraw(Canvas cv) {
            if (r == null) return;
            int w = getWidth(), h = getHeight();
            int bg = r.optInt(1) == 1 ? cPin : cSurface;
            for (int pass = 0; pass < 2; pass++) {
                for (int i = 0; i < kinds.length; i++) {
                    if (sticky(i) != (pass == 1)) continue;
                    float x = pass == 1 ? colX[i] : colX[i] - offX;
                    if (x > w || x + colW[i] < 0) continue;
                    paint.setColor(bg); cv.drawRect(x, 0, x + colW[i], h, paint);
                    if ("check".equals(kinds[i])) mark(cv, x + colW[i] / 2f, h / 2f, r.optInt(i + 2) == 1);
                    else if (cells[i] != null) {
                        cv.save(); cv.translate(x + 6 * d, (h - cells[i].getHeight()) / 2f); cells[i].draw(cv); cv.restore();
                    }
                    paint.setColor(cBorder); cv.drawRect(x + colW[i] - d / 2, 0, x + colW[i], h, paint);
                }
            }
            paint.setColor(cBorder); cv.drawRect(0, h - d, w, h, paint);
            if (r.optInt(1) == 1) { paint.setColor(0xFFD9A21B); cv.drawRect(0, 0, 4 * d, h, paint); }
        }

        private void mark(Canvas cv, float cx, float cy, boolean yes) {
            paint.setColor(yes ? cOk : cBad);
            paint.setStrokeWidth(2.4f * d);
            paint.setStrokeCap(Paint.Cap.ROUND);
            float s = 6 * d;
            if (yes) { cv.drawLine(cx - s, cy, cx - s / 3, cy + s * 0.7f, paint); cv.drawLine(cx - s / 3, cy + s * 0.7f, cx + s, cy - s * 0.6f, paint); }
            else { cv.drawLine(cx - s * 0.7f, cy - s * 0.7f, cx + s * 0.7f, cy + s * 0.7f, paint); cv.drawLine(cx - s * 0.7f, cy + s * 0.7f, cx + s * 0.7f, cy - s * 0.7f, paint); }
        }
    }

    private class Holder extends RecyclerView.ViewHolder {
        Holder(Row v) { super(v); }
    }

    private class Adapter extends RecyclerView.Adapter<Holder> {
        @Override public Holder onCreateViewHolder(ViewGroup parent, int type) {
            Row v = new Row(NativeListActivity.this);
            v.setLayoutParams(new RecyclerView.LayoutParams(-1, rowH));
            final Holder h = new Holder(v);
            v.setOnClickListener(view -> {
                int pos = h.getBindingAdapterPosition();
                if (pos < 0) return;
                setResult(RESULT_OK, new Intent().putExtra("uuid", rows.optJSONArray(pos).optString(0)));
                finish();
            });
            return h;
        }
        @Override public void onBindViewHolder(Holder h, int pos) { ((Row) h.itemView).bind(rows.optJSONArray(pos)); }
        @Override public int getItemCount() { return rows.length(); }
    }

    // ---------- fast scroll thumb with the inventory number ----------
    private class Thumb extends View {
        private boolean drag;
        Thumb(Context c) { super(c); }

        private float thumbH() { return 56 * d; }
        private float track() { return Math.max(1, getHeight() - getPaddingBottom() - thumbH()); }
        private int span() { return Math.max(1, rows.length() - Math.max(1, list.getHeight() / rowH)); }

        @Override protected void onDraw(Canvas cv) {
            if (rows.length() * (long) rowH <= list.getHeight() * 2L) return;
            int first = Math.max(0, lm.findFirstVisibleItemPosition());
            float y = Math.min(1f, first / (float) span()) * track();
            float right = getWidth() - getPaddingRight() - 3 * d;
            float w = (drag ? 12 : 7) * d;
            paint.setColor(cBar);
            cv.drawRoundRect(new RectF(right - w, y, right, y + thumbH()), w / 2, w / 2, paint);
            if (!drag || rows.length() == 0) return;
            int inv = -1;
            for (int i = 0; i < keys.length; i++) if ("inv".equals(keys[i])) inv = i;
            if (inv < 0) return;
            String s = rows.optJSONArray(Math.min(first, rows.length() - 1)).optString(inv + 2);
            if (s.isEmpty()) return;
            float tw = bold.measureText(s) + 28 * d, bx = right - w - 14 * d;
            paint.setColor(cBg);
            cv.drawRoundRect(new RectF(bx - tw, y + 8 * d, bx, y + thumbH() - 8 * d), 10 * d, 10 * d, paint);
            cv.drawText(s, bx - tw + 14 * d, y + thumbH() / 2 - (bold.ascent() + bold.descent()) / 2, bold);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            int a = e.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) {
                if (e.getX() < getWidth() - getPaddingRight() - 32 * d || rows.length() * (long) rowH <= list.getHeight() * 2L) return false;
                drag = true; list.stopScroll(); getParent().requestDisallowInterceptTouchEvent(true);
            }
            if (!drag) return false;
            if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) drag = false;
            else {
                float f = Math.max(0, Math.min(1, (e.getY() - thumbH() / 2) / track()));
                lm.scrollToPositionWithOffset(Math.round(f * span()), 0);
            }
            invalidate();
            return true;
        }
    }

    // ---------- sideways scrolling of the columns ----------
    private class Pan extends FrameLayout {
        private final OverScroller fling;
        private final int slop;
        private float x0, y0, lx;
        private boolean pan;
        private VelocityTracker vt;

        Pan(Context c) { super(c); fling = new OverScroller(c); slop = ViewConfiguration.get(c).getScaledTouchSlop(); }

        private int max() { return Math.max(0, total - getWidth()); }

        private void move(int x) {
            offX = Math.max(0, Math.min(max(), x));
            header.invalidate();
            for (int i = 0; i < list.getChildCount(); i++) list.getChildAt(i).invalidate();
        }

        @Override public boolean dispatchTouchEvent(MotionEvent e) {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { fling.forceFinished(true); x0 = lx = e.getX(); y0 = e.getY(); pan = false; if (vt != null) vt.recycle(); vt = VelocityTracker.obtain(); }
            if (vt != null) vt.addMovement(e);
            return super.dispatchTouchEvent(e);
        }

        @Override public boolean onInterceptTouchEvent(MotionEvent e) {
            if (e.getActionMasked() == MotionEvent.ACTION_MOVE && max() > 0 && list.getScrollState() != RecyclerView.SCROLL_STATE_DRAGGING) {
                float dx = Math.abs(e.getX() - x0), dy = Math.abs(e.getY() - y0);
                if (dx > slop && dx > dy * 1.3f) { pan = true; lx = e.getX(); return true; }
            }
            return false;
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (!pan) return true;
            if (e.getActionMasked() == MotionEvent.ACTION_MOVE) { move(offX + Math.round(lx - e.getX())); lx = e.getX(); }
            else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                vt.computeCurrentVelocity(1000);
                fling.fling(offX, 0, -Math.round(vt.getXVelocity()), 0, 0, max(), 0, 0);
                postInvalidateOnAnimation();
            }
            return true;
        }

        @Override public void computeScroll() {
            if (fling.computeScrollOffset()) { move(fling.getCurrX()); postInvalidateOnAnimation(); }
        }
    }

    // the app was left while this screen was on top: close it, so the page's own auto-lock takes over
    @Override
    protected void onStop() {
        super.onStop();
        if (!isFinishing() && !isChangingConfigurations()) {
            setResult(RESULT_OK, new Intent().putExtra("leftAt", System.currentTimeMillis()));
            finish();
        }
    }

    private TextPaint tp(float dp, int color, boolean isBold) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(dp * d);
        p.setColor(color);
        if (isBold) p.setTypeface(Typeface.DEFAULT_BOLD);
        return p;
    }

    private static int color(JSONObject c, String key, int fallback) {
        try {
            String s = c.getString(key).trim();
            if (s.length() == 4) s = "#" + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3);
            return Color.parseColor(s);
        } catch (Exception e) { return fallback; }
    }
}
