window.createRoomCatalog = function createRoomCatalog(loadVideo, queueVideo) {
  const panel = document.getElementById('catalog');
  const form = document.getElementById('catalog-form');
  const status = document.getElementById('catalog-status');
  const list = document.getElementById('catalog-results');
  const button = form.querySelector('button');
  let mode;
  let owner;
  let canSuggest;
  let last;
  let attempt = 0;

  function link(url, label) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = label + ' ↗';
    return anchor;
  }

  async function showEpisodes(record, parent, control) {
    const shown = parent.querySelector('details');
    if (shown) { shown.open = !shown.open; return; }
    control.disabled = true;
    try {
      const response = await fetch('/api/catalog/series/' + record.showId);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const sections = new Map();
      for (const episode of data.episodes) {
        const season = episode.detail.split(' · ')[0];
        if (!sections.has(season)) {
          const details = document.createElement('details');
          const heading = document.createElement('summary');
          const episodes = document.createElement('ul');
          heading.textContent = season;
          details.append(heading, episodes);
          parent.append(details);
          sections.set(season, episodes);
        }
        const entry = document.createElement('li');
        if (episode.info) entry.append(link(episode.info, episode.title));
        else entry.textContent = episode.title;
        sections.get(season).append(entry);
      }
      control.textContent = sections.size ? 'Bölüm listesi' : 'Bölüm bilgisi yok';
      parent.querySelector('details')?.setAttribute('open', '');
    } catch {
      status.textContent = 'Bölüm listesi yüklenemedi. Tekrar dene.';
    } finally {
      control.disabled = false;
    }
  }

  function action(label, work) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'btn btn-secondary btn-xs';
    control.textContent = label;
    control.addEventListener('click', () => work(control));
    return control;
  }

  function draw() {
    list.replaceChildren();
    if (!last) return;
    status.textContent = last.message ?? (last.results.length ? '' : 'Sonuç bulunamadı. Başka bir başlık dene.');
    if (last.external) list.append(link(last.external, 'YouTube’da ara'));

    for (const record of last.results) {
      const card = document.createElement('article');
      card.className = 'catalog-result';
      const title = document.createElement('h3');
      const detail = document.createElement('p');
      title.textContent = record.title;
      detail.textContent = record.detail;
      const description = document.createElement('div');
      description.className = 'catalog-text';
      description.append(title, detail);
      if (record.thumbnail) {
        const image = document.createElement('img');
        image.src = record.thumbnail;
        image.alt = '';
        image.loading = 'lazy';
        card.append(image);
      }
      card.append(description);
      const controls = document.createElement('div');
      controls.className = 'catalog-actions';
      if (record.video && owner) {
        controls.append(action(record.label ?? 'Odaya ekle', async (control) => {
          control.disabled = true;
          const result = await loadVideo(record.video);
          control.disabled = false;
          status.textContent = result.error ?? 'Video odanın oynatıcısına eklendi.';
        }));
      }
      if (record.video && canSuggest) {
        controls.append(action('Sıraya ekle', async (control) => {
          const current = attempt;
          control.disabled = true;
          const result = await queueVideo({ url: record.video, title: record.title });
          if (current !== attempt) return;
          control.disabled = false;
          status.textContent = result.error ?? 'Video sıraya eklendi.';
        }));
      }
      if (record.showId) controls.append(action('Bölümler', (control) => showEpisodes(record, description, control)));
      if (record.info) controls.append(link(record.info, 'Kaynağı aç'));
      card.append(controls);
      list.append(card);
    }
  }

  async function search(query = '') {
    const current = ++attempt;
    const parameters = new URLSearchParams({ kind: mode, q: query, type: form.elements.type.value });
    button.disabled = true;
    status.textContent = 'Aranıyor…';
    list.replaceChildren();
    try {
      const response = await fetch('/api/catalog?' + parameters);
      const data = await response.json();
      if (current !== attempt) return;
      if (!response.ok) throw new Error(data.error);
      last = data;
      draw();
    } catch {
      if (current === attempt) status.textContent = 'Arama şu anda yapılamıyor. Kendi video bağlantını kullanabilir veya ekranını paylaşabilirsin.';
    } finally {
      if (current === attempt) button.disabled = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    search(form.elements.q.value.trim());
  });
  form.elements.type.addEventListener('change', () => { if (mode === 'film') search(form.elements.q.value.trim()); });

  return function update(nextMode, isOwner, suggestionsAllowed) {
    const actionsChanged = owner !== isOwner || canSuggest !== suggestionsAllowed;
    owner = isOwner;
    canSuggest = suggestionsAllowed;
    if (mode === nextMode) {
      if (actionsChanged) draw();
      return;
    }
    attempt += 1;
    mode = nextMode;
    last = null;
    form.reset();
    list.replaceChildren();
    status.textContent = '';
    button.disabled = false;
    panel.hidden = !['youtube', 'film'].includes(mode);
    document.getElementById('catalog-filter').hidden = mode !== 'film';
    document.getElementById('catalog-label').textContent = mode === 'film' ? 'Film veya dizi ara' : 'YouTube’da ara';
    if (mode === 'film') search();
  };
};
