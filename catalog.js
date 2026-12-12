import { readFileSync } from 'node:fs';

const localLibrary = [
  { title: 'Sintel', detail: '2010 · Açık film · Blender Foundation', type: 'movie', video: 'https://www.youtube.com/watch?v=eRsGyueVLvQ', info: 'https://studio.blender.org/films/sintel/' },
  { title: 'Big Buck Bunny', detail: '2008 · Açık film · Blender Foundation', type: 'movie', video: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', info: 'https://studio.blender.org/films/big-buck-bunny/' },
  { title: 'Caminandes: Llamigos', detail: '3. bölüm · 2016 · Blender Studio', type: 'series', video: 'https://www.youtube.com/watch?v=L6mLFxGRFI4', info: 'https://studio.blender.org/films/caminandes-llamigos/' },
];
const youtubeExamples = [
  { title: 'Sintel', detail: 'Blender Foundation', video: 'https://www.youtube.com/watch?v=eRsGyueVLvQ' },
  { title: 'Big Buck Bunny', detail: 'Blender Foundation', video: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
];

const httpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
};
const year = (date) => typeof date === 'string' ? date.slice(0, 4) : '';
const normalize = (value) => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');

function readLibrary() {
  const path = process.env.WATCH_LIBRARY;
  if (!path) return localLibrary;
  const records = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(records)) throw new Error('WATCH_LIBRARY dosyası bir JSON dizisi içermeli.');
  return [...records.map((record) => ({
    title: typeof record?.title === 'string' ? record.title.slice(0, 160) : '',
    type: record?.type === 'series' ? 'series' : 'movie',
    detail: typeof record?.detail === 'string' ? record.detail.slice(0, 160) : 'Uygulama kataloğu',
    video: httpsUrl(record?.video),
    info: httpsUrl(record?.info),
  })).filter((record) => record.title && record.video), ...localLibrary];
}

async function getJSON(base, parameters) {
  const url = new URL(base);
  url.search = new URLSearchParams(parameters).toString();
  const result = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { Accept: 'application/json', 'User-Agent': 'AyniKare/0.2' },
  });
  if (!result.ok) throw new Error('Katalog yanıtı ' + result.status);
  return result.json();
}

async function lookupYouTube(query) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return {
      results: youtubeExamples.filter((item) => normalize(item.title).includes(normalize(query))),
      message: 'Oda içi genel YouTube araması yapılandırılmamış. YouTube’da arayıp bağlantıyı buraya yapıştırabilirsin.',
      external: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query),
    };
  }
  try {
    const data = await getJSON('https://www.googleapis.com/youtube/v3/search', {
      part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '12', relevanceLanguage: 'tr', q: query, key,
    });
    return {
      results: data.items.filter(({ id }) => /^[\w-]{11}$/.test(id.videoId)).map(({ id, snippet }) => ({
        title: snippet.title, detail: snippet.channelTitle,
        video: 'https://www.youtube.com/watch?v=' + id.videoId,
        thumbnail: httpsUrl(snippet.thumbnails?.medium?.url),
      })),
    };
  } catch {
    return {
      results: youtubeExamples.filter((item) => normalize(item.title).includes(normalize(query))),
      message: 'YouTube arama servisi şu anda yanıt vermiyor. Bağlantıyla video ekleyebilirsin.',
      external: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query),
    };
  }
}

async function lookupFilms(query) {
  const sources = ['tr', 'en'];
  const data = await Promise.allSettled(sources.map(async (language) => {
    const base = 'https://' + language + '.wikipedia.org';
    const response = await getJSON(base + '/w/rest.php/v1/search/page', { q: query, limit: '12' });
    return response.pages
      .filter(({ description }) => /\b(?:film\w*|movie)\b/i.test(description ?? '') &&
        !/\b(?:festival|soundtrack|company|distributor|character|series|dizisi)\b/i.test(description))
      .map(({ title, key, description }) => ({
        title, detail: description + ' · Vikipedi',
        info: base + '/wiki/' + encodeURIComponent(key),
      }));
  }));
  if (data.every((source) => source.status === 'rejected')) throw new Error('Vikipedi araması yanıt vermedi.');
  return data.flatMap((source) => source.status === 'fulfilled' ? source.value : []).slice(0, 12);
}

async function lookupSeries(query) {
  const data = await getJSON('https://api.tvmaze.com/search/shows', { q: query });
  return data.slice(0, 10).filter(({ show }) => show?.name && Number.isInteger(show.id)).map(({ show }) => ({
    title: show.name,
    detail: [year(show.premiered), 'Dizi · TVmaze'].filter(Boolean).join(' · '),
    info: httpsUrl(show.url),
    showId: show.id,
  }));
}

export function mountCatalog(app) {
  const library = readLibrary();
  const cache = new Map();

  async function cached(key, read) {
    const existing = cache.get(key);
    if (existing && existing.expires > Date.now()) return existing.result;
    if (cache.size >= 250) cache.delete(cache.keys().next().value);
    const result = read();
    cache.set(key, { result, expires: Date.now() + 60_000 });
    try { return await result; }
    catch (error) { cache.delete(key); throw error; }
  }

  app.get('/api/catalog', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const kind = req.query.kind;
    if (kind === 'youtube') {
      return res.json(query.length >= 2 ? await cached('yt:' + query, () => lookupYouTube(query)) : { results: youtubeExamples });
    }
    if (kind !== 'film') return res.status(400).json({ error: 'Arama türü geçersiz.' });
    const filter = ['movie', 'series'].includes(req.query.type) ? req.query.type : 'all';
    const results = library.filter((record) => (filter === 'all' || filter === record.type) &&
      (!query || normalize(record.title + ' ' + record.detail).includes(normalize(query)))).slice(0, 18);
    if (query.length < 2) return res.json({ results });

    const providers = [];
    if (filter !== 'series') providers.push(cached('movie:' + query, () => lookupFilms(query)));
    if (filter !== 'movie') providers.push(cached('series:' + query, () => lookupSeries(query)));
    const matches = await Promise.allSettled(providers);
    const message = matches.some((match) => match.status === 'rejected')
      ? 'Katalog kaynaklarından biri yanıt vermedi. Mevcut sonuçları gösteriyoruz.' : undefined;
    res.json({ results: [...results, ...matches.flatMap((match) => match.status === 'fulfilled' ? match.value : [])], message });
  });

  app.get('/api/catalog/series/:id', async (req, res) => {
    const { id } = req.params;
    if (!/^\d{1,8}$/.test(id)) return res.status(400).json({ error: 'Dizi bulunamadı.' });
    try {
      const episodes = await cached('episodes:' + id, () => getJSON('https://api.tvmaze.com/shows/' + id + '/episodes', {}));
      res.json({ episodes: episodes.map(({ season, number, name, url }) => ({
        title: name, detail: season + '. sezon · ' + number + '. bölüm', info: httpsUrl(url),
      })) });
    } catch {
      res.status(502).json({ error: 'TVmaze bölüm listesine ulaşılamadı.' });
    }
  });
}
