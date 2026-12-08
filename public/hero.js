const media = document.querySelector('.gate-media');
const motionButton = document.querySelector('.gate-motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;
const directory = 'accueil/selection/';
const frames = [
  { video: 'wa0017', position: 'center 44%' },
  { image: 'danseurs', position: '72% 53%', pan: 'vertical' },
  { video: '164003', position: '38% 26%' },
  { image: 'musiciens', position: '66% 28%', pan: 'vertical' },
  { video: '170110', position: '62% 51%' },
  { image: 'france', fullMap: true },
  { video: 'menez-meur', position: '57% 48%' },
  { image: 'musicien', position: '60% 23%', pan: 'horizontal' },
  { image: 'pont-aven', position: '53% 61%', pan: 'vertical' },
  { image: 'bal', position: '55% 39%', pan: 'vertical' },
  { image: 'costumes', position: '50% 53%', pan: 'vertical' },
  { image: 'boucher', position: '64% 59%', pan: 'vertical' },
  { image: 'le-pouldu', position: '44% 76%', pan: 'horizontal' },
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
