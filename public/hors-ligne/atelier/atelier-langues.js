/* Atelier (editeur-choregraphie.html) : l'anglais, les bulles et le guide en trois langues.
   Le français et l'espagnol des textes restent dans l'atelier (I18N.fr / I18N.es) ; ici : I18N.en. */
window.ATELIER_EN = {
  title_a: 'Kinetic', title_b: 'editor',
  intro: 'Place the dancers, memorize the positions, draw the paths, make them turn.',
  hint_board: 'Drag the dancers where you want, then ◆ Memorize (Enter). Nothing is kept before. Space = play/pause.',
  show_trails: 'Paths', show_orbits: 'Orbits', show_names: 'Names', show_points: 'Markers',
  fond: 'BACK', public: 'AUDIENCE', play: 'Play', pause: 'Pause', restart: 'From the start',
  examples: 'Examples…', ex_ronde: 'Simple round', ex_quadrille: 'Quadrille, 4 couples', ex_solaire: 'Solar system', ex_vide: 'New empty figure',
  undo: 'Undo', redo: 'Redo', name: 'Name', meter: 'Time signature', loop: 'Loop (measures)', export: 'Export JSON', import: 'Import JSON',
  tree: 'Orbit tree', root_drop: 'Drop here = fixed point on the floor', add_child: 'Child', add_root: 'Centre', duplicate: 'Duplicate', delete: 'Delete',
  hint_tree: 'Drag a line of the tree onto another to change its parent (or use “Turns around”).',
  element: 'Element', none_sel: 'Touch a dancer or an element of the tree.', label: 'Label', kind: 'Type',
  kind_H: 'Gentleman', kind_D: 'Lady', kind_astre: 'Star', kind_point: 'Marker (invisible)', num: 'Couple no.', size: 'Size',
  parent: 'Turns around', parent_none: '— fixed point on the floor', color: 'Colour', cx: 'Centre X (0–100)', cy: 'Centre Y (0–100)',
  radius: 'Radius', speed: 'Speed (turns per measure)', invert: 'Reverse direction', phase: 'Starting point (degrees, 0 = towards the back)',
  shape: 'Shape', sh_cercle: 'Circle', sh_ellipse: 'Ellipse', sh_huit: 'Figure eight', sh_ligne: 'Line back and forth', sh_carre: 'Square',
  sh_rect: 'Rectangle', sh_triangle: 'Triangle', tilt: 'Tilt (°)', ratio: 'Flattening', facing: 'Facing',
  f_centre: 'towards the parent', f_exterieur: 'outwards', f_marche: 'where it is going', f_fixe: 'fixed angle', rot: 'Angle (0° = back)',
  measure: 'Measure', beat: 'beat', still: 'still', turn_in: '1 turn in {n} measures', cw: 'clockwise', ccw: 'anticlockwise',
  loop_ok: 'Clean loop: everything comes back to the start ✓', loop_bad: '{n} element(s) do not come back to the start at the end of the loop',
  node_bad: 'Does not come back to the start in {n} measures. Choose a speed that is a multiple of 1/{n} (e.g. {s}).',
  import_v6: 'This file comes from the old editor (format v6, step-by-step positions). Its import will be added later.',
  import_err: 'File not recognized.', centre: 'Centre', sun: 'Sun', couple: 'Couple',
  footer: 'Steps 1–3: orbit engine, rendering, freehand drawing, groups and symmetries. Automatic save in this browser.',
  draw: 'Draw', recognize: 'Recognize shapes (circle, line, arc, square, zigzag, spiral)',
  draw_on: 'Draw on the floor with the mouse, the stylus or a finger. Esc = cancel.', sh_trace: 'Freehand',
  shn_cercle: 'circle', shn_ellipse: 'ellipse', shn_ligne: 'line', rec_found: 'Recognized: {shape} ({p} % sure)',
  rec_none: 'Free shape: the line will be smoothed and kept as it is.', rec_closed: 'closed loop', rec_open: 'open path (back and forth)',
  mode_ideal: 'Straighten into a {shape}', mode_free: 'Keep freehand (smoothed)', apply_sel: 'Apply to “{name}”',
  new_dancer: 'New dancer', new_point: 'New marker', discard: 'Erase',
  draw_hint: 'The dancer starts at the beginning of the line and moves in the direction it was drawn. If it turns around a parent, its line follows that parent. An open line is done back and forth.',
  rep_title: 'Repeat / symmetry', rep_sym: 'Symmetry', rep_none: 'None (only one)', rep_rotation: 'Rotation (N positions)', rep_miroir: 'Mirror',
  rep_both: 'Rotation + mirror', rep_count: 'Number of positions', rep_axis: 'Mirror axis', ax_v: 'vertical (left ↔ right)',
  ax_h: 'horizontal (back ↔ audience)', ax_d1: 'diagonal ↘', ax_d2: 'diagonal ↗', rep_center: 'Centre of the symmetry', rep_fixed: '— fixed point (X, Y)',
  rep_delay: 'Delay between copies (measures, canon)', rep_recolor: 'The copies are other couples (number and colour)', rep_alt: 'Alternate gentleman / lady',
  rep_hint: 'The pattern (this element and everything that turns around it) is copied live: change the original, the copies follow. Dragging a copy changes the original. The mirror reverses the direction of rotation, as in real life.',
  ex_miroir: 'Avant-deux in mirror (2 couples)', copies: 'copies',
  shn_carre: 'square', shn_rectangle: 'rectangle', shn_arc: 'arc', shn_zigzag: 'zigzag', shn_spirale: 'spiral',
  new_guide: 'Guide line', guide_title: 'Guide line', guide_attach: 'Attach dancers', guide_space: 'Space evenly',
  guide_spin: 'Rotation (turns per measure)', guide_pivot: 'Pivot', piv_start: 'start', piv_mid: 'middle', piv_end: 'end',
  guide_hint: 'Touch a dancer to put it on the line (once more to detach it). Drag the marker: the line and its dancers move. Drag an end ●: it turns like a door.',
  guide_lbl: 'Guide {n}', h_move: 'Move the path', h_rot: 'Turn the path', h_scale: 'Make the path bigger or smaller',
  gb_of: 'Group of', gb_none: 'Choose a dancer or a couple', gb_seul: 'Alone', gb_tous: 'All', gb_miroir: 'Mirror', gb_par: 'Parallel',
  gb_sexe: 'Same sex', gb_alt: 'G / L', gb_canon: 'Canon', gb_axis: 'Axis',
  gb_hint: 'Set one dancer’s movement, then: All = each one does it in their own direction · Mirror = its reflection · Parallel = all the same side by side. Draw a line then M = mirror axis.',
  gb_dir_x: 'side by side', gb_dir_y: 'in a column', gb_dir_d: 'diagonally', new_axis: 'Mirror axis', rep_par: 'Parallel (side by side)',
  ax_libre: 'drawn by hand', rep_ang: 'Axis angle (°)', rep_sx: 'Gap X', rep_sy: 'Gap Y',
  f_public: 'towards the audience', f_fond: 'towards the back', f_mur: 'towards {name}', wall_lbl: 'Wall {n}', new_wall: 'Wall',
  gb_nez: 'Nose', nz_centre: 'parent', nz_exterieur: 'outwards', nz_marche: 'where it goes', nz_fixe: 'fixed', nz_public: 'audience', nz_fond: 'back',
  k_mem: 'Memorize', k_del: 'Keyframe', k_moved: '{n} dancer(s) moved — not memorized yet', k_saved: 'Keyframe memorized: measure {m}',
  k_lost: 'Positions not memorized were erased', k_none: 'Drag the dancers, then Memorize.', k_count: '{n} keyframe(s)',
  k_path: 'Dancer’s path', k_dur: 'during', k_mes: 'measure(s)', k_need_pion: 'Choose a dancer first.',
  ap_title: 'Same movement as', ap_for: 'for:', ap_par: 'Parallel', ap_mx: 'Mirror ↔', ap_my: 'Mirror ↕', ap_opp: 'Opposite (half turn)',
  ap_none: 'No movement', ap_canon: 'Canon', ap_regard: 'Facing', ap_keep: 'unchanged', ap_marche: 'forwards (its path)', ap_groupe: 'towards each other',
  ap_go: 'Apply', ap_done: 'Applied to {n} dancer(s)', ap_hint: 'Tick the dancers: each one does the same path from their own place.',
  f_groupe: 'towards each other', nz_groupe: 'face each other', add_h: 'Gentleman', add_d: 'Lady',
  advanced: 'Advanced (orbits, detailed settings)', ex_libre: 'Free figure (4 couples, keyframes)',
  sq_title: 'Sequences', sq_suite: 'Next', sq_dup: 'Duplicate', sq_del: 'Delete', sq_up: 'Move up', sq_down: 'Move down', sq_rep: 'Repeat',
  sq_long: 'Lengthen ×2', sq_half: 'Length ÷2', sq_mes: 'meas', sq_music: 'Music', sq_nomusic: 'Remove the music', sq_all: 'Play all',
  sq_save: 'Save the project', sq_open: 'Open a project', sq_copy: '(copy)', sq_next: '(next)',
  sq_confirm_del: 'Delete the sequence “{name}”?', sq_confirm_open: 'Replace the current project with this file?',
  sq_bad: 'This file is not a project.', sq_saving: 'Preparing the file…',
  sq_hint: 'Touch a sequence to edit it. The buttons act on the chosen sequence.', k_path_of: 'Path of {name}',
  or_btn: 'Make it turn', or_none: 'Choose a dancer first (touch it).', or_off: '{name} is not turning.', or_on: '{name} is turning.',
  or_start: 'Turn', or_stop: 'Stop', or_shape: 'Shape', or_size: 'Size', or_flat: 'Flattening', or_turn: 'Shape turned', or_speed: '1 turn in',
  or_centre: 'Centre', or_here: 'here (fixed point)', or_keys: '{name} has memorized positions. Replace them with a rotation?',
  or_note: 'A dancer follows either its memorized positions or its rotation. To chain both, make a new sequence (Next).',
  guide_btn: 'Guide', dm_btn: 'Demo', dm_watch: 'Watch the animated demo', dm_pause: 'Pause', dm_play: 'Resume', dm_next: 'Next', dm_quit: 'Quit',
  dm_again: 'Watch again', dm_end: 'Finish', dm_step: 'Step {i} / {n}', ap_rot: 'Rotation around the centre',
  ex_gavotte: 'Gavotte Pourlet (figure 4, with music)', ex_wipe: '✕ Erase everything (new project)',
  ex_wipe_ok: 'Erase everything: all sequences, dancers and music? (Save the project first if you want to keep it.)',
  ex_loading: 'Loading the Gavotte Pourlet…', ex_fail: 'Could not load the Gavotte Pourlet (connection?).',
  mv_title: 'Group movements', mv_qui: 'Who', mv_all: 'All', mv_h: 'Gentlemen', mv_d: 'Ladies', mv_keep: 'Keep', mv_pick: 'Choose',
  mv_pick_on: 'Touch the dancers to add or remove, then ☝ to finish.', mv_none: 'nobody chosen = all',
  mv_form: 'Formation', mv_ronde: 'Round', mv_lignes: 'Two lines', mv_carres: 'Squares of 4', mv_order: 'Order', mv_radius: 'Radius', mv_count: 'Couples',
  mv_cmd: 'Command', mv_rcw: 'Round ↻', mv_rccw: 'Round ↺', mv_wide: 'Widen', mv_tight: 'Tighten', mv_inout: 'In / out', mv_two: 'Two rounds',
  mv_fwd: 'Forward', mv_pause: 'Pause', mv_dad: 'Dos-à-dos', mv_dad_need: 'Dos-à-dos: choose couples (or two dancers).',
  mv_frac: 'Fraction', mv_dur: 'Duration', mv_meas: 'measures', mv_beats: 'beats', mv_scale: 'Final radius', mv_back: 'then come back',
  mv_same: 'at the same time as the previous one', mv_dir: 'Towards', mv_dist: 'Distance', mv_centre: 'Centre',
  mv_c_auto: 'middle of the group', mv_c_stage: 'middle of the floor', mv_nose: 'Nose', mv_n_keep: 'unchanged', mv_n_centre: 'towards the centre',
  mv_n_partner: 'towards the partner', mv_n_walk: 'where it goes', mv_n_public: 'audience', mv_n_fond: 'back',
  mv_d_centre: 'the centre', mv_d_public: 'the audience', mv_d_fond: 'the back', mv_d_left: 'the left', mv_d_right: 'the right',
  mv_cut: 'Cut', mv_replay: 'Replay', mv_done: '{what}: {n} dancer(s), measures {a} → {b}.', mv_group_name: 'Name of the group?',
  mv_need: 'There is no dancer.', mk_add: 'Marker', mk_name: 'Name of the marker?', mk_list: 'Markers', mk_tempo: 'Tempo',
  mk_tap: 'Tap 0 on the beats…', mk_tempo_keys: 'The tempo changes: the positions stay on the same measures. Continue?',
  mk_none: 'No marker. Listen and press R at the right moment.',
  ar_tab: 'Wardrobe', at_tab: 'Workshop', ar_store: 'Put in the wardrobe', ar_name: 'Name of the dance in the wardrobe:',
  ar_drawer: 'Drawer (e.g. Gavottes, Pastourelle, Quadrilles):', ar_replace: 'Replace “{name}” in the wardrobe? (Cancel = store a new dance)',
  ar_done: 'Stored in the wardrobe: {name}', ar_saving: 'Storing…', ar_none: 'This dance is no longer in the wardrobe.',
  nu_keep: 'Keep my work', nu_local: 'Without a team code, the work is kept only on this device. Store it in this device’s wardrobe?',
  nu_replace: 'Update “{name}” in the shared wardrobe? (Cancel = keep it as a new work)', nu_send: 'Sending… {a} / {b}',
  nu_done: 'Kept in the shared wardrobe (work in progress): {name}', nu_load: 'Loading… {a} / {b}'
};

/* la démo animée (texte de chaque étape) */
window.ATELIER_DEMO_EN = {
  pion: 'Each circle is a dancer: full = gentleman, empty = lady. The <b>small line</b> is its nose: it shows where it is looking.',
  time: 'The time bar chooses the <b>measure</b>. We go to measure 3.',
  drag: 'We <b>drag</b> gentleman 1 towards the centre (finger, stylus or mouse).',
  mem: '<b>◆ Memorize</b> (Enter) keeps the position. Nothing is kept without this button. The path from measure 1 is made by itself.',
  apply: '<b>Same movement for others</b>: we tick gentleman 3…',
  opp: '… we choose <b>Opposite</b> (it does the movement facing), then <b>✓ Apply</b> (P). The two gentlemen move towards each other.',
  back: 'Measure 5: gentleman 1 goes back to his place, we memorize, we apply again. It is a <b>there and back</b> for two.',
  orb: 'Meanwhile, the ladies turn. We choose lady 2, then <b>◎ Make it turn</b> (O).',
  shape: 'We set the <b>shape</b> (circle, ellipse, square, rectangle, triangle…) and the <b>size</b>, then <b>Turn</b> (T).',
  sens: 'Lady 4 does the same, but in the <b>other direction</b> ↺ (H).',
  play: '<b>▶ Play</b> (Space): we watch the group movement.',
  draw: '<b>✎ Draw</b> (D): draw a path starting from a dancer, then Enter. A line far from the dancers can become a <b>wall</b> (N): the group looks at it.',
  nez: '<b>Nose</b> (N) changes where the chosen dancer looks: audience, back, walls… <b>H</b> changes the direction of rotation.',
  seq: '<b>Sequences</b>: each diagram has its MP3 music. <b>Next</b> (Shift+F) makes the following one from the last position.',
  save: '<b>Save the project</b> (Ctrl+S) puts everything in one file, music included.',
  bye: 'Your turn! Your own work comes back now, untouched. The guide (?) is still here if needed.'
};

/* le guide, en anglais et en espagnol (le français est dans l'atelier) */
window.ATELIER_GUIDE = {
en: `<p>The <b>audience is at the top</b>. What you do stays in this browser; to really keep it, use <b>Save the project</b> (Ctrl+S) or <b>☁ Keep my work</b> (Shift+G).</p>
  <h3>1. Place and memorize</h3>
  <ol><li>Put the time bar on a measure (e.g. measure 1).</li><li>Drag the dancers where you want.</li>
  <li>Press <b>◆ Memorize</b> (Enter). Nothing is kept without this button.</li>
  <li>Go to another measure, move, memorize again: the path between the two is made by itself.</li></ol>
  <p>The ◆ under the plan are the keyframes: touch one to go there. <b>✕ Keyframe</b> (Shift+Del) erases it. Add a dancer: Shift+H (gentleman), Shift+D (lady).</p>
  <h3>2. Draw a path</h3>
  <ol><li>Press <b>✎ Draw</b> (D).</li>
  <li>Draw the path starting <b>near the dancer</b> (finger, stylus or mouse). The nearest dancer is chosen by itself.</li>
  <li>Above the plan: choose the duration, then <b>➜ Path of H1</b> (C) — or simply ◆ Memorize (Enter).</li></ol>
  <h3>3. Make it turn</h3>
  <p>Choose a dancer, then <b>◎ Make it turn</b> (O). Set the <b>shape</b> (circle, ellipse, square, rectangle, triangle, figure eight, line), the <b>size</b>, the <b>flattening</b> (ellipse, rectangle), the turned shape, the <b>direction</b> ↻ / ↺ (H) and “1 turn in … measures”. Then <b>Turn</b> (T). The centre can be a fixed point or another dancer (it turns around them). <b>Stop</b> (T): it stays where it is.</p>
  <p>A dancer follows either its memorized positions or its rotation. To chain both, make a new sequence (Shift+F).</p>
  <h3>4. Same movement for others</h3>
  <p>After memorizing, tick the dancers and choose: parallel, mirror ↔, mirror ↕, opposite, <b>⟳ rotation around the centre</b> (each does the same gesture from their own place), with or without canon, then <b>✓ Apply</b> (P).</p>
  <h3>5. Facing and walls</h3>
  <p>The small line is the <b>nose</b>. <b>N</b> changes where it looks: audience, back, walls… A drawn line becomes a <b>wall</b> (N): the dancers chosen in “Who” (or the selected dancer) look at this wall. <b>H</b>: clockwise / anticlockwise.</p>
  <h3>6. Group movements</h3>
  <p><b>Who</b>: All (Q), Gentlemen (U), Ladies (Y), one couple (1 to 6), <b>☝ Choose</b> (touch the dancers one by one, with a finger or a stylus; Ctrl+click with the mouse), <b>★ Keep</b> the group (Z). Nobody chosen = everybody.</p>
  <p><b>Formation</b>: Round (F), Two lines (L), Squares of 4 (B), with the number of couples, the order (e.g. 1,5,2,3,6,4) and the radius. Noses to the centre by themselves.</p>
  <p><b>Command</b>: set the <b>duration</b> and the <b>fraction</b> of a turn, then Round ↻ (→), Round ↺ (←), Widen (↑), Tighten (↓), In / out (J), Two rounds (Shift+J), Forward (Shift+B), Pause (Shift+Q), <b>Dos-à-dos</b> (Shift+A, by couple). A <b>moulinet</b> = Round ↻ or ↺ with only the 4 chosen dancers. Time moves on by itself at the end: the commands follow one another. “At the same time as the previous one” (Shift+Z) starts two groups together.</p>
  <p><b>Markers</b>: put a named marker (R), previous / next (7 / 8), tempo tapped on the music (0), <b>replay the passage</b> (9). Set the tempo <b>before</b> building.</p>
  <p><b>Examples → Gavotte Pourlet</b>: the whole figure 4 with its music, to watch or to change.</p>
  <h3>7. Sequences and music</h3>
  <p>Each sequence = one diagram + its MP3 music. <b>Next</b> (Shift+F) makes the following one from the last position. Duplicate (Shift+V), repeat (Shift+O / Shift+P), ×2 (Shift+L), ÷2 (Shift+R), one measure more or less (Shift+→ / Shift+←), order (Shift+↑ / Shift+↓). <b>Play all</b>: Shift+Space.</p>
  <h3>8. Save</h3>
  <p>“Save the project” (Ctrl+S) makes <b>one single file</b> with all the sequences and the music. “Open” (Ctrl+O) loads it again, on any device.</p>
  <p>“☁ Keep my work” (Shift+G): with the <b>team code</b>, the work goes into the <b>shared wardrobe</b> (work in progress). In the Wardrobe (Home), you put it in a drawer or a sub-drawer, “visible to everyone”. Without a code, it stays on this device.</p>
  <h3>Keys</h3>
  <table>
    <tr><td>Space</td><td>play / pause</td><td>Enter</td><td>memorize</td></tr>
    <tr><td>D</td><td>draw</td><td>C</td><td>dancer’s path</td></tr>
    <tr><td>O</td><td>make it turn</td><td>T</td><td>turn / stop</td></tr>
    <tr><td>N</td><td>facing (nose)</td><td>H</td><td>direction ↻ / ↺</td></tr>
    <tr><td>P</td><td>apply to others</td><td>Del</td><td>delete</td></tr>
    <tr><td>Ctrl+Z / Ctrl+Y</td><td>undo / redo</td><td>Esc</td><td>close / cancel the line</td></tr>
    <tr><td>Q / U / Y</td><td>all / gentlemen / ladies</td><td>1 to 6</td><td>one couple</td></tr>
    <tr><td>.</td><td>☝ choose by touch</td><td>Z</td><td>keep the group</td></tr>
    <tr><td>F / L / B</td><td>round / lines / squares</td><td>→ / ←</td><td>round ↻ / ↺</td></tr>
    <tr><td>↑ / ↓</td><td>widen / tighten</td><td>J / Shift+J</td><td>in-out / two rounds</td></tr>
    <tr><td>Shift+B / Shift+Q / Shift+A</td><td>forward / pause / dos-à-dos</td><td>Shift+Z</td><td>same start</td></tr>
    <tr><td>R</td><td>marker</td><td>7 / 8</td><td>previous / next marker</td></tr>
    <tr><td>9</td><td>replay the passage</td><td>0</td><td>tapped tempo</td></tr>
    <tr><td>? or F1</td><td>this guide</td><td>Shift+C</td><td>back to the site</td></tr>
    <tr><td>F2</td><td>language FR / EN / ES</td><td>Shift+G</td><td>keep my work</td></tr>
  </table>`,
es: `<p>El <b>público está arriba</b>. Lo que hace queda en este navegador; para guardarlo de verdad, use <b>Guardar el proyecto</b> (Ctrl+S) o <b>☁ Guardar mi trabajo</b> (Mayús+G).</p>
  <h3>1. Colocar y memorizar</h3>
  <ol><li>Ponga la barra del tiempo en un compás (ej. compás 1).</li><li>Deslice a los bailarines donde quiera.</li>
  <li>Pulse <b>◆ Memorizar</b> (Intro). Sin este botón no se guarda nada.</li>
  <li>Vaya a otro compás, mueva, memorice otra vez: el trayecto entre los dos se hace solo.</li></ol>
  <p>Los ◆ bajo el plano son las imágenes clave: toque una para ir allí. <b>✕ Imagen clave</b> (Mayús+Supr) la borra. Añadir un bailarín: Mayús+H (caballero), Mayús+D (dama).</p>
  <h3>2. Dibujar un camino</h3>
  <ol><li>Pulse <b>✎ Dibujar</b> (D).</li>
  <li>Trace el camino empezando <b>cerca del bailarín</b> (dedo, lápiz o ratón). El bailarín más cercano se elige solo.</li>
  <li>Encima del plano: elija la duración, luego <b>➜ Camino de H1</b> (C) — o simplemente ◆ Memorizar (Intro).</li></ol>
  <h3>3. Hacer girar</h3>
  <p>Elija un bailarín, luego <b>◎ Hacer girar</b> (O). Ajuste la <b>forma</b> (círculo, elipse, cuadrado, rectángulo, triángulo, ocho, línea), el <b>tamaño</b>, el <b>aplanamiento</b> (elipse, rectángulo), la forma girada, el <b>sentido</b> ↻ / ↺ (H) y «1 vuelta en … compases». Luego <b>Girar</b> (T). El centro puede ser un punto fijo u otro bailarín (gira alrededor de él). <b>Parar</b> (T): se queda donde está.</p>
  <p>Un bailarín sigue sus posiciones memorizadas o su giro. Para encadenar los dos, haga una nueva secuencia (Mayús+F).</p>
  <h3>4. El mismo movimiento para otros</h3>
  <p>Después de memorizar, marque los bailarines y elija: paralelo, espejo ↔, espejo ↕, opuesto, <b>⟳ rotación alrededor del centro</b> (cada uno hace el mismo gesto desde su lugar), con o sin canon, luego <b>✓ Aplicar</b> (P).</p>
  <h3>5. Mirada y paredes</h3>
  <p>El trazo pequeño es la <b>nariz</b>. <b>N</b> cambia la mirada: público, fondo, paredes… Una línea dibujada se vuelve <b>pared</b> (N): los bailarines elegidos en «Quién» (o el bailarín seleccionado) miran esa pared. <b>H</b>: sentido horario / antihorario.</p>
  <h3>6. Movimientos de grupo</h3>
  <p><b>Quién</b>: Todos (Q), Caballeros (U), Damas (Y), una pareja (1 a 6), <b>☝ Elegir</b> (toque los bailarines uno por uno, con el dedo o el lápiz; Ctrl+clic con el ratón), <b>★ Guardar</b> el grupo (Z). Nadie elegido = todos.</p>
  <p><b>Formación</b>: Ronda (F), Dos líneas (L), Cuadrados de 4 (B), con el número de parejas, el orden (ej. 1,5,2,3,6,4) y el radio. Nariz al centro sola.</p>
  <p><b>Comando</b>: ajuste la <b>duración</b> y la <b>fracción</b> de vuelta, luego Ronda ↻ (→), Ronda ↺ (←), Ensanchar (↑), Estrechar (↓), Adentro / afuera (J), Dos rondas (Mayús+J), Avanzar (Mayús+B), Pausa (Mayús+Q), <b>Espalda con espalda</b> (Mayús+A, por pareja). Un <b>molinete</b> = Ronda ↻ o ↺ con solo los 4 bailarines elegidos. El tiempo avanza solo al final: los comandos se encadenan. «Al mismo tiempo que el anterior» (Mayús+Z) hace salir dos grupos juntos.</p>
  <p><b>Marcas</b>: poner una marca con nombre (R), anterior / siguiente (7 / 8), tempo marcado sobre la música (0), <b>volver a ver el pasaje</b> (9). Ajuste el tempo <b>antes</b> de construir.</p>
  <p><b>Ejemplos → Gavotte Pourlet</b>: la figura 4 completa con su música, para mirar o modificar.</p>
  <h3>7. Secuencias y música</h3>
  <p>Cada secuencia = un diagrama + su música MP3. <b>Siguiente</b> (Mayús+F) crea la siguiente desde la última posición. Duplicar (Mayús+V), repetir (Mayús+O / Mayús+P), ×2 (Mayús+L), ÷2 (Mayús+R), un compás más o menos (Mayús+→ / Mayús+←), orden (Mayús+↑ / Mayús+↓). <b>Todo</b>: Mayús+Espacio.</p>
  <h3>8. Guardar</h3>
  <p>«Guardar el proyecto» (Ctrl+S) crea <b>un solo archivo</b> con todas las secuencias y las músicas. «Abrir» (Ctrl+O) lo vuelve a cargar, en cualquier aparato.</p>
  <p>«☁ Guardar mi trabajo» (Mayús+G): con el <b>código de equipo</b>, el trabajo va al <b>armario común</b> (trabajos en curso). En el Armario (Inicio), se ordena en un cajón o un subcajón, «visible para todos». Sin código, queda en este aparato.</p>
  <h3>Teclas</h3>
  <table>
    <tr><td>Espacio</td><td>leer / pausa</td><td>Intro</td><td>memorizar</td></tr>
    <tr><td>D</td><td>dibujar</td><td>C</td><td>camino del bailarín</td></tr>
    <tr><td>O</td><td>hacer girar</td><td>T</td><td>girar / parar</td></tr>
    <tr><td>N</td><td>mirada (nariz)</td><td>H</td><td>sentido ↻ / ↺</td></tr>
    <tr><td>P</td><td>aplicar a los otros</td><td>Supr</td><td>borrar</td></tr>
    <tr><td>Ctrl+Z / Ctrl+Y</td><td>deshacer / rehacer</td><td>Esc</td><td>cerrar / anular el trazo</td></tr>
    <tr><td>Q / U / Y</td><td>todos / caballeros / damas</td><td>1 a 6</td><td>una pareja</td></tr>
    <tr><td>.</td><td>☝ elegir tocando</td><td>Z</td><td>guardar el grupo</td></tr>
    <tr><td>F / L / B</td><td>ronda / líneas / cuadrados</td><td>→ / ←</td><td>ronda ↻ / ↺</td></tr>
    <tr><td>↑ / ↓</td><td>ensanchar / estrechar</td><td>J / Mayús+J</td><td>adentro-afuera / dos rondas</td></tr>
    <tr><td>Mayús+B / Mayús+Q / Mayús+A</td><td>avanzar / pausa / espalda con espalda</td><td>Mayús+Z</td><td>misma salida</td></tr>
    <tr><td>R</td><td>marca</td><td>7 / 8</td><td>marca anterior / siguiente</td></tr>
    <tr><td>9</td><td>volver a ver el pasaje</td><td>0</td><td>tempo marcado</td></tr>
    <tr><td>? o F1</td><td>esta guía</td><td>Mayús+C</td><td>volver al sitio</td></tr>
    <tr><td>F2</td><td>idioma FR / EN / ES</td><td>Mayús+G</td><td>guardar mi trabajo</td></tr>
  </table>`
};

Langue.mots({
  'Éditeur cinétique — Che, on danse!': ['Kinetic editor — Che, on danse!', 'Editor cinético — Che, on danse!'],
  'Centre': ['Centre', 'Centro'],
  'Mesure {a} · temps {b}': ['Measure {a} · beat {b}', 'Compás {a} · tiempo {b}'],
  'Guide': ['Guide', 'Guía']
});

/* bulles : le texte espagnol de l'atelier → [français, anglais] */
Langue.bulles({
  'volver al sitio': ['retour au site Che, on danse! (Maj+C)', 'back to the Che, on danse! site (Shift+C)'],
  'armario — las danzas guardadas, con lector': ['armoire — les danses rangées, avec le lecteur', 'wardrobe — the stored dances, with the player'],
  'taller — aquí se fabrican las danzas': ['atelier — ici on fabrique les danses', 'workshop — dances are made here'],
  'guía — cómo funciona': ['guide — comment ça marche', 'guide — how it works'],
  'demo animada — ver el programa en acción': ['démo animée — voir le programme en action', 'animated demo — see the program in action'],
  'solo, sin copias': ['seul, sans copies', 'alone, no copies'],
  'todos, cada uno en su dirección': ['tous, chacun dans sa direction', 'all, each in their own direction'],
  'espejo': ['miroir', 'mirror'], 'cambiar el eje del espejo': ['changer l’axe du miroir', 'change the mirror axis'],
  'paralelo, todos igual': ['parallèle, tous pareil', 'parallel, all the same'],
  'dirección de las copias paralelas': ['direction des copies parallèles', 'direction of the parallel copies'],
  'menos copias': ['moins de copies', 'fewer copies'], 'más copias': ['plus de copies', 'more copies'],
  'mismo sexo o alternar caballero / dama': ['même sexe ou alterner cavalier / dame', 'same sex or alternate gentleman / lady'],
  'canon: desfase entre copias (compases)': ['canon : décalage entre copies (mesures)', 'canon: delay between copies (measures)'],
  'hacia dónde mira la nariz (grupo)': ['où regarde le nez (groupe)', 'where the nose looks (group)'],
  'sentido de giro: horario / antihorario': ['sens de rotation : horaire / antihoraire', 'direction: clockwise / anticlockwise'],
  'paralelo': ['parallèle', 'parallel'], 'espejo izquierda-derecha': ['miroir gauche-droite', 'left-right mirror'],
  'espejo adelante-atrás': ['miroir avant-arrière', 'front-back mirror'],
  'opuesto (media vuelta, parejas enfrentadas)': ['opposé (demi-tour, couples face à face)', 'opposite (half turn, couples facing)'],
  'rotación alrededor del centro: cada uno hace el mismo gesto desde su lugar (ronda)': ['rotation autour du centre : chacun fait le même geste depuis sa place (ronde)', 'rotation around the centre: each does the same gesture from their place (round)'],
  'sin movimiento, solo la mirada': ['sans mouvement, seulement le regard', 'no movement, only the facing'],
  'canon, desfase (compases)': ['canon, décalage (mesures)', 'canon, delay (measures)'],
  'mirada': ['regard', 'facing'], 'aplicar': ['appliquer', 'apply'], 'camino del peón': ['chemin du danseur', 'dancer’s path'],
  'duración (compases)': ['durée (mesures)', 'duration (measures)'], 'línea guía': ['droite-guide', 'guide line'],
  'pared: las narices miran hacia ella': ['mur : les nez le regardent', 'wall: the noses look at it'],
  'eje de espejo': ['axe de miroir', 'mirror axis'], 'enganchar bailarines': ['attacher des danseurs', 'attach dancers'],
  'espaciar igual': ['espacer également', 'space evenly'],
  'memorizar la posición (imagen clave)': ['mémoriser la position (image-clé)', 'memorize the position (keyframe)'],
  'borrar la imagen clave de este momento': ['effacer l’image-clé de ce moment', 'erase the keyframe at this moment'],
  'añadir un caballero': ['ajouter un cavalier', 'add a gentleman'], 'añadir una dama': ['ajouter une dame', 'add a lady'],
  'hacer girar al bailarín elegido': ['faire tourner le danseur choisi', 'make the chosen dancer turn'],
  'quitar el elemento elegido': ['enlever l’élément choisi', 'remove the chosen element'],
  'girar / parar': ['tourner / arrêter', 'turn / stop'], 'forma del recorrido': ['forme du parcours', 'shape of the path'],
  'compases por vuelta': ['mesures par tour', 'measures per turn'], 'tamaño (radio)': ['taille (rayon)', 'size (radius)'],
  'aplanamiento': ['aplatissement', 'flattening'], 'girar la forma': ['tourner la forme', 'turn the shape'],
  'centro del giro': ['centre de la rotation', 'centre of the rotation'], 'movimientos de grupo': ['mouvements de groupe', 'group movements'],
  'todos': ['tous', 'all'], 'los caballeros': ['les cavaliers', 'the gentlemen'], 'las damas': ['les dames', 'the ladies'],
  'pareja 1': ['couple 1', 'couple 1'], 'pareja 2': ['couple 2', 'couple 2'], 'pareja 3': ['couple 3', 'couple 3'],
  'pareja 4': ['couple 4', 'couple 4'], 'pareja 5': ['couple 5', 'couple 5'], 'pareja 6': ['couple 6', 'couple 6'],
  'grupo guardado (clic derecho: borrar)': ['groupe gardé (clic droit : effacer)', 'kept group (right click: delete)'],
  'elegir: tocar los bailarines uno por uno (dedo o lápiz)': ['choisir : toucher les danseurs un par un (doigt ou stylet)', 'choose: touch the dancers one by one (finger or stylus)'],
  'guardar esta selección como grupo': ['garder ce choix comme groupe', 'keep this choice as a group'],
  'ronda: parejas en círculo, nariz al centro': ['ronde : couples en cercle, nez au centre', 'round: couples in a circle, noses to the centre'],
  'dos líneas: caballeros de un lado, damas del otro': ['deux lignes : cavaliers d’un côté, dames de l’autre', 'two lines: gentlemen on one side, ladies on the other'],
  'cuadrados de 4 (baile a cuatro)': ['carrés de 4 (bal à quatre)', 'squares of 4 (dance for four)'],
  'orden de las parejas en la ronda (en el sentido horario, la primera del lado del público)': ['ordre des couples dans la ronde (sens horaire, le premier côté public)', 'order of the couples in the round (clockwise, the first on the audience side)'],
  'número de parejas (se crean las que faltan)': ['nombre de couples (ceux qui manquent sont créés)', 'number of couples (missing ones are created)'],
  'radio': ['rayon', 'radius'], 'ronda en sentido horario': ['ronde dans le sens horaire', 'round clockwise'],
  'ronda en sentido antihorario': ['ronde dans le sens antihoraire', 'round anticlockwise'],
  'abrir el círculo': ['élargir le cercle', 'widen the circle'], 'cerrar el círculo': ['resserrer le cercle', 'tighten the circle'],
  'los elegidos entran, los demás salen': ['les choisis entrent, les autres sortent', 'the chosen go in, the others go out'],
  'el círculo se parte en dos rondas que giran en sentidos contrarios': ['le cercle se coupe en deux rondes qui tournent en sens contraire', 'the circle splits into two rounds turning in opposite directions'],
  'avanzar (y volver)': ['avancer (et revenir)', 'go forward (and back)'], 'pausa, todos quietos': ['pause, tout le monde immobile', 'pause, everyone still'],
  'espalda con espalda: cada pareja se cruza por el hombro derecho, pasa espalda con espalda y vuelve a su lugar, mirando a su pareja':
    ['dos-à-dos : chaque couple se croise épaule droite, passe dos à dos et revient à sa place, en regardant son partenaire', 'dos-à-dos: each couple passes right shoulder, back to back, and returns to place, facing the partner'],
  'fracción de vuelta': ['fraction de tour', 'fraction of a turn'], 'duración': ['durée', 'duration'],
  'radio al final (1 = igual)': ['rayon à la fin (1 = pareil)', 'radius at the end (1 = same)'],
  'y volver (abrir y volver, avanzar y retroceder)': ['et revenir (élargir et revenir, avancer et reculer)', 'and come back (widen and back, forward and back)'],
  'centro de la ronda': ['centre de la ronde', 'centre of the round'],
  'hacia dónde mira la nariz durante este movimiento': ['où regarde le nez pendant ce mouvement', 'where the nose looks during this movement'],
  'dirección (Avanzar)': ['direction (Avancer)', 'direction (Forward)'], 'distancia (Avanzar)': ['distance (Avancer)', 'distance (Forward)'],
  'dónde se corta el círculo (Dos rondas)': ['où le cercle se coupe (Deux rondes)', 'where the circle is cut (Two rounds)'],
  'empieza al mismo tiempo que el movimiento anterior': ['part en même temps que le mouvement précédent', 'starts at the same time as the previous movement'],
  'repetir el último pasaje (con la velocidad, en cámara lenta)': ['rejouer le dernier passage (avec la vitesse, au ralenti)', 'replay the last passage (with the speed, in slow motion)'],
  'poner una marca aquí (con nombre)': ['poser un repère ici (avec un nom)', 'put a marker here (with a name)'],
  'marca anterior': ['repère précédent', 'previous marker'], 'marca siguiente': ['repère suivant', 'next marker'],
  'marcar el tempo pulsando en los tiempos': ['taper le tempo sur les temps', 'tap the tempo on the beats'],
  'lista de marcas: nombre y segundos': ['liste des repères : nom et secondes', 'list of markers: name and seconds'],
  'nombre': ['nom', 'name'], 'segundos': ['secondes', 'seconds'],
  'ajustar al tiempo musical más cercano': ['caler sur le temps musical le plus proche', 'snap to the nearest musical beat'],
  'borrar': ['effacer', 'delete'],
  'nueva secuencia que continúa desde la posición final': ['nouvelle séquence qui continue depuis la position finale', 'new sequence continuing from the final position'],
  'duplicar': ['dupliquer', 'duplicate'], 'subir': ['monter', 'move up'], 'bajar': ['descendre', 'move down'],
  'borrar la secuencia': ['supprimer la séquence', 'delete the sequence'],
  'menos repeticiones': ['moins de répétitions', 'fewer repeats'], 'más repeticiones': ['plus de répétitions', 'more repeats'],
  'alargar ×2': ['allonger ×2', 'lengthen ×2'], 'acortar a la mitad': ['raccourcir de moitié', 'shorten by half'],
  'un compás menos': ['une mesure de moins', 'one measure less'], 'un compás más': ['une mesure de plus', 'one measure more'],
  'elegir un MP3 para esta secuencia': ['choisir un MP3 pour cette séquence', 'choose an MP3 for this sequence'],
  'quitar la música': ['retirer la musique', 'remove the music'],
  'leer todas las secuencias en orden': ['lire toutes les séquences dans l’ordre', 'play all the sequences in order'],
  'guardar mi trabajo: con el código de equipo en el armario común, si no en este aparato': ['garder mon travail : avec le code d’équipe dans l’armoire commune, sinon sur cet appareil', 'keep my work: with the team code in the shared wardrobe, otherwise on this device'],
  'guardar todo en un archivo (con las músicas)': ['tout enregistrer dans un fichier (avec les musiques)', 'save everything in one file (with the music)'],
  'abrir un proyecto': ['ouvrir un projet', 'open a project'],
  'pausa / seguir': ['pause / reprendre', 'pause / resume'], 'siguiente': ['suivant', 'next'], 'salir de la demo': ['quitter la démo', 'quit the demo'],
  'cerrar': ['fermer', 'close']
});
