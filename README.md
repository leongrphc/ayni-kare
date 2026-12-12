# Aynı Kare

Türkçe bir birlikte izleme uygulaması. Görünen adla oda açabilir, davet bağlantısıyla katılabilir veya herkese açık odalardan birini seçebilirsin.

## Yerelde çalıştırma

Node.js 24 veya üzeriyle proje dizininde çalıştır.

```powershell
npm ci
npm start
```

[http://localhost:3000](http://localhost:3000) adresini aç. Oda oluşturup davet bağlantısını ikinci bir tarayıcı oturumunda açarak katılabilirsin. Arkadaşın farklı bir ağdaysa iki cihazın da erişebildiği bir sunucu adresi gerekir. Mikrofon, kamera ve ekran yakalama için uygulamayı HTTPS üzerinden veya localhost üzerinde aç.

## Müşteri demosu

1. Ana sayfadaki **Örnek odayı dene** düğmesiyle davetli bir oda aç. Örnek video uygulamayla gelir ve harici video hesabı veya API anahtarı gerektirmez.
2. **Davet et** penceresinden bağlantıyı kopyala veya paylaş ve ikinci bir tarayıcıda ya da telefonda aç. Görünen adını girerek katıl.
3. Oynat, duraklat ve sarmayı dene. Oynatma sürerken başka bir cihazla odaya girip izleyicinin güncel konumdan başladığını gör. İkinci cihazdan sohbet mesajı ve tepki gönder.
4. Ekran moduna geçip masaüstündeki bir sekmeyi ses seçeneğiyle paylaş. Kamera ve mikrofonu katılımcı kontrollerinden dene.
5. Misafir olarak bir video öner. Oda sahibinde **Video sırası** bölümünü aç. Videoyu elle oynatıcıya alabilir veya mevcut video bitince **Sıradakini oynat** düğmesini kullanabilirsin.

## Doğrulama

```powershell
npm test
npx playwright install chromium
npm run test:browser
```

Kurulu Chrome’u kullanmak için PowerShell’de `$env:BROWSER_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'` ayarlanabilir. Tarayıcı testleri iki bağımsız oturumda ortak oynatmayı, kamera ve mikrofonu, ekran görüntüsü ve sesini, geç katılmayı ve kontrollü bağlantı kesintisinden sonra yayına dönmeyi doğrular. Mobil misafirin video önermesi ve katılımcı yönetimi de test edilir. Sunucu testleri sıra ve oda yönetimi yetkilerini, misafir dönüşünü, SQLite’tan geri yüklemeyi ve site rotalarını kapsar.

## Oda özellikleri

- **YouTube.** Gömülü oynatıcı, zaman damgalı adresler, Shorts, doğrudan canlı bağlantılar ve oda içi arama. Genel arama için sunucuda YouTube Data API anahtarı gerekir. Anahtar yoksa sonuç bulunabilen örnek videolar ve YouTube’da aramaya giden bağlantı gösterilir. Video adresi ekleme açıktır.
- **Ekran paylaşımı.** Bir katılımcı seçtiği sekmeyi, pencereyi veya ekranı yayınlayabilir. Tarayıcı izin verirse yayın sesi de taşınır. İzleyici devam eden yayına sonradan katılabilir ve kısa oda bağlantısı kesintisinden sonra yayına döner. Tarayıcı sesi otomatik başlatamazsa görüntü sessiz devam eder. İzleyici **Yayın sesini aç** düğmesiyle dinlemeye başlayabilir.
- **Özel bağlantı.** MP4, WebM ve M3U8. HLS kaynağı tarayıcıdan erişilebilir olmalı ve gerektiğinde uygulama alan adına CORS izni vermeli.
- **Film ve dizi.** Açık lisanslı Blender içeriği oda içinde oynatılabilir. Film başlıkları Vikipedi’den, dizi ve bölüm bilgileri TVmaze’den gelir. Bu sonuçlarda katalogda oynatma adresi varsa odaya ekleme seçeneği görünür. Kendi yayın kataloğunu da tanımlayabilirsin.
- **Oda araçları.** Davetli veya listelenen açık oda, isteğe bağlı oda parolası, 12 kişilik katılım, yazılı sohbet, tepkiler, kamera ve mikrofon. En fazla 8 kişi aynı anda kamerayı veya mikrofonu açabilir. Oda sahibi video kumandasını herkese açabilir ve ayrılırsa sahiplik devredilir.
- **Video sırası.** Odaya katılan herkes doğrudan bağlantıdan veya oynatılabilir katalog sonucundan video önerebilir. Oda sahibi 30 öğeye kadar olan sırayı değiştirebilir, öneriyi silebilir veya oynatıcıya alabilir. Sıradan elle seçilen video duraklatılmış açılır. Mevcut video bitince **Sıradakini oynat** ilk öneriyi başlatır. **Baştan oynat** ile biten videoyu tekrar başlatabilirsin.
- **Katılımcı yönetimi.** Oda sahibi yazılı mesajları, tepkileri ve video önerilerini kişi bazında duraklatabilir, bir katılımcıyı odadan çıkarabilir veya sahipliği devredebilir. Çıkarma, katılımcının mevcut bağlantısını ve odaya dönüş anahtarını kapatır. Yeni katılımları duraklatmak odayı açık listeden geçici olarak kaldırır. Mevcut katılımcılar dönüş anahtarlarıyla geri gelebilir.

**Klavye kısayolları.** Oynatıcıda `Boşluk` veya `K` oynatır ya da duraklatır, `←` ve `→` 10 saniye sarar, `F` tam ekranı, `M` sesi açıp kapatır. Kısayollar bir metin alanına yazarken çalışmaz.

Oda ayarları, video sırası, oynatma noktası ve son 80 sohbet mesajı SQLite’ta kalır. Sunucu yeniden başladıktan sonra video son kaydedilen konumda duraklatılmış olarak açılır. Oda boş kaldığında varsayılan 24 saatlik saklama süresi başlar. Geçici bağlantı kesintisinde oda sahibi 25 saniye içinde dönebilir. Odadan bilerek ayrılırsa sahiplik hemen sıradaki bağlı katılımcıya geçer. Misafir dönüş anahtarı sekmenin oturum depolamasında, görünen ad ise tarayıcının yerel depolamasında tutulur.

Paylaşılan oynatmada kısa sarmalar da katılımcılara uygulanır. Yeni katılan izleyici odanın güncel konumuyla başlar. Tarayıcı otomatik oynatmayı engellerse izleyici **Videoyu başlat** düğmesine basabilir.

Parolalı oda daveti, parola o sekmede girildiyse parolayı URL parçasında taşıyabilir. Sekme yenilendikten sonra davet kopyalanırken uygulama parolanın ayrıca paylaşılmasını ister.

Yayın bağlantısı kesildiğinde uygulama medya bağlantısını yeniden kurmayı dener. Gerekirse izleyici **Yayına yeniden bağlan** düğmesini kullanabilir. Yayıncının oda bağlantısı kesilirse yerel kamera, mikrofon ve ekran yakalama durur. Yayıncı geri döndüğünde bunları yeniden açabilir. [WebRTC bağlantı yenileme belgeleri](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Session_lifetime#ice_restart)

## Güvenlik

Sunucu her yanıtta içerik güvenliği politikası (CSP), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` ve `Permissions-Policy` başlıklarını gönderir. CSP yalnızca uygulamanın kendi betiklerine ve YouTube oynatıcısına izin verir. Özel bağlantı modundaki video ve HLS kaynakları için medya ve ağ bağlantılarına açıktır. Aynı adresten art arda oda açma ve hatalı oda parolası denemeleri sınırlanır. Uygulama üçüncü taraf yazı tipi veya analiz betiği yüklemez.

## Tek sunucuda dağıtım

Node.js kurulumu için `.env.example` dosyasını `.env` olarak kopyala ve **Sunucu ayarları** tablosunu kullan. Çalıştırılabilir sürümü `npm ci --omit=dev` ve `npm start` ile kur. `/healthz` süreci ve oda veritabanını kontrol eder. Süreç `SIGTERM` veya `SIGINT` aldığında açık odaları kaydedip bağlantıları kapatır.

Docker ile çalıştırmak için `.env` dosyasında kapsayıcı portunu 3000 olarak bırak.

```powershell
docker build -t ayni-kare .
docker run -d --name ayni-kare --restart unless-stopped --env-file .env -p 127.0.0.1:3000:3000 -v ayni-kare-veri:/app/data ayni-kare
```

Uygulamayı tek Node.js süreci olarak çalıştır. Oda sinyalleşmesi ve açık oda listesi o süreçte tutulur. HTTPS sonlandıran proxy istekleri uygulamaya iletmeli ve `/socket.io/` altında WebSocket yükseltmesine izin vermeli. Farklı ağlarda doğrudan medya bağlantısı kurulamayan katılımcılar için TURN tanımlanabilir. [Socket.IO proxy ayarları](https://socket.io/docs/v4/reverse-proxy)

Kapsayıcı yeniden oluşturulduğunda oda verisi için `/app/data` birimini koru. Yedek alırken uygulama durduktan sonra veri dizinini kopyala. SQLite uygulama veritabanı olarak kullanılıyor. [Node.js SQLite belgeleri](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html)

## Sunucu ayarları

| Değişken | Kullanım |
| --- | --- |
| `PORT` | HTTP portu. Varsayılan `3000`. |
| `ROOM_DB` | SQLite dosya yolu. Varsayılan `data/rooms.sqlite`. |
| `ROOM_IDLE_MINUTES` | Son katılımcı ayrıldıktan sonra oda verisinin saklanacağı dakika. Varsayılan `1440`. |
| `YOUTUBE_API_KEY` | Genel oda içi aramayı etkinleştiren YouTube Data API anahtarı. |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | Tarayıcılar doğrudan bağlanamadığında kullanılan TURN sunucusu. TURN yapılandırılmadığında STUN ve doğrudan bağlantı denenir. |
| `WATCH_LIBRARY` | Oynatma hakkına sahip olduğun katalog kayıtlarının bulunduğu JSON dosyasının yolu. |
| `SUPPORT_EMAIL` | İletişim sayfasında gösterilecek destek adresi. |
| `PUBLIC_ORIGIN` | Sitemap, robots.txt ve kanonik bağlantılar için HTTPS dahil yayın adresi. |
| `TRUST_PROXY` | `1` olduğunda istemci adresi `X-Forwarded-For` başlığından okunur. Yalnızca uygulama güvenilir bir ters proxy arkasındaysa aç. |
| `ROOM_CREATE_LIMIT` | Bir istemci adresinin 10 dakikada açabileceği oda sayısı. Varsayılan `30`. |

`WATCH_LIBRARY` bir kayıt dizisi alır. `title` ve `video` gerekir. `type` için `movie` veya `series` kullan. `video` ve isteğe bağlı `info` alanları HTTPS adresleri alır. Özel katalogdaki bir dizi bölümü, `detail` alanında sezon ve bölüm bilgisiyle ayrı kayıt olarak eklenebilir.

Arama kaynakları ve tarayıcı medya erişimi için sağlayıcı belgeleri. [YouTube Data API](https://developers.google.com/youtube/data/reference/rest/v3/search/list) · [TVmaze](https://www.tvmaze.com/api) · [MediaWiki REST API](https://www.mediawiki.org/wiki/API:REST_API/Reference) · [Ekran yakalama API’si](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)

## REA ile referans incelemesi

| Akış | Gözlem | REA kaydı |
| --- | --- | --- |
| Ana sayfa | YouTube, ekran paylaşımı, doğrudan video bağlantısı ve film/dizi için ayrı girişler, herkese açık odalar alanı ve kullanım rehberi | `ev_1670b1523a72cde6306e226379a03e6acd1a7c116bacd9155955321797ca755b` |
| Oda açma | Oda adı ve erişim seçimi. Davetlilere özel mod, bağlantı ve oda parolası istiyor. Form sonraki adımda giriş yapılacağını söylüyor. | `ev_53b71653a7d14158c0a6ae9347313b5d68f667b8ee728dc4a0709c301c17e837` |
| Odaya katılma | Tek alan hem oda kodu hem davet URL’si kabul ediyor. Form sonraki adımda giriş yapılacağını söylüyor. | `ev_1e9ba08adeac4888df447c55c8066926be7ea7a4e69bfc1b73903914e3e33924` |
| YouTube | Oda içi arama, zaman damgalı URL, Shorts, canlı yayınlar ve tepkiler açıklanıyor. | `ev_53c2f8de691ada6c373cac58d2d258e44dd338f466ce32c542752e63eb27d4a0` |
| Ekran paylaşımı | Sekme/pencere/ekran yakalama, sekme sesi ve telefondan izleme açıklanıyor. | `ev_48c51c20ff8071d9bf25786e7d90d218220f8d845e6124b761c6089770e9b61e` |
| Özel bağlantı | MP4, WebM ve HLS desteği ve CORS kısıtları açıklanıyor. | `ev_03f497de2d7e911afdb5cf0f83e9863e075209c8c07264c0bf3493beb24ed967` |
| Film ve dizi | Deneysel dış katalog, ekran paylaşımı ve doğrudan bağlantı seçenekleri açıklanıyor. | `ev_175a3c5e3e2ba2afd5caa9fe1567a07132d832043a038d8c09c771cba50a16d2` |
| Rehber | Altı sorun giderme yazısı, kullanım senaryoları ve destek bağlantıları var. | `ev_dceef90b6271848baf618b733746cd4e7f48bcbb80b740ae632dac8f3cfda25f` |
| Tarayıcı teknolojileri | Next.js/Turbopack dosyaları, web uygulaması manifesti, TMDB görselleri ve canlı Socket.IO bağlantısı görüldü. | `ev_1670b1523a72cde6306e226379a03e6acd1a7c116bacd9155955321797ca755b`, `ev_53b71653a7d14158c0a6ae9347313b5d68f667b8ee728dc4a0709c301c17e837` |

Referansın site haritasındaki 25 sayfa incelendi. Oda içi senkronizasyon ayrıntıları, WebRTC altyapısı ve film/dizi sağlayıcısı oturum açmadan doğrulanamadı. Aynı Kare kendi Node.js, Socket.IO ve WebRTC uygulamasıyla ve kendi arayüzüyle çalışır. Kayıt ve giriş akışları kapsam dışıdır. [Birlikte İzle](https://birlikteizlee.com/)
