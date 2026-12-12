# Aynı Kare sürüm notları

## 0.6.0 · Yeni tasarım

- Arayüz baştan tasarlandı: yeni logo ve uygulama simgeleri, koyu grafit tema ve tek vurgu rengi, SVG ikon seti, sistem yazı tipleri. Harici Google Fonts bağımlılığı kaldırıldı.
- Ana sayfada sekmeli oda açma ve katılma kartı, kartlı izleme yöntemi seçimi, “Nasıl çalışır”, özellikler, açık oda kartları, SSS ve yeni alt bilgi var. Davet bağlantısıyla gelen misafir sade bir katılma ekranı görüyor. Parola alanı yalnızca oda parola istediğinde açılıyor.
- Oda ekranında oynatıcıyla birleşik kontrol çubuğu (tam ekranda da görünür), sessize alma, canlı yayın göstergesi ve oynatıcı üzerinde başlatma ve video sonu kartları var. Klavye kısayolları eklendi.
- Katılımcılar avatar, oda sahibi tacı ve mikrofon/kamera durumuyla listeleniyor. Sohbette kendi mesajların vurgulanıyor, art arda mesajlar gruplanıyor. Sekme arka plandayken okunmamış mesaj sayısı başlıkta görünüyor.
- Davet penceresi bağlantıyı ve oda kodunu gösteriyor, kopyalama ve paylaşma seçenekleri sunuyor. Katılma, ayrılma ve sahiplik değişikliği bildirimleri ve tepkilerde gönderen adı eklendi.
- Bilgi sayfaları yeni şablona taşındı: içerik haritası, adım kartları ve ilgili bağlantılar. Tasarımlı 404 sayfası, `robots.txt`, Open Graph paylaşım görseli ve maskable uygulama simgesi eklendi.
- Sunucu güvenlik başlıkları gönderiyor, oda açma ve parola denemelerini sınırlıyor ve kapanırken açık odaları kaydediyor.
- Sayfa sunucuya bağlanmadan önce “Örnek odayı dene” veya oda formları kullanılırsa artık hata yerine bağlantı bekleniyor.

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
