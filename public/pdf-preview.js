const root = new URL('./pdfjs/', import.meta.url);
const asset = path => new URL(path, root).href;

export async function showPdfPreview(preview, source, { make, button, t, signal, title }) {
  const pdfjs = await import(asset('pdf.min.mjs'));
  if (signal.aborted) return;
  pdfjs.GlobalWorkerOptions.workerSrc = asset('pdf.worker.min.mjs');

  const task = pdfjs.getDocument({
    ...source,
    cMapUrl: asset('cmaps/'),
    cMapPacked: true,
    iccUrl: asset('iccs/'),
    standardFontDataUrl: asset('standard_fonts/'),
    wasmUrl: asset('wasm/'),
    isEvalSupported: false,
  });
  let rendering;
  function stop() {
    rendering?.cancel();
    void task.destroy().catch(() => {});
  }
  signal.addEventListener('abort', stop, { once: true });

  try {
    const document = await task.promise;
    if (signal.aborted) return;

    const canvas = make('canvas');
    const count = make('output', { 'aria-live': 'polite' });
    const status = make('p', { class: 'note', role: 'status', hidden: true });
    let current = 1;
    const previous = button(t('Page précédente'), () => void go(current - 1), { disabled: true });
    const next = button(t('Page suivante'), () => void go(current + 1), { disabled: true });
    const navigation = make('div', { class: 'tools pdf-navigation', hidden: document.numPages < 2 },
      previous, count, next);
    preview.replaceChildren(navigation, status, canvas);

    async function go(number) {
      previous.disabled = next.disabled = true;
      status.hidden = true;
      try {
        const page = await document.getPage(number);
        if (signal.aborted) return;
        const size = page.getViewport({ scale: 1 });
        const width = Math.min(1800, Math.max(900, preview.clientWidth * (window.devicePixelRatio || 1)));
        const viewport = page.getViewport({ scale: Math.min(width / size.width, 2200 / size.height) });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        canvas.hidden = false;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', title + ' · ' + number + ' / ' + document.numPages);
        rendering = page.render({ canvas, viewport });
        await rendering.promise;
        page.cleanup();
        current = number;
        count.textContent = current + ' / ' + document.numPages;
      } catch (error) {
        if (signal.aborted) return;
        canvas.hidden = true;
        status.hidden = false;
        status.textContent = t('Aperçu du PDF indisponible. Ouvre ou télécharge le document.');
      } finally {
        rendering = null;
        previous.disabled = current <= 1;
        next.disabled = current >= document.numPages;
      }
    }

    await go(1);
  } catch (error) {
    if (!signal.aborted) {
      signal.removeEventListener('abort', stop);
      stop();
      throw error;
    }
  }
}
