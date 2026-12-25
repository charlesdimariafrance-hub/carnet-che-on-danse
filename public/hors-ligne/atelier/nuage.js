/* Armoire commune (Supabase) — partagé par l'armoire et l'atelier.
   Tout le monde lit les danses visibles ; le code d'équipe permet de garder, ranger, effacer.
   Le code reste seulement le temps de l'onglet (sessionStorage). Voir supabase/08_armoire.sql. */
(function () {
  const BASE = 'https://bizuvwzgtmoosadxouqk.supabase.co', KEY = 'sb_publishable_jksOvhfLGclbESfh1GSmLg_SupXXqXH';
  const KC = 'cheondanse.equipe.code', PART = 1000000;

  /* les messages du serveur sont en espagnol (convention SQL) : on les montre en français */
  const FR = [
    [/código incorrecto/i, 'Code incorrect.'],
    [/demasiados intentos/i, 'Trop d’essais. Attendez 10 minutes.'],
    [/falta poner el código/i, 'Le code d’équipe n’est pas encore installé (supabase/08_armoire.sql, bloc B).'],
    [/al menos 6/i, 'Le code doit avoir au moins 6 caractères.'],
    [/danza no encontrada/i, 'Danse introuvable.'],
    [/no está vacío/i, 'Le tiroir n’est pas vide : sortez d’abord ses danses et ses sous-tiroirs.'],
    [/elija un cajón/i, 'Choisissez un tiroir pour montrer la danse à tous.'],
    [/falta el nombre/i, 'Il manque le nom.'],
    [/demasiado grande/i, 'Morceau de musique trop gros.']
  ];
  const L = window.Langue, tr = s => (L ? L.tr(s) : s);
  const fr = m => { for (const [re, t] of FR) if (re.test(m)) return tr(t); return m; };
  if (L) L.mots({
    'Code incorrect.': ['Wrong code.', 'Código incorrecto.'],
    'Trop d’essais. Attendez 10 minutes.': ['Too many tries. Wait 10 minutes.', 'Demasiados intentos. Espere 10 minutos.'],
    'Le code d’équipe n’est pas encore installé (supabase/08_armoire.sql, bloc B).': ['The team code is not installed yet (supabase/08_armoire.sql, block B).', 'El código de equipo todavía no está instalado (supabase/08_armoire.sql, bloque B).'],
    'Le code doit avoir au moins 6 caractères.': ['The code must have at least 6 characters.', 'El código debe tener al menos 6 caracteres.'],
    'Danse introuvable.': ['Dance not found.', 'Danza no encontrada.'],
    'Le tiroir n’est pas vide : sortez d’abord ses danses et ses sous-tiroirs.': ['The drawer is not empty: take out its dances and sub-drawers first.', 'El cajón no está vacío: saque primero sus danzas y subcajones.'],
    'Choisissez un tiroir pour montrer la danse à tous.': ['Choose a drawer to show the dance to everyone.', 'Elija un cajón para mostrar la danza a todos.'],
    'Il manque le nom.': ['The name is missing.', 'Falta el nombre.'],
    'Morceau de musique trop gros.': ['Music part too big.', 'Parte de música demasiado grande.'],
    'L’armoire commune n’est pas encore installée (fichier supabase/08_armoire.sql).': ['The shared wardrobe is not installed yet (file supabase/08_armoire.sql).', 'El armario común todavía no está instalado (archivo supabase/08_armoire.sql).'],
    "🔑 Code d'équipe": ['🔑 Team code', '🔑 Código de equipo'], 'Annuler': ['Cancel', 'Cancelar']
  });
  if (L) L.bulles({
    'código de equipo: permite guardar y ordenar el armario común': ['code d’équipe : permet de garder et de ranger l’armoire commune', 'team code: lets you keep and sort the shared wardrobe'],
    'cancelar': ['annuler', 'cancel'], 'aceptar': ['valider', 'confirm']
  });

  async function rpc(fn, args) {
    const r = await fetch(BASE + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify(args || {})
    });
    let d = null; try { d = await r.json(); } catch (_) {}
    if (!r.ok) {
      const absent = r.status === 404 || (d && /could not find|does not exist/i.test(d.message || ''));
      const e = new Error(absent ? tr('L’armoire commune n’est pas encore installée (fichier supabase/08_armoire.sql).') : fr((d && d.message) || 'Erreur ' + r.status));
      e.absent = absent; throw e;
    }
    return d;
  }

  const code = () => sessionStorage.getItem(KC);
  function oublier() { sessionStorage.removeItem(KC); }

  /* petite fenêtre pour taper le code (caché comme un mot de passe) */
  function fenetreCode() {
    return new Promise(ok => {
      const d = document.createElement('dialog');
      d.style.cssText = 'border:1px solid #dfe2e8;border-radius:6px;padding:16px 18px;font:14px "Work Sans",system-ui,sans-serif;max-width:320px';
      d.innerHTML = `<form method="dialog">
        <p style="margin:0 0 8px" title="Español: código de equipo: permite guardar y ordenar el armario común"><b>🔑 Code d'équipe</b></p>
        <input type="password" autocomplete="current-password" style="width:100%;font:inherit;padding:7px;border:1px solid #bbb;border-radius:4px">
        <p style="margin:12px 0 0;display:flex;gap:6px;justify-content:flex-end">
          <button value="" title="Español: cancelar">Annuler <small>Échap</small></button>
          <button value="ok" title="Español: aceptar" style="font-weight:600">OK <small>Entrée</small></button></p></form>`;
      document.body.appendChild(d);
      const inp = d.querySelector('input');
      let fini = false;
      const finir = v => { if (fini) return; fini = true; try { d.close(); } catch (_) {} d.remove(); ok(v || null); };
      d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); finir(e.submitter && e.submitter.value !== 'ok' ? null : inp.value.trim()); });
      d.addEventListener('cancel', e => { e.preventDefault(); finir(null); });
      d.addEventListener('keydown', e => e.stopPropagation());
      d.showModal(); inp.focus();
    });
  }
  async function demanderCode(force) {
    let c = code(); if (c && !force) return c;
    c = await fenetreCode(); if (!c) return null;
    if (!(await rpc('armoire_entrar', { p_codigo: c }))) { alert(tr('Code incorrect.')); return null; }
    sessionStorage.setItem(KC, c); return c;
  }

  /* garder un travail : le projet, puis ses musiques en parts.
     Atelier (cheondanse-projet-1) : une musique par séquence (list[i].audio).
     Portée Laban (portee-laban-v27) : une seule musique (audio), rangée comme séquence 0. */
  async function garder(projet, nom, id, onprog) {
    const c = await demanderCode(); if (!c) return null;
    const p = JSON.parse(JSON.stringify(projet)), mus = [];
    if (Array.isArray(p.list)) p.list.forEach((s, i) => { if (s.audio && s.audio.data) mus.push({ seq: i, nom: s.audio.name, type: s.audio.type, data: s.audio.data }); s.audio = null;
      if (s.voix && s.voix.data) { mus.push({ seq: 100 + i, nom: s.voix.name || 'voix.webm', type: s.voix.type, data: s.voix.data, voix: true }); s.voix = { name: s.voix.name, t0: s.voix.t0 || 0 }; } });
    else if (p.audio) { if (p.audio.data) mus.push({ seq: 0, nom: p.audio.name, type: p.audio.type, data: p.audio.data }); p.audio = null; }
    const nid = await rpc('armoire_guardar', { p_codigo: c, p_id: id || null, p_nombre: nom, p_proyecto: p });
    const total = mus.reduce((a, m) => a + Math.ceil(m.data.length / PART), 0); let fait = 0;
    for (const m of mus) for (let k = 0; k * PART < m.data.length; k++) {
      try { await rpc('armoire_poner_musica', { p_codigo: c, p_id: nid, p_seq: m.seq, p_parte: k, p_nombre: m.nom || 'musique.mp3', p_tipo: m.type || 'audio/mpeg', p_datos: m.data.slice(k * PART, (k + 1) * PART) }); }
      catch (e) { if (!m.voix) throw e; break; }      // la voix est un plus : si elle ne passe pas, la danse est quand même gardée
      if (onprog) onprog(++fait, total);
    }
    return nid;
  }

  /* relire une danse : le projet complet avec ses musiques, prêt pour l'atelier ou le lecteur */
  async function lire(id, onprog, sansSon) {      // sansSon : les musiques viennent d'ailleurs (fichiers légers du site)
    const c = code(), d = await rpc('armoire_danza', { p_id: id, p_codigo: c }), p = d.proyecto;
    if (sansSon) d.musicas = [];
    const total = d.musicas.reduce((a, m) => a + m.partes, 0); let fait = 0;
    for (const m of d.musicas) {
      const parts = new Array(m.partes); let next = 0;         // plusieurs morceaux à la fois : beaucoup plus rapide
      const one = async () => { while (next < m.partes) { const k = next++; parts[k] = await rpc('armoire_musica', { p_id: id, p_seq: m.seq, p_parte: k, p_codigo: c }); if (onprog) onprog(++fait, total); } };
      await Promise.all(Array.from({ length: Math.min(12, m.partes) }, one));
      const s = parts.join('');
      const a = { name: m.nombre, type: m.tipo, data: s };
      if (Array.isArray(p.list)) {
        if (m.seq >= 100) { const q = p.list[m.seq - 100]; if (q) q.voix = Object.assign({}, q.voix || {}, a); }
        else if (p.list[m.seq]) p.list[m.seq].audio = a;
      } else p.audio = a;
    }
    return { nom: d.nombre, projet: p };
  }

  window.Nuage = { rpc, code, oublier, demanderCode, garder, lire, liste: () => rpc('armoire_lista', { p_codigo: code() }) };
})();
