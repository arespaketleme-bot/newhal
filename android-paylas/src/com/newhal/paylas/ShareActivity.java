package com.newhal.paylas;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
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

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Paylaş → "NewHal'e ilan gönder": gelen fotoğrafları ve yazıyı onay bekleyen ilan olarak gönderir. */
public class ShareActivity extends Activity {
    static final int GREEN = Color.parseColor("#059669");
    private static final int MAX_IMAGES = 5;
    private static final Pattern URL_RX = Pattern.compile("https?://\\S+");

    private final List<Uri> images = new ArrayList<>();
    private String link = "";
    private EditText text;
    private Button send;
    private TextView status;
    private ProgressBar progress;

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
        initialText = rest;
    }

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

        if (!images.isEmpty()) {
            box.addView(label(images.size() + " fotoğraf", 14, true));
            HorizontalScrollView hs = new HorizontalScrollView(this);
            LinearLayout row = new LinearLayout(this);
            hs.addView(row);
            for (Uri u : images) {
                ImageView iv = new ImageView(this);
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(96), dp(96));
                lp.setMargins(0, 0, dp(8), 0);
                row.addView(iv, lp);
                // Önizleme arka planda küçültülür
                new Thread(() -> {
                    try {
                        Bitmap b = Api.decode(getContentResolver(), u, 300);
                        runOnUiThread(() -> iv.setImageBitmap(b));
                    } catch (Exception ignored) {}
                }).start();
            }
            box.addView(hs, new LinearLayout.LayoutParams(-1, dp(104)));
        }

        if (!link.isEmpty()) {
            TextView l = label("🔗 " + link, 13, false);
            l.setTextColor(GREEN);
            box.addView(l);
            if (images.isEmpty()) {
                box.addView(note("Fotoğraf gelmedi. NewHal, gönderinin fotoğraflarını ve yazısını bu linkten okumaya çalışacak (yönetim panelinde Apify anahtarı kayıtlıysa)."));
            }
        }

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
                for (int i = 0; i < images.size(); i++) {
                    final int n = i + 1;
                    runOnUiThread(() -> status.setText("Fotoğraf yükleniyor: " + n + "/" + images.size()));
                    urls.add(Api.uploadImage(key, Api.toJpeg(getContentResolver(), images.get(i))));
                }
                runOnUiThread(() -> status.setText(images.isEmpty() && !link.isEmpty()
                        ? "Gönderi Facebook linkinden okunuyor… (1-2 dakika sürebilir)" : "İlan gönderiliyor…"));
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
