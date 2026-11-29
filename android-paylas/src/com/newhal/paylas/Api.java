package com.newhal.paylas;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** NewHal sunucusuyla konuşma, ayarlar ve fotoğraf küçültme. */
final class Api {
    static final String SITE = "https://newhal.com";
    private static final int MAX_SIDE = 1600;        // fotoğrafın uzun kenarı en fazla bu kadar piksel
    private static final int JPEG_QUALITY = 85;
    private static final int MAX_BYTES = 4_500_000;  // sunucu sınırı 5 MB

    private Api() {}

    // ── Ayarlar: yönetim panelindeki gizli anahtar ──
    static String key(Context c) {
        return prefs(c).getString("key", "");
    }

    static void saveKey(Context c, String key) {
        prefs(c).edit().putString("key", key.trim()).apply();
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("newhal", Context.MODE_PRIVATE);
    }

    // ── HTTP ──
    static final class ApiException extends Exception {
        final int status;
        ApiException(int status, String message) { super(message); this.status = status; }
    }

    static JSONObject request(String method, String path, String key, JSONObject body) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(SITE + path).openConnection();
        con.setConnectTimeout(20000);
        con.setReadTimeout(200000);   // linkten gönderi okunurken sunucu 2-3 dakika bekleyebilir
        con.setRequestMethod(method);
        con.setRequestProperty("X-NewHal-Key", key);
        con.setRequestProperty("Accept", "application/json");
        if (body != null) {
            byte[] data = body.toString().getBytes(StandardCharsets.UTF_8);
            con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            con.setFixedLengthStreamingMode(data.length);
            try (OutputStream os = con.getOutputStream()) { os.write(data); }
        }
        int status = con.getResponseCode();
        InputStream is = status >= 400 ? con.getErrorStream() : con.getInputStream();
        String text = is == null ? "" : readAll(is);
        con.disconnect();
        JSONObject json;
        try { json = text.isEmpty() ? new JSONObject() : new JSONObject(text); } catch (Exception e) { json = new JSONObject(); }
        if (status >= 400) {
            String msg = json.optString("error", "");
            if (msg.isEmpty()) msg = status == 403 ? "Anahtar geçersiz" : "Sunucu hatası (" + status + ")";
            throw new ApiException(status, msg);
        }
        return json;
    }

    /** Fotoğrafı doğrudan NewHal deposuna yükler (imzalı adres), herkese açık adresini döndürür. */
    static String uploadImage(String key, byte[] jpeg) throws Exception {
        JSONObject ask = new JSONObject().put("type", "image/jpeg").put("size", jpeg.length);
        JSONObject target = request("POST", "/api/collector/upload-url", key, ask);
        HttpURLConnection con = (HttpURLConnection) new URL(target.getString("uploadUrl")).openConnection();
        con.setConnectTimeout(20000);
        con.setReadTimeout(60000);
        con.setRequestMethod("PUT");
        con.setDoOutput(true);
        con.setRequestProperty("Content-Type", "image/jpeg");
        con.setFixedLengthStreamingMode(jpeg.length);
        try (OutputStream os = con.getOutputStream()) { os.write(jpeg); }
        int status = con.getResponseCode();
        con.disconnect();
        if (status >= 300) throw new ApiException(status, "Fotoğraf yüklenemedi (" + status + ")");
        return target.getString("publicUrl");
    }

    static JSONObject sendAd(String key, String text, String link, List<String> images) throws Exception {
        JSONObject body = new JSONObject().put("text", text).put("link", link == null ? "" : link);
        JSONArray arr = new JSONArray();
        for (String u : images) arr.put(u);
        body.put("images", arr);
        return request("POST", "/api/collector/ad", key, body);
    }

    // ── Fotoğraf: küçült, yönünü düzelt, JPEG yap ──
    static Bitmap decode(ContentResolver cr, Uri uri, int maxSide) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(uri)) { BitmapFactory.decodeStream(in, null, bounds); }
        if (bounds.outWidth <= 0) throw new Exception("Fotoğraf açılamadı");
        int sample = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        Bitmap bmp;
        try (InputStream in = cr.openInputStream(uri)) { bmp = BitmapFactory.decodeStream(in, null, opts); }
        if (bmp == null) throw new Exception("Fotoğraf açılamadı");
        int rotate = 0;
        try (InputStream in = cr.openInputStream(uri)) {
            int o = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            rotate = o == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : o == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : o == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        } catch (Exception ignored) {}
        float scale = Math.min(1f, (float) maxSide / Math.max(bmp.getWidth(), bmp.getHeight()));
        if (scale < 1f || rotate != 0) {
            Matrix m = new Matrix();
            m.postScale(scale, scale);
            m.postRotate(rotate);
            Bitmap out = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
            if (out != bmp) bmp.recycle();
            bmp = out;
        }
        return bmp;
    }

    static byte[] toJpeg(ContentResolver cr, Uri uri) throws Exception {
        Bitmap bmp = decode(cr, uri, MAX_SIDE);
        int q = JPEG_QUALITY;
        byte[] out;
        do {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, q, bos);
            out = bos.toByteArray();
            q -= 10;
        } while (out.length > MAX_BYTES && q >= 45);
        bmp.recycle();
        return out;
    }

    private static String readAll(InputStream is) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
        is.close();
        return bos.toString("UTF-8");
    }
}
