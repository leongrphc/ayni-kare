const $ = (id) => document.getElementById(id);
const socket = io();
const lobby = $('lobby');
const roomView = $('room');
const createForm = $('olustur');
const joinForm = $('katil');
const sourceForm = $('source-form');
const chatForm = $('chat-form');
const player = $('player');
const seek = $('seek');
const resume = $('resume');
const resumeOverlay = $('resume-overlay');
const resync = $('resync');
const toggle = $('toggle');
const notice = $('room-notice');
const modeBar = $('room-modes');
const controlPolicy = $('control-policy');
const nextVideo = $('next-video');
const volume = $('volume');
const playerShell = $('player-shell');
const methodNames = { youtube: 'YouTube', screen: 'Ekran paylaşımı', link: 'Özel bağlantı', film: 'Film ve dizi' };
const methodIcons = { youtube: 'youtube', screen: 'screen', link: 'link', film: 'film' };
const lobbyTitle = document.title;
const roomMedia = window.createRoomMedia(socket, request);
const updateCatalog = window.createRoomCatalog((video) => request('source', video), (video) => request('queue-add', video));
const roomTools = window.createRoomTools(socket, request);
let room;
let membership;
let adapter;
let mediaKey;
let mediaLoad = 0;
let receivedAt;
let clockSample;
let editingSeek = false;
let advancing = false;
let endReport;
let chatRoom;
let youtubeAPI;
let peerConfiguration;
let restoring = false;
let joining = false;
let captureStopped = false;
let lastVolume = 1;
let unread = 0;
let knownGuests = null;
let knownHost;
const leaveTimers = new Map();
const chatLog = $('messages');
const chatJump = $('chat-jump');
const timeFormat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const connectionLine = $('room-connection');

const readSession = (key) => {
  try { return sessionStorage.getItem(key); } catch { return null; }
};
function writeSession(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch { /* The connected tab can still use the room. */ }
}
const nameKey = 'ayni-kare:name';
function readName() {
  try { return localStorage.getItem(nameKey) ?? readSession('nickname') ?? ''; } catch { return readSession('nickname') ?? ''; }
}
function writeName(value) {
  writeSession('nickname', value);
  try { localStorage.setItem(nameKey, value); } catch { /* Session storage still keeps the name. */ }
}
const resumeKey = (code) => 'ayni-kare:room:' + code;

function inviteData(value) {
  const input = value.trim();
  if (/^[a-f0-9]{12}$/i.test(input)) return { code: input.toUpperCase() };
  try {
    const url = new URL(input, window.location.origin);
    const code = url.pathname.match(/^\/oda\/([a-f0-9]{12})\/?$/i)?.[1]?.toUpperCase();
    if (code) return { code, password: new URLSearchParams(url.hash.slice(1)).get('parola') ?? '' };
  } catch { /* the form will show the same message as an unknown room */ }
  return {};
}
const host = () => room?.host === socket.id;
const canControl = () => host() || Boolean(room?.sharedControls);
const self = () => room?.guests.find(({ id }) => id === socket.id);
const step = () => {
  if (!room?.playback) return 0;
  const { playing, position, updated } = room.playback;
  return position + (playing ? (Math.max(0, room.now - updated) + performance.now() - receivedAt) / 1000 : 0);
};

function sampleClock() {
  if (!socket.connected) return;
  const connection = socket.id;
  const start = performance.now();
  socket.timeout(2000).emit('room-clock', (error, time) => {
    const end = performance.now();
    if (error || socket.id !== connection || !Number.isFinite(time)) return;
    const roundTrip = end - start;
    if (!clockSample || roundTrip <= clockSample.roundTrip || end - clockSample.at > 60_000) {
      clockSample = { offset: time - (start + end) / 2, roundTrip, at: end };
    }
  });
}

function showError(form, message = '') {
  form.querySelector('.error').textContent = message;
}

function waitForConnection(timeout = 5000) {
  if (socket.connected) return Promise.resolve(true);
  return new Promise((resolve) => {
    const onConnect = () => { clearTimeout(timer); resolve(true); };
    const timer = setTimeout(() => { socket.off('connect', onConnect); resolve(false); }, timeout);
    socket.once('connect', onConnect);
  });
}

async function request(event, value) {
  // Lobby actions may run before the first connection; give it a moment instead of failing.
  if (!socket.connected && (membership || !(await waitForConnection()))) {
    return { error: 'Bağlantı bekleniyor. Birazdan tekrar dene.' };
  }
  return new Promise((resolve) => {
    socket.timeout(5000).emit(event, value, (error, result) => {
      resolve(error || !result ? { error: 'Sunucu yanıt vermedi. Tekrar dene.' } : result);
    });
  });
}

function useForm(form, event, buildValue, success) {
  form.addEventListener('submit', async (submit) => {
    submit.preventDefault();
    const entry = event === 'create-room' || event === 'join-room';
    if (entry && (joining || restoring)) return;
    if (form.dataset.sending) return;
    if (entry) joining = true;
    const control = form.querySelector('button[type="submit"]') ?? form.querySelector('button');
    form.dataset.sending = 'true';
    control.disabled = true;
    const value = buildValue(Object.fromEntries(new FormData(form)));
    const result = await request(event, value);
    if (entry) joining = false;
    delete form.dataset.sending;
    control.disabled = form === chatForm && form.elements.message.disabled;
    showError(form, result.error);
    if (result.locked) {
      const field = form.querySelector('[data-password-field]');
      if (field) field.hidden = false;
      form.elements.password?.focus();
    }
    if (!result.error) success(result, value);
  });
}

function item(value) {
  const li = document.createElement('li');
  li.textContent = value;
  return li;
}

/* ---------- Lobby tabs ---------- */

const tabs = { create: [$('tab-create'), createForm], join: [$('tab-join'), joinForm] };
function selectTab(name, focus = false) {
  for (const [key, [tab, panel]] of Object.entries(tabs)) {
    const selected = key === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;
  }
  if (focus) {
    const form = tabs[name][1];
    const field = [...form.querySelectorAll('input:not([type="radio"]):not([readonly])')].find((input) => !input.closest('[hidden]') && !input.value) ??
      form.querySelector('input:not([type="radio"])');
    field?.focus({ preventScroll: true });
  }
}
for (const [name, [tab]] of Object.entries(tabs)) {
  tab.addEventListener('click', () => selectTab(name, true));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = name === 'create' ? 'join' : 'create';
    selectTab(next);
    tabs[next][0].focus();
  });
}
function openEntry(name) {
  if (membership) return;
  selectTab(name);
  $('entry').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => selectTab(name, true), 250);
}
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]');
  if (!link || membership) return;
  const url = new URL(link.href, location.href);
  if (url.pathname !== location.pathname || !['#olustur', '#katil'].includes(url.hash)) return;
  event.preventDefault();
  if (link.dataset.access) {
    createForm.elements.access.value = link.dataset.access;
    updateAccess();
  }
  openEntry(url.hash === '#katil' ? 'join' : 'create');
});

/* ---------- Chat ---------- */

function chatNearBottom() {
  return chatLog.scrollHeight - chatLog.clientHeight - chatLog.scrollTop < 30;
}

function chatInView() {
  const box = chatLog.getBoundingClientRect();
  return box.bottom > 0 && box.top < innerHeight;
}

function updateTitle() {
  document.title = membership && room ? (unread ? '(' + unread + ') ' : '') + room.title + ' — Aynı Kare' : lobbyTitle;
}

function updateChat(next) {
  const roomChanged = chatRoom !== next.code;
  chatRoom = next.code;
  const messages = next.messages;
  const ownKey = next.guests.find(({ id }) => id === socket.id)?.key;
  const atBottom = roomChanged || chatNearBottom();
  const keys = messages.map(({ id, at, name, text }, index) => id ?? JSON.stringify([at, name, text, index]));
  const existing = [...chatLog.children];
  const offset = roomChanged || !existing.length ? -1 : keys.indexOf(existing.at(-1).dataset.id);
  if (offset === -1) chatLog.replaceChildren();
  else {
    const keep = new Set(keys.slice(0, offset + 1));
    for (const message of existing) if (!keep.has(message.dataset.id)) message.remove();
  }
  let incoming = 0;
  for (let index = offset + 1; index < messages.length; index += 1) {
    const { name, text, at, key } = messages[index];
    const previous = messages[index - 1];
    const own = Boolean(key && key === ownKey);
    const grouped = Boolean(previous && previous.name === name && previous.key === key && at - previous.at < 300_000);
    const message = item('');
    message.className = 'message' + (grouped ? ' grouped' : '') + (own ? ' own' : '');
    message.dataset.id = keys[index];
    const head = document.createElement('div');
    head.className = 'message-head';
    const author = document.createElement('strong');
    const time = document.createElement('time');
    const body = document.createElement('p');
    author.textContent = name;
    if (Number.isFinite(at)) {
      time.dateTime = new Date(at).toISOString();
      time.textContent = timeFormat.format(at);
    }
    body.textContent = text;
    head.append(author, time);
    message.append(window.ui.avatar(name, key ?? name), head, body);
    chatLog.append(message);
    if (!own && offset !== -1) incoming += 1;
  }
  chatLog.firstElementChild?.classList.remove('grouped');
  $('chat-empty').hidden = messages.length > 0;
  chatLog.hidden = messages.length === 0;
  if (atBottom || !messages.length) {
    chatLog.scrollTop = chatLog.scrollHeight;
    chatJump.hidden = true;
  } else if (offset + 1 < messages.length) chatJump.hidden = false;
  if (incoming) {
    if (document.hidden) {
      unread += incoming;
      updateTitle();
    }
    if (!chatInView()) $('chat-dot').hidden = false;
  }
}

chatJump.addEventListener('click', () => {
  chatLog.focus();
  chatLog.scrollTop = chatLog.scrollHeight;
  chatJump.hidden = true;
});
chatLog.addEventListener('scroll', () => { if (chatNearBottom()) chatJump.hidden = true; });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && unread) {
    unread = 0;
    updateTitle();
  }
});
const header = $('site-header');
addEventListener('scroll', () => {
  header.classList.toggle('scrolled', scrollY > 8);
  if (!$('chat-dot').hidden && chatInView()) $('chat-dot').hidden = true;
}, { passive: true });

/* ---------- Room rendering ---------- */

function badge(text, iconName, className = 'badge') {
  const element = document.createElement('span');
  element.className = className;
  if (iconName) element.append(window.ui.icon(iconName));
  element.append(text);
  return element;
}

function renderDetails() {
  const details = $('room-details');
  const key = [room.access, room.locked, room.code, room.admissionPaused].join('|');
  if (details.dataset.key === key) return;
  details.dataset.key = key;
  const access = room.access === 'public' ? ['Açık oda', 'globe'] : room.locked ? ['Parolalı oda', 'lock'] : ['Davetli oda', 'lock'];
  const code = document.createElement('button');
  code.type = 'button';
  code.className = 'badge badge-code';
  code.title = 'Oda kodunu kopyala';
  code.setAttribute('aria-label', 'Oda kodu ' + room.code + ', kopyala');
  code.textContent = room.code;
  const parts = [badge(...access), code];
  if (room.admissionPaused) parts.push(badge('Katılım duraklatıldı', 'alert', 'badge badge-warning'));
  details.replaceChildren(...parts);
}

$('room-details').addEventListener('click', async (event) => {
  if (!event.target.closest('.badge-code') || !room) return;
  try {
    await navigator.clipboard.writeText(room.code);
    window.ui.toast('Oda kodu kopyalandı.', 'success');
  } catch {
    window.ui.toast('Oda kodu: ' + room.code);
  }
});

function trackGuests(next) {
  const current = new Map(next.guests.map((guest) => [guest.key ?? guest.id, guest.name]));
  const ownKey = next.guests.find(({ id }) => id === socket.id)?.key ?? socket.id;
  if (!knownGuests) {
    knownGuests = current;
    knownHost = next.host;
    return;
  }
  for (const [key, name] of current) {
    if (leaveTimers.has(key)) {
      clearTimeout(leaveTimers.get(key));
      leaveTimers.delete(key);
    } else if (!knownGuests.has(key) && key !== ownKey) window.ui.toast(name + ' odaya katıldı.', 'success');
  }
  for (const [key, name] of knownGuests) {
    if (current.has(key) || key === ownKey || leaveTimers.has(key)) continue;
    leaveTimers.set(key, setTimeout(() => {
      leaveTimers.delete(key);
      if (membership) window.ui.toast(name + ' odadan ayrıldı.');
    }, 6000));
  }
  if (next.host && next.host !== knownHost && next.host === socket.id) window.ui.toast('Artık oda sahibi sensin.', 'success');
  knownGuests = current;
  if (next.host) knownHost = next.host;
}

function resetGuestTracking() {
  knownGuests = null;
  knownHost = undefined;
  for (const timer of leaveTimers.values()) clearTimeout(timer);
  leaveTimers.clear();
}

function renderRoom(next, force = false) {
  const previous = room?.playback;
  room = next;
  const received = performance.now();
  const transit = clockSample ? Math.max(0, Math.min(1000, received + clockSample.offset - room.now)) : 0;
  receivedAt = received - transit;
  $('room-title').textContent = room.title;
  const role = $('room-role');
  role.textContent = host() ? 'Oda sahibi' : 'Katılımcı';
  role.className = host() ? 'badge badge-accent' : 'badge';
  renderDetails();
  $('guest-count').textContent = room.guests.length + ' kişi';
  updateTitle();
  trackGuests(room);
  roomTools.update(room);
  updateChat(room);
  setRoomConnection(room.host ? '' : 'Oda sahibinin yeniden bağlanması bekleniyor.');
  const screenMode = room.mode === 'screen';
  sourceForm.hidden = !canControl() || screenMode;
  controlPolicy.hidden = !host();
  controlPolicy.querySelector('span').textContent = room.sharedControls ? 'Kumanda herkeste' : 'Kumanda oda sahibinde';
  controlPolicy.setAttribute('aria-pressed', String(room.sharedControls));
  $('source-types').textContent = room.mode === 'youtube' ? 'YouTube bağlantısı' : 'MP4, WebM veya M3U8';
  for (const button of modeBar.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === room.mode));
    button.disabled = !host();
    button.title = host() ? '' : 'İzleme yöntemini oda sahibi değiştirir';
  }
  player.hidden = screenMode;
  $('screen-player').hidden = !screenMode;
  $('screen-tools').hidden = !screenMode;
  const playingTitle = $('playing-title');
  playingTitle.textContent = room.playback?.title ?? '';
  playingTitle.hidden = screenMode || !playingTitle.textContent;
  roomMedia.update(room, peerConfiguration);
  updateCatalog(room.mode, canControl(), !self()?.chatMuted);
  $('source-panel').hidden = sourceForm.hidden && $('catalog').hidden;
  $('source-title-text').textContent = sourceForm.hidden ? 'Video ara ve öner' : 'Video ekle';

  const key = screenMode ? room.code + '/screen' : room.playback ? [room.code, room.playback.version].join('/') : room.code;
  if (key !== mediaKey) {
    mediaKey = key;
    $('next-video-error').textContent = '';
    openMedia(screenMode ? null : room.playback);
  } else {
    sync(force || previous?.revision !== room.playback?.revision || previous?.ended !== room.playback?.ended);
  }
  updateControls();
}

function enter(result, data) {
  const alreadyInside = !roomView.hidden;
  const name = result.room.guests.find((guest) => guest.id === socket.id)?.name ?? data.name;
  membership = { code: result.room.code, name, resume: result.resume, password: result.room.locked ? data.password : '' };
  peerConfiguration = result.iceServers;
  writeName(membership.name);
  writeSession(resumeKey(membership.code), membership.resume);
  history.replaceState(null, '', '/oda/' + result.room.code);
  lobby.hidden = true;
  roomView.hidden = false;
  document.body.classList.add('in-room');
  $('nav-join').hidden = true;
  if (!alreadyInside) resetGuestTracking();
  renderRoom(result.room, true);
  notice.textContent = captureStopped ? 'Odaya döndün. Kamera, mikrofon veya ekran paylaşımını yeniden açabilirsin.' : '';
  captureStopped = false;
  if (!alreadyInside) {
    $('room-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function showLobby() {
  membership = null;
  room = null;
  mediaKey = null;
  advancing = false;
  captureStopped = false;
  unread = 0;
  resetGuestTracking();
  roomMedia.reset();
  roomTools.reset();
  updateCatalog(null, false, false);
  openMedia(null);
  if ($('invite-dialog').open) $('invite-dialog').close();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  roomView.hidden = true;
  lobby.hidden = false;
  document.body.classList.remove('in-room');
  $('nav-join').hidden = false;
  updateTitle();
}

function setRoomConnection(message) {
  if (connectionLine.textContent !== message) connectionLine.textContent = message;
  connectionLine.hidden = !message;
  $('stage').setAttribute('aria-busy', String(!socket.connected || restoring));
}

function formatDuration(seconds) {
  const total = Math.floor(Math.max(0, seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const remainder = String(total % 60).padStart(2, '0');
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + remainder : minutes + ':' + remainder;
}

function paintRange(range) {
  const max = Number(range.max) || 0;
  const fill = max > 0 ? (Number(range.value) - Number(range.min)) / (max - Number(range.min)) * 100 : 0;
  range.style.setProperty('--fill', Math.max(0, Math.min(100, fill)) + '%');
}

function setLabel(control, label, iconName, shortcut) {
  if (control.getAttribute('aria-label') === label) return;
  control.setAttribute('aria-label', label);
  control.title = shortcut ? label + ' (' + shortcut + ')' : label;
  window.ui.setIcon(control, iconName);
}

function showResume(visible) {
  resumeOverlay.hidden = !visible;
}

function updateControls() {
  const active = Boolean(adapter && room?.playback);
  const fullscreen = $('fullscreen');
  fullscreen.hidden = !(active || room?.screen);
  $('volume-control').hidden = fullscreen.hidden || room?.screen === socket.id;
  toggle.hidden = !active || !canControl();
  resync.hidden = !active || canControl();
  $('player-controls').hidden = !active && fullscreen.hidden;
  const finished = Boolean(room?.playback?.ended && room.mode !== 'screen');
  const upcoming = (room?.queue ?? [])[0];
  $('playback-finished').hidden = !finished;
  nextVideo.hidden = !finished || !host() || !upcoming;
  nextVideo.disabled = advancing || !socket.connected || restoring;
  if (finished) {
    const description = upcoming ? 'Video bitti. Sıradaki: ' + upcoming.title : 'Video bitti.';
    const state = $('playback-finished-status');
    if (state.textContent !== description) state.textContent = description;
  }
  const time = $('playback-time');
  if (!active) {
    seek.hidden = true;
    time.value = '';
    $('live-pill').hidden = true;
    return;
  }

  const { playing, ended } = room.playback;
  setLabel(toggle, playing ? 'Duraklat' : ended ? 'Baştan oynat' : 'Oynat', playing ? 'pause' : ended ? 'replay' : 'play', 'Boşluk');
  toggle.disabled = !socket.connected || restoring;
  const duration = adapter.duration();
  const live = room.playback.live || duration === Infinity;
  $('live-pill').hidden = !live;
  seek.hidden = toggle.hidden || live;
  seek.disabled = toggle.disabled || live || !Number.isFinite(duration) || duration <= 0;
  time.value = !live && Number.isFinite(duration) && duration > 0
    ? formatDuration(Math.min(step(), duration)) + ' / ' + formatDuration(duration) : '';
  if (!seek.disabled) {
    seek.max = duration;
    if (!editingSeek) seek.value = Math.min(step(), duration);
    seek.setAttribute('aria-valuetext', formatDuration(Number(seek.value)));
  }
  paintRange(seek);
}

/* ---------- Media ---------- */

function clearMedia() {
  mediaLoad += 1;
  endReport = null;
  editingSeek = false;
  adapter?.destroy();
  adapter = null;
  showResume(false);
  $('media-error').hidden = true;
  player.replaceChildren();
}

function messageInPlayer(message, iconName = 'play', loading = false) {
  const wrapper = document.createElement('div');
  wrapper.className = 'player-empty' + (loading ? ' loading' : '');
  const circle = document.createElement('span');
  circle.className = 'player-empty-icon';
  circle.append(window.ui.icon(iconName));
  const text = document.createElement('p');
  text.textContent = message;
  wrapper.append(circle, text);
  player.replaceChildren(wrapper);
}

function mediaError(message, videoId) {
  $('media-error-note').textContent = message;
  $('media-error').hidden = false;
  const link = $('external-media');
  link.hidden = !videoId;
  if (videoId) link.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId);
}

function loadYouTube() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeAPI) {
    youtubeAPI = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(() => reject(new Error('YouTube yanıt vermedi.')), 12_000);
      window.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); resolve(window.YT); };
      script.onerror = () => { clearTimeout(timeout); reject(new Error('YouTube yüklenemedi.')); };
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.append(script);
    }).catch((error) => {
      youtubeAPI = null;
      throw error;
    });
  }
  return youtubeAPI;
}

async function openMedia(source) {
  clearMedia();
  if (!source) {
    if (room && canControl()) messageInPlayer('Başlamak için aşağıdan bir video bağlantısı ekle veya video ara.', 'plus');
    else messageInPlayer(room ? 'Oda sahibinin video eklemesi bekleniyor.' : 'Başlamak için bir video bağlantısı ekle.', 'play');
    return;
  }
  const load = mediaLoad;
  notice.textContent = '';
  if (source.kind === 'youtube') {
    messageInPlayer('YouTube oynatıcı yükleniyor…', 'youtube', true);
    try {
      const YT = await loadYouTube();
      if (load !== mediaLoad) return;
      const mount = document.createElement('div');
      player.replaceChildren(mount);
      const video = new YT.Player(mount, {
        videoId: source.url,
        host: 'https://www.youtube.com',
        playerVars: { controls: 0, playsinline: 1, disablekb: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            if (load !== mediaLoad) { video.destroy(); return; }
            video.getIframe().title = 'YouTube oynatıcı';
            adapter = {
              position: () => video.getCurrentTime(),
              duration: () => video.getDuration(),
              seekTo: (seconds) => video.seekTo(seconds, true),
              ended: () => video.getPlayerState() === YT.PlayerState.ENDED,
              play: () => { if (video.getPlayerState() !== YT.PlayerState.PLAYING) video.playVideo(); },
              pause: () => video.pauseVideo(),
              setVolume: (level) => video.setVolume(level * 100),
              destroy: () => video.destroy(),
            };
            adapter.setVolume(Number(volume.value));
            sync(true);
            updateControls();
          },
          onStateChange: ({ data }) => {
            if (load !== mediaLoad) return;
            if (data === YT.PlayerState.ENDED) reportEnd(load);
            if (data === YT.PlayerState.PLAYING) showResume(false);
          },
          onAutoplayBlocked: () => { if (load === mediaLoad && room?.playback.playing) showResume(true); },
          onError: () => { if (load === mediaLoad) mediaError('YouTube bu videoyu oda oynatıcısında açamadı.', source.url); },
        },
      });
      return;
    } catch (error) {
      if (load === mediaLoad) {
        messageInPlayer('YouTube oynatıcısı açılmadı.', 'alert');
        mediaError(error.message, source.url);
      }
      return;
    }
  }

  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'metadata';
  video.volume = Number(volume.value);
  const hls = source.kind === 'hls' && !video.canPlayType('application/vnd.apple.mpegurl') && window.Hls?.isSupported()
    ? new window.Hls() : null;
  adapter = {
    position: () => video.currentTime,
    duration: () => video.duration,
    seekTo: (seconds) => { if (video.readyState) video.currentTime = seconds; },
    ended: () => video.ended,
    play: () => {
      if (!video.paused && !video.ended) return;
      video.play().then(() => {
        if (load === mediaLoad) showResume(false);
      }).catch((error) => {
        if (load === mediaLoad && room?.playback.playing && error.name === 'NotAllowedError') showResume(true);
      });
    },
    pause: () => video.pause(),
    setVolume: (level) => { video.volume = level; },
    destroy: () => { hls?.destroy(); video.removeAttribute('src'); video.load(); },
  };
  const failed = () => { if (load === mediaLoad) mediaError('Video açılamadı. Bağlantıyı kontrol et veya yeniden yükle.'); };
  video.addEventListener('error', failed);
  video.addEventListener('loadedmetadata', () => { if (load === mediaLoad) { sync(true); updateControls(); } });
  video.addEventListener('ended', () => reportEnd(load));
  video.addEventListener('dblclick', () => $('fullscreen').click());
  player.append(video);
  if (hls) {
    hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) failed(); });
    hls.loadSource(source.url);
    hls.attachMedia(video);
  } else {
    video.src = source.url;
  }
  sync();
}

function sync(force = false) {
  if (!adapter || !room?.playback) return;
  if (!socket.connected || restoring) { adapter.pause(); return; }
  const duration = adapter.duration();
  const position = Number.isFinite(duration) && duration > 0 ? Math.min(step(), duration) : step();
  const live = room.playback.live || duration === Infinity;
  const nearEnd = !live && Number.isFinite(duration) && duration > 0 && position >= duration - 0.05;
  if (room.playback.playing && adapter.ended() && nearEnd) {
    reportEnd(mediaLoad);
    return;
  }
  if (!live && Math.abs(adapter.position() - position) > (force ? 0.04 : 1.2)) adapter.seekTo(position);
  else if (room.playback.playing && !live && adapter.ended()) adapter.seekTo(position);
  if (room.playback.playing) adapter.play();
  else {
    adapter.pause();
    showResume(false);
  }
}

function publish(action, position) {
  if (canControl() && room.playback && socket.connected) {
    const { version, revision = 0 } = room.playback;
    socket.emit('playback', { action, position, version, revision });
  }
}

function reportEnd(load) {
  if (load !== mediaLoad || !adapter?.ended() || !room?.playback?.playing || room.playback.live || !canControl() || !socket.connected) return;
  const revision = room.playback.revision ?? 0;
  if (endReport === revision) return;
  const duration = adapter.duration();
  if (!Number.isFinite(duration) || duration <= 0 || step() < duration - 2) return;
  endReport = revision;
  publish('ended', duration);
}

function seekBy(delta) {
  if (!adapter || seek.hidden || seek.disabled || !canControl()) return false;
  const duration = adapter.duration();
  const position = Math.max(0, Math.min(duration, step() + delta));
  adapter.seekTo(position);
  publish('seek', position);
  seek.value = position;
  paintRange(seek);
  return true;
}

toggle.addEventListener('click', () => {
  if (!adapter || !canControl()) return;
  const playing = !room.playback.playing;
  const duration = adapter.duration();
  const replay = playing && (room.playback.ended || (Number.isFinite(duration) && duration > 0 && step() >= duration - 0.05));
  const position = replay ? 0 : Math.min(step(), duration || Infinity);
  if (playing) {
    if (!room.playback.live && duration !== Infinity) adapter.seekTo(position);
    adapter.play();
  }
  else adapter.pause();
  publish(playing ? 'play' : 'pause', position);
});
seek.addEventListener('input', () => {
  editingSeek = true;
  seek.setAttribute('aria-valuetext', formatDuration(Number(seek.value)));
  paintRange(seek);
});
seek.addEventListener('change', () => {
  editingSeek = false;
  if (!adapter || seek.disabled || !canControl()) return;
  const position = Number(seek.value);
  adapter.seekTo(position);
  publish('seek', position);
});
seek.addEventListener('blur', () => { editingSeek = false; });
nextVideo.addEventListener('click', async () => {
  const id = room?.queue?.[0]?.id;
  const current = membership;
  if (!host() || !id || !room.playback?.ended || advancing) return;
  advancing = true;
  const { version, revision } = room.playback;
  nextVideo.disabled = true;
  const result = await request('queue-edit', { action: 'next', id, version, revision });
  if (membership !== current) return;
  advancing = false;
  $('next-video-error').textContent = result.error ?? '';
  if (!result.error && nextVideo.hidden) $('stage').focus({ preventScroll: true });
  updateControls();
});
resume.addEventListener('click', () => sync(true));
resync.addEventListener('click', () => {
  sync(true);
  window.ui.toast('Odanın oynatma konumuna eşitlendi.', 'success', 2200);
});
$('retry-media').addEventListener('click', () => {
  if (room?.playback && room.mode !== 'screen') openMedia(room.playback);
});
setInterval(() => { sync(); updateControls(); }, 2500);
setInterval(sampleClock, 20_000);
setInterval(() => { if (adapter && room?.playback?.playing && !editingSeek) updateControls(); }, 500);

/* ---------- Forms ---------- */

useForm(createForm, 'create-room', (data) => data, enter);
useForm(joinForm, 'join-room', (data) => {
  const invite = inviteData(data.invite);
  return { code: invite.code, name: data.name, password: data.password || invite.password };
}, enter);
useForm(sourceForm, 'source', (data) => data.url, () => {
  sourceForm.reset();
  window.ui.toast('Video oynatıcıya yüklendi.', 'success', 2400);
});

useForm(chatForm, 'chat', (data) => data.message, () => {
  const field = chatForm.elements.message;
  field.value = '';
  field.focus();
});

/* ---------- Invite ---------- */

function inviteLink() {
  const invite = new URL('/oda/' + room.code, location.origin);
  if (room.locked && membership.password) invite.hash = new URLSearchParams({ parola: membership.password }).toString();
  return invite.href;
}

const inviteCopy = $('invite-copy');
let copyReset;
function markCopied(copied) {
  clearTimeout(copyReset);
  inviteCopy.querySelector('span').textContent = copied ? 'Kopyalandı' : 'Kopyala';
  window.ui.setIcon(inviteCopy, copied ? 'check' : 'copy');
  if (copied) copyReset = setTimeout(() => markCopied(false), 2200);
}

$('invite').addEventListener('click', () => {
  if (!room) return;
  const dialog = $('invite-dialog');
  const field = $('invite-address');
  field.value = inviteLink();
  $('invite-code').textContent = room.code;
  const passwordNote = $('invite-password-note');
  passwordNote.hidden = !room.locked;
  $('invite-password-text').textContent = membership.password
    ? 'Bağlantı oda parolasını içeriyor. Yalnızca güvendiğin kişilerle paylaş.'
    : 'Oda parolalı. Parolayı davet ettiğin kişiye ayrıca gönder.';
  $('invite-share').hidden = typeof navigator.share !== 'function';
  markCopied(false);
  dialog.showModal();
  inviteCopy.focus();
});

inviteCopy.addEventListener('click', async () => {
  const field = $('invite-address');
  try {
    await navigator.clipboard.writeText(field.value);
    markCopied(true);
  } catch {
    field.focus();
    field.select();
    $('invite-help').textContent = 'Kopyalama izni verilmedi. Seçili bağlantıyı elle kopyalayabilirsin.';
  }
});

$('invite-share').addEventListener('click', async () => {
  if (!room) return;
  try {
    await navigator.share({ title: room.title + ' — Aynı Kare', text: 'Aynı Kare’de birlikte izleyelim: ' + room.title, url: $('invite-address').value });
  } catch { /* The user closed the share sheet. */ }
});

$('leave').addEventListener('click', async () => {
  const current = membership;
  if (!current) return;
  $('leave').disabled = true;
  if (socket.connected) await request('leave-room', null);
  $('leave').disabled = false;
  writeSession(resumeKey(current.code), null);
  history.replaceState(null, '', '/');
  showLobby();
  lobby.classList.remove('invite-entry');
  selectTab('create');
  $('headline').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

/* ---------- Socket events ---------- */

socket.on('room', (next) => { if (next.code === membership?.code) renderRoom(next); });
socket.on('public-rooms', (rooms) => {
  const list = $('public-rooms');
  if (!rooms.length) {
    const empty = document.createElement('li');
    empty.className = 'room-empty';
    const text = document.createElement('p');
    text.append(window.ui.icon('globe'), 'Şu anda açık oda yok. İlk açık odayı sen başlat.');
    const action = document.createElement('a');
    action.className = 'btn btn-secondary btn-sm';
    action.href = '#olustur';
    action.dataset.access = 'public';
    action.append(window.ui.icon('plus'), 'Açık oda oluştur');
    empty.append(text, action);
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...rooms.map((entry) => {
    const row = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'room-card';
    link.href = '/oda/' + entry.code;
    const iconBox = document.createElement('span');
    iconBox.className = 'room-card-icon';
    iconBox.append(window.ui.icon(methodIcons[entry.mode] ?? 'play'));
    const body = document.createElement('span');
    body.className = 'room-card-body';
    const title = document.createElement('strong');
    const details = document.createElement('span');
    title.textContent = entry.title;
    details.textContent = (methodNames[entry.mode] ?? 'Oda') + ' · ' + entry.guests + '/12 kişi';
    body.append(title, details);
    link.append(iconBox, body, window.ui.icon('arrow-right', 'icon room-card-join'));
    row.append(link);
    return row;
  }));
});
socket.on('disconnect', () => {
  clockSample = null;
  advancing = false;
  endReport = null;
  captureStopped = roomMedia.reset() || captureStopped;
  adapter?.pause();
  if (membership) {
    setRoomConnection('Bağlantı kesildi. Odaya yeniden bağlanılıyor…');
    updateControls();
  } else {
    $('lobby-connection').hidden = false;
    $('lobby-connection').textContent = 'Bağlantı kesildi. Yeniden bağlanılıyor…';
  }
});
socket.on('session-replaced', (code) => {
  if (membership?.code !== code) return;
  writeSession(resumeKey(code), null);
  showLobby();
  applyInvite();
  showError(joinForm, 'Oda bu tarayıcının başka bir sekmesinde açıldı. İstersen yeni bir katılımcı olarak girebilirsin.');
});
socket.on('room-kicked', (code) => {
  if (membership?.code !== code) return;
  writeSession(resumeKey(code), null);
  showLobby();
  applyInvite();
  showError(joinForm, 'Oda sahibi seni bu odadan çıkardı.');
  joinForm.elements.name.focus({ preventScroll: true });
});

let restoreTimer;
async function restoreRoom() {
  if (restoring || joining || !socket.connected) return;
  const current = membership ?? inviteData(location.href);
  const token = current.code && (current.resume ?? readSession(resumeKey(current.code)));
  if (!token) return;
  restoring = true;
  if (membership) {
    setRoomConnection('Bağlantı kuruldu. Oda geri yükleniyor…');
  } else {
    $('lobby-connection').hidden = false;
    $('lobby-connection').textContent = 'Odaya yeniden bağlanılıyor…';
  }
  const result = await request('resume-room', { code: current.code, resume: token });
  restoring = false;
  $('lobby-connection').hidden = true;
  if (membership !== current && (membership || inviteData(location.href).code !== current.code)) return;
  if (result.error) {
    if (result.expired) {
      writeSession(resumeKey(current.code), null);
      showLobby();
      applyInvite();
      showError(joinForm, result.error);
    } else {
      const message = result.error + ' Yeniden bağlanılıyor…';
      if (membership) setRoomConnection(message);
      else {
        $('lobby-connection').textContent = message;
        $('lobby-connection').hidden = false;
      }
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(restoreRoom, 3500);
    }
    return;
  }
  enter(result, current);
}
socket.on('connect', () => {
  sampleClock();
  clearTimeout(restoreTimer);
  $('lobby-connection').hidden = true;
  restoreRoom();
});
socket.on('connect_error', () => {
  if (!membership) {
    $('lobby-connection').textContent = 'Sunucuya ulaşılamıyor. Bağlantı tekrar deneniyor…';
    $('lobby-connection').hidden = false;
  }
});

/* ---------- Room controls ---------- */

modeBar.addEventListener('click', async (event) => {
  const next = event.target.closest('button')?.dataset.mode;
  if (!next || next === room.mode || !host()) return;
  const result = await request('mode', next);
  if (result.error) notice.textContent = result.error;
});

controlPolicy.addEventListener('click', async () => {
  const shared = !room.sharedControls;
  const result = await request('controls', shared);
  if (result.error) notice.textContent = result.error;
  else window.ui.toast(shared ? 'Kumanda artık odadaki herkeste.' : 'Kumanda yalnızca sende.', 'info', 2600);
});

function applyVolume(level) {
  adapter?.setVolume(level);
  $('screen-video').volume = level;
  volume.value = level;
  paintRange(volume);
  const muted = level === 0;
  setLabel($('mute'), muted ? 'Sesi aç' : 'Sesi kapat', muted ? 'volume-off' : 'volume', 'M');
}
volume.addEventListener('input', () => {
  const level = Number(volume.value);
  if (level > 0) lastVolume = level;
  applyVolume(level);
});
$('mute').addEventListener('click', () => {
  const level = Number(volume.value);
  if (level > 0) lastVolume = level;
  applyVolume(level > 0 ? 0 : lastVolume || 1);
});
paintRange(volume);

$('fullscreen').addEventListener('click', async () => {
  const video = room?.mode === 'screen' ? $('screen-video') : player.querySelector('video');
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (playerShell.requestFullscreen) await playerShell.requestFullscreen();
    else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    else notice.textContent = 'Bu tarayıcı oynatıcıyı tam ekrana geçiremiyor.';
  } catch { notice.textContent = 'Tam ekran açılamadı.'; }
});
document.addEventListener('fullscreenchange', () => {
  const active = document.fullscreenElement === playerShell;
  setLabel($('fullscreen'), active ? 'Tam ekrandan çık' : 'Tam ekran', active ? 'minimize' : 'maximize', 'F');
});

$('reactions').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button && socket.connected) socket.emit('reaction', button.textContent);
});

socket.on('reaction', (payload) => {
  const { emoji, name } = typeof payload === 'string' ? { emoji: payload } : payload ?? {};
  if (!membership || typeof emoji !== 'string') return;
  const layer = $('reaction-layer');
  const bubble = document.createElement('div');
  bubble.className = 'reaction';
  bubble.style.left = (6 + Math.random() * 80) + '%';
  bubble.style.setProperty('--drift', Math.round(Math.random() * 80 - 40) + 'px');
  const icon = document.createElement('span');
  icon.className = 'reaction-emoji';
  icon.textContent = emoji;
  bubble.append(icon);
  if (name) {
    const label = document.createElement('span');
    label.className = 'reaction-name';
    label.textContent = name;
    bubble.append(label);
  }
  layer.append(bubble);
  while (layer.children.length > 24) layer.firstElementChild.remove();
  $('reaction-notice').textContent = (name ? name + ' tepki gönderdi: ' : 'Tepki ') + emoji;
  setTimeout(() => bubble.remove(), 2500);
});

document.addEventListener('keydown', (event) => {
  if (!membership || roomView.hidden || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const target = event.target;
  if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  const interactive = target.closest?.('button, a, summary, [role="tab"]');
  const key = event.key.length === 1 ? event.key.toLocaleLowerCase('tr-TR') : event.key;
  let handled = false;
  if ((key === ' ' || key === 'k') && !(interactive && key === ' ')) {
    if (!toggle.hidden && !toggle.disabled) { toggle.click(); handled = true; }
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    handled = seekBy(key === 'ArrowLeft' ? -10 : 10);
  } else if (key === 'f') {
    if (!$('fullscreen').hidden) { $('fullscreen').click(); handled = true; }
  } else if (key === 'm') {
    if (!$('volume-control').hidden) { $('mute').click(); handled = true; }
  }
  if (handled) event.preventDefault();
});

/* ---------- Lobby setup ---------- */

function updateAccess() {
  const isPublic = createForm.elements.access.value === 'public';
  $('create-password').hidden = isPublic;
  createForm.elements.password.disabled = isPublic;
  $('access-hint').textContent = isPublic
    ? 'Oda, açık odalar listesinde görünür ve herkes katılabilir.'
    : 'Yalnızca davet bağlantısı olanlar katılabilir.';
}
createForm.addEventListener('change', (event) => { if (event.target.name === 'access') updateAccess(); });
updateAccess();

const nickname = readName();
createForm.elements.name.value = nickname;
joinForm.elements.name.value = nickname;
const requestedMode = new URLSearchParams(location.search).get('mod');
if (Object.hasOwn(methodNames, requestedMode)) createForm.elements.mode.value = requestedMode;
function applyInvite() {
  if (membership) return;
  const invite = inviteData(location.href);
  lobby.classList.toggle('invite-entry', Boolean(invite.code));
  if (!invite.code) return;
  selectTab('join');
  joinForm.elements.invite.value = invite.code;
  joinForm.elements.password.value = invite.password;
  if (invite.password) joinForm.querySelector('[data-password-field]').hidden = false;
  showError(joinForm);
  $('entry').scrollIntoView({ block: 'nearest' });
}
window.addEventListener('hashchange', () => {
  applyInvite();
  if (location.hash === '#katil' || location.hash === '#olustur') openEntry(location.hash === '#katil' ? 'join' : 'create');
});
applyInvite();
if (!inviteData(location.href).code && (location.hash === '#katil' || location.hash === '#olustur')) {
  selectTab(location.hash === '#katil' ? 'join' : 'create', true);
}
if (socket.connected) { sampleClock(); restoreRoom(); }

$('try-demo').addEventListener('click', async () => {
  if (joining) return;
  const button = $('try-demo');
  button.disabled = true;
  joining = true;
  const data = { title: 'Birlikte izleme demosu', name: readName() || 'Misafir', demo: true };
  const result = await request('create-room', data);
  joining = false;
  button.disabled = false;
  $('demo-error').textContent = result.error ?? '';
  if (!result.error) enter(result, data);
});
