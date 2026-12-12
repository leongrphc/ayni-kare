// Shared UI helpers: icons, avatars and toasts.
window.ui = (() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const palette = ['#ff6b4a', '#f5c451', '#3dd68c', '#5cc8ff', '#a78bfa', '#f472b6', '#2dd4bf', '#fb923c'];

  function icon(name, className = 'icon') {
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svgNS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.append(use);
    return svg;
  }

  function setIcon(element, name) {
    const use = element.querySelector('svg use');
    if (use && use.getAttribute('href') !== '#i-' + name) use.setAttribute('href', '#i-' + name);
  }

  function hash(value) {
    let result = 0;
    for (const character of String(value)) result = (result * 31 + character.codePointAt(0)) >>> 0;
    return result;
  }

  function initials(name) {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : (parts[0] ?? '?').slice(0, 2);
    return [...letters].slice(0, 2).join('').toLocaleUpperCase('tr-TR');
  }

  function color(seed) {
    return palette[hash(seed) % palette.length];
  }

  function avatar(name, seed = name, className = 'avatar') {
    const element = document.createElement('span');
    element.className = className;
    element.setAttribute('aria-hidden', 'true');
    paintAvatar(element, name, seed);
    return element;
  }

  function paintAvatar(element, name, seed = name) {
    element.textContent = initials(name);
    element.style.setProperty('--avatar', color(seed));
  }

  const toastRegion = () => document.getElementById('toasts');
  function toast(message, tone = 'info', duration = 3800) {
    const region = toastRegion();
    if (!region) return;
    const element = document.createElement('div');
    element.className = 'toast toast-' + tone;
    const names = { success: 'check', danger: 'alert', warning: 'alert', info: 'sparkle' };
    element.append(icon(names[tone] ?? 'sparkle'));
    const text = document.createElement('p');
    text.textContent = message;
    element.append(text);
    region.append(element);
    while (region.children.length > 4) region.firstElementChild.remove();
    setTimeout(() => {
      element.classList.add('leaving');
      setTimeout(() => element.remove(), 250);
    }, duration);
  }

  return { icon, setIcon, avatar, paintAvatar, initials, color, toast };
})();
