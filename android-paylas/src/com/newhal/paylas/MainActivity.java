package com.newhal.paylas;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Ayarlar: yönetim panelindeki gizli anahtar bir kez girilir; nasıl kullanılacağı anlatılır. */
public class MainActivity extends Activity {
    private EditText keyInput;
    private TextView status;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(20);
        box.setPadding(pad, pad, pad, pad);
        scroll.addView(box);

        box.addView(text("NewHal Paylaş", 24, true));
        box.addView(text("Facebook'ta ya da galeride gördüğünüz bir ilanı tek dokunuşla NewHal yönetim paneline gönderir.", 15, false));

        box.addView(text("1. NewHal anahtarı", 17, true));
        box.addView(muted("newhal.com/admin → İlan Ajanı → \"Ücretsiz yol\" bölümündeki şifreyi kopyalayıp buraya yapıştırın (nh_ ile başlar)."));
        keyInput = new EditText(this);
        keyInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        keyInput.setHint("nh_…");
        keyInput.setText(Api.key(this));
        box.addView(keyInput, new LinearLayout.LayoutParams(-1, -2));

        Button paste = smallButton("📋 Panodan yapıştır");
        paste.setOnClickListener(v -> {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData clip = cm == null ? null : cm.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0) keyInput.setText(String.valueOf(clip.getItemAt(0).coerceToText(this)).trim());
        });
        box.addView(paste);

        Button save = button("Kaydet ve dene");
        save.setOnClickListener(v -> saveAndTest());
        box.addView(save);
        status = text("", 15, false);
        box.addView(status);

        box.addView(text("2. Nasıl kullanılır?", 17, true));
        box.addView(text("• Facebook'ta bir ilanın altındaki Paylaş → \"Diğer seçenekler\" ya da \"Daha fazla\" → \"NewHal'e ilan gönder\".\n"
                + "• Fotoğrafları da göndermek için: Facebook'ta fotoğrafı açın → ⋯ → Paylaş → \"NewHal'e ilan gönder\". "
                + "Ya da fotoğrafı telefona kaydedip galeriden paylaşın (5 fotoğrafa kadar).\n"
                + "• Açılan ekranda açıklamayı düzeltip \"NewHal'e Gönder\"e basın.\n"
                + "• İlan yönetim panelinde \"onay bekliyor\" olarak düşer, Telegram'a da haber gelir.", 15, false));
        box.addView(muted("Yalnızca link paylaşılırsa NewHal gönderinin fotoğraflarını linkten okumaya çalışır; bunun için panelde Apify anahtarı kayıtlı olmalıdır."));

        Button admin = smallButton("Yönetim panelini aç");
        admin.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.SITE + "/admin?bolum=ads"))));
        box.addView(admin);

        setContentView(scroll);
        if (!Api.key(this).isEmpty()) test(Api.key(this));
    }

    private void saveAndTest() {
        String k = keyInput.getText().toString().trim();
        if (!k.startsWith("nh_")) {
            setStatus("❌ Anahtar \"nh_\" ile başlamalı.", false);
            return;
        }
        Api.saveKey(this, k);
        test(k);
    }

    private void test(String k) {
        setStatus("Bağlantı deneniyor…", true);
        new Thread(() -> {
            try {
                Api.request("GET", "/api/collector/config", k, null);
                runOnUiThread(() -> setStatus("✅ NewHal'e bağlı. Artık Paylaş menüsünden ilan gönderebilirsiniz.", true));
            } catch (Api.ApiException e) {
                runOnUiThread(() -> setStatus("❌ " + e.getMessage(), false));
            } catch (Exception e) {
                runOnUiThread(() -> setStatus("❌ NewHal'e ulaşılamadı. İnternet bağlantınızı kontrol edin.", false));
            }
        }).start();
    }

    private void setStatus(String s, boolean ok) {
        status.setText(s);
        status.setTextColor(ok ? ShareActivity.GREEN : Color.parseColor("#b91c1c"));
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(bold ? 16 : 6), 0, dp(6));
        t.setLineSpacing(0, 1.15f);
        return t;
    }

    private TextView muted(String s) {
        TextView t = text(s, 13, false);
        t.setTextColor(Color.parseColor("#526072"));
        return t;
    }

    private Button button(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(16);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(ShareActivity.GREEN);
        bg.setCornerRadius(dp(24));
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
        lp.setMargins(0, dp(12), 0, dp(4));
        b.setLayoutParams(lp);
        return b;
    }

    private Button smallButton(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.setMargins(0, dp(6), 0, 0);
        b.setLayoutParams(lp);
        return b;
    }
}
