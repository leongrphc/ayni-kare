const modes = {
  '/youtube-birlikte-izle': ['YouTube’u birlikte izle', 'Odaya bir video adresi ekleyip arkadaşlarınla aynı anda oynat.', 'youtube', [
    ['Videoyu seç', 'Odada YouTube moduna geç. Bir video ara ya da normal, kısa, Shorts veya canlı yayın bağlantısını yapıştır. Zaman damgalı bir adres videonun başlangıç konumunu belirler.'],
    ['Oynatmayı odayla paylaş', 'Oda sahibi oynatmayı başlatabilir, durdurabilir veya konumu değiştirebilir. Tarayıcın otomatik oynatmayı engellerse oynatıcının altındaki başlat düğmesine dokun.'],
    ['Video açılmıyorsa', 'Bazı videolar yalnızca YouTube’da açılır. Başka bir video seçebilir veya erişim hakkın olan içeriği Ekran modunda paylaşabilirsin.'],
  ]],
  '/ekran-paylasimi': ['Ekranını odaya yayınla', 'Arkadaşların senin seçtiğin tarayıcı sekmesini, pencereyi veya ekranı kendi cihazında izlesin.', 'screen', [
    ['Paylaşılacak görüntüyü seç', 'Oda sahibi Ekran moduna geçtikten sonra odadaki bir katılımcı Ekranı paylaş düğmesine basabilir. Durdur düğmesi veya tarayıcının paylaşım göstergesi yayını bitirir.'],
    ['Sekme sesini paylaş', 'Paylaşım penceresinde bir tarayıcı sekmesi seç ve tarayıcı seçenek sunuyorsa sekme sesini aç. Görüntü ve ses, WebRTC ile odadakilere gider.'],
    ['Telefonla katıl', 'Telefonunda oda bağlantısını açıp yayını izleyebilirsin. Ekran yayınını başlatmak için paylaşım özelliğini destekleyen bir tarayıcı gerekir.'],
  ]],
  '/video-linki-birlikte-izle': ['Kendi video adresinle izle', 'Doğrudan bir MP4, WebM veya M3U8 adresini odada eşzamanlı oynat.', 'link', [
    ['Dosyanın bağlantısını ekle', 'Özel bağlantı modunda video dosyasını ya da HLS oynatma listesini gösteren adresi yapıştır. Her katılımcı dosyayı doğrudan bulunduğu sunucudan alır.'],
    ['Erişimi kontrol et', 'Oda katılımcılarının adresi açabilmesi gerekir. Süresi dolan bağlantı veya tarayıcıya CORS izni vermeyen HLS sunucusu oynatmayı engelleyebilir.'],
  ]],
  '/film-dizi-birlikte-izle': ['Film ve dizi geceni kur', 'Katalogda bir başlık ara, oynatılabilir bir sonuç seç veya kendi video adresinle başla.', 'film', [
    ['Başlık ve bölüm ara', 'Film ve dizi modunda başlığı yaz. Dizi sonuçlarında TVmaze bölüm listesini görüntüleyebilirsin. Odaya ekle düğmesi, katalogda oynatılabilir bağlantısı bulunan sonuçlarda görünür.'],
    ['Kendi kaynağını kullan', 'Katalogda oynatma bağlantısı yoksa erişim hakkın olan video dosyasının adresini ekle. Uygun bir sekmeyi Ekran modunda da paylaşabilirsin.'],
  ]],
};

const uses = {
  '/sevgiliyle-film-izle': ['İki kişilik film gecesi', 'Davetli oda açıp bağlantıyı sevgiline gönder. Film başlamadan kameranızı açabilir, izlerken mikrofonu kapatabilirsiniz.', 'film'],
  '/arkadasla-film-izle': ['Arkadaş grubuyla film izle', 'Birlikte en fazla 12 kişi odaya katılabilir. Katılanların videoyu yönetmesini istiyorsan kumandayı odanın tamamına aç.', 'film'],
  '/uzak-mesafe-iliski': ['Uzak mesafede ortak bir akşam', 'Sizin için uygun bir saat seçin. Bir kısa video veya bölümle başlayıp oda sohbetinde konuşmaya devam edin.', 'film'],
  '/watch-party': ['İzleme partisi düzenle', 'Odayı aç, izleme yöntemini seç ve davet bağlantısını paylaş. Herkesin katılmasını istiyorsan odayı açık olarak listele.', 'youtube'],
  '/discordsuz-birlikte-izle': ['Tek bağlantıyla birlikte izle', 'Arkadaşların tarayıcıdan odaya katılabilir. Yazılı sohbet, mikrofon ve kamera odanın içinden açılır.', 'youtube'],
  '/muzik-dinle-birlikte': ['Aynı şarkıyı birlikte dinle', 'YouTube’da bir klip seç. Sırayla video eklemek için oda ayarından oynatma yetkisini herkese ver.', 'youtube'],
  '/mac-ozetleri-birlikte-izle': ['Maç özetini arkadaşlarınla aç', 'Resmî kanalın yayınladığı özeti odaya ekle. Önemli pozisyonlarda duraklatabilir ve birlikte geri sarabilirsiniz.', 'youtube'],
  '/birlikte-ders-calis': ['Uzaktan birlikte ders çalış', 'Ders videosunu ortak oynatıcıya ekle veya üzerinde konuştuğunuz belgeyi Ekran modunda paylaş.', 'screen'],
  '/telefondan-birlikte-izle': ['Telefondan odaya katıl', 'Davet bağlantısını telefonunun tarayıcısında aç. Bir video başladıysa ve oynamıyorsa Videoyu başlat düğmesine dokun.', 'youtube'],
};

const guides = {
  '/rehber/arkadasla-uzaktan-film-izleme': ['Arkadaşınla uzaktan film izleme', 'Önce filmin hangi kaynakta olduğunu belirle, ardından bir oda aç.', 'film', [
    ['Doğrudan dosya adresi varsa', 'MP4, WebM veya M3U8 adresini Özel bağlantı modunda ekle. İkiniz de aynı kaynağı kendi tarayıcınızdan oynatırsınız.'],
    ['Film bir tarayıcı sekmesindeyse', 'İzleme hakkın olan sekmeyi Ekran modunda paylaş. Görüntü korumalıysa herkes filmi kendi erişimiyle açabilir ve sesli sohbette geri sayımla başlatabilir.'],
  ]],
  '/rehber/youtube-videosu-birlikte-izleme': ['YouTube odası nasıl kullanılır?', 'Davet gönder, videoyu seç ve odadaki oynat düğmesine bas.', 'youtube', [
    ['Eklemek istediğin video', 'YouTube’da paylaş düğmesinden video adresini kopyala. Odada YouTube sekmesine geç ve bağlantıyı ekle. Shorts ve youtu.be adresleri de çalışır.'],
    ['Oynatma izinleri', 'Gömülü oynatma kapalıysa video başka bir sitede açılamayabilir. Başka bir video dene veya doğrudan YouTube’da aç.'],
  ]],
  '/rehber/ekran-paylasiminda-ses-gelmiyor': ['Ekran yayınında ses yoksa', 'Ses desteği, seçtiğin pencere türüne ve tarayıcına bağlıdır.', 'screen', [
    ['Sekme sesini aç', 'Masaüstünde ekran paylaşımını durdurup yeniden başlat. Bir tarayıcı sekmesi seç, ses paylaşma seçeneğini aç ve yayını tekrar başlat.'],
    ['İzleyicinin sesi', 'Yayın sesini aç düğmesi görünüyorsa izleyici bu düğmeye basarak sesi etkinleştirebilir. Sekme ve sistem sesinin kapalı olmadığını da kontrol edin.'],
  ]],
  '/rehber/ekran-paylasiminda-siyah-ekran': ['Ekran yayını siyah görünüyorsa', 'İlk olarak doğru sekmeyi seçtiğini ve ekran kaydı iznini kontrol et.', 'screen', [
    ['Seçimi yenile', 'Küçültülmüş pencereyi tekrar aç veya ekran paylaşımını durdurup görünür olan doğru sekmeyi seç. İşletim sistemi sorarsa ekran yakalama iznini ver.'],
    ['Kopya korumalı video', 'Korumalı bir akış, ekran yayınında siyah görünebilir. Arkadaşların videoyu kendi erişimiyle açıp odada konuşabilir.'],
  ]],
  '/rehber/watch-party-nasil-yapilir': ['Bir izleme partisi planla', 'İzlenecek videoyu önceden seç, odayı aç ve davetini gönder.', 'youtube', [
    ['Davet ve kumanda', 'Davetli bir oda açabilir veya odanın herkese açık listede görünmesini sağlayabilirsin. Kumandayı oda sahibinde tutmak kalabalıkta kazara duraklatmaları azaltır.'],
    ['Sohbet ve ses', 'Video sırasında tepkileri veya yazılı sohbeti kullanın. Mikrofon gerekmediğinde kapatmak diğer katılımcıların sesi daha rahat duymasını sağlar.'],
  ]],
  '/rehber/birlikte-izlerken-video-kayiyor': ['Video geride kalırsa ne yapmalı?', 'Ortak oynatıcı aradaki farkı düzenli olarak azaltır.', 'link', [
    ['Konumu yenile', 'Katılımcı olarak Eşitle düğmesine bas. Tarayıcı oynatmayı engellediyse önce Videoyu başlat düğmesine dokun.'],
    ['Bağlantıyı kontrol et', 'Bir katılımcının videosu takılıyorsa kaynak sunucusuna erişimini ve internet bağlantısını kontrol edin. Ekran yayınında gecikme, yayıncının bağlantısına da bağlıdır.'],
  ]],
};

const policies = {
  '/gizlilik': ['Gizlilik', 'Odayı kullanırken hangi bilgiler işlenir?', null, [
    ['Oda bilgileri', 'Görünen ad, oda durumu, video sırasındaki bağlantılar ve son 80 sohbet mesajı sunucunun oda veritabanında tutulur. Varsayılan kurulumda oda boş kaldıktan 24 saat sonra bu veriler silinir.'],
    ['Tarayıcı ve medya', 'Görünen ad ve misafir dönüş anahtarı bu sekmenin oturum depolamasında tutulur. YouTube oynatıcısı, harici video ve katalog sağlayıcıları kendi bağlantılarını kullanır. Mikrofon, kamera ve ekran yalnızca izin verdiğinde açılır.'],
  ]],
  '/kosullar': ['Kullanım koşulları', 'Her katılımcı paylaştığı içerik ve bağlantılardan sorumludur.', null, [
    ['Odayı kullanmak', 'İzleme ve paylaşma hakkın olan içerikleri ekle. Odaya davet ettiğin kişilerle oda parolasını paylaşabilirsin. Açık odalar oda listesinde görünür.'],
    ['Kaynaklar', 'Videolar kendi sağlayıcılarından oynatılır. Bazı video kaynakları tarayıcı davranışına, erişim iznine veya bölgeye göre açılmayabilir.'],
  ]],
  '/iade': ['Ücret ve iade', 'Bu uygulamada oda açmak, odaya katılmak ve oda özelliklerini kullanmak ücretsizdir.', null, [
    ['Ödemeler', 'Aynı Kare ödeme almadığı için uygulama üzerinden bir iade işlemi yapılmaz. Harici video sağlayıcılarının abonelikleri kendi hizmetlerine aittir.'],
  ]],
  '/iletisim': ['İletişim ve destek', 'Bir sorun bildirirken kullandığın tarayıcıyı, oda kodunu ve izleme yöntemini belirt.', null, [
    ['Önce yardım sayfalarına bak', 'Ses, ekran paylaşımı ve oynatma konumu için rehberde adım adım kontroller var. Oda parolasını destek mesajına ekleme.'],
  ]],
};

const pages = {
  ...modes, ...uses, ...guides, ...policies,
  '/rehber': ['Birlikte izleme rehberi', 'Odayı kurmak, ekran sesi almak ve videoyu eşitlemek için adım adım yardım.'],
};
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const pageLinks = (entries) => '<ul class="info-list">' + Object.entries(entries)
  .map(([path, [title]]) => '<li><a href="' + escape(path) + '">' + escape(title) + '</a></li>').join('') + '</ul>';
const section = (title, body) => '<section class="info-section"><h2>' + escape(title) + '</h2><p>' + escape(body) + '</p></section>';

function page(path) {
  const [title, description, mode, sections = []] = pages[path];
  const button = mode ? '<a class="button primary" href="/?mod=' + mode + '#olustur">Bu yöntemle oda aç →</a>' : '';
  let related = '';
  if (path === '/rehber') {
    related = '<h2 class="info-section">Yöntemler</h2>' + pageLinks(modes) +
      '<h2 class="info-section">Sorun giderme</h2>' + pageLinks(guides) +
      '<h2 class="info-section">Birlikte izleme fikirleri</h2>' + pageLinks(uses);
  } else if (mode) {
    related = '<h2 class="info-section">Diğer izleme yöntemleri</h2>' +
      pageLinks(Object.fromEntries(Object.entries(modes).filter(([url]) => url !== path)));
  } else if (path === '/iletisim') {
    const email = process.env.SUPPORT_EMAIL;
    related = /^[^\s@<>"']+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email ?? '')
      ? '<a class="button secondary" href="mailto:' + escape(email) + '">Destek ekibine yaz</a>'
      : '<p>Bu kurulumda destek e-posta adresi tanımlı değil.</p>';
  }

  return '<!doctype html><html lang="tr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escape(title) + ' — Aynı Kare</title><meta name="description" content="' + escape(description) + '">' +
    '<link rel="stylesheet" href="/style.css"><link rel="manifest" href="/manifest.webmanifest"></head><body>' +
    '<header class="top shell"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true"></span>Aynı Kare</a>' +
    '<nav class="nav-links"><a class="small-link" href="/rehber">Rehber</a><a class="small-link" href="/#katil">Davetle katıl ↗</a></nav></header>' +
    '<main class="shell info"><h1>' + escape(title) + '</h1><p>' + escape(description) + '</p>' + button +
    sections.map(([heading, body]) => section(heading, body)).join('') + related + '</main>' +
    '<footer class="shell footer"><a href="/">Aynı Kare</a><nav class="nav-links"><a href="/rehber">Rehber</a>' +
    '<a href="/iletisim">İletişim</a><a href="/gizlilik">Gizlilik</a><a href="/kosullar">Kullanım koşulları</a><a href="/iade">İade</a>' +
    '</nav></footer></body></html>';
}

export function mountInfo(app) {
  for (const path of Object.keys(pages)) app.get(path, (_req, res) => res.send(page(path)));
  app.get('/sitemap.xml', (req, res) => {
    const origin = process.env.PUBLIC_ORIGIN ?? req.protocol + '://' + req.get('host');
    const urls = ['/', ...Object.keys(pages)].map((path) => '<url><loc>' + escape(new URL(path, origin).href) + '</loc></url>');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.join('') + '</urlset>');
  });
}
