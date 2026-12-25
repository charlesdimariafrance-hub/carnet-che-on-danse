/* Langues du site : français (de base), anglais, espagnol.
   Le choix est gardé dans localStorage « choreo.lang » (la même clé que l'atelier), donc il vaut pour toutes les pages.
   - Langue.mots({ 'texte français': ['English', 'Español'] }) : textes affichés (les {x} sont des valeurs variables).
   - Langue.bulles({ 'texte espagnol de la bulle': ['Français', 'English'] }) : les bulles « Español: … » suivent la langue.
   - Langue.tr('texte français', { x: … }) : pour les messages (confirm, alert, prompt).
   - Les blocs <… data-lang-block="en"> ne s'affichent que dans leur langue (ex. le guide).
   - Touche F2 : langue suivante. */
(function () {
  const KEY = 'choreo.lang', LANGS = ['fr', 'en', 'es'];
  let lang = 'fr';
  try { const l = localStorage.getItem(KEY); if (LANGS.includes(l)) lang = l; } catch (_) {}

  const MOTS = new Map(), PAT = [], BUL = new Map(), listeners = [];
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const fill = (s, v) => { if (v) for (const k in v) s = s.split('{' + k + '}').join(v[k]); return s; };
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function mots(o) {
    for (const k in o) {
      const key = norm(k);
      if (/\{\w+\}/.test(key)) {
        const names = [];
        const src = reEsc(key).replace(/\\\{(\w+)\\\}/g, (_, n) => { names.push(n); return '(.+?)'; });
        PAT.push({ re: new RegExp('^' + src + '$'), names, out: o[k] });
      }
      MOTS.set(key, o[k]);
    }
    if (lang !== 'fr' && document.body) tout();
  }
  function bulles(o) { for (const k in o) BUL.set(norm(k), o[k]); if (lang !== 'fr' && document.body) tout(); }

  const idx = () => (lang === 'en' ? 0 : 1);
  /* traduit un texte français ; null si inconnu */
  function trouve(fr) {
    const key = norm(fr); if (!key) return null;
    const m = MOTS.get(key); if (m) return m[idx()];
    for (const p of PAT) {
      const r = p.re.exec(key); if (!r) continue;
      const v = {}; p.names.forEach((n, i) => { const x = r[i + 1]; const t = MOTS.get(x); v[n] = t ? t[idx()] : x; });
      return fill(p.out[idx()], v);
    }
    return null;
  }
  function tr(fr, vars) {
    if (lang === 'fr') return fill(fr, vars);
    const m = MOTS.get(norm(fr));
    return fill(m ? m[idx()] : (trouve(fr) ?? fr), vars);
  }
  /* une bulle : « Español: … » ou « texte français — Español: … » ou texte français seul */
  function bulle(t) {
    const i = t.indexOf('Español:');
    if (i >= 0) {
      const es = t.slice(i + 8).trim(), fr = t.slice(0, i).replace(/[\s—–-]+$/, '').trim(), b = BUL.get(norm(es));
      if (lang === 'es') return es;
      if (lang === 'fr') return (b && b[0]) || fr || t;
      return (b && b[1]) || (fr && trouve(fr)) || t;
    }
    return lang === 'fr' ? t : (trouve(t) ?? t);
  }

  /* ---------- application à la page ---------- */
  const T0 = new WeakMap(), A0 = new WeakMap(), ATTRS = ['title', 'placeholder', 'aria-label'];
  const libre = el => !el || !el.closest || !el.closest('script,style,textarea,[data-lang-block],[translate="no"],[contenteditable="true"]');
  function texte(n) {
    if (!libre(n.parentElement)) return;
    const cur = n.nodeValue; let r = T0.get(n);
    if (!r || cur !== r.w) { if (lang === 'fr') { if (r) T0.delete(n); return; } r = { o: cur }; T0.set(n, r); }
    let out = r.o;
    if (lang !== 'fr') { const t = trouve(r.o); if (t != null) { const m = /^(\s*)[\s\S]*?(\s*)$/.exec(r.o); out = m[1] + t + m[2]; } }
    r.w = out; if (cur !== out) n.nodeValue = out;
  }
  function attr(el, a) {
    if (!el.hasAttribute(a) || !libre(el.parentElement || el)) return;
    const cur = el.getAttribute(a); let m = A0.get(el); if (!m) { m = {}; A0.set(el, m); }
    let r = m[a];
    if (!r || cur !== r.w) { r = { o: cur }; m[a] = r; }
    const out = a === 'title' ? bulle(r.o) : (lang === 'fr' ? r.o : (trouve(r.o) ?? r.o));
    r.w = out; if (cur !== out) el.setAttribute(a, out);
  }
  function walk(root) {
    if (root.nodeType === 3) return texte(root);
    if (root.nodeType !== 1) return;
    ATTRS.forEach(a => attr(root, a));
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) texte(n); else ATTRS.forEach(a => attr(n, a)); }
  }
  function tout() {
    document.documentElement.setAttribute('data-langue', lang);
    document.documentElement.lang = lang;
    walk(document.documentElement);
    document.querySelectorAll('[data-lang-pick]').forEach(b => b.classList.toggle('on', b.dataset.langPick === lang));
  }
  new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'characterData') texte(r.target);
      else if (r.type === 'attributes') attr(r.target, r.attributeName);
      else r.addedNodes.forEach(walk);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

  const css = document.createElement('style');
  css.textContent = LANGS.map(l => `html:not([data-langue="${l}"]) [data-lang-block="${l}"]{display:none!important}`).join('\n');
  document.head.appendChild(css);
  document.documentElement.setAttribute('data-langue', lang);

  function set(l) {
    if (!LANGS.includes(l) || l === lang) return;
    lang = l; try { localStorage.setItem(KEY, l); } catch (_) {}
    tout(); listeners.forEach(f => { try { f(l); } catch (_) {} });
  }
  /* boutons FR · EN · ES (pour les pages qui n'en ont pas) */
  function boutons(box, cls) {
    const B = { fr: ['FR', 'Français'], en: ['EN', 'English'], es: ['ES', 'Español'] };
    LANGS.forEach(l => {
      const b = document.createElement('button'); b.type = 'button'; b.className = cls || ''; b.dataset.langPick = l;
      b.textContent = B[l][0]; b.setAttribute('translate', 'no'); b.title = B[l][1] + ' (F2)';
      b.onclick = () => set(l); box.appendChild(b);
    });
    tout();
  }
  addEventListener('keydown', e => {
    if (e.key !== 'F2' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const next = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
    const b = document.querySelector(`.lang button[data-lang="${next}"]`);   // l'atelier a ses propres boutons
    if (b) b.click(); else set(next);
  }, true);
  document.addEventListener('DOMContentLoaded', () => { if (lang !== 'fr') tout(); });

  /* les touches s'écrivent autrement selon la langue */
  mots({
    'Entrée': ['Enter', 'Intro'], 'Échap': ['Esc', 'Esc'], 'Suppr': ['Del', 'Supr'], '⇧Suppr': ['⇧Del', '⇧Supr'],
    'Espace': ['Space', 'Espacio'], '⇧Espace': ['⇧Space', '⇧Espacio'], 'Début': ['Home', 'Inicio'],
    'Maj+C': ['Shift+C', 'Mayús+C'], 'Maj+T': ['Shift+T', 'Mayús+T']
  });

  window.Langue = { get lang() { return lang; }, set, on: f => listeners.push(f), mots, bulles, tr, boutons, tout };
})();
