// Parlak Sınıf bağlantı ayarları.
// Buradaki anahtar "yayınlanabilir" (publishable) anahtardır: tarayıcıda herkese açık kullanılmak için yapılmıştır.
// Verilerin güvenliğini veritabanı kuralları (RLS) sağlar. Gizli anahtarlar burada YOKTUR.
// İkisi de boş bırakılırsa uygulama "deneme modunda" (sadece bu cihazda) çalışır.
export const CONFIG = {
  SUPABASE_URL: "https://xxyrejrnopgxuwdxiwkf.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_tJxLlx847JMxDlHRZ2v_5A_eB-3umOB",
  VAPID_PUBLIC_KEY: "", // boşsa bildirim fonksiyonundan otomatik alınır
  APP_URL: "https://huseyinogretmen.com.tr/sinif/", // veli kartlarında yazan adres
};
