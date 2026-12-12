window.createRoomMedia = function createRoomMedia(socket, request) {
  const roles = ['mic', 'camera', 'screenVideo', 'screenAudio'];
  const kinds = ['audio', 'video', 'video', 'audio'];
  const peers = new Map();
  const pendingSignals = [];
  const local = {};
  const screen = document.getElementById('screen-video');
  const screenStatus = document.getElementById('screen-status');
  const screenCaption = document.getElementById('screen-caption');
  const screenHelp = document.getElementById('screen-help');
  const enableScreenAudio = document.getElementById('enable-screen-audio');
  const retryScreen = document.getElementById('retry-screen');
  const share = document.getElementById('share-screen');
  const mic = document.getElementById('av-mic');
  const camera = document.getElementById('av-camera');
  const retryAudio = document.getElementById('retry-audio');
  const tiles = document.getElementById('call-tiles');
  const status = document.getElementById('av-status');
  const localTile = makeTile('Sen', true);
  let room;
  let iceServers = [];
  let display;
  let choosingScreen = false;
  let generation = 0;
  let screenPlaybackVersion = 0;
  let screenAudioAvailable = false;
  let screenAudioBlocked = false;

  tiles.append(localTile.element);

  function makeTile(name, muted = false) {
    const element = document.createElement('figure');
    const video = document.createElement('video');
    const caption = document.createElement('figcaption');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = muted;
    caption.textContent = name;
    element.append(video, caption);
    element.hidden = true;
    return { element, video, caption };
  }

  function tryPlay(media) {
    if (!media.srcObject) return;
    media.play().catch((error) => {
      if (error.name === 'NotAllowedError' && !media.muted) retryAudio.hidden = false;
    });
  }

  function attach(element, stream, muted = false) {
    if (element.srcObject === (stream ?? null) && element.muted === muted) return;
    element.muted = muted;
    element.srcObject = stream ?? null;
    tryPlay(element);
  }

  function playScreen() {
    if (!screen.srcObject) return;
    const version = ++screenPlaybackVersion;
    screen.play().then(() => {
      if (version !== screenPlaybackVersion) return;
      if (!screen.muted) screenAudioBlocked = false;
      renderScreen();
    }).catch((error) => {
      if (version !== screenPlaybackVersion || screen.muted || error.name !== 'NotAllowedError') return;
      screenAudioBlocked = true;
      screen.muted = true;
      screen.play().catch(() => {});
      renderScreen();
    });
  }

  function deviceButton(control, active, label, iconName) {
    control.setAttribute('aria-pressed', String(Boolean(active)));
    if (control.getAttribute('aria-label') !== label) {
      control.setAttribute('aria-label', label);
      control.title = label;
    }
    window.ui.setIcon(control, iconName);
  }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function send(to, signal) {
    if (socket.connected) socket.emit('rtc', { to, ...signal });
  }

  function closePeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    clearTimeout(peer.recoveryTimer);
    peer.pc.close();
    peer.tile.element.remove();
    peer.audio.remove();
  }

  function enqueue(peer, work) {
    peer.queue = peer.queue.then(async () => {
      if (peers.get(peer.id) === peer) await work();
    }).catch(() => {
      if (peers.get(peer.id) === peer) status.textContent = 'Bir katılımcıyla medya bağlantısı tamamlanamadı.';
    });
    return peer.queue;
  }

  async function bindTracks(peer) {
    await Promise.all(peer.pc.getTransceivers().map((transceiver, index) => {
      const track = local[roles[index]] ?? null;
      return transceiver.sender.track === track ? undefined : transceiver.sender.replaceTrack(track);
    }));
  }

  async function offer(peer, restart = false) {
    if (restart && peer.pc.signalingState === 'have-local-offer') await peer.pc.setLocalDescription({ type: 'rollback' });
    await bindTracks(peer);
    if (peer.pc.signalingState !== 'stable') return;
    const description = await peer.pc.createOffer({ iceRestart: restart });
    await peer.pc.setLocalDescription(description);
    send(peer.id, { description: peer.pc.localDescription.toJSON() });
  }

  function waitForConnection(peer, delay) {
    clearTimeout(peer.recoveryTimer);
    peer.recoveryTimer = setTimeout(() => {
      if (peers.get(peer.id) !== peer) return;
      if (peer.retrying) {
        peer.retrying = false;
        peer.stalled = peer.pc.connectionState !== 'connected';
        if (peer.stalled) status.textContent = 'Bir katılımcıyla medya bağlantısı kurulamadı.';
        renderScreen();
      } else if (peer.pc.connectionState !== 'connected') {
        recoverPeer(peer);
      }
    }, delay);
  }

  function recoverPeer(peer, requested = false) {
    if (peer.retrying || !socket.connected) return;
    if (!requested && peer.retried) {
      peer.stalled = true;
      renderScreen();
      return;
    }
    peer.retried = true;
    peer.retrying = true;
    peer.stalled = false;
    waitForConnection(peer, 12_000);
    if (peer.initiator) enqueue(peer, () => offer(peer, true));
    else send(peer.id, { retry: true });
    renderScreen();
  }

  function connectPeer(id) {
    const pc = new RTCPeerConnection({ iceServers });
    const tile = makeTile('');
    const audio = document.createElement('audio');
    audio.autoplay = true;
    tiles.append(tile.element, audio);
    const peer = {
      id, pc, tile, audio, queue: Promise.resolve(), candidates: [],
      camera: new MediaStream(), voice: new MediaStream(), screen: new MediaStream(),
      initiator: socket.id < id, retried: false, retrying: false, stalled: false,
    };
    peers.set(id, peer);

    pc.onicecandidate = ({ candidate }) => { if (candidate) send(id, { candidate: candidate.toJSON() }); };
    pc.ontrack = ({ transceiver, track }) => {
      const index = pc.getTransceivers().indexOf(transceiver);
      if (index < 0 || index >= roles.length) return;
      const media = index === 0 ? peer.voice : index === 1 ? peer.camera : peer.screen;
      media.addTrack(track);
      if (index === 0) { attach(audio, media); tryPlay(audio); }
      if (index === 1) { attach(tile.video, media, true); tryPlay(tile.video); }
      if (index === 2) {
        for (const event of ['mute', 'unmute', 'ended']) track.addEventListener(event, renderScreen);
      }
      refresh();
    };
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== peer) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(peer.recoveryTimer);
        peer.retried = peer.retrying = peer.stalled = false;
        if (![...peers.values()].some((entry) => entry.stalled) &&
          status.textContent === 'Bir katılımcıyla medya bağlantısı kurulamadı.') status.textContent = '';
      } else if (!peer.retrying && pc.connectionState === 'failed') {
        recoverPeer(peer);
      } else if (!peer.retrying && pc.connectionState === 'disconnected') {
        waitForConnection(peer, 4000);
      }
      renderScreen();
    };
    pc.oniceconnectionstatechange = renderScreen;
    if (peer.initiator) {
      for (const kind of kinds) pc.addTransceiver(kind, { direction: 'sendrecv' });
      enqueue(peer, () => offer(peer));
    }
    waitForConnection(peer, 12_000);
    return peer;
  }

  function renderScreen() {
    const sharer = room?.guests.find((guest) => guest.id === room.screen);
    const self = Boolean(sharer && sharer.id === socket.id);
    const peer = sharer && !self ? peers.get(sharer.id) : null;
    const stream = self ? display : peer?.screen;
    const track = stream?.getVideoTracks()[0];
    const media = track ? stream : null;
    const audio = Boolean(sharer && !self && room.screenAudio);
    if (screen.srcObject !== media || screenAudioAvailable !== audio) {
      screenPlaybackVersion += 1;
      screenAudioAvailable = audio;
      screenAudioBlocked = false;
      screen.muted = !audio;
      screen.srcObject = media;
      playScreen();
    }
    const connected = !peer || peer.pc.connectionState === 'connected';
    const visible = Boolean(media && connected && !track.muted && track.readyState === 'live' && screen.videoWidth);
    const unavailable = Boolean(sharer && !self && !window.RTCPeerConnection);
    screen.hidden = !media;
    screenStatus.hidden = visible;
    let message = 'Henüz ekran paylaşan yok.';
    if (unavailable) message = 'Bu tarayıcı canlı ekran yayınını desteklemiyor.';
    else if (peer?.stalled) message = 'Yayına bağlanılamadı. Yeniden bağlanmayı dene.';
    else if (peer?.retrying || peer?.pc.connectionState === 'disconnected') message = 'Yayın bağlantısı yenileniyor…';
    else if (sharer) message = 'Yayın görüntüsü bekleniyor…';
    setText(screenStatus, message);
    setText(screenCaption, sharer ? (self ? 'Ekranını paylaşıyorsun.' : sharer.name + ' ekranını paylaşıyor.') +
      (room.screenAudio ? ' Yayın sesi var.' : ' Paylaşım sessiz.') : '');
    screenHelp.hidden = Boolean(sharer);
    enableScreenAudio.hidden = !screenAudioBlocked || !audio;
    retryScreen.hidden = !peer?.stalled;
    share.hidden = Boolean(sharer && !self);
    share.disabled = choosingScreen || !socket.connected;
    setText(share.querySelector('span'), self ? 'Paylaşımı durdur' : 'Ekranı paylaş');
    share.className = self ? 'btn btn-danger' : 'btn btn-primary';
    window.ui.setIcon(share, self ? 'x' : 'screen');
  }

  for (const event of ['loadeddata', 'resize', 'playing', 'emptied']) screen.addEventListener(event, renderScreen);
  enableScreenAudio.addEventListener('click', () => {
    screen.muted = false;
    playScreen();
  });
  retryScreen.addEventListener('click', () => {
    const peer = peers.get(room?.screen);
    if (peer) recoverPeer(peer, true);
  });

  function refresh() {
    const own = room?.guests.find((guest) => guest.id === socket.id);
    for (const [id, peer] of peers) {
      const member = room?.guests.find((guest) => guest.id === id);
      peer.tile.element.hidden = !member?.camera;
      peer.tile.caption.textContent = member?.name ?? '';
      peer.audio.muted = !member?.mic;
    }
    localTile.element.hidden = !own?.camera || !local.camera;
    if (local.camera && localTile.video.srcObject?.getVideoTracks()[0] !== local.camera) {
      attach(localTile.video, new MediaStream([local.camera]), true);
    }

    renderScreen();
    deviceButton(mic, own?.mic, own?.mic ? 'Mikrofonu kapat' : 'Mikrofonu aç', own?.mic ? 'mic' : 'mic-off');
    deviceButton(camera, own?.camera, own?.camera ? 'Kamerayı kapat' : 'Kamerayı aç', own?.camera ? 'camera' : 'camera-off');
  }

  function update(next, servers) {
    room = next;
    if (servers) iceServers = servers;
    if (!room) return;
    if (room.mode !== 'screen' && display) endDisplay(false);
    const owner = room.guests.find((guest) => guest.id === socket.id);
    for (const id of peers.keys()) {
      if (!room.guests.some((guest) => guest.id === id)) closePeer(id);
    }
    if (owner && window.RTCPeerConnection) {
      for (const guest of room.guests) {
        if (guest.id === owner.id || peers.has(guest.id)) continue;
        const shared = room.screen === owner.id || room.screen === guest.id;
        if (shared || owner.mic || owner.camera || guest.mic || guest.camera) connectPeer(guest.id);
      }
    }
    const buffered = pendingSignals.splice(0);
    for (const entry of buffered) receiveSignal(entry.signal, entry.at);
    refresh();
  }

  async function addCandidate(peer, candidate) {
    try { await peer.pc.addIceCandidate(candidate); }
    catch (error) { if (error.name !== 'OperationError') throw error; }
  }

  function candidateMatches(peer, candidate) {
    const remote = peer.pc.remoteDescription;
    if (!remote) return false;
    const fragment = candidate.usernameFragment;
    return !fragment || remote.sdp.split(/\r?\n/).includes('a=ice-ufrag:' + fragment);
  }

  function receiveSignal(signal, at = performance.now()) {
    const { room: code, from, description, candidate, retry } = signal;
    if (performance.now() - at > 5000 || !window.RTCPeerConnection) return;
    if (!room?.guests.some((guest) => guest.id === from) || (code && code !== room.code)) {
      if (code && pendingSignals.length < 64) pendingSignals.push({ signal, at });
      return;
    }
    if (retry) {
      const peer = peers.get(from);
      if (peer?.initiator) recoverPeer(peer, true);
      return;
    }
    const peer = peers.get(from) ?? connectPeer(from);
    enqueue(peer, async () => {
      if (description) {
        if ((description.type === 'offer') === peer.initiator) return;
        if (description.type === 'answer' && peer.pc.signalingState !== 'have-local-offer') return;
        await peer.pc.setRemoteDescription(description);
        for (const pending of peer.candidates.splice(0)) {
          if (candidateMatches(peer, pending)) await addCandidate(peer, pending);
        }
        if (description.type === 'offer') {
          for (const transceiver of peer.pc.getTransceivers()) transceiver.direction = 'sendrecv';
          await bindTracks(peer);
          await peer.pc.setLocalDescription(await peer.pc.createAnswer());
          send(from, { description: peer.pc.localDescription.toJSON() });
        }
        renderScreen();
      } else if (candidate) {
        if (candidateMatches(peer, candidate)) await addCandidate(peer, candidate);
        else if (peer.candidates.length < 64) peer.candidates.push(candidate);
      }
    });
  }
  socket.on('rtc', receiveSignal);

  function updateTracks() {
    for (const peer of peers.values()) enqueue(peer, () => bindTracks(peer));
  }

  async function changeDevice(type, control) {
    if (!room || control.disabled) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent = 'Kamera ve mikrofon için HTTPS veya localhost üzerinden odaya gir.';
      return;
    }
    if (mic.disabled || camera.disabled) return;
    const version = generation;
    const previous = local[type];
    mic.disabled = camera.disabled = true;
    status.textContent = '';
    try {
      if (previous) {
        delete local[type];
        previous.stop();
        updateTracks();
        refresh();
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: type === 'mic' ? { echoCancellation: true, noiseSuppression: true } : false,
          video: type === 'camera' ? { width: { ideal: 640 }, height: { ideal: 360 } } : false,
        });
        const [track] = stream.getTracks();
        if (generation !== version) { track.stop(); return; }
        local[type] = track;
        track.addEventListener('ended', () => {
          if (local[type] !== track) return;
          delete local[type];
          updateTracks();
          refresh();
          request('av-state', { mic: Boolean(local.mic), camera: Boolean(local.camera) });
        }, { once: true });
      }
      const result = await request('av-state', { mic: Boolean(local.mic), camera: Boolean(local.camera) });
      if (generation !== version) return;
      if (result.error) throw new Error(result.error);
    } catch (error) {
      if (generation !== version) return;
      if (!previous) { local[type]?.stop(); delete local[type]; }
      status.textContent = error.name === 'NotAllowedError' ? 'Tarayıcı cihaz erişimine izin vermedi.' :
        error.name === 'NotFoundError' ? 'Uygun mikrofon veya kamera bulunamadı.' : error.message;
    } finally {
      mic.disabled = camera.disabled = false;
      updateTracks();
      refresh();
    }
  }

  function endDisplay(notify) {
    if (!display) return;
    display.getTracks().forEach((track) => track.stop());
    display = null;
    delete local.screenVideo;
    delete local.screenAudio;
    updateTracks();
    if (notify) request('screen-state', false);
    refresh();
  }

  share.addEventListener('click', async () => {
    if (display) { endDisplay(true); return; }
    if (!room || room.screen || room.mode !== 'screen' || choosingScreen) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      status.textContent = 'Ekran paylaşımını destekleyen bir masaüstü tarayıcıda HTTPS veya localhost kullan.';
      return;
    }
    const version = generation;
    const code = room.code;
    choosingScreen = true;
    share.disabled = true;
    status.textContent = '';
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 24, max: 30 } }, audio: true });
      if (version !== generation || room?.code !== code || room.mode !== 'screen') {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      display = stream;
      [local.screenVideo] = stream.getVideoTracks();
      [local.screenAudio] = stream.getAudioTracks();
      if (!local.screenVideo) {
        endDisplay(false);
        status.textContent = 'Paylaşılabilir ekran görüntüsü alınamadı.';
        return;
      }
      local.screenVideo.addEventListener('ended', () => endDisplay(true), { once: true });
      const audioTrack = local.screenAudio;
      audioTrack?.addEventListener('ended', () => {
        if (local.screenAudio !== audioTrack) return;
        delete local.screenAudio;
        updateTracks();
        request('screen-state', { sharing: true, audio: false });
      }, { once: true });
      const result = await request('screen-state', { sharing: true, audio: Boolean(audioTrack) });
      if (version !== generation) return;
      if (result.error) { endDisplay(false); status.textContent = result.error; }
    } catch (error) {
      if (version === generation) status.textContent = error.name === 'NotAllowedError' ? 'Ekran paylaşımı başlatılmadı.' : error.message;
    } finally {
      choosingScreen = false;
      updateTracks();
      refresh();
    }
  });

  mic.addEventListener('click', () => changeDevice('mic', mic));
  camera.addEventListener('click', () => changeDevice('camera', camera));
  retryAudio.addEventListener('click', () => {
    retryAudio.hidden = true;
    tryPlay(screen);
    for (const peer of peers.values()) tryPlay(peer.audio);
  });

  function reset() {
    const stoppedCapture = Boolean(display || local.mic || local.camera);
    generation += 1;
    room = null;
    pendingSignals.length = 0;
    endDisplay(false);
    for (const track of Object.values(local)) track?.stop();
    for (const key of Object.keys(local)) delete local[key];
    for (const id of peers.keys()) closePeer(id);
    attach(localTile.video, null, true);
    status.textContent = '';
    retryAudio.hidden = true;
    refresh();
    return stoppedCapture;
  }

  return { update, reset };
};
