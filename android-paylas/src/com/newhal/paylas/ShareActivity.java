package com.newhal.paylas;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.os.Parcelable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Paylaş → "NewHal'e ilan gönder": gelen fotoğrafları ve yazıyı onay bekleyen ilan olarak gönderir. */
public class ShareActivity extends Activity {
    static final int GREEN = Color.parseColor("#059669");
    private static final int MAX_IMAGES = 12;   // toplanan (seçmek için)
    private static final int SEND_LIMIT = 5;    // sitenin ilan başına sınırı
    private static final Pattern URL_RX = Pattern.compile("https?://\\S+");

    private final List<Uri> images = new ArrayList<>();
    private String link = "";
    private EditText text;
    private Button send;
    private TextView status;
    private ProgressBar progress;
    // Fotoğraf önizlemeleri
    private LinearLayout thumbs;
    private TextView thumbLabel;
    private HorizontalScrollView thumbScroll;
    private final Map<Uri, Bitmap> previews = new HashMap<>();
    // Facebook linkini uygulama içinde açıp okuyan bölüm
    private LinearLayout readerBox;
    private TextView readerNote;
    private Button readerAction;
    private WebView web;
    private int tries;
    private boolean readDone, waitingLogin;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setTitle("NewHal'e ilan gönder");
        readIntent(getIntent());
        MainActivity.publishShareShortcut(this);   // kullanıldıkça paylaş sırasında öne çıkar
        buildUi();
    }

    // ── Paylaşılan içeriği oku ──
    private void readIntent(Intent in) {
        String action = in.getAction();
        try {
            if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                ArrayList<Parcelable> list = in.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (list != null) for (Parcelable p : list) if (p instanceof Uri) addImage((Uri) p);
            } else if (Intent.ACTION_SEND.equals(action)) {
                Parcelable p = in.getParcelableExtra(Intent.EXTRA_STREAM);
                if (p instanceof Uri) addImage((Uri) p);
            }
        } catch (Exception ignored) {}
        // Bazı uygulamalar fotoğrafları yalnızca ClipData içinde gönderir
        android.content.ClipData clip = in.getClipData();
        if (images.isEmpty() && clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri u = clip.getItemAt(i).getUri();
                if (u != null) addImage(u);
            }
        }
        // Facebook gönderi paylaşınca yazıyla birlikte linki gönderir: link ayrılır, kalan yazı açıklama olur
        CharSequence sharedCs = in.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (sharedCs == null && clip != null && clip.getItemCount() > 0 && clip.getItemAt(0).getText() != null) sharedCs = clip.getItemAt(0).getText();
        String shared = sharedCs == null ? null : sharedCs.toString();
        CharSequence subjectCs = in.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
        String subject = subjectCs == null ? null : subjectCs.toString();
        String all = (shared == null ? "" : shared);
        Matcher m = URL_RX.matcher(all);
        if (m.find()) link = m.group().replaceAll("[)\\].,]+$", "");
        String rest = URL_RX.matcher(all).replaceAll("").trim();
        if (rest.isEmpty() && subject != null && !subject.trim().isEmpty() && !URL_RX.matcher(subject).find()) rest = subject.trim();
        // Facebook gönderi linkiyle birlikte grup/sayfa adını yollar: açıklama değildir, okuyucuya "atla" diye verilir
        if (isFacebook(link) && !rest.contains("\n") && rest.length() < 150) {
            if (!rest.isEmpty()) skipNames.add(rest);
            rest = "";
        }
        if (subject != null && !subject.trim().isEmpty() && !URL_RX.matcher(subject).find()) skipNames.add(subject.trim());
        initialText = rest;
    }

    private final List<String> skipNames = new ArrayList<>();
    private int lastCount = -1;
    private final java.util.Set<String> fetched = new java.util.HashSet<>();

    private String initialText = "";

    /** Yalnızca fotoğraflar alınır (video, belge vb. atlanır); en fazla MAX_IMAGES. */
    private void addImage(Uri u) {
        if (images.size() >= MAX_IMAGES || images.contains(u)) return;
        String type = null;
        try { type = getContentResolver().getType(u); } catch (Exception ignored) {}
        if (type == null || type.startsWith("image/")) images.add(u);
    }

    // ── Ekran ──
    private void buildUi() {
        ScrollView scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(18);
        box.setPadding(pad, pad, pad, pad);
        scroll.addView(box);

        if (Api.key(this).isEmpty()) {
            box.addView(label("Önce NewHal anahtarını girin", 18, true));
            box.addView(label("Yönetim paneli → İlan Ajanı → Ücretsiz yol bölümündeki şifreyi bu uygulamaya bir kez girmeniz gerekiyor.", 15, false));
            Button open = button("Anahtarı gir");
            open.setOnClickListener(v -> { startActivity(new Intent(this, MainActivity.class)); finish(); });
            box.addView(open);
            setContentView(scroll);
            return;
        }

        thumbLabel = label("", 14, true);
        box.addView(thumbLabel);
        thumbScroll = new HorizontalScrollView(this);
        thumbs = new LinearLayout(this);
        thumbScroll.addView(thumbs);
        box.addView(thumbScroll, new LinearLayout.LayoutParams(-1, dp(104)));
        renderThumbs();

        if (!link.isEmpty()) {
            TextView l = label("🔗 " + link, 13, false);
            l.setTextColor(GREEN);
            box.addView(l);
        }
        readerBox = new LinearLayout(this);
        readerBox.setOrientation(LinearLayout.VERTICAL);
        readerBox.setVisibility(View.GONE);
        readerNote = note("");
        readerBox.addView(readerNote);
        readerAction = smallButton("");
        readerAction.setVisibility(View.GONE);
        readerBox.addView(readerAction);
        box.addView(readerBox);

        box.addView(label("Açıklama", 14, true));
        text = new EditText(this);
        text.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        text.setMinLines(4);
        text.setGravity(Gravity.TOP | Gravity.START);
        text.setHint("Ürün, miktar, fiyat, telefon…");
        text.setText(initialText);
        box.addView(text, new LinearLayout.LayoutParams(-1, -2));

        if (images.isEmpty() && link.isEmpty() && initialText.isEmpty()) {
            box.addView(note("Paylaşılan içerik okunamadı. Fotoğrafı ya da gönderiyi tekrar paylaşmayı deneyin."));
        }

        send = button("📤 NewHal'e Gönder");
        send.setOnClickListener(v -> submit());
        box.addView(send);

        progress = new ProgressBar(this);
        progress.setVisibility(View.GONE);
        box.addView(progress);
        status = label("", 14, false);
        box.addView(status);
        box.addView(note("İlan, yönetim panelinde \"onay bekliyor\" olarak düşer; siz onaylayınca yayınlanır."));
        setContentView(scroll);
        if (isFacebook(link) && images.isEmpty()) startReader();
    }

    static boolean isFacebook(String u) {
        return u != null && u.matches("(?i)^https?://([^/]+\\.)?(facebook\\.com|fb\\.com|fb\\.watch)/.*");
    }

    // ── Fotoğraf önizlemeleri (dokununca çıkarılır) ──
    private void renderThumbs() {
        thumbs.removeAllViews();
        boolean any = !images.isEmpty();
        thumbLabel.setVisibility(any ? View.VISIBLE : View.GONE);
        thumbScroll.setVisibility(any ? View.VISIBLE : View.GONE);
        int n = images.size();
        if (n > SEND_LIMIT) {
            thumbLabel.setText(n + " fotoğraf · en fazla " + SEND_LIMIT + " gönderilir: istemediklerinize dokunup çıkarın (ilk " + SEND_LIMIT + " gider)");
            thumbLabel.setTextColor(Color.parseColor("#b45309"));
        } else {
            thumbLabel.setText(n + " fotoğraf" + (n > 1 ? " · istemediğinize dokunup çıkarın" : ""));
            thumbLabel.setTextColor(Color.parseColor("#111827"));
        }
        for (Uri u : new ArrayList<>(images)) {
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(96), dp(96));
            lp.setMargins(0, 0, dp(8), 0);
            thumbs.addView(iv, lp);
            iv.setOnClickListener(v -> { images.remove(u); renderThumbs(); });
            Bitmap cached = previews.get(u);
            if (cached != null) { iv.setImageBitmap(cached); continue; }
            new Thread(() -> {
                try {
                    Bitmap b = Api.decode(getContentResolver(), u, 300);
                    runOnUiThread(() -> { previews.put(u, b); iv.setImageBitmap(b); });
                } catch (Exception ignored) {}
            }).start();
        }
    }

    // ── Facebook gönderisini uygulama içinde açıp yazıyı ve fotoğrafları oku (Apify gerekmez) ──
    private void startReader() {
        readerBox.setVisibility(View.VISIBLE);
        readerAction.setVisibility(View.GONE);
        readerNote.setText("📖 Gönderi Facebook'tan okunuyor…");
        if (web == null) {
            web = new WebView(this);
            FbLoginActivity.setup(web);
            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView v, String url) {
                    if (!readDone) scheduleExtract(2000);
                }
            });
            readerBox.addView(web, new LinearLayout.LayoutParams(-1, dp(340)));
        }
        web.setVisibility(View.VISIBLE);
        tries = 0;
        lastCount = -1;
        readDone = false;
        web.loadUrl(link);
    }

    private final Runnable extractTask = () -> {
        if (web != null && !readDone) web.evaluateJavascript(readerJs(), this::onExtract);
    };

    private void scheduleExtract(long ms) {
        handler.removeCallbacks(extractTask);
        handler.postDelayed(extractTask, ms);
    }

    private String readerJs() {
        try (InputStream in = getResources().openRawResource(R.raw.okuyucu)) {
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return "window.__nhSkip=" + new JSONArray(skipNames).toString() + ";" + bos.toString("UTF-8");
        } catch (Exception e) {
            return "null";
        }
    }

    private void onExtract(String raw) {
        if (readDone) return;
        tries++;
        JSONObject o = null;
        try { o = new JSONObject(String.valueOf(new JSONTokener(raw).nextValue())); } catch (Exception ignored) {}
        if (o == null) {
            if (tries < 8) scheduleExtract(1500); else readFailed();
            return;
        }
        if (o.optBoolean("login") && !FbLoginActivity.loggedIn()) {
            readDone = true;
            readerNote.setText("🔑 Gönderiyi okumak için bu uygulamada bir kez Facebook'a giriş yapmanız gerekiyor.");
            readerAction.setText("Facebook'a giriş yap");
            readerAction.setVisibility(View.VISIBLE);
            readerAction.setOnClickListener(v -> { waitingLogin = true; startActivity(new Intent(this, FbLoginActivity.class)); });
            web.setVisibility(View.GONE);
            return;
        }
        JSONArray im = o.optJSONArray("images");
        String t = o.optString("text", "").trim();
        int count = im == null ? 0 : im.length();
        // Fotoğraflar geç yüklenir ve Facebook ekrandan çıkanları siler: kaydırarak biriktirilir.
        // Art arda iki bakışta yeni fotoğraf çıkmazsa (ve yazı varsa) okuma biter.
        boolean stable = count == lastCount && !t.isEmpty() && tries >= 3;
        lastCount = count;
        if (!stable && tries < 10) {
            readerNote.setText("📖 Gönderi okunuyor… " + (count > 0 ? count + " fotoğraf bulundu" : ""));
            web.evaluateJavascript("window.scrollBy(0, 450)", null);
            scheduleExtract(1300);
            return;
        }
        final int more = o.optInt("more", 0);
        readDone = true;
        if (count == 0 && t.isEmpty()) { readFailed(); return; }
        String cur = text.getText().toString().trim();
        if (!t.isEmpty() && (cur.isEmpty() || cur.equals(initialText.trim()) || skipNames.contains(cur))) text.setText(t);
        if (count == 0) {
            readerNote.setText("✅ Yazı alındı. Fotoğraf bulunamadı; isterseniz galeriden ekleyebilirsiniz.");
            web.setVisibility(View.GONE);
            return;
        }
        readerNote.setText("⏬ Fotoğraflar alınıyor…");
        final List<String> urls = new ArrayList<>();
        for (int i = 0; i < count; i++) urls.add(im.optString(i));
        final String cookie = CookieManager.getInstance().getCookie(FbLoginActivity.FB);
        final String ua = web.getSettings().getUserAgentString();
        new Thread(() -> {
            int got = 0;
            for (String u : urls) {
                if (got >= MAX_IMAGES) break;
                if (!fetched.add(u.split("\\?")[0])) continue;   // "Yeniden oku"da aynısı tekrar inmesin
                try {
                    Uri f = download(u, cookie, ua);
                    got++;
                    runOnUiThread(() -> { if (images.size() < MAX_IMAGES && !images.contains(f)) images.add(f); renderThumbs(); });
                } catch (Exception ignored) {}
            }
            final int n = got;
            runOnUiThread(() -> {
                web.setVisibility(View.GONE);
                String msg = n > 0
                        ? "✅ Facebook'tan " + n + " fotoğraf ve yazı alındı. Kontrol edip gönderin."
                        : "⚠️ Fotoğraflar indirilemedi. Yazı alındıysa yine de gönderebilirsiniz.";
                if (n < urls.size()) msg += "\n" + (urls.size() - n) + " fotoğraf indirilemedi.";
                if (more > 0) msg += "\nGönderide görünmeyen +" + more + " fotoğraf daha var: Facebook'ta fotoğrafları tek tek açıp ⋯ → Paylaş → NewHal ile ekleyebilir ya da \"Yeniden oku\"yu deneyebilirsiniz.";
                readerNote.setText(msg);
                readerAction.setText("🔁 Yeniden oku");
                readerAction.setVisibility(View.VISIBLE);
                readerAction.setOnClickListener(v -> startReader());
            });
        }).start();
    }

    private void readFailed() {
        readDone = true;
        readerNote.setText("⚠️ Gönderi okunamadı. Aşağıdaki sayfada gönderi görünüyorsa \"Yeniden oku\"ya basın; "
                + "görünmüyorsa gönderi gizli olabilir. Link yine de gönderilebilir.");
        readerAction.setText("🔁 Yeniden oku");
        readerAction.setVisibility(View.VISIBLE);
        readerAction.setOnClickListener(v -> { tries = 0; lastCount = -1; readDone = false; scheduleExtract(100); readerNote.setText("📖 Gönderi okunuyor…"); });
    }

    private Uri download(String url, String cookie, String ua) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        if (ua != null) con.setRequestProperty("User-Agent", ua);
        if (cookie != null) con.setRequestProperty("Cookie", cookie);
        if (con.getResponseCode() >= 300) throw new Exception("indirilemedi");
        File f = new File(getCacheDir(), "fb-" + System.nanoTime() + ".jpg");
        long total = 0;
        try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > 20_000_000) throw new Exception("çok büyük");
                out.write(buf, 0, n);
            }
        } finally {
            con.disconnect();
        }
        Uri u = Uri.fromFile(f);
        Api.decode(getContentResolver(), u, 64);   // gerçekten fotoğraf mı
        return u;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (waitingLogin && FbLoginActivity.loggedIn()) { waitingLogin = false; startReader(); }
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(extractTask);
        if (web != null) web.destroy();
        File[] old = getCacheDir().listFiles();
        if (old != null) for (File f : old) if (f.getName().startsWith("fb-")) f.delete();
        super.onDestroy();
    }

    Button smallButton(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        return b;
    }

    // ── Gönder ──
    private void submit() {
        final String desc = text.getText().toString().trim();
        if (desc.isEmpty() && images.isEmpty() && link.isEmpty()) {
            Toast.makeText(this, "Gönderilecek bir şey yok", Toast.LENGTH_SHORT).show();
            return;
        }
        send.setEnabled(false);
        progress.setVisibility(View.VISIBLE);
        final String key = Api.key(this);
        new Thread(() -> {
            try {
                List<String> urls = new ArrayList<>();
                final List<Uri> sending = new ArrayList<>(images.subList(0, Math.min(SEND_LIMIT, images.size())));
                for (int i = 0; i < sending.size(); i++) {
                    final int n = i + 1;
                    runOnUiThread(() -> status.setText("Fotoğraf yükleniyor: " + n + "/" + sending.size()));
                    urls.add(Api.uploadImage(key, Api.toJpeg(getContentResolver(), sending.get(i))));
                }
                runOnUiThread(() -> status.setText(images.isEmpty() && !link.isEmpty()
                        ? "Gönderi linkten okunuyor…" : "İlan gönderiliyor…"));
                JSONObject r = Api.sendAd(key, desc, link, urls);
                JSONArray notes = r.optJSONArray("notes");
                String extra = notes != null && notes.length() > 0 ? "\n⚠️ " + notes.optString(0) : "";
                String msg = "✅ Gönderildi: " + r.optString("title") + "\n" + r.optInt("images") + " fotoğraf · onay bekliyor" + extra;
                runOnUiThread(() -> done(msg, true));
            } catch (Api.ApiException e) {
                runOnUiThread(() -> done((e.status == 409 ? "☑️ " : "❌ ") + e.getMessage(), e.status == 409));
            } catch (Exception e) {
                runOnUiThread(() -> done("❌ Gönderilemedi: " + (e.getMessage() == null ? "bağlantı hatası" : e.getMessage()) + "\nİnternet bağlantınızı kontrol edip tekrar deneyin.", false));
            }
        }).start();
    }

    private void done(String msg, boolean ok) {
        progress.setVisibility(View.GONE);
        status.setText(msg);
        status.setTextColor(ok ? GREEN : Color.parseColor("#b91c1c"));
        if (ok) {
            Toast.makeText(this, "NewHal'e gönderildi", Toast.LENGTH_SHORT).show();
            send.setText("Tamam");
            send.setOnClickListener(v -> finish());
            send.setEnabled(true);
        } else {
            send.setEnabled(true);
            send.setText("🔁 Tekrar dene");
        }
    }

    // ── Küçük yardımcılar ──
    int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    TextView label(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(8), 0, dp(6));
        return t;
    }

    TextView note(String s) {
        TextView t = label(s, 13, false);
        t.setTextColor(Color.parseColor("#526072"));
        return t;
    }

    Button button(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(16);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(GREEN);
        bg.setCornerRadius(dp(24));
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
        lp.setMargins(0, dp(16), 0, dp(8));
        b.setLayoutParams(lp);
        return b;
    }
}
