window.createRoomMedia = function createRoomMedia(socket, request) {
  const roles = ['mic', 'camera', 'screenVideo', 'screenAudio'];
  const kinds = ['audio', 'video', 'video', 'audio'];
  const peers = new Map();
  const local = {};
  const screen = document.getElementById('screen-video');
  const screenStatus = document.getElementById('screen-status');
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

  function send(to, signal) {
    if (socket.connected) socket.emit('rtc', { to, ...signal });
  }

  function closePeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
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
    await bindTracks(peer);
    if (peer.pc.signalingState !== 'stable') return;
    const description = await peer.pc.createOffer({ iceRestart: restart });
    await peer.pc.setLocalDescription(description);
    send(peer.id, { description: peer.pc.localDescription.toJSON() });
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
      initiator: socket.id < id, restarted: false,
    };
    peers.set(id, peer);

    pc.onicecandidate = ({ candidate }) => { if (candidate) send(id, { candidate: candidate.toJSON() }); };
    pc.ontrack = ({ transceiver, track }) => {
      const index = pc.getTransceivers().indexOf(transceiver);
      const media = index === 0 ? peer.voice : index === 1 ? peer.camera : peer.screen;
      media.addTrack(track);
      if (index === 0) { attach(audio, media); tryPlay(audio); }
      if (index === 1) { attach(tile.video, media, true); tryPlay(tile.video); }
      refresh();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && peer.initiator && !peer.restarted) {
        peer.restarted = true;
        enqueue(peer, () => offer(peer, true));
      } else if (pc.connectionState === 'failed') {
        status.textContent = 'Bağlantı kurulamadı. Farklı ağlarda sunucunun TURN ayarını kontrol et.';
      }
    };
    if (peer.initiator) {
      for (const kind of kinds) pc.addTransceiver(kind, { direction: 'sendrecv' });
      enqueue(peer, () => offer(peer));
    }
    return peer;
  }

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

    const sharer = room?.guests.find((guest) => guest.id === room.screen);
    const stream = sharer?.id === socket.id ? display : peers.get(sharer?.id)?.screen;
    const hasVideo = Boolean(stream?.getVideoTracks().length);
    attach(screen, hasVideo ? stream : null, sharer?.id === socket.id);
    screen.hidden = !hasVideo;
    screenStatus.hidden = hasVideo;
    screenStatus.textContent = sharer ? sharer.name + ' ekranını paylaşıyor. Görüntü bekleniyor…' : 'Henüz ekran paylaşan yok.';
    share.disabled = choosingScreen || Boolean(sharer && sharer.id !== socket.id);
    share.textContent = sharer?.id === socket.id ? 'Paylaşımı durdur' : 'Ekranı paylaş';
    mic.textContent = own?.mic ? 'Mikrofonu kapat' : 'Mikrofonu aç';
    camera.textContent = own?.camera ? 'Kamerayı kapat' : 'Kamerayı aç';
    mic.setAttribute('aria-pressed', String(own?.mic ?? false));
    camera.setAttribute('aria-pressed', String(own?.camera ?? false));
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
    refresh();
  }

  socket.on('rtc', ({ from, description, candidate }) => {
    if (!room?.guests.some((guest) => guest.id === from) || !window.RTCPeerConnection) return;
    const peer = peers.get(from) ?? connectPeer(from);
    enqueue(peer, async () => {
      if (description) {
        if ((description.type === 'offer') === peer.initiator) return;
        await peer.pc.setRemoteDescription(description);
        for (const pending of peer.candidates.splice(0)) await peer.pc.addIceCandidate(pending);
        if (description.type === 'offer') {
          for (const transceiver of peer.pc.getTransceivers()) transceiver.direction = 'sendrecv';
          await bindTracks(peer);
          await peer.pc.setLocalDescription(await peer.pc.createAnswer());
          send(from, { description: peer.pc.localDescription.toJSON() });
        }
      } else if (candidate) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(candidate);
        else peer.candidates.push(candidate);
      }
    });
  });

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
      if (previous) delete local[type];
      else {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: type === 'mic' ? { echoCancellation: true, noiseSuppression: true } : false,
          video: type === 'camera' ? { width: { ideal: 640 }, height: { ideal: 360 } } : false,
        });
        const [track] = stream.getTracks();
        if (generation !== version) { track.stop(); return; }
        local[type] = track;
        track.addEventListener('ended', () => {
          if (local[type] === track) changeDevice(type, control);
        });
      }
      const result = await request('av-state', { mic: Boolean(local.mic), camera: Boolean(local.camera) });
      if (generation !== version) { previous?.stop(); return; }
      if (result.error) throw new Error(result.error);
      previous?.stop();
    } catch (error) {
      if (generation !== version) { previous?.stop(); return; }
      if (previous) local[type] = previous;
      else { local[type]?.stop(); delete local[type]; }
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
      local.screenVideo.addEventListener('ended', () => endDisplay(true), { once: true });
      const result = await request('screen-state', true);
      if (version !== generation) return;
      if (result.error) { endDisplay(false); status.textContent = result.error; }
      else if (!local.screenAudio) status.textContent = 'Ekran paylaşılıyor. Ses için paylaşım penceresinde sekme sesini seçebilirsin.';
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
    generation += 1;
    room = null;
    endDisplay(false);
    for (const track of Object.values(local)) track?.stop();
    for (const key of Object.keys(local)) delete local[key];
    for (const id of peers.keys()) closePeer(id);
    attach(localTile.video, null, true);
    status.textContent = '';
    retryAudio.hidden = true;
    refresh();
  }

  return { update, reset };
};
