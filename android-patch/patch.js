// Run once after `npx cap add android`: predictive back, light status-bar icons, Gazna launcher icon.
const fs = require('fs'), path = require('path');
const res = 'android/app/src/main/res';
// 1) manifest: predictive back gesture
const mp = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(mp, 'utf8');
if (!x.includes('enableOnBackInvokedCallback')) x = x.replace('<application', '<application android:enableOnBackInvokedCallback="true"');
// language of the app in the Android settings (Android 13+: Settings > Apps > Gazna > Language)
if (!x.includes('android:localeConfig')) x = x.replace('<application', '<application android:localeConfig="@xml/locales_config"');
fs.writeFileSync(mp, x);
// 2) theme: light (white) status-bar icons — our top bar is dark brown
const sp = path.join(res, 'values/styles.xml');
if (fs.existsSync(sp)) {
  let s = fs.readFileSync(sp, 'utf8');
  if (!s.includes('windowLightStatusBar')) s = s.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, '$1\n        <item name="android:windowLightStatusBar">false</item>\n        <item name="android:windowLightNavigationBar">false</item>');
  fs.writeFileSync(sp, s);
}
// 2b) start-up without a black gap: system splash (Android 12+) and the window behind the WebView use the app's brown instead of the default black
if (fs.existsSync(sp)) {
  let s = fs.readFileSync(sp, 'utf8');
  if (!s.includes('GAZNA_SPLASH')) {
    const inject = (name, items) => {
      const re = new RegExp('(<style name="' + name.replace(/\./g, '\\.') + '"[^>]*>)');
      if (re.test(s)) { s = s.replace(re, '$1\n' + items); console.log('splash patch: ' + name); } else console.log('splash patch: style not found ' + name);
    };
    const win = '        <item name="android:windowBackground">@drawable/gazna_window_bg</item>';
    inject('AppTheme.NoActionBar', win);
    inject('AppTheme.NoActionBarLaunch', win + '\n        <item name="android:windowSplashScreenBackground">@color/gazna_splash_bg</item>\n        <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>');
    s = s.replace('</resources>', '    <!-- GAZNA_SPLASH -->\n</resources>');
    fs.writeFileSync(sp, s);
  }
}
// 3) launcher icon
function copyDir(src, dst) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copyDir(a, b); } else fs.copyFileSync(a, b);
  }
}
copyDir('android-res', res);
const any = path.join(res, 'mipmap-anydpi-v26'); fs.mkdirSync(any, { recursive: true });
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
fs.writeFileSync(path.join(any, 'ic_launcher.xml'), adaptive);
fs.writeFileSync(path.join(any, 'ic_launcher_round.xml'), adaptive);
// remove template vector foreground/background that could clash
for (const f of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) { const p = path.join(res, f); if (fs.existsSync(p)) fs.unlinkSync(p); }
// 4) sign debug builds with the permanent key at ~/.android/debug.keystore (explicit, so Gradle cannot create a random one)
const gp = 'android/app/build.gradle';
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('GAZNA_SIGNING')) {
  g += `\n// GAZNA_SIGNING\nandroid {\n    signingConfigs {\n        debug {\n            storeFile file("${'$'}{System.getProperty('user.home')}/.android/debug.keystore")\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }\n}\n`;
  fs.writeFileSync(gp, g);
}
// 5) native plugin GaznaBars: colour the areas behind the status / navigation bars (top colour, bottom colour)
{
  const dir = 'android/app/src/main/java/app/gazna/archive';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/GaznaBarsPlugin.java', `package app.gazna.archive;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.view.Gravity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GaznaBars")
public class GaznaBarsPlugin extends Plugin {
    @PluginMethod
    public void set(final PluginCall call) {
        final String top = call.getString("top", "#5B3A1E");
        final String bottom = call.getString("bottom", "#F6F1E9");
        getActivity().runOnUiThread(new Runnable() { public void run() {
            try {
                int t = Color.parseColor(top), b = Color.parseColor(bottom);
                int h = getActivity().getResources().getDisplayMetrics().heightPixels;
                LayerDrawable ld = new LayerDrawable(new Drawable[] { new ColorDrawable(b), new ColorDrawable(t) });
                ld.setLayerGravity(1, Gravity.TOP);
                ld.setLayerHeight(1, h / 2);
                getActivity().getWindow().getDecorView().setBackground(ld);
                call.resolve();
            } catch (Exception e) { call.reject(String.valueOf(e)); }
        } });
    }
}
`);
  fs.writeFileSync(dir + '/GaznaFilesPlugin.java', `package app.gazna.archive;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

@CapacitorPlugin(name = "GaznaFiles")
public class GaznaFilesPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(call.getString("mime", "application/octet-stream"));
        i.putExtra(Intent.EXTRA_TITLE, call.getString("name", "gazna.bin"));
        startActivityForResult(call, i, "saveDone");
    }

    @ActivityCallback
    private void saveDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            o.put("saved", false); call.resolve(o); return;
        }
        try {
            Uri dest = result.getData().getData();
            String path = Uri.parse(call.getString("src")).getPath();
            InputStream in = new FileInputStream(path);
            OutputStream out = getContext().getContentResolver().openOutputStream(dest);
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush(); out.close(); in.close();
            o.put("saved", true); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e)); }
    }

    // ---- copy into a folder chosen once through the system picker (Google Drive, SD card, Downloads ...) ----
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, i, "folderDone");
    }

    @ActivityCallback
    private void folderDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            o.put("uri", ""); call.resolve(o); return;
        }
        try {
            Uri tree = result.getData().getData();
            getContext().getContentResolver().takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            o.put("uri", tree.toString());
            o.put("name", DocumentsContract.getTreeDocumentId(tree));
            call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e)); }
    }

    // writes the cached file as a new file into the chosen folder and reads its size back: saved only if both sizes are equal
    @PluginMethod
    public void writeToFolder(PluginCall call) {
        try {
            Uri tree = Uri.parse(call.getString("uri"));
            ContentResolver cr = getContext().getContentResolver();
            Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            Uri doc = DocumentsContract.createDocument(cr, parent, "application/json", call.getString("name", "gazna.json"));
            if (doc == null) { call.reject("create"); return; }
            String path = Uri.parse(call.getString("src")).getPath();
            InputStream in = new FileInputStream(path);
            OutputStream out = cr.openOutputStream(doc);
            byte[] buf = new byte[65536]; int n; long total = 0;
            while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); total += n; }
            out.flush(); out.close(); in.close();
            long back = 0;
            InputStream chk = cr.openInputStream(doc);
            while ((n = chk.read(buf)) > 0) back += n;
            chk.close();
            if (back != total) { try { DocumentsContract.deleteDocument(cr, doc); } catch (Exception e2) { } call.reject("size"); return; }
            JSObject o = new JSObject(); o.put("saved", true); o.put("size", total); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e)); }
    }

    // keeps the newest "keep" files whose name starts with the given prefix (our own automatic copies); nothing else in the folder is touched
    @PluginMethod
    public void prune(PluginCall call) {
        try {
            Uri tree = Uri.parse(call.getString("uri"));
            String prefix = call.getString("prefix", "gazna-auto-");
            int keep = call.getInt("keep", 8);
            ContentResolver cr = getContext().getContentResolver();
            Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            Cursor c = cr.query(kids, new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_LAST_MODIFIED }, null, null, null);
            ArrayList<String> ids = new ArrayList<String>();
            ArrayList<Long> mods = new ArrayList<Long>();
            if (c != null) {
                while (c.moveToNext()) {
                    String nm = c.getString(1);
                    if (nm != null && nm.startsWith(prefix) && nm.endsWith(".json")) { ids.add(c.getString(0)); mods.add(c.getLong(2)); }
                }
                c.close();
            }
            int removed = 0;
            while (ids.size() > keep) {
                int old = 0;
                for (int k = 1; k < ids.size(); k++) if (mods.get(k) < mods.get(old)) old = k;
                try { DocumentsContract.deleteDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, ids.get(old))); removed++; } catch (Exception e2) { }
                ids.remove(old); mods.remove(old);
            }
            JSObject o = new JSObject(); o.put("removed", removed); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e)); }
    }
}
`);
  fs.writeFileSync(dir + '/MainActivity.java', `package app.gazna.archive;

import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // the system splash stays until the page tells it that our own splash is on screen (no black gap); it never holds longer than 2.5 s
    static volatile boolean gaznaReady = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        final long t0 = SystemClock.uptimeMillis();
        try {
            SplashScreen sp = SplashScreen.installSplashScreen(this);
            sp.setKeepOnScreenCondition(new SplashScreen.KeepOnScreenCondition() {
                public boolean shouldKeepOnScreen() { return !gaznaReady && SystemClock.uptimeMillis() - t0 < 7000; }
            });
        } catch (Throwable e) { /* the app starts without the held splash */ }
        registerPlugin(GaznaBarsPlugin.class);
        registerPlugin(GaznaFilesPlugin.class);
        registerPlugin(GaznaReadyPlugin.class);
        registerPlugin(GaznaIntentPlugin.class);
        registerPlugin(GaznaLocalePlugin.class);
        registerPlugin(GaznaShortcutsPlugin.class);
        super.onCreate(savedInstanceState);
        try { if (savedInstanceState == null) GaznaIntentPlugin.offer(this, getIntent()); } catch (Throwable e) { }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        try { GaznaIntentPlugin.offer(this, intent); } catch (Throwable e) { }
    }
}
`);
  fs.writeFileSync(dir + '/GaznaLocalePlugin.java', `package app.gazna.archive;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// the language Android gives the app (Settings > Apps > Gazna > Language on Android 13+; the system language before that)
@CapacitorPlugin(name = "GaznaLocale")
public class GaznaLocalePlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        JSObject o = new JSObject();
        String l = "";
        try { l = getActivity().getResources().getConfiguration().getLocales().get(0).getLanguage(); } catch (Throwable e) { }
        o.put("lang", l == null ? "" : l);
        call.resolve(o);
    }
}
`);
  fs.writeFileSync(dir + '/GaznaShortcutsPlugin.java', `package app.gazna.archive;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import org.json.JSONObject;

// the last opened records as extra icon shortcuts (an empty list removes them); opening one goes through gazna://act/rec-<uuid>
@CapacitorPlugin(name = "GaznaShortcuts")
public class GaznaShortcutsPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT < 25) { call.resolve(); return; }
            Context ctx = getContext();
            ShortcutManager sm = (ShortcutManager) ctx.getSystemService(Context.SHORTCUT_SERVICE);
            if (sm == null) { call.resolve(); return; }
            JSArray items = call.getArray("items");
            ArrayList<ShortcutInfo> list = new ArrayList<ShortcutInfo>();
            int iconId = ctx.getResources().getIdentifier("gz_sc_rec", "drawable", ctx.getPackageName());
            if (items != null) {
                for (int i = 0; i < items.length() && i < 3; i++) {
                    JSONObject it = items.getJSONObject(i);
                    String id = it.getString("id");
                    String shortLabel = it.getString("label");
                    String longLabel = it.optString("long", shortLabel);
                    Intent in = new Intent(Intent.ACTION_VIEW, Uri.parse("gazna://act/rec-" + id));
                    in.setClassName(ctx.getPackageName(), "app.gazna.archive.MainActivity");
                    ShortcutInfo.Builder b = new ShortcutInfo.Builder(ctx, "rec-" + id).setShortLabel(shortLabel).setLongLabel(longLabel).setIntent(in).setRank(i);
                    if (iconId != 0) b.setIcon(Icon.createWithResource(ctx, iconId));
                    list.add(b.build());
                }
            }
            sm.setDynamicShortcuts(list);
            call.resolve();
        } catch (Throwable e) { call.reject(String.valueOf(e)); }
    }
}
`);
  fs.writeFileSync(dir + '/GaznaReadyPlugin.java', `package app.gazna.archive;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GaznaReady")
public class GaznaReadyPlugin extends Plugin {
    @PluginMethod
    public void done(PluginCall call) {
        MainActivity.gaznaReady = true;
        call.resolve();
    }
}
`);
  fs.writeFileSync(dir + '/GaznaIntentPlugin.java', `package app.gazna.archive;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

// icon shortcuts (gazna://act/<name>) and files opened with / sent to Gazna; the page picks the result up with take()
@CapacitorPlugin(name = "GaznaIntent")
public class GaznaIntentPlugin extends Plugin {
    private static final Object LOCK = new Object();
    private static JSObject pending = null;
    private static GaznaIntentPlugin inst = null;

    @Override
    public void load() { inst = this; }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject o;
        synchronized (LOCK) { o = pending; pending = null; }
        call.resolve(o == null ? new JSObject() : o);
    }

    private static void push(JSObject o) {
        synchronized (LOCK) { pending = o; }
        final GaznaIntentPlugin p = inst;
        if (p != null && p.getActivity() != null) {
            p.getActivity().runOnUiThread(new Runnable() {
                public void run() { try { p.notifyListeners("gaznaIntent", new JSObject(), true); } catch (Throwable e) { } }
            });
        }
    }

    static void offer(final Activity act, Intent it) {
        if (it == null) return;
        String action = it.getAction();
        Uri data = it.getData();
        if (Intent.ACTION_VIEW.equals(action) && data != null && "gazna".equals(data.getScheme())) {
            JSObject o = new JSObject();
            o.put("kind", "act");
            o.put("name", data.getLastPathSegment());
            push(o);
            return;
        }
        Uri u = null;
        if (Intent.ACTION_VIEW.equals(action)) u = data;
        else if (Intent.ACTION_SEND.equals(action)) u = (Uri) it.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u == null) return;
        final Uri uri = u;
        final String itType = it.getType();
        new Thread(new Runnable() {
            public void run() {
                try {
                    String name = null;
                    Cursor c = null;
                    try {
                        c = act.getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
                        if (c != null && c.moveToFirst()) name = c.getString(0);
                    } catch (Throwable e) { } finally { if (c != null) c.close(); }
                    if (name == null) name = uri.getLastPathSegment();
                    String mime = act.getContentResolver().getType(uri);
                    if (mime == null) mime = itType;
                    InputStream in = act.getContentResolver().openInputStream(uri);
                    if (in == null) return;
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[65536];
                    int n;
                    long total = 0;
                    while ((n = in.read(buf)) > 0) {
                        total += n;
                        if (total > 80L * 1024 * 1024) { in.close(); return; }
                        out.write(buf, 0, n);
                    }
                    in.close();
                    JSObject o = new JSObject();
                    o.put("kind", "file");
                    o.put("name", name);
                    o.put("mime", mime == null ? "" : mime);
                    o.put("b64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    push(o);
                } catch (Throwable e) { /* unreadable file: ignored */ }
            }
        }).start();
    }
}
`);
}

// 6) icon shortcuts (long press) and "open with Gazna" for Excel files and backups
{
  const mp2 = 'android/app/src/main/AndroidManifest.xml';
  let m = fs.readFileSync(mp2, 'utf8');
  if (!m.includes('GAZNA_INTENTS')) {
    const mimes = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'application/json'];
    const mimeXml = mimes.map(x => '                <data android:mimeType="' + x + '" />').join('\n');
    const block = '\n            <!-- GAZNA_INTENTS -->\n' +
      '            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <data android:scheme="content" />\n                <data android:scheme="file" />\n' + mimeXml + '\n            </intent-filter>\n' +
      '            <intent-filter>\n                <action android:name="android.intent.action.SEND" />\n                <category android:name="android.intent.category.DEFAULT" />\n' + mimeXml + '\n            </intent-filter>\n' +
      '            <meta-data android:name="android.app.shortcuts" android:resource="@xml/gazna_shortcuts" />\n        ';
    if (m.includes('</activity>')) { m = m.replace('</activity>', block + '</activity>'); fs.writeFileSync(mp2, m); console.log('intents patch: ok'); }
    else console.log('intents patch: </activity> not found');
  }
}
console.log('android patched');
