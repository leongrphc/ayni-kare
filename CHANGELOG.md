# Aynı Kare sürüm notları

## 0.5.0 · Ortak oynatma

- Kısa ve uzun sarma komutları odadaki oynatıcılara uygulanıyor. Geç katılan izleyici, ölçülen bağlantı gecikmesi hesaba katılarak odanın güncel konumundan başlıyor.
- Oynatma değişiklikleri sunucuda sırayla kaydediliyor. Önceki oynatma durumuna ait bir video sonu bildirimi, güncel videoyu durduramıyor.
- Video bitince **Baştan oynat** seçeneği gösteriliyor. Oda sahibi, sırada öneri varsa **Sıradakini oynat** ile ilk videoyu başlatabiliyor.

## 0.4.0 · Canlı ekran yayını

- İzleyici devam eden ekran yayınına sonradan katılabiliyor. Kısa bir oda bağlantısı kesintisinden sonra aynı yayına dönebiliyor.
- Yayın ekranı görüntü beklerken ve bağlantı yenilenirken durumu gösteriyor. Tarayıcı sesi otomatik başlatamazsa izleyici **Yayın sesini aç** düğmesini kullanabiliyor.
- Yayıncının oda bağlantısı kesilirse yerel ekran, kamera ve mikrofon yakalama duruyor. Yayıncı odaya dönünce bunları yeniden açabiliyor.

## 0.3.0 · Video sırası ve oda yönetimi

- Misafirler doğrudan bağlantıdan veya oynatılabilir katalog sonucundan video önerebiliyor. Oda sahibi sırayı düzenleyebiliyor, öneriyi kaldırabiliyor veya oynatıcıya alabiliyor. Sıra SQLite’ta saklanıyor.
- Oda sahibi yeni katılımları duraklatabiliyor, bir katılımcının mesajlarını, tepkilerini ve video önerilerini kısıtlayabiliyor, katılımcıyı odadan çıkarabiliyor veya sahipliği devredebiliyor.
- Katılım duraklatıldığında oda açık listeden geçici olarak kaldırılıyor. Mevcut misafirler dönüş anahtarlarıyla odaya yeniden girebiliyor.

## 0.2.0 · Müşteri demosu

- YouTube, ekran paylaşımı, özel video bağlantısı ve film/dizi olmak üzere dört oda modu hazırlandı. Katılım görünen adla yapılıyor.
- Oda, sohbet ve oynatma konumu SQLite’ta saklanmaya başladı. Sayfa yenilendiğinde misafir önceki oturumuna dönebiliyor.
- Tek tıkla örnek oda, mobil davet akışı, Docker kurulumu ve otomatik sunucu ile tarayıcı testleri eklendi.

## 0.5.0 doğrulaması

7 sunucu ve 5 Chrome tarayıcı testi geçti. Kısa sarma, geç katılım, video sonu, sıradaki videoyu başlatma, oda yönetimi ve ekran yayını akışları test edildi. MP4, WebM ve HLS oynatma iki yerel tarayıcı oturumunda ayrıca doğrulandı.

Kurulum ve test komutları için [README](README.md).
