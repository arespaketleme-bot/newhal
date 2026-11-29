package com.newhal.paylas;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Uygulama içi tarayıcıda Facebook'a bir kez giriş yapılır; oturum telefonda kalır, NewHal'e gönderilmez. */
public class FbLoginActivity extends Activity {
    static final String FB = "https://m.facebook.com/";

    static boolean loggedIn() {
        String c = CookieManager.getInstance().getCookie(FB);
        return c != null && c.contains("c_user=");
    }

    static void setup(WebView w) {
        WebSettings ws = w.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setTitle("Facebook'a giriş");
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        TextView info = new TextView(this);
        info.setText("Facebook hesabınızla giriş yapın. Giriş bilgileriniz yalnızca bu telefonda kalır; "
                + "NewHal paylaştığınız gönderinin yazısını ve fotoğraflarını buradan okur.");
        info.setPadding(32, 24, 32, 16);
        info.setTextColor(Color.parseColor("#526072"));
        box.addView(info);

        WebView web = new WebView(this);
        setup(web);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                CookieManager.getInstance().flush();
                if (loggedIn()) info.setText("✅ Facebook'a giriş yapıldı. \"Bitti\"ye basıp geri dönebilirsiniz.");
            }
        });
        box.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));

        Button done = new Button(this);
        done.setText("Bitti");
        done.setAllCaps(false);
        done.setOnClickListener(v -> { CookieManager.getInstance().flush(); finish(); });
        box.addView(done, new LinearLayout.LayoutParams(-1, -2));
        setContentView(box);
        web.loadUrl(FB + "login/");
    }
}
