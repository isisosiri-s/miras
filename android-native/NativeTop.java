package app.gazna.archive;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Build;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import android.view.animation.PathInterpolator;
import androidx.core.graphics.PathParser;
import org.json.JSONArray;
import org.json.JSONObject;

// trial: the buttons, tiles and kind tabs above the list, drawn from the page's own measurements (the page keeps them, unseen, for the touches)
class NativeTop extends View {
    private final float d;
    private JSONArray items = new JSONArray(), press = new JSONArray();
    private JSONObject pill;
    private int down = -1;
    private float downX, downY;
    private float px, pw, fromX, fromW, toX, toW;
    private ValueAnimator anim;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final RectF r = new RectF();

    NativeTop(Context c) {
        super(c);
        d = c.getResources().getDisplayMetrics().density;
        line.setStyle(Paint.Style.STROKE);
    }

    void set(JSONObject s) {
        if (s == null) { items = new JSONArray(); press = new JSONArray(); pill = null; down = -1; stop(); invalidate(); return; }
        items = s.optJSONArray("items"); if (items == null) items = new JSONArray();
        press = s.optJSONArray("press"); if (press == null) press = new JSONArray();
        JSONObject p = s.optJSONObject("pill");
        if (p == null) { stop(); pill = null; }
        else {
            float x = (float) p.optDouble("x"), w = (float) p.optDouble("w");
            boolean glide = pill != null && p.optBoolean("glide") && (Math.abs(x - toX) > .5f || Math.abs(w - toW) > .5f);
            boolean same = pill != null && Math.abs(x - toX) <= .5f && Math.abs(w - toW) <= .5f;
            pill = p;
            if (glide) {
                stop(); fromX = px; fromW = pw; toX = x; toW = w;
                anim = ValueAnimator.ofFloat(0, 1);
                anim.setDuration(Math.round(Math.min(420, 240 + Math.abs(x - fromX) * .55f)));
                anim.setInterpolator(new PathInterpolator(.4f, 0f, .2f, 1f));
                anim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
                    public void onAnimationUpdate(ValueAnimator a) {
                        float k = (Float) a.getAnimatedValue();
                        px = fromX + (toX - fromX) * k; pw = fromW + (toW - fromW) * k; invalidate();
                    }
                });
                anim.start();
            } else if (!same) { stop(); px = toX = x; pw = toW = w; }
        }
        invalidate();
    }

    private void stop() { if (anim != null) { anim.cancel(); anim = null; } }

    // the finger is on a button: it shrinks, as the page's own does
    void down(float x, float y) {
        downX = x; downY = y; down = -1;
        for (int i = 0; i < press.length(); i++) {
            JSONArray b = press.optJSONArray(i);
            if (x >= b.optDouble(1) && y >= b.optDouble(2) && x < b.optDouble(1) + b.optDouble(3) && y < b.optDouble(2) + b.optDouble(4)) down = i;
        }
        if (down >= 0) invalidate();
    }
    void move(float x, float y) { if (down >= 0 && (Math.abs(x - downX) > 8 || Math.abs(y - downY) > 8)) up(); }
    void up() { if (down >= 0) { down = -1; invalidate(); } }

    @Override protected void onDraw(Canvas c) {
        c.save();
        c.scale(d, d);
        int at = pill == null ? -1 : pill.optInt("at", -1);
        for (int i = 0; i <= items.length(); i++) {
            if (i == at) drawPill(c);
            if (i == items.length()) break;
            JSONObject o = items.optJSONObject(i);
            if (o == null) continue;
            boolean pressed = down >= 0 && o.optInt("g", -1) == press.optJSONArray(down).optInt(0);
            if (pressed) {
                JSONArray b = press.optJSONArray(down);
                float k = (float) b.optDouble(5, 1);
                c.save();
                c.scale(k, k, (float) (b.optDouble(1) + b.optDouble(3) / 2), (float) (b.optDouble(2) + b.optDouble(4) / 2));
            }
            int t = o.optInt("t");
            if (t == 0) box(c, o); else if (t == 1) words(c, o); else icon(c, o);
            if (pressed) c.restore();
        }
        c.restore();
    }

    private static int color(String s, double opacity) {
        int v = NativeRows.parse(s, 0);
        return (v & 0x00FFFFFF) | (((int) Math.round((v >>> 24) * Math.max(0, Math.min(1, opacity)))) << 24);
    }

    private void rect(JSONObject o) {
        float x = (float) o.optDouble("x"), y = (float) o.optDouble("y");
        r.set(x, y, x + (float) o.optDouble("w"), y + (float) o.optDouble("h"));
    }

    private void box(Canvas c, JSONObject o) {
        rect(o);
        double op = o.optDouble("o", 1);
        float rad = (float) Math.min(o.optDouble("r"), Math.min(r.width(), r.height()) / 2);
        if (o.has("fill")) { fill.setColor(color(o.optString("fill"), op)); c.drawRoundRect(r, rad, rad, fill); }
        if (o.has("line")) {
            float w = (float) o.optDouble("lw", 1);
            line.setStrokeWidth(w); line.setColor(color(o.optString("line"), op));
            r.inset(w / 2, w / 2);
            c.drawRoundRect(r, Math.max(0, rad - w / 2), Math.max(0, rad - w / 2), line);
        }
    }

    private void drawPill(Canvas c) {
        float y = (float) pill.optDouble("y"), h = (float) pill.optDouble("h"), k = (float) pill.optDouble("sy", 1);
        r.set(px, y - h * (k - 1) / 2, px + pw, y + h + h * (k - 1) / 2);
        fill.setColor(color(pill.optString("fill"), pill.optDouble("o", 1)));
        c.drawRoundRect(r, r.height() / 2, r.height() / 2, fill);
    }

    private void words(Canvas c, JSONObject o) {
        rect(o);
        String s = o.optString("s");
        int weight = o.optInt("fw", 400);
        text.setTypeface(Build.VERSION.SDK_INT >= 28 ? Typeface.create(Typeface.DEFAULT, weight, false)
                : weight >= 600 ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        text.setTextSize((float) o.optDouble("fs", 14));
        text.setColor(color(o.optString("c"), o.optDouble("o", 1)));
        text.setFontFeatureSettings(o.optBoolean("tnum") ? "tnum" : null);
        text.setTextScaleX(1);
        float wide = text.measureText(s), want = (float) o.optDouble("tw");
        if (wide > 0 && want > 0) text.setTextScaleX(Math.max(.8f, Math.min(1.2f, want / wide)));   // exactly as wide as in the page
        float max = (float) o.optDouble("w") + .5f;
        CharSequence out = text.measureText(s) > max ? TextUtils.ellipsize(s, text, max, TextUtils.TruncateAt.END) : s;
        Paint.FontMetrics f = text.getFontMetrics();
        c.drawText(out, 0, out.length(), r.left, r.centerY() - (f.ascent + f.descent) / 2, text);
    }

    private void icon(Canvas c, JSONObject o) {
        rect(o);
        double vw = o.optDouble("vw", 24), vh = o.optDouble("vh", 24), op = o.optDouble("o", 1);
        JSONArray shapes = o.optJSONArray("s");
        if (shapes == null) return;
        c.save();
        Matrix m = new Matrix();
        m.setScale((float) (r.width() / vw), (float) (r.height() / vh));
        m.postTranslate(r.left, r.top);
        c.concat(m);
        for (int i = 0; i < shapes.length(); i++) {
            JSONObject p = shapes.optJSONObject(i);
            Path path = null;
            if (p.has("d")) path = PathParser.createPathFromPathData(p.optString("d"));
            else if (p.has("circle")) {
                JSONArray a = p.optJSONArray("circle");
                path = new Path();
                path.addCircle((float) a.optDouble(0), (float) a.optDouble(1), (float) a.optDouble(2), Path.Direction.CW);
            }
            if (path == null) continue;
            if (p.has("fill")) { fill.setColor(color(p.optString("fill"), op)); c.drawPath(path, fill); }
            if (p.has("line")) {
                line.setStrokeWidth((float) p.optDouble("lw", 2));
                line.setStrokeCap(p.optBoolean("round") ? Paint.Cap.ROUND : Paint.Cap.BUTT);
                line.setStrokeJoin(p.optBoolean("round") ? Paint.Join.ROUND : Paint.Join.MITER);
                line.setColor(color(p.optString("line"), op));
                c.drawPath(path, line);
            }
        }
        c.restore();
    }
}
