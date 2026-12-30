package app.gazna.archive;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.Editable;
import android.text.InputType;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.text.method.DigitsKeyListener;
import android.util.Base64;
import android.util.SparseArray;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.animation.PathInterpolator;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.DatePicker;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;

// trial: the record card. It draws what the page's (unseen) card shows, with real Android text fields;
// taps and typed text go back to the page, which keeps all the logic.
class NativeCard extends FrameLayout {
    private final float d;
    private final NativeRows.Listener out;
    private final SparseArray<Bitmap> pics = new SparseArray<>();
    private final Layer head, content, foot, toast;
    private final ScrollView scroll;
    private final ListView drop;
    private final HashMap<String, Field> fields = new HashMap<>();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int slop;
    private JSONObject spec;
    private String cardKey = "";
    private int level = 2, overlap, extra, webTop;
    private boolean closing, resetOnLayout, dragging, onControl;
    private float downX, downY, startTr;
    private VelocityTracker vt;
    private String dropKey = "";
    private final ArrayList<String> dropItems = new ArrayList<>();

    private static class Field {
        EditText edit;
        String type = "text", value = "";
        boolean combo, setting;
        int seq;
        JSONArray opts;
        float x, y, w, h;
    }

    NativeCard(Context c, NativeRows.Listener listener) {
        super(c);
        out = listener;
        d = c.getResources().getDisplayMetrics().density;
        slop = ViewConfiguration.get(c).getScaledTouchSlop();
        tellScroll = new Runnable() { public void run() { out.event("cardScroll", sy(new JSObject())); } };
        setWillNotDraw(false);
        setClickable(true);
        setFocusableInTouchMode(true);
        scroll = new ScrollView(c);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
        content = new Layer(c);
        content.setFocusableInTouchMode(true);
        scroll.addView(content, new ScrollView.LayoutParams(-1, 0));
        head = new Layer(c);
        foot = new Layer(c);
        toast = new Layer(c);
        toast.pass = true;
        addView(scroll, new FrameLayout.LayoutParams(-1, 0));
        addView(head, new FrameLayout.LayoutParams(-1, 0));
        addView(foot, new FrameLayout.LayoutParams(-1, 0));
        addView(toast, new FrameLayout.LayoutParams(-1, -1));
        drop = new ListView(c);
        drop.setVisibility(GONE);
        drop.setDividerHeight(0);
        drop.setElevation(8 * d);
        drop.setVerticalScrollBarEnabled(true);
        addView(drop, new FrameLayout.LayoutParams(0, 0));
        drop.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override public void onItemClick(AdapterView<?> p, View v, int pos, long id) { pick(String.valueOf(p.getItemAtPosition(pos))); }
        });
        scroll.setOnScrollChangeListener(new View.OnScrollChangeListener() {
            @Override public void onScrollChange(View v, int sx, int sy, int ox, int oy) {
                if (drop.getVisibility() == VISIBLE) place();
                removeCallbacks(tellScroll);
                postDelayed(tellScroll, 120);
            }
        });
        // the keyboard: keep the buttons above it and the field in sight
        getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override public boolean onPreDraw() { keyboard(); return true; }
        });
    }

    private Runnable tellScroll;

    private JSObject sy(JSObject o) { o.put("sy", (double) (scroll.getScrollY() / d)); return o; }

    private int px(double css) { return (int) Math.round(css * d); }

    void images(JSONObject m) {
        if (m == null) return;
        for (Iterator<String> it = m.keys(); it.hasNext(); ) {
            String k = it.next();
            byte[] b = Base64.decode(m.optString(k), Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(b, 0, b.length);
            if (bmp != null) pics.put(Integer.parseInt(k), bmp);
        }
    }

    void show(JSONObject s, String anim, int webLeft, int top) {
        if (s == null) return;
        spec = s;
        webTop = top;
        level = s.optInt("level", 2);
        String key = s.optString("card");
        boolean other = !key.equals(cardKey);
        if (other) { clearFields(); cardKey = key; }

        ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) getLayoutParams();
        int l = webLeft + px(s.optDouble("x")), t = top + px(s.optDouble("y")), w = px(s.optDouble("w")), h = px(s.optDouble("h"));
        if (lp.leftMargin != l || lp.topMargin != t || lp.width != w || lp.height != h) {
            lp.leftMargin = l; lp.topMargin = t; lp.width = w; lp.height = h;
            setLayoutParams(lp);
        } else if (resetOnLayout) { setTranslationY(0); resetOnLayout = false; }

        JSONObject hd = s.optJSONObject("head"), bd = s.optJSONObject("body"), ft = s.optJSONObject("foot");
        head.set(hd.optJSONArray("ops"), hd.optJSONArray("hit"));
        content.set(bd.optJSONArray("ops"), bd.optJSONArray("hit"));
        foot.set(ft.optJSONArray("ops"), ft.optJSONArray("hit"));
        toast.set(s.optJSONArray("toast"), null);
        fields(bd.optJSONArray("fields"));
        arrange();
        if (other) { scroll.scrollTo(0, 0); hideDrop(); }
        invalidate();

        boolean wasHidden = getVisibility() != VISIBLE || closing;
        if (wasHidden) {
            animate().setListener(null).cancel();
            closing = false; setAlpha(1); setTranslationY(0);
            setVisibility(VISIBLE);
            requestFocus();
            if ("open".equals(anim)) {
                if (level <= 1) { setAlpha(0); animate().alpha(1).setDuration(100).start(); }
                else {
                    setTranslationY(h);
                    animate().translationY(0).setDuration(260).setInterpolator(level >= 3 ? new PathInterpolator(.2f, .9f, .3f, 1.06f) : new PathInterpolator(.2f, .8f, .2f, 1f)).start();
                }
            }
        }
    }

    void hide(String anim) {
        hideDrop();
        keyboardOff();
        if (getVisibility() != VISIBLE) { cardKey = "close".equals(anim) ? "" : cardKey; return; }
        if ("close".equals(anim) && level >= 2) {
            closing = true;
            animate().translationY(getHeight()).setDuration(190).setInterpolator(new PathInterpolator(.4f, 0f, 1f, 1f)).setListener(new AnimatorListenerAdapter() {
                private boolean cancelled;
                @Override public void onAnimationCancel(Animator a) { cancelled = true; }
                @Override public void onAnimationEnd(Animator a) { if (!cancelled) gone(true); }
            }).start();
        } else gone("close".equals(anim));
    }

    private void gone(boolean forget) {
        animate().setListener(null);
        setVisibility(GONE); setTranslationY(0); closing = false; resetOnLayout = false;
        if (forget) { clearFields(); cardKey = ""; }
    }

    private void clearFields() {
        hideDrop();
        keyboardOff();
        for (Field f : fields.values()) content.removeView(f.edit);
        fields.clear();
    }

    private void keyboardOff() {
        InputMethodManager im = (InputMethodManager) getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(getWindowToken(), 0);
        if (findFocus() != this) requestFocus();
    }

    // head at the top, buttons at the bottom (above the keyboard), the fields between them scroll
    private void arrange() {
        if (spec == null) return;
        JSONObject hd = spec.optJSONObject("head"), bd = spec.optJSONObject("body"), ft = spec.optJSONObject("foot");
        JSONArray hb = hd.optJSONArray("box"), bb = bd.optJSONArray("box"), fb = ft.optJSONArray("box");
        int h = px(spec.optDouble("h"));
        int footH = px(fb.optDouble(3)), footTop = Math.min(px(fb.optDouble(1)), h - overlap - footH);
        place(head, px(hb.optDouble(1)), px(hb.optDouble(3)));
        place(foot, footTop, footH);
        place(scroll, px(bb.optDouble(1)), Math.max(0, footTop - px(bb.optDouble(1))));
        ViewGroup.LayoutParams cp = content.getLayoutParams();
        int ch = px(bd.optDouble("height")) + extra;
        if (cp.height != ch) { cp.height = ch; content.setLayoutParams(cp); }
    }

    private void place(View v, int top, int height) {
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) v.getLayoutParams();
        if (lp.topMargin != top || lp.height != height) { lp.topMargin = top; lp.height = height; v.setLayoutParams(lp); }
    }

    private void keyboard() {
        if (getVisibility() != VISIBLE || spec == null) return;
        WindowInsetsCompat in = ViewCompat.getRootWindowInsets(this);
        int ime = in == null ? 0 : in.getInsets(WindowInsetsCompat.Type.ime()).bottom;
        int need = 0;
        if (ime > 0) {
            int[] at = new int[2];
            getLocationInWindow(at);
            need = Math.max(0, Math.round(at[1] - getTranslationY()) + getHeight() - (getRootView().getHeight() - ime));
        }
        if (need == overlap) return;
        overlap = need;
        post(new Runnable() { public void run() {
            arrange();
            post(new Runnable() { public void run() { seeFocused(); } });
        } });
    }

    private void seeFocused() {
        for (Field f : fields.values()) if (f.edit.hasFocus()) {
            int top = px(f.y) - px(28), bottom = px(f.y + f.h) + px(8);
            if (top < scroll.getScrollY()) scroll.smoothScrollTo(0, Math.max(0, top));
            else if (bottom > scroll.getScrollY() + scroll.getHeight()) scroll.smoothScrollTo(0, bottom - scroll.getHeight());
            if (drop.getVisibility() == VISIBLE) place();
        }
    }

    // ---------- text fields ----------
    private void fields(JSONArray a) {
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            String k = o.optString("k");
            Field f = fields.get(k);
            if (f == null) { f = make(k, o); fields.put(k, f); content.addView(f.edit, new FrameLayout.LayoutParams(0, 0)); }
            f.x = (float) o.optDouble("x"); f.y = (float) o.optDouble("y"); f.w = (float) o.optDouble("w"); f.h = (float) o.optDouble("h");
            f.opts = o.optJSONArray("opts");
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) f.edit.getLayoutParams();
            if (lp.leftMargin != px(f.x) || lp.topMargin != px(f.y) || lp.width != px(f.w) || lp.height != px(f.h)) {
                lp.leftMargin = px(f.x); lp.topMargin = px(f.y); lp.width = px(f.w); lp.height = px(f.h);
                f.edit.setLayoutParams(lp);
            }
            f.edit.setTextColor(o.optInt("color"));
            f.edit.setHint(o.optString("ph"));
            f.value = o.optString("value");
            String shown = f.value;
            if ("date".equals(f.type)) shown = o.optString("disp");
            else if ("select".equals(f.type) && f.opts != null)
                for (int n = 0; n < f.opts.length(); n++) if (f.opts.optJSONArray(n).optString(0).equals(f.value)) shown = f.opts.optJSONArray(n).optString(1);
            // an older answer of the page must not overwrite what has been typed since
            if (o.optInt("ack") >= f.seq && !f.edit.getText().toString().equals(shown)) {
                f.setting = true;
                f.edit.setText(shown);
                if (f.edit.hasFocus()) f.edit.setSelection(f.edit.getText().length());
                f.setting = false;
            }
        }
        content.invalidate();
    }

    private Field make(final String k, JSONObject o) {
        final Field f = new Field();
        f.type = o.optString("type", "text");
        f.combo = o.optBoolean("combo");
        final EditText e = new EditText(getContext());
        f.edit = e;
        int pad = px(o.optDouble("pad", 12));
        e.setBackground(null);
        e.setPadding(pad, 0, pad, 0);
        e.setSingleLine(true);
        e.setIncludeFontPadding(false);
        e.setTypeface(Typeface.DEFAULT);
        e.setTextSize(TypedValue.COMPLEX_UNIT_PX, (float) (o.optDouble("size", 15) * d));
        e.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        e.setImeOptions(EditorInfo.IME_ACTION_NEXT | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        if ("date".equals(f.type) || "select".equals(f.type)) {
            e.setFocusable(false);
            e.setCursorVisible(false);
            e.setInputType(InputType.TYPE_NULL);
            e.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { if ("date".equals(f.type)) date(k, f); else choose(k, f); } });
        } else if ("number".equals(f.type)) {
            e.setKeyListener(DigitsKeyListener.getInstance("0123456789.,-"));
            e.setRawInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL | InputType.TYPE_NUMBER_FLAG_SIGNED);
        } else e.setInputType(InputType.TYPE_CLASS_TEXT);
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) {
                if (f.setting || "date".equals(f.type) || "select".equals(f.type)) return;
                send(k, f, s.toString(), false);
            }
        });
        e.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View v, boolean has) {
                if (has) {
                    if (spec != null && spec.optBoolean("half")) settle(-((ViewGroup.MarginLayoutParams) getLayoutParams()).topMargin + webTop, "full");
                    if (!dropKey.equals(k)) hideDrop();
                    JSObject m = new JSObject();
                    m.put("k", k);
                    out.event("cardFocused", m);
                } else if (dropKey.equals(k)) hideDrop();
                content.invalidate();
            }
        });
        return f;
    }

    private void send(String k, Field f, String v, boolean picked) {
        f.seq++;
        JSObject m = new JSObject();
        m.put("k", k); m.put("v", v); m.put("seq", f.seq); m.put("picked", picked);
        out.event("cardInput", m);
    }

    void focus(String k) {
        final Field f = fields.get(k);
        if (f == null || !f.edit.isFocusable()) return;
        postDelayed(new Runnable() { public void run() {
            if (getVisibility() != VISIBLE) return;
            f.edit.requestFocus();
            f.edit.setSelection(f.edit.getText().length());
            InputMethodManager im = (InputMethodManager) getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
            if (im != null) im.showSoftInput(f.edit, InputMethodManager.SHOW_IMPLICIT);
        } }, 80);
    }

    private void date(final String k, final Field f) {
        keyboardOff();
        Calendar c = Calendar.getInstance();
        try {
            String[] p = f.value.split("-");
            c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
        } catch (Exception ignored) { c = Calendar.getInstance(); }
        DatePickerDialog dlg = new DatePickerDialog(getContext(), new DatePickerDialog.OnDateSetListener() {
            @Override public void onDateSet(DatePicker v, int y, int m, int day) {
                send(k, f, String.format(java.util.Locale.US, "%04d-%02d-%02d", y, m + 1, day), true);
            }
        }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH));
        dlg.setButton(DialogInterface.BUTTON_NEUTRAL, spec.optString("clear"), new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface i, int which) { send(k, f, "", true); }
        });
        dlg.show();
    }

    private void choose(final String k, final Field f) {
        keyboardOff();
        if (f.opts == null) return;
        final String[] labels = new String[f.opts.length()];
        for (int i = 0; i < labels.length; i++) labels[i] = f.opts.optJSONArray(i).optString(1);
        new AlertDialog.Builder(getContext()).setItems(labels, new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface i, int which) { send(k, f, f.opts.optJSONArray(which).optString(0), true); }
        }).show();
    }

    // ---------- suggestions under (or above) a field ----------
    void list(String k, JSONArray items) {
        Field f = fields.get(k);
        if (f == null || !f.edit.hasFocus() || items == null || items.length() == 0) { if (k.equals(dropKey) || f == null) hideDrop(); return; }
        dropKey = k;
        dropItems.clear();
        for (int i = 0; i < items.length(); i++) dropItems.add(items.optString(i));
        drop.setVisibility(VISIBLE);
        if (extra == 0) { extra = getHeight() / 2; arrange(); }
        final int rowH = px(44);
        int below = scroll.getTop() + scroll.getHeight() - (scroll.getTop() + px(f.y + f.h) - scroll.getScrollY());
        if (below < Math.min(dropItems.size(), 4) * rowH) scroll.post(new Runnable() { public void run() {
            Field x = fields.get(dropKey);
            if (x != null) scroll.smoothScrollTo(0, Math.max(0, px(x.y) - px(28)));
        } });
        place();
    }

    private void place() {
        Field f = fields.get(dropKey);
        if (f == null) { hideDrop(); return; }
        final int rowH = px(44), n = dropItems.size();
        int top = scroll.getTop() + px(f.y) - scroll.getScrollY(), bottom = top + px(f.h);
        int below = scroll.getTop() + scroll.getHeight() - bottom - px(8), above = top - scroll.getTop() - px(28);
        int want = Math.round(Math.min(n, 6.5f) * rowH);
        boolean up = below < Math.min(want, Math.round(rowH * 3.5f)) && above > below;
        int height = Math.max(rowH * 2, Math.min(want, up ? above : below));
        final ArrayList<String> shown = new ArrayList<>(dropItems);
        if (up) java.util.Collections.reverse(shown);   // the best match stays next to the field
        Object tag = drop.getTag();
        String sig = up + TextUtils.join("\n", shown);
        if (!sig.equals(tag)) {
            drop.setTag(sig);
            final int color = spec.optInt("text");
            drop.setAdapter(new ArrayAdapter<String>(getContext(), 0, shown) {
                @Override public View getView(int pos, View v, ViewGroup parent) {
                    TextView t = v instanceof TextView ? (TextView) v : new TextView(getContext());
                    t.setLayoutParams(new ListView.LayoutParams(-1, rowH));
                    t.setPadding(px(14), 0, px(14), 0);
                    t.setGravity(Gravity.CENTER_VERTICAL);
                    t.setSingleLine(true);
                    t.setEllipsize(TextUtils.TruncateAt.END);
                    t.setTextSize(TypedValue.COMPLEX_UNIT_PX, 15.2f * d);
                    t.setTextColor(color);
                    t.setText(getItem(pos));
                    return t;
                }
            });
            if (up) drop.setSelection(shown.size() - 1);
        }
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(spec.optInt("surface"));
        bg.setStroke(Math.max(1, px(1)), spec.optInt("line"));
        bg.setCornerRadius(10 * d);
        drop.setBackground(bg);
        drop.setClipToOutline(true);
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) drop.getLayoutParams();
        int l = px(f.x), t = up ? top - px(4) - height : bottom + px(4);
        if (lp.leftMargin != l || lp.topMargin != t || lp.width != px(f.w) || lp.height != height) {
            lp.leftMargin = l; lp.topMargin = t; lp.width = px(f.w); lp.height = height;
            drop.setLayoutParams(lp);
        }
    }

    private void hideDrop() {
        dropKey = "";
        drop.setVisibility(GONE);
        drop.setTag(null);
        if (extra != 0) { extra = 0; arrange(); }
    }

    private void pick(String v) {
        Field f = fields.get(dropKey);
        String k = dropKey;
        hideDrop();
        if (f == null) return;
        f.setting = true;
        f.edit.setText(v);
        f.edit.setSelection(f.edit.getText().length());
        f.setting = false;
        send(k, f, v, true);
    }

    // ---------- the card as a sheet: full -> half -> closed, as on the page ----------
    private boolean onSomething(float x, float y) {
        if (drop.getVisibility() == VISIBLE && x >= drop.getLeft() && x < drop.getRight() && y >= drop.getTop() && y < drop.getBottom()) return true;
        if (y < head.getBottom()) return head.hitAt(x, y - head.getTop()) != null;
        if (y >= foot.getTop()) return foot.hitAt(x, y - foot.getTop()) != null;
        float cy = y - scroll.getTop() + scroll.getScrollY();
        for (Field f : fields.values()) if (x >= px(f.x) && x < px(f.x + f.w) && cy >= px(f.y) && cy < px(f.y + f.h)) return true;
        return content.hitAt(x, cy) != null;
    }

    @Override public boolean dispatchTouchEvent(MotionEvent e) {
        if (closing) return false;
        return super.dispatchTouchEvent(e);
    }

    @Override public boolean onInterceptTouchEvent(MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) {
            downX = e.getRawX(); downY = e.getRawY(); dragging = false;
            onControl = onSomething(e.getX(), e.getY());
        } else if (a == MotionEvent.ACTION_MOVE && !onControl && spec != null && spec.optBoolean("sheet")) {
            float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
            if (Math.abs(dy) > slop && Math.abs(dy) > Math.abs(dx) && ((dy > 0 && scroll.getScrollY() == 0) || (dy < 0 && spec.optBoolean("half")))) {
                dragging = true;
                downY = e.getRawY();
                startTr = getTranslationY();
                animate().setListener(null).cancel();
                vt = VelocityTracker.obtain();
                return true;
            }
        }
        return false;
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!dragging) return true;
        int a = e.getActionMasked();
        ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) getLayoutParams();
        float dy = e.getRawY() - downY, top = lp.topMargin - webTop;
        if (vt != null) {
            MotionEvent raw = MotionEvent.obtain(e);
            raw.setLocation(e.getRawX(), e.getRawY());
            vt.addMovement(raw);
            raw.recycle();
        }
        if (a == MotionEvent.ACTION_MOVE) setTranslationY(Math.max(-top, startTr + dy));
        else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
            dragging = false;
            float v = 0;
            if (vt != null) { vt.computeCurrentVelocity(1); v = vt.getYVelocity() / d; vt.recycle(); vt = null; }
            float moved = a == MotionEvent.ACTION_CANCEL ? 0 : dy / d;
            boolean half = spec.optBoolean("half");
            float full = top + getHeight();   // the height of the page's window
            if (!half) {
                if (moved > 70 || (moved > 30 && v > .5f)) { keyboardOff(); settle(Math.round(full * .46f), "half"); }
                else settle(0, null);
            } else if (moved < -50 || (moved < -25 && v < -.5f)) settle(-top, "full");
            else if (moved > 70 || (moved > 30 && v > .5f)) settle(0, "close");
            else settle(0, null);
        }
        return true;
    }

    private void settle(float to, final String then) {
        animate().setListener(null).cancel();
        animate().translationY(to).setDuration(level >= 2 ? 240 : 0).setInterpolator(new PathInterpolator(.2f, .8f, .2f, 1f)).setListener(new AnimatorListenerAdapter() {
            private boolean cancelled;
            @Override public void onAnimationCancel(Animator a) { cancelled = true; }
            @Override public void onAnimationEnd(Animator a) {
                if (cancelled || then == null) return;
                if (!"close".equals(then)) resetOnLayout = true;
                JSObject m = new JSObject();
                m.put("to", then);
                out.event("cardSheet", sy(m));
            }
        }).start();
    }

    @Override protected void onLayout(boolean changed, int l, int t, int r, int b) {
        super.onLayout(changed, l, t, r, b);
        if (resetOnLayout && changed) { resetOnLayout = false; setTranslationY(0); }
    }

    // ---------- drawing ----------
    @Override protected void onDraw(Canvas c) {
        if (spec == null) return;
        boolean half = spec.optBoolean("half");
        paint.setShader(null);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(spec.optInt("bg"));
        float w = getWidth(), h = getHeight(), r = half ? 18 * d : 0;
        if (r > 0) {
            Path p = new Path();
            p.addRoundRect(new RectF(0, 0, w, h), new float[] { r, r, r, r, 0, 0, 0, 0 }, Path.Direction.CW);
            c.drawPath(p, paint);
        } else c.drawRect(0, 0, w, h, paint);
        if (spec.optBoolean("pinned")) {   // the warm edge glow of a pinned card
            int warm = spec.optBoolean("dark") ? 0x1FFFB93C : 0x57FFB93C, none = 0x00FFB93C;
            float top = head.getBottom(), bottom = foot.getTop(), e = 46 * d;
            paint.setColor(0xFF000000);
            paint.setShader(new LinearGradient(0, 0, e, 0, warm, none, Shader.TileMode.CLAMP));
            c.drawRect(0, top, e, bottom, paint);
            paint.setShader(new LinearGradient(w, 0, w - e, 0, warm, none, Shader.TileMode.CLAMP));
            c.drawRect(w - e, top, w, bottom, paint);
            paint.setShader(null);
        }
        if (half) {
            paint.setColor(spec.optInt("line"));
            c.drawRoundRect(new RectF(w / 2 - 22 * d, 6 * d, w / 2 + 22 * d, 11 * d), 3 * d, 3 * d, paint);
        }
    }

    private static int fade(int color, double a) {
        if (a >= 1) return color;
        return (color & 0x00FFFFFF) | ((int) Math.round((color >>> 24) * a) << 24);
    }

    // one part of the card: boxes, words and pictures as the page placed them; its buttons answer taps
    private class Layer extends FrameLayout {
        private JSONArray ops = new JSONArray(), hits = new JSONArray();
        private JSONArray pressed;
        private float sx, sy;
        boolean pass;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG), ip = new Paint(Paint.FILTER_BITMAP_FLAG);
        private final RectF rect = new RectF();

        Layer(Context c) { super(c); setWillNotDraw(false); }

        void set(JSONArray o, JSONArray h) {
            ops = o == null ? new JSONArray() : o;
            hits = h == null ? new JSONArray() : h;
            pressed = null;
            invalidate();
        }

        JSONArray hitAt(float x, float y) {
            for (int i = hits.length() - 1; i >= 0; i--) {
                JSONArray h = hits.optJSONArray(i);
                float l = px(h.optDouble(1)), t = px(h.optDouble(2));
                if (x >= l && y >= t && x < l + px(h.optDouble(3)) && y < t + px(h.optDouble(4))) return h;
            }
            return null;
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (pass) return false;
            int a = e.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) {
                sx = e.getRawX(); sy = e.getRawY();
                pressed = hitAt(e.getX(), e.getY());
                invalidate();
            } else if (a == MotionEvent.ACTION_MOVE) {
                if (pressed != null && (Math.abs(e.getRawX() - sx) > slop || Math.abs(e.getRawY() - sy) > slop)) { pressed = null; invalidate(); }
            } else if (a == MotionEvent.ACTION_UP) {
                boolean still = Math.abs(e.getRawX() - sx) <= slop && Math.abs(e.getRawY() - sy) <= slop;
                JSONArray hit = pressed;
                pressed = null;
                invalidate();
                if (still) {
                    hideDrop();
                    if (hit != null) {
                        keyboardOff();
                        JSObject m = new JSObject();
                        m.put("n", hit.optInt(0));
                        out.event("cardTap", NativeCard.this.sy(m));
                    } else keyboardOff();
                }
            } else if (a == MotionEvent.ACTION_CANCEL) { pressed = null; invalidate(); }
            return true;
        }

        @Override protected void onDraw(Canvas c) {
            for (int i = 0; i < ops.length(); i++) {
                JSONArray o = ops.optJSONArray(i);
                String kind = o.optString(0);
                float x = (float) o.optDouble(1) * d, y = (float) o.optDouble(2) * d;
                if ("t".equals(kind)) {   // x, middle of the line, width, word, size, bold, colour, opacity
                    float w = (float) o.optDouble(3) * d;
                    String s = o.optString(4);
                    tp.setTextSize((float) o.optDouble(5) * d);
                    tp.setTextScaleX(1);
                    if (o.optInt(6) == 1) NativeRows.bold(tp, NativeRows.BOLD);
                    else { tp.setTypeface(Typeface.DEFAULT); tp.setFakeBoldText(false); }
                    tp.setColor(fade(o.optInt(7), o.optDouble(8, 1)));
                    float have = tp.measureText(s);
                    if (have > w * 1.02f && have > 0) tp.setTextScaleX(w / have);
                    c.drawText(s, x, y - (tp.ascent() + tp.descent()) / 2, tp);
                    continue;
                }
                float w = (float) o.optDouble(3) * d, h = (float) o.optDouble(4) * d;
                rect.set(x, y, x + w, y + h);
                if ("b".equals(kind)) {   // x, y, w, h, radius, fill, border width, border colour, opacity
                    float r = (float) Math.min(o.optDouble(5) * d, Math.min(w, h) / 2);
                    double a = o.optDouble(9, 1);
                    int fill = fade(o.optInt(6), a);
                    if ((fill >>> 24) != 0) { p.setStyle(Paint.Style.FILL); p.setColor(fill); c.drawRoundRect(rect, r, r, p); }
                    float bw = (float) o.optDouble(7) * d;
                    if (bw > 0) {
                        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(bw); p.setColor(fade(o.optInt(8), a));
                        rect.inset(bw / 2, bw / 2);
                        c.drawRoundRect(rect, Math.max(0, r - bw / 2), Math.max(0, r - bw / 2), p);
                    }
                } else if ("i".equals(kind)) {   // x, y, w, h, picture, opacity
                    Bitmap b = pics.get(o.optInt(5));
                    ip.setAlpha((int) Math.round(255 * o.optDouble(6, 1)));
                    if (b != null) c.drawBitmap(b, null, rect, ip);
                } else if ("g".equals(kind)) {   // the halo of the lit lamp
                    p.setStyle(Paint.Style.FILL);
                    p.setColor(0xFF000000);
                    p.setShader(new RadialGradient(rect.centerX(), rect.centerY(), Math.max(1, Math.max(w, h) / 2), new int[] { 0x61FFC13B, 0x1FFFC13B, 0x00FFC13B }, new float[] { 0f, .45f, .7f }, Shader.TileMode.CLAMP));
                    c.drawCircle(rect.centerX(), rect.centerY(), Math.max(w, h) / 2, p);
                    p.setShader(null);
                }
            }
            if (pressed != null) {
                float x = px(pressed.optDouble(1)), y = px(pressed.optDouble(2));
                rect.set(x, y, x + px(pressed.optDouble(3)), y + px(pressed.optDouble(4)));
                float r = (float) Math.min(pressed.optDouble(5) * d, Math.min(rect.width(), rect.height()) / 2);
                p.setStyle(Paint.Style.FILL);
                p.setColor(0x1F808080);
                c.drawRoundRect(rect, r, r, p);
            }
            if (this == content && spec != null) for (Field f : fields.values()) if (f.edit.hasFocus()) {   // the ring around the field in use
                rect.set(px(f.x), px(f.y), px(f.x + f.w), px(f.y + f.h));
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(2 * d);
                p.setColor(spec.optInt("ring"));
                c.drawRoundRect(rect, 10 * d, 10 * d, p);
            }
        }
    }
}
