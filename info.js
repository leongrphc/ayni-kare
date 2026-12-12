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
    ['Tarayıcı ve medya', 'Görünen adın bu tarayıcının yerel depolamasında, misafir dönüş anahtarı ise yalnızca bu sekmenin oturum depolamasında tutulur. Uygulama üçüncü taraf yazı tipi veya analiz servisi yüklemez. YouTube oynatıcısı, harici video ve katalog sağlayıcıları kendi bağlantılarını kullanır. Mikrofon, kamera ve ekran yalnızca izin verdiğinde açılır.'],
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
const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const sprite = '<svg xmlns="http://www.w3.org/2000/svg" class="icon-sprite" aria-hidden="true">' +
  '<symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m13 5 7 7-7 7"/></symbol>' +
  '<symbol id="i-enter" viewBox="0 0 24 24"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/></symbol>' +
  '<symbol id="i-mail" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m22 7-10 6L2 7"/></symbol>' +
  '</svg>';
const brandMark = '<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" class="brand-bg"/>' +
  '<path class="brand-frame" d="M9 13v-2.5A1.5 1.5 0 0 1 10.5 9H13M19 9h2.5a1.5 1.5 0 0 1 1.5 1.5V13M23 19v2.5a1.5 1.5 0 0 1-1.5 1.5H19M13 23h-2.5A1.5 1.5 0 0 1 9 21.5V19"/>' +
  '<path class="brand-play" d="M14 12.8v6.4a.8.8 0 0 0 1.2.7l5.2-3.2a.8.8 0 0 0 0-1.4l-5.2-3.2a.8.8 0 0 0-1.2.7z"/></svg>';
const brand = '<a class="brand" href="/" aria-label="Aynı Kare ana sayfa">' + brandMark + '<span>Aynı Kare</span></a>';

const header = '<header class="site-header" id="site-header"><div class="shell header-inner">' + brand +
  '<nav class="site-nav" aria-label="Ana gezinme"><a href="/#nasil">Nasıl çalışır</a><a href="/#kesfet">Açık odalar</a><a href="/rehber">Rehber</a></nav>' +
  '<a class="btn btn-secondary btn-sm" href="/#katil">' + icon('enter') + 'Davetle katıl</a></div></header>';

const footer = '<footer class="site-footer"><div class="shell footer-grid">' +
  '<div class="footer-brand">' + brand.replace(' aria-label="Aynı Kare ana sayfa"', '') + '<p>Arkadaşlarınla, nerede olursanız olun, aynı anda izleyin.</p></div>' +
  '<nav aria-label="Yöntemler"><h2>Yöntemler</h2><a href="/youtube-birlikte-izle">YouTube</a><a href="/ekran-paylasimi">Ekran paylaşımı</a>' +
  '<a href="/video-linki-birlikte-izle">Özel bağlantı</a><a href="/film-dizi-birlikte-izle">Film ve dizi</a></nav>' +
  '<nav aria-label="Yardım"><h2>Yardım</h2><a href="/rehber">Rehber</a><a href="/rehber/birlikte-izlerken-video-kayiyor">Eşitleme sorunları</a>' +
  '<a href="/rehber/ekran-paylasiminda-ses-gelmiyor">Ekran sesi</a><a href="/iletisim">İletişim</a></nav>' +
  '<nav aria-label="Yardım ve ilkeler"><h2>Yasal</h2><a href="/gizlilik">Gizlilik</a><a href="/kosullar">Kullanım koşulları</a><a href="/iade">İade</a></nav>' +
  '</div><div class="shell footer-bottom"><p>© Aynı Kare</p><p>Tarayıcında çalışır · Kurulum gerekmez</p></div></footer>';

function documentShell({ title, description, path, body, index = true }) {
  const fullTitle = title + ' — Aynı Kare';
  return '<!doctype html><html lang="tr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    '<meta name="theme-color" content="#09090b"><meta name="color-scheme" content="dark">' +
    '<title>' + escape(fullTitle) + '</title><meta name="description" content="' + escape(description) + '">' +
    (index ? '' : '<meta name="robots" content="noindex">') +
    (path && publicOrigin ? '<link rel="canonical" href="' + escape(new URL(path, publicOrigin).href) + '">' : '') +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Aynı Kare"><meta property="og:locale" content="tr_TR">' +
    '<meta property="og:title" content="' + escape(fullTitle) + '"><meta property="og:description" content="' + escape(description) + '">' +
    '<meta property="og:image" content="/og-image.png"><meta name="twitter:card" content="summary_large_image">' +
    '<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">' +
    '<link rel="stylesheet" href="/style.css"><link rel="manifest" href="/manifest.webmanifest"></head><body>' +
    sprite + '<a class="skip-link" href="#main">İçeriğe geç</a>' + header + '<div id="main">' + body + '</div>' + footer + '</body></html>';
}

let publicOrigin;

const pageLinks = (entries) => '<ul class="info-list">' + Object.entries(entries)
  .map(([path, [title]]) => '<li><a href="' + escape(path) + '"><span>' + escape(title) + '</span>' + icon('arrow-right') + '</a></li>').join('') + '</ul>';
const group = (title, entries) => '<section class="info-group"><h2>' + escape(title) + '</h2>' + pageLinks(entries) + '</section>';

function crumbs(path) {
  const trail = [['/', 'Ana sayfa']];
  if (path.startsWith('/rehber/')) trail.push(['/rehber', 'Rehber']);
  else if (modes[path] || uses[path]) trail.push(['/rehber', 'Rehber']);
  return '<ol class="breadcrumbs" aria-label="Sayfa konumu">' +
    trail.map(([href, label]) => '<li><a href="' + href + '">' + escape(label) + '</a></li>').join('') +
    '<li aria-current="page">' + escape(pages[path][0]) + '</li></ol>';
}

function page(path) {
  const [title, description, mode, sections = []] = pages[path];
  const button = mode ? '<a class="btn btn-primary btn-lg" href="/?mod=' + mode + '#olustur">Bu yöntemle oda aç' + icon('arrow-right') + '</a>' : '';
  let related = '';
  if (path === '/rehber') {
    related = group('İzleme yöntemleri', modes) + group('Sorun giderme', guides) + group('Birlikte izleme fikirleri', uses);
  } else if (modes[path]) {
    related = group('Diğer izleme yöntemleri', Object.fromEntries(Object.entries(modes).filter(([url]) => url !== path)));
  } else if (guides[path]) {
    related = group('Diğer rehberler', Object.fromEntries(Object.entries(guides).filter(([url]) => url !== path)));
  } else if (uses[path]) {
    related = group('İzleme yöntemleri', modes);
  } else if (path === '/iletisim') {
    const email = process.env.SUPPORT_EMAIL;
    related = '<section class="info-contact">' + (/^[^\s@<>"']+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email ?? '')
      ? '<a class="btn btn-primary" href="mailto:' + escape(email) + '">' + icon('mail') + 'Destek ekibine yaz</a><p>' + escape(email) + '</p>'
      : '<p>Bu kurulumda destek e-posta adresi tanımlı değil.</p>') + '</section>' + group('Sorun giderme', guides);
  }

  const steps = sections.length
    ? '<ol class="info-steps' + (mode ? '' : ' plain') + '">' + sections.map(([heading, body]) =>
      '<li><h2>' + escape(heading) + '</h2><p>' + escape(body) + '</p></li>').join('') + '</ol>'
    : '';
  const body = '<main><section class="info-hero"><div class="hero-glow" aria-hidden="true"></div><div class="shell">' + crumbs(path) +
    '<h1>' + escape(title) + '</h1><p class="lead">' + escape(description) + '</p>' + button + '</div></section>' +
    '<div class="shell info-body">' + steps + related + '</div></main>';
  return documentShell({ title, description, path, body });
}

export function notFoundPage() {
  const body = '<main class="shell not-found"><p class="code">404</p><h1>Bu sayfa bulunamadı</h1>' +
    '<p>Aradığın sayfa taşınmış ya da hiç var olmamış olabilir. Bir oda bağlantısı açmaya çalışıyorsan bağlantının tamamını kopyaladığından emin ol.</p>' +
    '<div><a class="btn btn-primary" href="/">Ana sayfaya dön' + icon('arrow-right') + '</a><a class="btn btn-secondary" href="/rehber">Rehbere git</a></div></main>';
  return documentShell({ title: 'Sayfa bulunamadı', description: 'Aradığın sayfa bulunamadı.', body, index: false });
}

export function mountInfo(app) {
  publicOrigin = process.env.PUBLIC_ORIGIN;
  const rendered = new Map(Object.keys(pages).map((path) => [path, page(path)]));
  for (const [path, html] of rendered) app.get(path, (_req, res) => res.send(html));
  app.get('/sitemap.xml', (req, res) => {
    const origin = process.env.PUBLIC_ORIGIN ?? req.protocol + '://' + req.get('host');
    const urls = ['/', ...Object.keys(pages)].map((path) => '<url><loc>' + escape(new URL(path, origin).href) + '</loc></url>');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.join('') + '</urlset>');
  });
  app.get('/robots.txt', (req, res) => {
    const origin = process.env.PUBLIC_ORIGIN ?? req.protocol + '://' + req.get('host');
    res.type('text/plain').send('User-agent: *\nDisallow: /oda/\nDisallow: /api/\nAllow: /\n\nSitemap: ' + new URL('/sitemap.xml', origin).href + '\n');
  });
}
