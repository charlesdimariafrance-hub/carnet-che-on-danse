import { t } from './i18n.js?v=abonnements';
const directory = 'accueil/selection/';
const frames = [
  { video: 'rigodon', position: '58% 49%' },
  { image: 'danseurs', position: '72% 53%', pan: 'vertical' },
  { video: '164003', position: '38% 26%' },
  { image: 'musiciens', position: '66% 28%', pan: 'vertical' },
  { image: 'france', fullMap: true },
  { video: 'basaltiques', position: '58% 46%' },
  { image: 'musicien', position: '60% 23%', pan: 'horizontal' },
  { image: 'pont-aven', position: '53% 61%', pan: 'vertical' },
  { image: 'bal', position: '55% 39%', pan: 'vertical' },
  { image: 'costumes', position: '50% 53%', pan: 'vertical' },
  { image: 'boucher', position: '64% 59%', pan: 'vertical' },
  { image: 'le-pouldu', position: '44% 76%', pan: 'horizontal' },
];
const stillDuration = 4600;
const fadeDuration = 680;

export function mountHero(root) {
  const media = root.querySelector('.gate-media');
  const motionButton = root.querySelector('.gate-motion');
  const kicker = root.querySelector('.gate-intro .kicker');
  const sample = kicker && document.createElement('canvas');
  if (sample) {
    sample.width = 24;
    sample.height = 5;
  }
  const sampler = sample?.getContext('2d', { willReadFrequently: true });
  const kickerText = kicker && document.createRange();
  kickerText?.selectNodeContents(kicker);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const listeners = new AbortController();
  const eventOptions = { signal: listeners.signal };
  let current = media.firstElementChild;
  let nextIndex = 0;
  let timer;
  let contrastTimer;
  let loading = false;
  let visible = false;
  let manual;

  const wantsMotion = () => manual ?? (!reducedMotion.matches && !connection?.saveData);
  const running = () => !listeners.signal.aborted && wantsMotion() && visible && !document.hidden;

  function refreshKicker() {
    if (!sampler || document.hidden || !kicker.getClientRects().length) return;
    const source = current.querySelector('img') || current;
    const width = source.videoWidth || source.naturalWidth;
    const height = source.videoHeight || source.naturalHeight;
    if (!width || !height) return;
    const box = source.getBoundingClientRect();
    const caption = kickerText.getBoundingClientRect();
    const hero = media.getBoundingClientRect();
    if (!box.width || !box.height || !caption.width || !caption.height || !hero.width) return;
    const style = getComputedStyle(source);
    const fit = style.objectFit === 'contain' ? Math.min : Math.max;
    const scale = fit(box.width / width, box.height / height);
    const [x, y] = style.objectPosition.split(' ').map(value => (parseFloat(value) || 0) / 100);
    const left = box.left + (box.width - width * scale) * x;
    const top = box.top + (box.height - height * scale) * y;
    const matte = [24, 35, 58];
    try {
      sampler.fillStyle = '#18233A';
      sampler.fillRect(0, 0, sample.width, sample.height);
      sampler.drawImage(source, (caption.left - left) / scale, (caption.top - top) / scale,
        caption.width / scale, caption.height / scale, 0, 0, sample.width, sample.height);
      const { data } = sampler.getImageData(0, 0, sample.width, sample.height);
      let light = 0;
      for (let i = 0; i < data.length; i += 4) {
        const column = (i / 4) % sample.width;
        const row = Math.floor(i / 4 / sample.width);
        const dx = (caption.left + (column + .5) * caption.width / sample.width - hero.left) / hero.width;
        const dy = (caption.top + (row + .5) * caption.height / sample.height - hero.top) / hero.height;
        // Match the left and bottom gradients in the hero overlay.
        const side = dx < .37 ? (179 + (96 - 179) * dx / .37) / 255 : 96 / 255 * Math.max(0, (.7 - dx) / .33);
        const bottom = 158 / 255 * Math.max(0, (dy - .48) / .52);
        const shade = 1 - (1 - side) * (1 - bottom);
        const [r, g, b] = matte.map((base, channel) => {
          const value = (data[i + channel] * (1 - shade) + base * shade) / 255;
          return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
        });
        if (.2126 * r + .7152 * g + .0722 * b > .22) light++;
      }
      const threshold = kicker.classList.contains('gate-kicker-dark') ? .72 : .82;
      kicker.classList.toggle('gate-kicker-dark', light >= sample.width * sample.height * threshold);
    } catch {
      kicker.classList.remove('gate-kicker-dark');
    }
  }

  function schedule(delay = stillDuration) {
    clearTimeout(timer);
    if (running()) timer = window.setTimeout(advance, delay);
  }

  function show(layer) {
    const previous = current;
    current = layer;
    if (layer.parentElement !== media) media.append(layer);
    layer.getBoundingClientRect();
    layer.classList.add('gate-current');
    window.setTimeout(() => {
      if (previous instanceof HTMLVideoElement) previous.pause();
      previous.remove();
      if (current === layer) refreshKicker();
    }, fadeDuration);
  }

  async function advance() {
    if (!running() || loading) return;
    loading = true;
    const frame = frames[nextIndex];
    nextIndex = (nextIndex + 1) % frames.length;
    const layer = document.createElement(frame.video ? 'video' : frame.fullMap ? 'div' : 'img');
    layer.className = 'gate-image';
    if (frame.position) layer.style.setProperty('--gate-position', frame.position);
    let displayed = false;
    try {
      if (frame.video) {
        layer.muted = true;
        layer.playsInline = true;
        layer.preload = 'none';
        layer.addEventListener('ended', () => {
          if (current === layer) schedule(0);
        }, { once: true });
        layer.addEventListener('error', () => {
          if (current === layer) schedule(0);
        }, { once: true });
        layer.src = directory + frame.video + '.mp4';
        media.append(layer);
        await layer.play();
      } else {
        const image = frame.fullMap ? new Image() : layer;
        image.alt = '';
        image.src = directory + frame.image + '.webp';
        await image.decode();
        if (frame.fullMap) {
          layer.classList.add('gate-map');
          layer.style.setProperty('--gate-map-image', `url("${image.src}")`);
          layer.append(image);
        }
        if (frame.pan) layer.classList.add('gate-pan-' + frame.pan);
      }
      if (running()) {
        show(layer);
        displayed = true;
      }
    } catch {
      // Continue the slideshow when a single file cannot be played.
    } finally {
      loading = false;
      if (!displayed) {
        if (frame.video) layer.pause();
        layer.remove();
        if (!running()) nextIndex = (nextIndex + frames.length - 1) % frames.length;
      }
      if (!displayed || !frame.video) schedule(displayed ? stillDuration : 300);
    }
  }

  function labelMotion() {
    motionButton.setAttribute('aria-label',wantsMotion()?t('Mettre le fond animé en pause'):t('Relancer le fond animé'));
  }

  function sync() {
    const enabled = wantsMotion();
    labelMotion();
    motionButton.classList.toggle('gate-paused', !enabled);
    media.classList.toggle('gate-still', !running());
    clearTimeout(timer);
    clearInterval(contrastTimer);
    refreshKicker();
    if (!running()) {
      media.querySelectorAll('video').forEach(video => video.pause());
      return;
    }
    if (kicker) contrastTimer = window.setInterval(refreshKicker, 500);
    if (loading) return;
    if (current instanceof HTMLVideoElement && !current.ended) {
      current.play().catch(() => schedule(0));
    } else {
      schedule(current instanceof HTMLVideoElement || nextIndex === 0 ? 0 : stillDuration);
    }
  }

  if (kicker) {
    current.addEventListener('load', refreshKicker, { once: true, signal: listeners.signal });
    window.addEventListener('resize', refreshKicker, eventOptions);
  }
  motionButton.hidden = false;
  motionButton.addEventListener('click', () => {
    manual = !wantsMotion();
    sync();
  }, eventOptions);
  reducedMotion.addEventListener('change', () => {
    manual = undefined;
    sync();
  }, eventOptions);
  connection?.addEventListener?.('change', sync, eventOptions);
  document.addEventListener('visibilitychange', sync, eventOptions);
  document.addEventListener('che-language', labelMotion, eventOptions);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .15;
    sync();
  }, { threshold: .15 });
  observer.observe(media);
  sync();

  return () => {
    listeners.abort();
    observer.disconnect();
    clearTimeout(timer);
    clearInterval(contrastTimer);
    media.querySelectorAll('video').forEach(video => video.pause());
  };
}
