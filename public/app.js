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
const resync = $('resync');
const toggle = $('toggle');
const notice = $('room-notice');
const modeBar = $('room-modes');
const controlPolicy = $('control-policy');
const nextVideo = $('next-video');
const methodNames = { youtube: 'YouTube', screen: 'Ekran paylaşımı', link: 'Özel bağlantı', film: 'Film ve dizi' };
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

function request(event, value) {
  if (!socket.connected) return Promise.resolve({ error: 'Bağlantı bekleniyor. Birazdan tekrar dene.' });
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
    const control = form.querySelector('button');
    form.dataset.sending = 'true';
    control.disabled = true;
    const value = buildValue(Object.fromEntries(new FormData(form)));
    const result = await request(event, value);
    if (entry) joining = false;
    delete form.dataset.sending;
    control.disabled = form === chatForm && form.elements.message.disabled;
    showError(form, result.error);
    if (result.locked) form.elements.password?.focus();
    if (!result.error) success(result, value);
  });
}

function renderList(container, items) {
  container.replaceChildren(...items);
}

function item(value) {
  const li = document.createElement('li');
  li.textContent = value;
  return li;
}

function chatNearBottom() {
  return chatLog.scrollHeight - chatLog.clientHeight - chatLog.scrollTop < 30;
}

function updateChat(next) {
  const roomChanged = chatRoom !== next.code;
  chatRoom = next.code;
  const messages = next.messages;
  const atBottom = roomChanged || chatNearBottom();
  const keys = messages.map(({ id, at, name, text }, index) => id ?? JSON.stringify([at, name, text, index]));
  const existing = [...chatLog.children];
  const offset = roomChanged || !existing.length ? -1 : keys.indexOf(existing.at(-1).dataset.id);
  if (offset === -1) chatLog.replaceChildren();
  else {
    const keep = new Set(keys.slice(0, offset + 1));
    for (const message of existing) if (!keep.has(message.dataset.id)) message.remove();
  }
  for (let index = offset + 1; index < messages.length; index += 1) {
    const { name, text, at } = messages[index];
    const message = item('');
    message.dataset.id = keys[index];
    const author = document.createElement('strong');
    const time = document.createElement('time');
    const body = document.createElement('p');
    author.textContent = name;
    if (Number.isFinite(at)) {
      time.dateTime = new Date(at).toISOString();
      time.textContent = timeFormat.format(at);
    }
    body.textContent = text;
    message.append(author, time, body);
    chatLog.append(message);
  }
  $('chat-empty').hidden = messages.length > 0;
  chatLog.hidden = messages.length === 0;
  if (atBottom || !messages.length) {
    chatLog.scrollTop = chatLog.scrollHeight;
    chatJump.hidden = true;
  } else if (offset + 1 < messages.length) chatJump.hidden = false;
}

chatJump.addEventListener('click', () => {
  chatLog.focus();
  chatLog.scrollTop = chatLog.scrollHeight;
  chatJump.hidden = true;
});
chatLog.addEventListener('scroll', () => { if (chatNearBottom()) chatJump.hidden = true; });

function renderRoom(next, force = false) {
  const previous = room?.playback;
  room = next;
  const received = performance.now();
  const transit = clockSample ? Math.max(0, Math.min(1000, received + clockSample.offset - room.now)) : 0;
  receivedAt = received - transit;
  $('room-title').textContent = room.title;
  $('room-role').textContent = host() ? 'Oda sahibi' : 'Katılımcı';
  $('room-details').textContent = (room.access === 'public' ? 'Açık oda' : room.locked ? 'Parolalı oda' : 'Davetli oda') +
    ' · ' + room.code + (room.admissionPaused ? ' · Katılım duraklatıldı' : '');
  $('guest-count').textContent = room.guests.length + ' kişi';
  roomTools.update(room);
  updateChat(room);
  setRoomConnection(room.host ? '' : 'Oda sahibinin yeniden bağlanması bekleniyor.');
  const screenMode = room.mode === 'screen';
  sourceForm.hidden = !canControl() || screenMode;
  controlPolicy.hidden = !host();
  controlPolicy.textContent = room.sharedControls ? 'Kumanda herkeste' : 'Kumanda oda sahibinde';
  controlPolicy.setAttribute('aria-pressed', String(room.sharedControls));
  $('source-types').textContent = room.mode === 'youtube' ? 'YouTube bağlantısı' : 'MP4, WebM veya M3U8';
  for (const button of modeBar.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === room.mode));
    button.disabled = !host();
  }
  player.hidden = screenMode;
  $('screen-player').hidden = !screenMode;
  $('screen-tools').hidden = !screenMode;
  const playingTitle = $('playing-title');
  playingTitle.textContent = room.playback?.title ?? '';
  playingTitle.hidden = screenMode || !playingTitle.textContent;
  roomMedia.update(room, peerConfiguration);
  updateCatalog(room.mode, canControl(), !room.guests.find(({ id }) => id === socket.id)?.chatMuted);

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
  writeSession('nickname', membership.name);
  writeSession(resumeKey(membership.code), membership.resume);
  history.replaceState(null, '', '/oda/' + result.room.code);
  lobby.hidden = true;
  roomView.hidden = false;
  $('nav-join').hidden = true;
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
  roomMedia.reset();
  roomTools.reset();
  updateCatalog(null, false, false);
  openMedia(null);
  roomView.hidden = true;
  lobby.hidden = false;
  $('nav-join').hidden = false;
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

function updateControls() {
  const active = Boolean(adapter && room?.playback);
  $('player-controls').hidden = !active;
  toggle.hidden = !active || !canControl();
  seek.hidden = toggle.hidden;
  resync.hidden = !active || canControl();
  $('fullscreen').hidden = !(active || room?.screen);
  $('volume-control').hidden = $('fullscreen').hidden || room?.screen === socket.id;
  const finished = Boolean(room?.playback?.ended && room.mode !== 'screen');
  const upcoming = (room?.queue ?? [])[0];
  $('playback-finished').hidden = !finished;
  nextVideo.hidden = !finished || !host() || !upcoming;
  nextVideo.disabled = advancing || !socket.connected || restoring;
  if (finished) {
    const description = upcoming ? 'Video bitti. Sıradaki ' + upcoming.title : 'Video bitti.';
    const state = $('playback-finished-status');
    if (state.textContent !== description) state.textContent = description;
  }
  if (!active) return;

  toggle.textContent = room.playback.playing ? 'Duraklat' : room.playback.ended ? 'Baştan oynat' : 'Oynat';
  toggle.disabled = !socket.connected || restoring;
  const duration = adapter.duration();
  const live = room.playback.live || duration === Infinity;
  seek.disabled = toggle.disabled || room.playback.live || !Number.isFinite(duration) || duration <= 0;
  const time = $('playback-time');
  time.value = live ? 'Canlı' : Number.isFinite(duration) && duration > 0
    ? formatDuration(Math.min(step(), duration)) + ' / ' + formatDuration(duration) : '';
  if (!seek.disabled) {
    seek.max = duration;
    if (!editingSeek) seek.value = Math.min(step(), duration);
    seek.setAttribute('aria-valuetext', formatDuration(Number(seek.value)));
  }
}

function clearMedia() {
  mediaLoad += 1;
  endReport = null;
  editingSeek = false;
  adapter?.destroy();
  adapter = null;
  resume.hidden = true;
  $('media-error').hidden = true;
  player.replaceChildren();
}

function messageInPlayer(message) {
  const text = document.createElement('p');
  text.textContent = message;
  player.replaceChildren(text);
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
    messageInPlayer(room && !host() ? 'Oda sahibinin video eklemesi bekleniyor.' : 'Başlamak için bir video bağlantısı ekle.');
    return;
  }
  const load = mediaLoad;
  notice.textContent = '';
  if (source.kind === 'youtube') {
    messageInPlayer('YouTube oynatıcı yükleniyor…');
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
              setVolume: (volume) => video.setVolume(volume * 100),
              destroy: () => video.destroy(),
            };
            adapter.setVolume(Number($('volume').value));
            sync(true);
            updateControls();
          },
          onStateChange: ({ data }) => {
            if (load !== mediaLoad) return;
            if (data === YT.PlayerState.ENDED) reportEnd(load);
            if (data === YT.PlayerState.PLAYING) resume.hidden = true;
          },
          onAutoplayBlocked: () => { if (load === mediaLoad && room?.playback.playing) resume.hidden = false; },
          onError: () => { if (load === mediaLoad) mediaError('YouTube bu videoyu oda oynatıcısında açamadı.', source.url); },
        },
      });
      return;
    } catch (error) {
      if (load === mediaLoad) {
        messageInPlayer('YouTube oynatıcısı açılmadı.');
        mediaError(error.message, source.url);
      }
      return;
    }
  }

  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'metadata';
  video.volume = Number($('volume').value);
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
        if (load === mediaLoad) resume.hidden = true;
      }).catch((error) => {
        if (load === mediaLoad && room?.playback.playing && error.name === 'NotAllowedError') resume.hidden = false;
      });
    },
    pause: () => video.pause(),
    setVolume: (volume) => { video.volume = volume; },
    destroy: () => { hls?.destroy(); video.removeAttribute('src'); video.load(); },
  };
  const failed = () => { if (load === mediaLoad) mediaError('Video açılamadı. Bağlantıyı kontrol et veya yeniden yükle.'); };
  video.addEventListener('error', failed);
  video.addEventListener('loadedmetadata', () => { if (load === mediaLoad) { sync(true); updateControls(); } });
  video.addEventListener('ended', () => reportEnd(load));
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
    resume.hidden = true;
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
resync.addEventListener('click', () => sync(true));
$('retry-media').addEventListener('click', () => {
  if (room?.playback && room.mode !== 'screen') openMedia(room.playback);
});
setInterval(() => { sync(); updateControls(); }, 2500);
setInterval(sampleClock, 20_000);

useForm(createForm, 'create-room', (data) => data, enter);
useForm(joinForm, 'join-room', (data) => {
  const invite = inviteData(data.invite);
  return { code: invite.code, name: data.name, password: data.password || invite.password };
}, enter);
useForm(sourceForm, 'source', (data) => data.url, () => sourceForm.reset());

useForm(chatForm, 'chat', (data) => data.message, () => {
  const field = chatForm.elements.message;
  field.value = '';
  field.focus();
});

$('invite').addEventListener('click', async () => {
  const invite = new URL('/oda/' + room.code, location.origin);
  if (room.locked && membership.password) invite.hash = new URLSearchParams({ parola: membership.password }).toString();
  const missingPassword = room.locked && !membership.password;
  try {
    await navigator.clipboard.writeText(invite.href);
    notice.textContent = missingPassword ? 'Davet bağlantısı kopyalandı. Oda parolasını ayrıca paylaş.' : 'Davet bağlantısı kopyalandı.';
  } catch {
    const dialog = $('invite-dialog');
    const field = $('invite-address');
    field.value = invite.href;
    $('invite-help').textContent = missingPassword ? 'Bağlantıyı kopyala ve oda parolasını davet ettiğin kişiye ayrıca gönder.' :
      'Bağlantıyı seçip kopyalayabilir veya doğrudan paylaşabilirsin.';
    dialog.showModal();
    field.select();
  }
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
  $('headline').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

socket.on('room', (next) => { if (next.code === membership?.code) renderRoom(next); });
socket.on('public-rooms', (rooms) => {
  const list = $('public-rooms');
  if (!rooms.length) { renderList(list, [item('Şu anda açık oda yok.')]); return; }
  renderList(list, rooms.map((entry) => {
    const row = item('');
    const link = document.createElement('a');
    const title = document.createElement('strong');
    const details = document.createElement('span');
    link.href = '/oda/' + entry.code;
    title.textContent = entry.title;
    details.textContent = methodNames[entry.mode] + ' · ' + entry.guests + '/12 kişi';
    link.append(title, details);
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

modeBar.addEventListener('click', async (event) => {
  const next = event.target.closest('button')?.dataset.mode;
  if (!next || next === room.mode || !host()) return;
  const result = await request('mode', next);
  if (result.error) notice.textContent = result.error;
});

controlPolicy.addEventListener('click', async () => {
  const result = await request('controls', !room.sharedControls);
  if (result.error) notice.textContent = result.error;
});

$('volume').addEventListener('input', (event) => {
  const volume = Number(event.target.value);
  adapter?.setVolume(volume);
  $('screen-video').volume = volume;
});

$('fullscreen').addEventListener('click', async () => {
  const stage = $('reaction-layer').parentElement;
  const video = room.mode === 'screen' ? $('screen-video') : player.querySelector('video');
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (stage.requestFullscreen) await stage.requestFullscreen();
    else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    else notice.textContent = 'Bu tarayıcı oynatıcıyı tam ekrana geçiremiyor.';
  } catch { notice.textContent = 'Tam ekran açılamadı.'; }
});

$('reactions').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button && socket.connected) socket.emit('reaction', button.textContent);
});

socket.on('reaction', (emoji) => {
  if (!membership) return;
  const icon = document.createElement('span');
  icon.textContent = emoji;
  $('reaction-layer').append(icon);
  $('reaction-notice').textContent = 'Tepki ' + emoji;
  setTimeout(() => icon.remove(), 1450);
});

function updateAccess() {
  const isPublic = createForm.elements.access.value === 'public';
  $('create-password').hidden = isPublic;
  createForm.elements.password.disabled = isPublic;
}
createForm.elements.access.addEventListener('change', updateAccess);
updateAccess();

const nickname = readSession('nickname') ?? '';
createForm.elements.name.value = nickname;
joinForm.elements.name.value = nickname;
const requestedMode = new URLSearchParams(location.search).get('mod');
if (Object.hasOwn(methodNames, requestedMode)) createForm.elements.mode.value = requestedMode;
function applyInvite() {
  if (membership) return;
  const invite = inviteData(location.href);
  lobby.classList.toggle('invite-entry', Boolean(invite.code));
  if (!invite.code) return;
  joinForm.elements.invite.value = invite.code;
  joinForm.elements.password.value = invite.password;
  showError(joinForm);
  joinForm.scrollIntoView();
}
window.addEventListener('hashchange', applyInvite);
applyInvite();
if (socket.connected) { sampleClock(); restoreRoom(); }

$('try-demo').addEventListener('click', async () => {
  if (joining) return;
  const button = $('try-demo');
  button.disabled = true;
  joining = true;
  const data = { title: 'Birlikte izleme demosu', name: readSession('nickname') || 'Misafir', demo: true };
  const result = await request('create-room', data);
  joining = false;
  button.disabled = false;
  $('demo-error').textContent = result.error ?? '';
  if (!result.error) enter(result, data);
});
