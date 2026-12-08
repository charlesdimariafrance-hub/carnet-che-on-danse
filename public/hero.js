const media = document.querySelector('.gate-media');
const motionButton = document.querySelector('.gate-motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;
const directory = 'accueil/selection/';
const frames = [
  { video: 'wa0017' },
  { image: 'danseurs', pan: 'vertical' },
  { video: '164003' },
  { image: 'musiciens', pan: 'vertical' },
  { video: '170110' },
  { image: 'france', pan: 'vertical', contain: true },
  { video: 'menez-meur' },
  { image: 'musicien', pan: 'horizontal', contain: true },
  { image: 'pont-aven', pan: 'vertical' },
  { image: 'bal', pan: 'vertical' },
  { image: 'costumes', pan: 'vertical' },
  { image: 'boucher', pan: 'vertical' },
  { image: 'le-pouldu', pan: 'horizontal', contain: true },
];
const stillDuration = 4600;
const fadeDuration = 680;

let current = media.firstElementChild;
let nextIndex = 0;
let timer;
let loading = false;
let visible = false;
let manual;

const wantsMotion = () => manual ?? (!reducedMotion.matches && !connection?.saveData);
const running = () => wantsMotion() && visible && !document.hidden;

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
  previous.classList.remove('gate-current');
  window.setTimeout(() => {
    if (previous instanceof HTMLVideoElement) previous.pause();
    previous.remove();
  }, fadeDuration);
}

async function advance() {
  if (!running() || loading) return;
  loading = true;
  const frame = frames[nextIndex];
  nextIndex = (nextIndex + 1) % frames.length;
  const layer = frame.video ? document.createElement('video') : new Image();
  layer.className = 'gate-image';
  let displayed = false;
  try {
    if (frame.video) {
      layer.muted = true;
      layer.playsInline = true;
      layer.preload = 'none';
      layer.classList.add('gate-video');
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
      layer.alt = '';
      layer.classList.add('gate-pan-' + frame.pan);
      if (frame.contain) layer.classList.add('gate-contained');
      layer.src = directory + frame.image + '.webp';
      await layer.decode();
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

function sync() {
  const enabled = wantsMotion();
  motionButton.setAttribute('aria-label', enabled ? 'Mettre le fond animé en pause' : 'Relancer le fond animé');
  motionButton.classList.toggle('gate-paused', !enabled);
  media.classList.toggle('gate-still', !running());
  clearTimeout(timer);
  if (!running()) {
    media.querySelectorAll('video').forEach(video => video.pause());
    return;
  }
  if (loading) return;
  if (current instanceof HTMLVideoElement && !current.ended) {
    current.play().catch(() => schedule(0));
  } else {
    schedule(current instanceof HTMLVideoElement || nextIndex === 0 ? 0 : stillDuration);
  }
}

motionButton.hidden = false;
motionButton.addEventListener('click', () => {
  manual = !wantsMotion();
  sync();
});
reducedMotion.addEventListener('change', () => {
  manual = undefined;
  sync();
});
connection?.addEventListener?.('change', sync);
document.addEventListener('visibilitychange', sync);
const observer = new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= .15;
  sync();
}, { threshold: .15 });
observer.observe(media);
sync();
