window.createRoomTools = function createRoomTools(socket, request) {
  const $ = (id) => document.getElementById(id);
  const queueForm = $('queue-form');
  const queueList = $('queue-items');
  const queueDetails = $('video-queue');
  const guestsList = $('guests');
  const guestDialog = $('guest-dialog');
  const admission = $('admission-toggle');
  const reactions = $('reactions');
  const chat = $('chat-form');
  const queueSubmit = queueForm.querySelector('button');
  const chatSubmit = chat.querySelector('button');
  let room;
  let queueKey;
  let guestKey;
  let selectedGuest;
  let queuePending = false;
  let moderationPending = false;
  let admissionPending = false;
  let generation = 0;

  const host = () => room?.host === socket.id;
  const selected = () => room?.guests.find(({ id }) => id === selectedGuest);

  function iconButton(iconName, action, accessibleName, disabled = false) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'ctl';
    control.dataset.action = action;
    control.setAttribute('aria-label', accessibleName);
    control.title = accessibleName;
    control.append(window.ui.icon(iconName));
    control.disabled = disabled;
    return control;
  }

  function renderQueue() {
    const key = JSON.stringify([room.queue, host(), room.mode === 'screen']);
    if (key === queueKey) return;
    queueKey = key;
    const focused = queueList.contains(document.activeElement) ? document.activeElement : null;
    const focusedRow = focused?.closest('li')?.dataset.id;
    $('queue-count').textContent = room.queue.length;
    $('queue-hint').textContent = room.mode === 'screen'
      ? 'Ekran yayını sürerken video önerebilirsin. Öneriyi açmak için bir video moduna geç.'
      : 'Odadaki herkes video önerebilir. Videoyu oda sahibi oynatıcıya alır.';
    $('queue-empty').hidden = room.queue.length > 0;
    queueList.replaceChildren(...room.queue.map(({ id, title, provider, by }, index) => {
      const row = document.createElement('li');
      row.dataset.id = id;
      const details = document.createElement('div');
      const heading = document.createElement('strong');
      const subtitle = document.createElement('p');
      heading.textContent = title;
      subtitle.textContent = provider + ' · Öneren ' + by;
      details.append(heading, subtitle);
      row.append(details);
      if (host()) {
        const controls = document.createElement('div');
        controls.className = 'queue-actions';
        controls.append(
          iconButton('play', 'load', title + ' videosunu oynatıcıya al', room.mode === 'screen'),
          iconButton('up', 'up', title + ' videosunu yukarı taşı', index === 0),
          iconButton('down', 'down', title + ' videosunu aşağı taşı', index === room.queue.length - 1),
          iconButton('trash', 'remove', title + ' videosunu sıradan kaldır'),
        );
        row.append(controls);
      }
      return row;
    }));
    if (focused) {
      const row = [...queueList.children].find(({ dataset }) => dataset.id === focusedRow);
      const equivalent = [...(row?.querySelectorAll('button') ?? [])].find((control) => control.dataset.action === focused.dataset.action && !control.disabled);
      const next = equivalent ?? row?.querySelector('button:not(:disabled)') ?? queueDetails.querySelector('summary');
      next.focus({ preventScroll: true });
    }
  }

  function renderGuests() {
    const key = JSON.stringify([room.host, socket.id, room.guests]);
    if (key === guestKey) return;
    guestKey = key;
    const focusedGuest = guestsList.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    guestsList.replaceChildren(...room.guests.map((guest) => {
      const row = document.createElement('li');
      row.className = 'guest';
      const info = document.createElement('div');
      info.className = 'guest-info';
      const name = document.createElement('span');
      name.className = 'guest-name';
      const label = document.createElement('span');
      label.textContent = guest.name + (guest.id === socket.id ? ' (sen)' : '');
      name.append(label);
      if (guest.id === room.host) name.append(window.ui.icon('crown'));
      const details = [guest.id === room.host ? 'Oda sahibi' : 'Katılımcı'];
      if (guest.chatMuted) details.push('Yazılı etkileşim kapalı');
      const sub = document.createElement('span');
      sub.className = 'guest-sub';
      sub.textContent = details.join(' · ');
      info.append(name, sub);
      const status = document.createElement('span');
      status.className = 'guest-status';
      const mic = window.ui.icon(guest.mic ? 'mic' : 'mic-off', 'icon' + (guest.mic ? ' on' : ''));
      const camera = window.ui.icon(guest.camera ? 'camera' : 'camera-off', 'icon' + (guest.camera ? ' on' : ''));
      status.append(mic, camera);
      const state = document.createElement('span');
      state.className = 'sr-only';
      state.textContent = (guest.mic ? 'Mikrofon açık' : 'Mikrofon kapalı') + ', ' + (guest.camera ? 'kamera açık' : 'kamera kapalı');
      status.append(state);
      row.append(window.ui.avatar(guest.name, guest.key ?? guest.id), info, status);
      if (host() && guest.id !== socket.id) {
        const manage = iconButton('more', 'manage', guest.name + ' kişisini yönet');
        manage.dataset.id = guest.id;
        row.append(manage);
      }
      return row;
    }));
    if (focusedGuest) {
      const next = [...guestsList.querySelectorAll('button')].find((control) => control.dataset.id === focusedGuest);
      (next ?? admission).focus({ preventScroll: true });
    }
  }

  function renderDialog() {
    const guest = selected();
    if (!host() || !guest) {
      if (guestDialog.open) guestDialog.close();
      return;
    }
    $('guest-dialog-name').textContent = guest.name;
    window.ui.paintAvatar($('guest-dialog-avatar'), guest.name, guest.key ?? guest.id);
    const mute = $('guest-mute');
    mute.textContent = guest.chatMuted ? 'Yazılı etkileşimi geri aç' : 'Yazılı etkileşimi duraklat';
    mute.dataset.action = guest.chatMuted ? 'restore-chat' : 'mute-chat';
    for (const control of guestDialog.querySelectorAll('[data-action]')) control.disabled = moderationPending;
  }

  function update(next) {
    room = next.queue ? next : { ...next, queue: [] };
    renderQueue();
    renderGuests();
    renderDialog();
    const muted = room.guests.find(({ id }) => id === socket.id)?.chatMuted ?? false;
    chat.elements.message.disabled = muted;
    chatSubmit.disabled = muted || Boolean(chat.dataset.sending);
    queueForm.elements.url.disabled = muted;
    queueSubmit.disabled = muted || queuePending;
    for (const control of reactions.querySelectorAll('button')) control.disabled = muted;
    $('chat-muted').hidden = !muted;
    admission.hidden = !host();
    admission.disabled = admissionPending;
    admission.textContent = room.admissionPaused ? 'Katılımı yeniden aç' : 'Katılımı duraklat';
  }

  $('queue-jump').addEventListener('click', () => { queueDetails.open = true; });

  queueForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (queuePending) return;
    const current = generation;
    queuePending = true;
    queueSubmit.disabled = true;
    const result = await request('queue-add', { url: queueForm.elements.url.value.trim() });
    if (generation !== current || !room) return;
    queuePending = false;
    update(room);
    $('queue-note').textContent = result.error ?? 'Video sıraya eklendi.';
    if (!result.error) queueForm.reset();
  });

  queueList.addEventListener('click', async (event) => {
    const control = event.target.closest('button');
    const row = control?.closest('li');
    if (!row || !host()) return;
    const current = generation;
    control.disabled = true;
    const result = await request('queue-edit', { id: row.dataset.id, action: control.dataset.action });
    if (generation !== current) return;
    control.disabled = false;
    $('queue-note').textContent = result.error ?? (control.dataset.action === 'load' ? 'Video oynatıcıya alındı.' : '');
  });

  guestsList.addEventListener('click', (event) => {
    const control = event.target.closest('button');
    if (!control || !host()) return;
    selectedGuest = control.dataset.id;
    $('guest-dialog-error').textContent = '';
    renderDialog();
    if (selected()) guestDialog.showModal();
  });

  guestDialog.addEventListener('close', () => {
    const button = [...guestsList.querySelectorAll('button')].find((control) => control.dataset.id === selectedGuest);
    const focus = button ?? (host() ? admission : $('invite'));
    if (room) focus.focus({ preventScroll: true });
    selectedGuest = null;
  });

  guestDialog.addEventListener('click', async (event) => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action || !host() || !selected() || moderationPending) return;
    const current = generation;
    moderationPending = true;
    renderDialog();
    const result = await request('moderate', { id: selectedGuest, action });
    if (generation !== current) return;
    moderationPending = false;
    if (result.error) $('guest-dialog-error').textContent = result.error;
    else if (guestDialog.open) guestDialog.close();
    renderDialog();
  });

  admission.addEventListener('click', async () => {
    if (!host() || admissionPending) return;
    const current = generation;
    admissionPending = true;
    admission.disabled = true;
    const result = await request('admission', !room.admissionPaused);
    if (generation !== current) return;
    admissionPending = false;
    admission.disabled = false;
    $('admission-note').textContent = result.error ?? (room.admissionPaused ? 'Yeni katılımlar duraklatıldı.' : 'Yeni katılımlar açık.');
  });

  function reset() {
    generation += 1;
    room = null;
    queueKey = null;
    guestKey = null;
    selectedGuest = null;
    queuePending = moderationPending = admissionPending = false;
    queueDetails.open = false;
    queueForm.reset();
    $('queue-note').textContent = '';
    $('admission-note').textContent = '';
    if (guestDialog.open) guestDialog.close();
  }

  return { update, reset };
};
