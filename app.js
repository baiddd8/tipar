// Tipar — page unique, JavaScript pur. Données : Supabase (RLS + Realtime).
// Design « rue du marché » repris de « Tipar, version retravaillée ».
// Entre crochets dans les commentaires : la loi de https://lawsofux.com/ qui justifie le choix.
(() => {
const { SUPABASE_URL, SUPABASE_KEY } = window.TIPAR_CONFIG;
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const nav = window.TIPAR_NAV || { get hash() { return location.hash; }, go(x) { location.hash = x; } };
const app = document.getElementById('app');
const hTitle = document.getElementById('hTitle');
const shareBtn = document.getElementById('shareBtn');
const backBtn = document.getElementById('backBtn') || document.createElement('a'); // page en cache sans bouton retour : on continue

// ───────── utilitaires ─────────
// Statistiques (Google Analytics, seulement si le visiteur a accepté le bandeau) : aucun titre, lien ni contenu envoyé.
const track = (name, params = {}) => { try { window.gtag && window.gtag('event', name, { app: 'tipar', ...params }); } catch {} };
// Espaces insécables à la française : jamais de « : » ou de « ? » seul en début de ligne
const fr = t => String(t).replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'color') el.style.setProperty('--c', v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(fr(c)));
  return el;
}
const ICONS = {
  x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', next: 'M9 6l6 6-6 6', down: 'M7 10l5 5 5-5',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4', bag: 'M4 9h16l-1.5 11h-13zM8.5 9a3.5 3.5 0 017 0',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name]); s.append(p);
  return s;
}
// Dessins : tout est tracé ici, à l'encre épaisse et un peu de travers.
function svg(cls, w, h_, inner, stretch) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `0 0 ${w} ${h_}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  if (stretch) s.setAttribute('preserveAspectRatio', 'none');
  s.innerHTML = inner; return s; // uniquement des tracés écrits dans ce fichier, jamais de texte saisi
}
// Store rayé : la couleur du groupe
function awning(n = 11) {
  let out = ''; const a = 94 / n, b = 100 / n;
  for (let k = 0; k < n; k++) {
    const x1 = 3 + a * k, x2 = x1 + a, y1 = b * k, y2 = y1 + b, dip = 41 + (k * 7 % 3);
    out += `<path class="${k % 2 ? 'w' : 'c'}" d="M${x1} 1.5L${x2} 1.5L${y2} 29Q${y2} ${dip} ${(y1 + y2) / 2} ${dip}Q${y1} ${dip} ${y1} 29Z"/>`;
  }
  return svg('awning', 100, 44, out, true);
}
// Guirlande : un fanion par article, hissé quand il est prêt (au-delà de 28, elle montre la proportion)
function bunting(done, total, from) {
  const n = Math.min(total, 28), on = total > 28 ? Math.floor(done / total * n) : done, was = total > 28 ? on : from;
  const W = n * 24 + 8, sag = x => 4 + 9 * (1 - Math.pow(2 * x / W - 1, 2));
  let out = `<path class="rope" d="M0 4Q${W / 2} 22 ${W} 4"/>`;
  for (let k = 0; k < n; k++) {
    const x = 6 + k * 24, y = sag(x), z = sag(x + 20), tip = Math.max(y, z) + 23 + (k * 5 % 4);
    out += `<path class="${k < on ? 'f' + k % 4 + (k >= was ? ' new' : '') : 'off'}" d="M${x} ${y}L${x + 20} ${z}L${x + 10 + (k % 3 - 1)} ${tip}Z"/>`;
  }
  const el = svg('bunting', W, 44, out); el.style.maxWidth = n * 40 + 'px'; return el;
}
function burst() {
  const pts = Array.from({ length: 28 }, (_, k) => { const a = k / 28 * Math.PI * 2, q = k % 2 ? 38 : 47 + (k * 3 % 4); return (50 + q * Math.cos(a)).toFixed(1) + ' ' + (50 + q * Math.sin(a)).toFixed(1); });
  return svg('burst', 100, 100, `<path d="M${pts.join('L')}Z"/>`);
}
// Cageot du marché : pain, bouteille, fromage, poireau
const crate = () => { const c = svg('crate', 240, 170, `
<ellipse class="sh" cx="122" cy="159" rx="104" ry="8"/>
<g class="good"><path fill="#4f9a58" d="M161 72C158 45 150 24 139 12c13 3 21 11 25 21 0-14 5-24 14-30-2 12-2 22 0 32 6-10 14-16 25-17-13 12-20 30-23 54z"/><path fill="#f4f0dc" d="M160 70h21l-2 36h-18z"/><path class="t" d="M166 74l1 26M174 74v24"/></g>
<g class="good"><path fill="#e9a44b" d="M42 112C30 84 26 50 36 24c4-10 17-9 20 1 7 27 9 56 8 84z"/><path class="t" d="M37 42c6 3 11 2 16-3M35 60c7 4 14 3 20-2M37 79c7 4 15 3 21-2"/></g>
<g class="good"><path fill="#3f6b4a" d="M75 110V62c0-9 8-11 8-20V20h15v22c0 9 8 11 8 20v48z"/><path fill="#d8402f" d="M82 10h17v13H82z"/><path fill="#fffaf0" d="M76 70h30v22H76z"/><path class="t" d="M82 78h17M82 84h11"/></g>
<g class="good"><path fill="#ffd53d" d="M108 108l3-24c14-12 31-18 47-19l4 43z"/><path fill="#ffe88a" d="M111 84l48 1 3 23h-54z"/><circle class="h" cx="121" cy="101" r="3.500"/><circle class="h" cx="153" cy="92" r="3"/>
<circle cx="130" cy="92" r="1.800" class="d"/><circle cx="142" cy="92" r="1.800" class="d"/><path class="t" d="M132 98c2 3 6 3 8 0"/></g>
<path fill="#d99a5b" d="M22 104l197-3-6 52-184 3z"/><path fill="none" d="M24 121l193-3M27 138l188-3"/><path fill="#c5854a" d="M42 103l13-1 1 53-12 1zM186 101l13-1-3 54-11 1z"/>
<path class="d" d="M49 111h.1M49 146h.1M192 109h.1M190 145h.1"/><path class="t" d="M80 112l19-1M120 129l26-1M88 146l14-1M156 110l12-1"/>`);
  c.addEventListener('click', e => slapCrate(c, e)); return c; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('tipar:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tipar:' + k, JSON.stringify(v)); } catch {} },
};
const plural = (n, one, many) => `${n} ${n > 1 ? (many || one + 's') : one}`;
const PALETTE = ['#e8508f', '#2f80ed', '#f2a33a', '#27ae60', '#9b51e0', '#eb5757', '#00a3a3'];
const EMOJIS = ['💗', '🎅', '⭐', '🦌', '🎄', '❄️', '🍪', '🎁', '🐱', '🌸', '🍷', '🧀'];
const EMOJI_LIST = ['💗','💙','💚','💛','🧡','💜','⭐','✨','🎄','🎅','🦌','❄️','🎁','🍪','🍷','🧀','🐱','🐶','🦊','🐻','🌸','🌈','😎','🥳']; // 24 : assez pour choisir, pas trop pour hésiter

function genPassword() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = new Uint32Array(8); crypto.getRandomValues(b);
  return Array.from(b, n => a[n % a.length]).join('').replace(/^(.{4})/, '$1-');
}
const LINK_RE = /#\/e\/([A-Za-z0-9_-]{10,})(?:\/k\/([A-Za-z0-9-]+))?/;
const linkFor = slug => location.origin + location.pathname + '#/e/' + slug;
function errText(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (m.includes('bad_password')) return 'Mot de passe incorrect.';
  if (m.includes('not_found')) return 'Ce lien ne correspond à aucune liste.';
  if (m.toLowerCase().includes('anonymous')) return 'Connexion anonyme désactivée dans Supabase (Authentication → Providers).';
  if (/failed to fetch|load failed|networkerror/i.test(m)) return 'Pas de connexion.';
  return 'Erreur : ' + m;
}

async function ensureSession() {
  const { data } = await sb.auth.getSession();
  if (data.session) return;
  const { error } = await sb.auth.signInAnonymously();
  if (error) throw error;
}

// Message en bas de l'écran, avec une action quand on peut revenir en arrière.
let toastEl = null, toastTimer = 0;
function hideToast(quick) {
  clearTimeout(toastTimer); const el = toastEl; toastEl = null; if (!el) return;
  const a = quick === true ? null : move(el, [{ opacity: 1 }, { opacity: 0, translate: '-50% 12px' }], 130, 'ease-in', { fill: 'forwards' });
  if (a) { el.inert = true; a.onfinish = () => el.remove(); } else el.remove();
}
function toast(text, fn, label = 'Annuler') {
  hideToast(true);
  toastEl = h('div', { className: 'toast', role: 'status' }, h('span', {}, text),
    fn ? h('button', { type: 'button', onclick: () => { hideToast(); fn(); } }, label) : null);
  (sheet ? sheet.el : document.body).append(toastEl);
  move(toastEl, [{ translate: '-50% 26px', rotate: '2deg', scale: .94, opacity: 0 }, { translate: '-50% 0', rotate: '0deg', scale: 1, opacity: 1 }], 240, SPRING);
  toastTimer = setTimeout(hideToast, fn ? 5000 : 2200);
}

// ───────── mouvement ─────────
// Règles : 300 ms au plus pour ce qu'on répète, plus de spectacle pour ce qui est rare (ouvrir, finir) ;
// rien ne tourne en boucle ; on n'anime que position, échelle et opacité ; rien au clavier ni si l'appareil demande moins d'animations.
const OUT = 'cubic-bezier(.16,1,.3,1)', SPRING = 'cubic-bezier(.3,1.5,.5,1)';
let byKey = false;
addEventListener('keydown', () => { byKey = true; }, true);
addEventListener('pointerdown', () => { byKey = false; }, true);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (byKey && matchMedia('(pointer: fine)').matches);
const move = (el, frames, duration, easing = OUT, more = {}) => el && !still() && el.animate ? el.animate(frames, { duration, easing, ...more }) : null;
const onScreen = q => q.width > 0 && q.bottom > 0 && q.top < innerHeight;
// Scène : ce qui sort de l'écran est coupé et n'élargit jamais la page
const stage = h('div', { className: 'stage', 'aria-hidden': 'true' });
// Copie posée par-dessus la page, le temps de disparaître
function ghost(el, q, frames, duration, easing) {
  if (still()) return;
  el.classList.add('fx'); el.inert = true;
  Object.assign(el.style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px' });
  if (!stage.isConnected) document.body.append(stage);
  stage.append(el);
  el.animate(frames, { duration, easing, fill: 'forwards' }).onfinish = () => el.remove();
}
// Petits traits d'impact, comme dans une bande dessinée
function pow(x, y, size = 58) {
  const rays = Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4 + .3, l = k % 2 ? 44 : 48; return `M${50 + 32 * Math.cos(a)} ${50 + 32 * Math.sin(a)}L${50 + l * Math.cos(a)} ${50 + l * Math.sin(a)}`; }).join('');
  ghost(svg('pow', 100, 100, `<path class="edge" d="${rays}"/><path d="${rays}"/>`), { left: x - size / 2, top: y - size / 2, width: size, height: size }, [{ scale: .5 }, { scale: 1.1, opacity: 1, offset: .5 }, { scale: 1.25, opacity: 0 }], 280, 'ease-out');
}
const flap = (el, delay = 0) => move(el, [{ scale: '1 1' }, { scale: '1.02 .72', offset: .25 }, { scale: '.99 1.18', offset: .55 }, { scale: '1 1' }], 380, 'ease-out', { delay });
const bump = el => move(el, [{ scale: 1 }, { scale: 1.45, offset: .35 }, { scale: 1 }], 260, 'ease-out');
const shake = el => move(el, [0, -7, 6, -4, 2, 0].map(x => ({ translate: x + 'px' })), 260, 'linear');
function slapCrate(c, e) {
  pow(e.clientX, e.clientY, 90); navigator.vibrate?.(12);
  move(c, [{ scale: '1 1' }, { scale: '1.08 .86', offset: .2 }, { scale: '.97 1.05', offset: .55 }, { scale: '1 1' }], 420, 'ease-out');
  c.querySelectorAll('.good').forEach((g, k) => move(g, [{ translate: '0 0', rotate: '0deg' }, { translate: `0 -${26 + k * 5}px`, rotate: (k % 2 ? 9 : -8) + 'deg', offset: .4, easing: 'ease-in' }, { translate: '0 0', rotate: '0deg' }], 520, 'ease-out', { delay: 40 + k * 35 }));
}
// Fin de liste : les fanions se décrochent et retombent
function party(from) {
  if (still()) return;
  const q = from.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
  for (let k = 0; k < 26; k++) {
    const a = k / 26 * Math.PI * 2, far = 90 + (k * 37 % 90), dx = Math.cos(a) * far * 1.5 - (x > innerWidth * .6 ? 90 : 0), dy = Math.sin(a) * far - 60, turn = (k % 2 ? 1 : -1) * (180 + k * 23 % 200);
    ghost(svg('bit', 24, 26, `<path class="f${k % 4}" d="M2 2L22 3L12 24Z"/>`), { left: x - 10, top: y - 11, width: 20, height: 22 }, [
      { translate: '0 0', rotate: '0deg', scale: .3, easing: 'cubic-bezier(.1,.8,.3,1)' },
      { translate: `${dx}px ${dy}px`, rotate: turn / 2 + 'deg', scale: 1, opacity: 1, offset: .4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { translate: `${dx * 1.15}px ${dy + innerHeight * .7}px`, rotate: turn + 'deg', scale: 1, opacity: 0 }], 1300, 'linear');
  }
}
// La ligne cochée reste visible un instant (coche, trait), puis la page se met à jour. L'enregistrement, lui, n'attend pas.
let holdTimer = 0, holdDirty = false;
function holdRender(ms) { if (!holdTimer) holdTimer = setTimeout(releaseHold, ms); }
function releaseHold() { clearTimeout(holdTimer); holdTimer = 0; if (holdDirty) { holdDirty = false; renderEvent(); } }
// Avant / après : chaque ligne glisse de son ancienne place à la nouvelle, on ne perd pas l'article des yeux.
function snapshotPlaces() {
  const rows = new Map(), cols = new Map();
  for (const el of app.querySelectorAll('.family')) { const q = el.getBoundingClientRect(); if (onScreen(q)) rows.set(el.dataset.id, { el, q, col: el.closest('.col').dataset.gid }); }
  for (const el of app.querySelectorAll('.board > *')) cols.set(el.dataset.gid ?? 'new', el.getBoundingClientRect());
  return { rows, cols };
}
function playPlaces({ rows, cols }) {
  const shift = new Map(), MS = 280;
  for (const el of app.querySelectorAll('.board > *')) {
    const key = el.dataset.gid ?? 'new', o = cols.get(key), q = el.getBoundingClientRect(); if (!o || !q.width || !o.width) continue;
    const dx = o.left - q.left, dy = o.top - q.top; shift.set(key, [dx, dy]);
    if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && (onScreen(o) || onScreen(q))) move(el, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], MS);
  }
  const now = new Map([...app.querySelectorAll('.family')].map(el => [el.dataset.id, el]));
  let out = 0;
  for (const [id, o] of rows) {
    const el = now.get(id), q = el && el.getBoundingClientRect();
    if (q && q.width) {
      const gid = el.closest('.col').dataset.gid, [sx, sy] = shift.get(gid) || [0, 0], dx = o.q.left - q.left, dy = o.q.top - q.top, changed = gid !== o.col;
      if (Math.abs(dx - sx) < 1 && Math.abs(dy - sy) < 1) continue;
      move(el, [{ translate: `${dx - sx}px ${dy - sy}px` }, { translate: '0 0' }], MS);
      if (changed) { el.classList.add('flying'); const f = move(el, [{ scale: 1, rotate: '0deg' }, { scale: 1.04, rotate: '-2.5deg', offset: .4 }, { scale: 1, rotate: '0deg' }], MS + 40, 'ease-out'); if (f) f.onfinish = () => el.classList.remove('flying'); else el.classList.remove('flying'); }
    } else if (++out <= 6) { // la ligne n'est plus visible : elle part vers l'endroit où la retrouver
      const it = itemOf(id), col = app.querySelector(`.col[data-gid="${o.col}"]`);
      const to = it && (it.done ? col?.querySelector('.donefold summary') : app.querySelector(`[data-f="tab-${it.group_id || 'pool'}"]`));
      const t = to && to.getBoundingClientRect();
      if (t && onScreen(t)) { ghost(o.el, o.q, [{ translate: '0 0', scale: 1, opacity: 1 }, { translate: `${t.left + 60 - o.q.left - o.q.width / 2}px ${t.top + t.height / 2 - o.q.top - o.q.height / 2}px`, scale: .25, opacity: .2 }], 230, 'cubic-bezier(.5,0,.8,.5)'); }
      else ghost(o.el, o.q, [{ scale: 1, opacity: 1 }, { scale: .94, opacity: 0 }], 140, 'ease-in');
    }
  }
}

// ───────── feuille : un seul modèle de fenêtre pour tout [Jakob, Similarity] ─────────
// Sur téléphone elle monte du bas (à portée de pouce [Fitts]), sur ordinateur elle s'ouvre au centre.
function leave(el) { // la vraie fenêtre se ferme tout de suite, une copie finit le geste
  if (still()) return;
  const q = el.getBoundingClientRect(), c = el.cloneNode(true); c.removeAttribute('open'); c.classList.add('leaving');
  ghost(c, q, [{ translate: '0 0' }, { translate: `0 ${innerHeight - q.top}px` }], 170, 'cubic-bezier(.5,0,.9,.6)');
}
let sheet = null; // { el, end, refresh }
function closeSheet() { if (sheet) sheet.end(); }
function openSheet(title, body, { onclose, refresh } = {}) {
  closeSheet();
  const el = h('dialog', { className: 'sheet', 'aria-label': title },
    h('div', { className: 'sheet-in' },
      h('div', { className: 'sheet-head' }, h('h2', {}, title),
        h('button', { type: 'button', className: 'icon', 'aria-label': 'Fermer', onclick: closeSheet }, icon('x'))), body));
  let ended = false;
  const end = () => { if (ended) return; ended = true; if (sheet && sheet.el === el) sheet = null; leave(el); el.close(); el.remove(); onclose && onclose(); };
  let downOnBackdrop = false;
  el.addEventListener('pointerdown', e => { downOnBackdrop = e.target === el; });
  el.addEventListener('click', e => { if (e.target === el && downOnBackdrop) end(); });
  el.addEventListener('close', end);
  sheet = { el, end, refresh };
  document.body.append(el); el.showModal();
  return el;
}
// Clavier du téléphone : la barre d'ajout et les feuilles restent au-dessus.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const place = () => {
    const kb = vv.scale > 1.01 ? 0 : innerHeight - vv.height - vv.offsetTop;
    document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
  };
  vv.addEventListener('resize', place); vv.addEventListener('scroll', place);
}

// Emoji + couleur, choisis au même endroit [Chunking]
function lookPicker(look, onchange = () => {}) {
  const other = h('input', { placeholder: 'Autre emoji', maxLength: 8, 'aria-label': 'Autre emoji', autocomplete: 'off' });
  const custom = h('input', { type: 'color', value: look.color, 'aria-label': 'Autre couleur' });
  const ems = EMOJI_LIST.map(em => h('button', { type: 'button', onclick: () => { look.emoji = em; other.value = ''; sync(); } }, em));
  const cos = PALETTE.map(c => h('button', { type: 'button', color: c, 'aria-label': 'Couleur ' + c, onclick: () => { look.color = custom.value = c; sync(); } }));
  const sync = () => {
    ems.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === look.emoji)));
    cos.forEach((b, k) => b.setAttribute('aria-pressed', String(PALETTE[k] === look.color)));
    custom.classList.toggle('on', !PALETTE.includes(look.color)); onchange(look);
  };
  if (!EMOJI_LIST.includes(look.emoji)) other.value = look.emoji;
  other.addEventListener('input', () => { const v = other.value.trim(); if (v) { look.emoji = v; sync(); } });
  other.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  custom.addEventListener('input', () => { look.color = custom.value; sync(); });
  sync();
  return h('div', { className: 'stack' }, h('div', { className: 'egrid' }, ems), other,
    h('div', { className: 'swatches' }, cos, custom));
}

// ───────── routage ─────────
let channel = null, S = null, routeNo = 0; // S = { ev, slug, groups, items }
async function route() {
  const no = ++routeNo;
  clearTimeout(holdTimer); holdTimer = 0; holdDirty = false; closeSheet(); hideToast(true); S = null; dock?.el.remove(); dock = null;
  if (channel) { sb.removeChannel(channel); channel = null; }
  app.inert = false; shareBtn.hidden = true; hTitle.textContent = ''; backBtn.hidden = true;
  document.body.classList.remove('has-dock'); document.title = 'Tipar';
  const m = nav.hash.match(LINK_RE);
  if (m && m[2]) { // lien complet : le mot de passe est dans le lien, on le garde et on le retire de la barre d'adresse
    store.set('pw:' + m[1], m[2]);
    history.replaceState(null, '', '#/e/' + m[1]);
  }
  if (m) { backBtn.hidden = false; showSnapshot(m[1]) || showSkeleton(); }
  try {
    await ensureSession();
    if (no !== routeNo) return;
    if (m) await showEvent(m[1], no); else showHome();
  } catch (e) {
    if (no !== routeNo) return;
    if (S && S.stale && /fetch|load failed|network/i.test(String(e && e.message))) { // hors ligne : la liste reste lisible
      return toast('Pas de connexion : dernière version connue.', route, 'Réessayer');
    }
    S = null; app.inert = false; if (m) store.set('snap:' + m[1], null);
    app.replaceChildren(h('div', { className: 'stack fail' }, h('p', { className: 'err' }, errText(e)),
      h('div', { className: 'row' }, h('button', { className: 'btn', onclick: route }, 'Réessayer'), h('a', { className: 'btn ghost', href: '#/' }, 'Mes listes'))));
  }
}
window.addEventListener('hashchange', route);
// Liste déjà ouverte ici : on montre la dernière version connue, en lecture seule, le temps de la mettre à jour [Doherty]
function showSnapshot(slug) {
  const d = store.get('snap:' + slug, null); if (!d) return false;
  S = { ...d, slug, wasDone: null, dest: null, stale: true };
  hTitle.textContent = d.ev.title; app.inert = true; renderEvent(); return true;
}
let snapTimer = 0;
function saveSnapshot() {
  clearTimeout(snapTimer); const s = S;
  snapTimer = setTimeout(() => { if (S === s) store.set('snap:' + s.slug, { ev: s.ev, groups: s.groups, items: s.items }); }, 400);
}
// La forme de la page arrive tout de suite, le contenu suit [Doherty]
function showSkeleton() {
  app.replaceChildren(h('div', { className: 'skel', role: 'status', 'aria-label': 'Chargement' }));
}

// ───────── accueil ─────────
function showHome(creating = false) {
  const recent = store.get('recent', []);
  // Ses listes d'abord [Pareto, Serial Position], avec ce qu'il y reste à faire [Zeigarnik]
  const recentEl = recent.length ? h('section', { className: 'recent' }, h('h2', {}, 'Mes listes'),
    h('div', { className: 'recent-list stall', color: '#4f78d8' }, awning(), recent.map(r => h('div', { className: 'recent-item' },
      h('a', { href: '#/e/' + r.slug }, h('span', { className: 'mk', 'aria-hidden': 'true' }, r.total ? r.done + '/' + r.total : ''), h('span', { className: 'rt' }, h('strong', {}, r.title),
        r.total ? h('span', { className: 'note' }, r.done === r.total ? 'Tout est prêt' : 'Encore ' + plural(r.total - r.done, 'article')) : null)),
      h('button', { className: 'icon', 'aria-label': 'Retirer « ' + r.title + ' » de mes listes', title: 'Retirer de mes listes (la liste n\'est pas supprimée)', onclick: () => {
        store.set('recent', store.get('recent', []).filter(x => x.slug !== r.slug)); store.set('snap:' + r.slug, null); showHome(creating);
        toast('« ' + r.title + ' » retirée de mes listes', () => { store.set('recent', recent); showHome(creating); });
      } }, icon('x')))))) : null;
  const showForm = creating || !recent.length; // le formulaire n'apparaît que si on en a besoin [Hick]
  const form = showForm ? createForm() : null;
  app.replaceChildren(h('div', { className: 'home' }, crate(), h('h1', {}, 'Qui prend quoi ?'),
    h('p', { className: 'lead' }, "Une liste partagée par simple lien : chaque groupe prend ce qu'il apporte. Pas besoin de compte."),
    recentEl,
    showForm ? [h('h2', { className: 'sec' }, recent.length ? 'Nouvelle liste' : 'Créer une liste'), form]
      : h('button', { className: 'btn wide', onclick: () => showHome(true) }, 'Créer une nouvelle liste'),
    openLinkForm()));
  if (showForm && (creating || matchMedia('(pointer:fine)').matches)) form.querySelector('input').focus();
}
function createForm() {
  const rows = []; const box = h('div', { className: 'stack tight' });
  const addRow = focus => {
    const i = rows.length;
    const r = { look: { emoji: EMOJIS[i % EMOJIS.length], color: PALETTE[i % PALETTE.length] } };
    r.name = h('input', { placeholder: i ? 'Ex. Les cousins' : 'Ex. Chez nous', maxLength: 60, 'aria-label': 'Nom du groupe', autocomplete: 'off' });
    const b = h('button', { type: 'button', className: 'look', 'aria-label': "Changer l'emoji et la couleur", onclick: () =>
      openSheet('Emoji et couleur', [lookPicker(r.look, paint), h('button', { type: 'button', className: 'btn wide', onclick: closeSheet }, 'Terminé')]) });
    const paint = () => { b.textContent = r.look.emoji; b.style.setProperty('--c', r.look.color); };
    paint();
    r.el = h('div', { className: 'grow-row' }, b, r.name,
      h('button', { type: 'button', className: 'icon', 'aria-label': 'Retirer ce groupe', onclick: () => { r.gone = true; r.el.remove(); } }, icon('x')));
    rows.push(r); box.append(r.el); if (focus) r.name.focus();
  };
  addRow(); addRow();
  const title = h('input', { placeholder: 'Ex. Noël 2026', required: true, maxLength: 120, autocomplete: 'off' });
  const pwOn = h('input', { type: 'checkbox', checked: true });
  const msg = h('p', { className: 'err', hidden: true, role: 'alert' });
  const submit = h('button', { className: 'btn wide', type: 'submit' }, 'Créer la liste');
  return h('form', { className: 'stack panel', onsubmit: async e => {
    e.preventDefault(); msg.hidden = true; const t = title.value.trim(); if (!t) return title.focus();
    submit.disabled = true; submit.textContent = 'Création…';
    const groups = rows.filter(r => !r.gone && r.name.value.trim()).map(r => ({ ...r.look, name: r.name.value.trim() }));
    const password = pwOn.checked ? genPassword() : null;
    const { data: slug, error } = await sb.rpc('create_event', { p_title: t, p_password: password, p_groups: groups });
    submit.disabled = false; submit.textContent = 'Créer la liste';
    if (error) { msg.textContent = errText(error); msg.hidden = false; return; }
    if (password) store.set('pw:' + slug, password);
    remember(slug, t); track('event_create');
    store.set('justCreated', { slug });
    nav.go('#/e/' + slug);
  } },
    h('label', { className: 'field' }, h('span', { className: 'lab' }, 'Nom de la liste'), title),
    h('div', { className: 'field' }, h('span', { className: 'lab' }, 'Groupes ', h('span', { className: 'note' }, '(modifiables ensuite)')), box,
      h('button', { type: 'button', className: 'textbtn', onclick: () => addRow(true) }, icon('plus'), 'Ajouter un groupe')),
    h('label', { className: 'check' }, pwOn, h('span', {}, 'Protéger par un mot de passe', h('span', { className: 'note' }, 'Créé tout seul et glissé dans le lien : personne n\'aura à le taper.'))),
    msg, submit);
}
// Coller un lien reçu : on accepte le message entier, le lien ou juste sa fin [Postel]
function openLinkForm() {
  const inp = h('input', { placeholder: 'Collez le lien ou le message reçu', autocomplete: 'off', 'aria-label': 'Lien reçu' });
  const msg = h('p', { className: 'err', hidden: true, role: 'alert' });
  const go = () => {
    const v = inp.value.trim(); const m = v.match(LINK_RE) || (/^[A-Za-z0-9_-]{20,24}$/.test(v) ? ['#/e/' + v] : null);
    if (!m) { msg.textContent = 'Ce lien ne ressemble pas à un lien Tipar.'; msg.hidden = false; shake(inp); return; }
    msg.hidden = true; nav.go(m[0]);
  };
  inp.addEventListener('paste', () => setTimeout(() => { if (LINK_RE.test(inp.value)) go(); }, 0));
  return h('details', { className: 'fold' }, h('summary', {}, "J'ai reçu un lien"),
    h('form', { className: 'stack tight', onsubmit: e => { e.preventDefault(); go(); } },
      h('div', { className: 'inline' }, inp, h('button', { className: 'btn' }, 'Ouvrir')), msg));
}
function remember(slug, title) {
  const all = store.get('recent', []); const old = all.find(x => x.slug === slug);
  store.set('recent', [{ ...old, slug, title }, ...all.filter(x => x.slug !== slug)].slice(0, 20));
}

// ───────── événement ─────────
async function showEvent(slug, no) {
  const joined = await sb.rpc('join_event', { p_slug: slug, p_password: store.get('pw:' + slug, null) });
  if (no !== routeNo) return;
  if (joined.error && /bad_password/.test(joined.error.message)) { S = null; app.inert = false; store.set('snap:' + slug, null); return askPassword(slug); }
  if (joined.error) throw joined.error;
  const ev = joined.data[0];
  const [g, it] = await Promise.all([
    sb.from('groups').select('*').eq('event_id', ev.id).order('position'),
    sb.from('items').select('*').eq('event_id', ev.id).order('created_at'),
  ]);
  if (no !== routeNo) return;
  if (g.error) throw g.error; if (it.error) throw it.error;
  remember(slug, ev.title); track('event_open');
  S = { ev, slug, groups: g.data.filter(x => !pending.has(x.id)), items: it.data.filter(x => !pending.has(x.id) && !pending.has(x.parent_id)), wasDone: null, dest: null };
  app.inert = false;
  const v = view(); if (v !== 'all' && v !== 'pool') S.dest = v;
  hTitle.textContent = ev.title; document.title = ev.title + ' · Tipar'; shareBtn.hidden = false;
  document.body.classList.add('has-dock');
  subscribe(); renderEvent();
  const jc = store.get('justCreated', null);
  if (jc && jc.slug === slug) { store.set('justCreated', null); openShare(true); }
}

function askPassword(slug) {
  const inp = h('input', { placeholder: 'abcd-1234', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Mot de passe' });
  const msg = h('p', { className: 'err', hidden: true, role: 'alert' });
  app.replaceChildren(h('div', { className: 'home' }, h('h1', {}, 'Mot de passe'),
    h('p', { className: 'lead' }, 'Cette liste est protégée. Entrez le mot de passe reçu avec le lien.'),
    h('form', { className: 'stack panel', onsubmit: async e => {
      e.preventDefault(); msg.hidden = true;
      const raw = inp.value.trim(); if (!raw) return;
      // Majuscules, espaces ou tiret oublié : on corrige au lieu de refuser [Postel]
      const flat = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
      const tries = [...new Set([(raw.match(LINK_RE) || [])[2] || raw, flat.length === 8 ? flat.slice(0, 4) + '-' + flat.slice(4) : raw])];
      let error;
      for (const pw of tries) {
        ({ error } = await sb.rpc('join_event', { p_slug: slug, p_password: pw }));
        if (!error) { store.set('pw:' + slug, pw); return route(); }
      }
      msg.textContent = errText(error); msg.hidden = false; inp.select(); shake(inp);
    } }, h('div', { className: 'inline' }, inp, h('button', { className: 'btn' }, 'Entrer')), msg)));
  inp.focus();
}

function subscribe() {
  const id = S.ev.id;
  const apply = (list, p) => {
    if (!S) return;
    if (p.eventType === 'DELETE') { S[list] = S[list].filter(x => x.id !== p.old.id); return; }
    const row = p.new; if (pending.has(row.id) || pending.has(row.parent_id)) return; // en cours de suppression ici
    const i = S[list].findIndex(x => x.id === row.id);
    if (i >= 0) S[list][i] = row; else S[list].push(row);
  };
  channel = sb.channel('ev:' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'event_id=eq.' + id }, p => { apply('items', p); renderEvent(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups', filter: 'event_id=eq.' + id }, p => { apply('groups', p); sortGroups(); renderEvent(); })
    .subscribe();
}
const sortGroups = () => S && S.groups.sort((a, b) => a.position - b.position);

// ───────── lecture de l'état : une seule façon de compter, partout la même ─────────
const itemOf = id => S.items.find(x => x.id === id);
const groupOf = id => S.groups.find(x => x.id === id);
const tops = () => S.items.filter(i => !i.parent_id);
const kidsOf = id => S.items.filter(c => c.parent_id === id).sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
// Articles d'un groupe + sous-articles pris dans l'article d'un autre groupe
const listOf = g => ({
  list: tops().filter(i => (i.group_id || null) === (g ? g.id : null)),
  extra: g ? S.items.filter(i => i.parent_id && i.group_id === g.id && itemOf(i.parent_id) && itemOf(i.parent_id).group_id !== g.id) : [],
});
const countOf = g => { const { list, extra } = listOf(g); const a = [...list, ...extra]; return { total: a.length, done: a.filter(i => i.done).length }; };
const me = () => { const id = store.get('me:' + S.slug, null); return groupOf(id) ? id : null; };
const setMe = id => { store.set('me:' + S.slug, id); };
const orderedGroups = () => { const m = me(); return [...S.groups].sort((a, b) => (b.id === m) - (a.id === m)); }; // son groupe en premier [Serial Position]
const view = () => { const v = store.get('view:' + S.slug, 'all'); return v === 'pool' || groupOf(v) ? v : 'all'; };
function setView(v) { releaseHold(); store.set('view:' + S.slug, v); S.dest = v === 'all' || v === 'pool' ? null : v; renderEvent(); }

// ───────── écritures : l'écran change tout de suite, Supabase suit [Doherty] ─────────
async function patchRow(table, id, patch) {
  const s = S, list = table; const row = s[list].find(x => x.id === id); if (!row) return;
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, row[k] ?? null]));
  Object.assign(row, patch); renderEvent();
  const { error } = await sb.from(table).update(patch).eq('id', id);
  if (!error || S !== s) return;
  const now = s[list].find(x => x.id === id); if (now) Object.assign(now, before);
  renderEvent(); toast('Non enregistré. ' + errText(error), () => patchRow(table, id, patch), 'Réessayer');
}
const patchItem = (id, patch) => patchRow('items', id, patch);
const patchGroup = (id, patch) => patchRow('groups', id, patch);

async function writeDone(changes) { // Map id → fait ou non
  const s = S, before = new Map();
  for (const [id, v] of changes) { const i = itemOf(id); if (i) { before.set(id, i.done); i.done = v; } }
  renderEvent();
  const res = await Promise.all([true, false].map(v => { const ids = [...changes].filter(c => c[1] === v).map(c => c[0]);
    return ids.length ? sb.from('items').update({ done: v }).in('id', ids) : {}; }));
  const bad = res.find(r => r.error);
  if (bad && S === s) {
    for (const [id, v] of before) { const i = itemOf(id); if (i) i.done = v; }
    renderEvent(); toast('Non enregistré. ' + errText(bad.error), () => writeDone(changes), 'Réessayer');
  }
}
function setDone(i, v) {
  const changes = new Map([[i.id, v]]);
  if (!i.parent_id && v) kidsOf(i.id).forEach(c => c.done || changes.set(c.id, true)); // article prêt = ses sous-articles aussi
  const parent = i.parent_id && itemOf(i.parent_id);
  if (parent) { const all = kidsOf(parent.id).every(c => c.id === i.id ? v : c.done); if (all !== parent.done) changes.set(parent.id, all); }
  const undo = new Map([...changes].map(([id]) => [id, itemOf(id).done]));
  const row = app.querySelector(`[data-row="${i.id}"]`);
  if (v && row) {
    navigator.vibrate?.(8);
    if (!still()) {
      const q = row.querySelector('input').getBoundingClientRect();
      row.classList.add('done', 'just'); pow(q.left + q.width / 2, q.top + q.height / 2); holdRender(260);
    }
  }
  writeDone(changes);
  if (v) toast('« ' + i.name + ' » : fait', () => writeDone(undo));
}
function assign(i, gid) {
  const old = i.group_id || null; if (old === gid) return;
  // les sous-articles qui suivaient l'article continuent de le suivre
  if (!i.parent_id && old) kidsOf(i.id).filter(c => c.group_id === old).forEach(c => patchItem(c.id, { group_id: null }));
  S.flap = gid || ''; patchItem(i.id, { group_id: gid });
  const g = groupOf(gid);
  if (!sheet) toast(g ? `« ${i.name} » : pris par ${g.emoji} ${g.name}` : `« ${i.name} » : à prendre`, () => patchItem(i.id, { group_id: old }));
}
async function addItems(rows, parentId = null, groupId = null) {
  const s = S, t = Date.now(), out = [];
  // parent_id n'est envoyé que pour un sous-article : la liste marche même sans la colonne parent_id
  const make = (r, p, g) => { const x = { id: crypto.randomUUID(), event_id: s.ev.id, name: r.name, qty: r.qty || null, group_id: g, done: false, created_at: new Date(t + out.length).toISOString(), ...(p ? { parent_id: p } : {}) }; out.push(x); return x.id; };
  for (const r of rows) { const id = make(r, parentId, groupId); if (!parentId) r.children.forEach(c => make(c, id, null)); }
  if (!parentId) { s.fresh = new Set(out.map(x => x.id)); setTimeout(() => { s.fresh = null; app.querySelectorAll('.fresh').forEach(e => e.classList.remove('fresh')); }, 1600); }
  const sent = sendItems(s, out);
  if (!parentId) app.querySelector('.it.fresh')?.scrollIntoView({ block: 'nearest' });
  if (!parentId) app.querySelectorAll('.it.fresh').forEach((el, k) => k < 6 && move(el.closest('.family'), [{ scale: '.96 .5', translate: '0 14px' }, { scale: '1.01 1.08', translate: '0 -3px', offset: .6 }, { scale: '1 1', translate: '0 0' }], 280, 'ease-out', { delay: k * 30, fill: 'backwards' })); // on voit où il est arrivé [Von Restorff]
  await sent;
}
async function sendItems(s, out) {
  s.items.push(...out.map(x => ({ parent_id: null, ...x }))); renderEvent();
  const { error } = await sb.from('items').insert(out);
  if (!error || S !== s) return;
  const ids = new Set(out.map(x => x.id)); s.items = s.items.filter(x => !ids.has(x.id)); renderEvent();
  toast('Non ajouté. ' + errText(error), () => sendItems(s, out), 'Réessayer');
}
async function addGroup(g, mine) {
  const s = S, row = { ...g, id: crypto.randomUUID(), event_id: s.ev.id, position: Math.max(-1, ...s.groups.map(x => x.position)) + 1 };
  s.groups.push({ ...row }); if (mine) setMe(row.id); renderEvent();
  const { error } = await sb.from('groups').insert(row);
  if (!error || S !== s) return row.id;
  s.groups = s.groups.filter(x => x.id !== row.id); renderEvent(); toast('Groupe non ajouté. ' + errText(error), () => addGroup(g, mine), 'Réessayer');
}
// Suppression rattrapable : disparaît tout de suite, vraiment supprimé après 5 s sans « Annuler ».
const pending = new Map(); // id → { table, timer }
const sendDelete = (table, id) => sb.from(table).delete().eq('id', id).then(r => r);
function softDelete(table, id, label, restore) {
  const s = S;
  const timer = setTimeout(async () => {
    const { error } = await sendDelete(table, id); pending.delete(id);
    if (error && S === s) { restore(); renderEvent(); toast('Non supprimé. ' + errText(error)); }
  }, 5000);
  pending.set(id, { table, timer }); renderEvent();
  toast(label, () => { clearTimeout(timer); pending.delete(id); if (S === s) { restore(); renderEvent(); } });
}
addEventListener('pagehide', () => { for (const [id, p] of pending) { clearTimeout(p.timer); sendDelete(p.table, id); } pending.clear(); });
function deleteItem(id) {
  const it = itemOf(id); if (!it) return;
  const removed = S.items.filter(x => x.id === id || x.parent_id === id);
  S.items = S.items.filter(x => !removed.includes(x));
  softDelete('items', id, '« ' + it.name + ' » supprimé', () => S.items.push(...removed.filter(r => !itemOf(r.id))));
}
function deleteGroup(id) {
  const g = groupOf(id); if (!g) return;
  const owned = S.items.filter(i => i.group_id === id).map(i => i.id);
  S.groups = S.groups.filter(x => x.id !== id); S.items.forEach(i => { if (i.group_id === id) i.group_id = null; });
  if (S.dest === id) S.dest = null;
  softDelete('groups', id, 'Groupe « ' + g.name + ' » supprimé', () => {
    S.groups.push(g); sortGroups(); S.items.forEach(i => { if (owned.includes(i.id)) i.group_id = id; });
  });
}

// ───────── glisser-déposer à la souris ─────────
// Au doigt, « Prendre » et la fiche de l'article font la même chose sans précision de geste [Fitts].
let drag = null;
const colAt = (x, y) => document.elementFromPoint(x, y)?.closest('.col');
function startDrag(e, item) {
  e.preventDefault();
  const card = e.currentTarget.closest('.it'); const r = card.getBoundingClientRect();
  const ghost = card.cloneNode(true); ghost.classList.add('drag-ghost');
  Object.assign(ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
  document.body.append(ghost); card.classList.add('dragging'); document.body.classList.add('is-dragging');
  drag = { id: item.id, card, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null, x: e.clientX, y: e.clientY, raf: 0 };
  const scroll = () => { // défilement auto près des bords
    if (!drag) return;
    const v = drag.y < 70 ? -12 : drag.y > innerHeight - 70 ? 12 : 0;
    if (v) { scrollBy(0, v); hover(); }
    drag.raf = requestAnimationFrame(scroll);
  };
  drag.raf = requestAnimationFrame(scroll);
  addEventListener('pointermove', moveDrag, { passive: false });
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
}
function hover() {
  const c = colAt(drag.x, drag.y);
  if (c !== drag.over) { drag.over?.classList.remove('over'); c?.classList.add('over'); drag.over = c; }
}
function moveDrag(e) {
  if (!drag) return; e.preventDefault();
  drag.x = e.clientX; drag.y = e.clientY;
  drag.ghost.style.left = (e.clientX - drag.dx) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
  hover();
}
function endDrag(e) {
  if (!drag) return;
  const d = drag; drag = null; cancelAnimationFrame(d.raf);
  removeEventListener('pointermove', moveDrag); removeEventListener('pointerup', endDrag); removeEventListener('pointercancel', endDrag);
  const c = colAt(d.x, d.y);
  d.ghost.remove(); d.card.classList.remove('dragging'); d.over?.classList.remove('over'); document.body.classList.remove('is-dragging');
  const it = S && itemOf(d.id); if (e.type === 'pointercancel' || !c || !it) return;
  assign(it, c.dataset.gid || null);
}

// ───────── rendu de la liste ─────────
const foldOpen = {}; // parties « Faits » dépliées
let openedAt = -1; // numéro de l'ouverture déjà animée
function renderEvent() {
  if (!S) return;
  if (holdTimer) { holdDirty = true; return; }
  // On garde le focus clavier et la position des onglets d'un rendu à l'autre
  const f = app.contains(document.activeElement) ? document.activeElement.dataset.f : null;
  const tabsX = app.querySelector('.tabs')?.scrollLeft;

  const v = view(), all = tops(), done = all.filter(i => i.done).length, total = all.length;
  const pool = all.filter(i => !i.group_id && !i.done).length;
  store.set('recent', store.get('recent', []).map(r => r.slug === S.slug ? { ...r, done, total } : r));
  const allDone = total > 0 && done === total;
  const just = allDone && S.wasDone === false; // on vient de finir
  S.wasDone = allDone;

  const same = S.view === v && !still(), places = same ? snapshotPlaces() : null, nums = S.nums; S.view = v;
  const groups = orderedGroups();
  const single = v !== 'all';
  // La réserve passe en premier tant qu'il reste à prendre, en dernier ensuite [Serial Position]
  const cols = v === 'all' ? (pool || !groups.length ? [col(null), ...groups.map(col)] : [...groups.map(col), col(null)]) : [col(v === 'pool' ? null : groupOf(v))];
  app.replaceChildren(...[summary(done, total, pool, allDone, just), tabs(v, pool, groups),
    h('div', { className: 'board' + (single ? ' single' : '') }, cols,
      single ? null : h('button', { className: 'newgroup', 'data-f': 'newgroup', onclick: () => openGroup() }, icon('plus'), h('span', {}, 'Ajouter un groupe')))].filter(Boolean));
  if (!S.stale) {
    if (!dock) dock = makeDock();
    if (!dock.el.isConnected) app.after(dock.el);
    dock.refresh(); saveSnapshot();
  }

  const t = app.querySelector('.tabs');
  if (tabsX != null) t.scrollLeft = tabsX;
  const on = t.querySelector('[aria-pressed=true]');
  if (on && (on.offsetLeft < t.scrollLeft || on.offsetLeft + on.offsetWidth > t.scrollLeft + t.clientWidth)) t.scrollLeft = on.offsetLeft - 16;
  // Mouvement, une fois tout en place
  if (places) playPlaces(places);
  S.nums = Object.fromEntries([...app.querySelectorAll('.tab')].map(b => [b.dataset.f, b.querySelector('.n')?.textContent || '']));
  if (same && nums) {
    for (const b of app.querySelectorAll('.tab')) if (nums[b.dataset.f] !== S.nums[b.dataset.f]) bump(b.querySelector('.n, .ok'));
    if (S.wasGrade !== done && !just) move(app.querySelector('.grade'), [{ scale: 1, rotate: '9deg' }, { scale: 1.12, rotate: '-4deg', offset: .35 }, { scale: 1, rotate: '9deg' }], 300, 'ease-out');
  }
  S.wasGrade = done;
  if (S.flap !== undefined) { flap(app.querySelector(`.col[data-gid="${S.flap || ''}"] .awning`)); S.flap = undefined; }
  if (just) { party(app.querySelector('.grade')); app.querySelectorAll('.awning').forEach((a, k) => flap(a, 120 + Math.min(k, 5) * 60)); }
  if (openedAt !== routeNo) { // à l'ouverture seulement : les stores se déroulent
    openedAt = routeNo;
    app.querySelectorAll('.awning').forEach((a, k) => move(a, [{ scale: '1 .1' }, { scale: '1 1.12', offset: .7 }, { scale: '1 1' }], 380, 'ease-out', { delay: Math.min(k, 4) * 50, fill: 'backwards' }));
    app.querySelectorAll('.bunting path:not(.rope)').forEach((a, k) => move(a, [{ scale: '1 0' }, { scale: '1 1.2', offset: .65 }, { scale: '1 1' }], 300, 'ease-out', { delay: 60 + Math.min(k, 27) * 14, fill: 'backwards' }));
  }
  if (f && document.activeElement === document.body) app.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true });
  sheet?.refresh?.();
}

// Bilan : ce qu'il reste en toutes lettres, un fanion par article [Goal-Gradient], et l'étiquette qui saute à la fin [Peak-End]
function summary(done, total, pool, allDone, just) {
  if (!total) return null;
  const left = total - done, orphans = tops().filter(i => !i.group_id).length;
  const say = allDone ? 'Tout est prêt' : pool ? `Encore ${plural(pool, 'article')} à prendre` : `Encore ${plural(left, 'article')} à préparer`;
  const grade = h('div', { className: 'grade' + (just ? ' just' : ''), role: 'img', 'aria-label': `${done} articles prêts sur ${total}` }, burst(), h('span', { className: (done + '/' + total).length > 4 ? 'long' : '' }, done + '/' + total));
  const from = S.shown ?? done; S.shown = done;
  return h('section', { className: 'progress' }, h('h1', {}, say), grade,
    allDone ? h('p', { className: 'recap' }, S.groups.map(g => [g, countOf(g).total]).filter(x => x[1]).map(([g, n]) => h('span', {}, `${g.name} : ${n}`)), orphans ? h('span', {}, `Sans groupe : ${orphans}`) : null)
      : bunting(done, total, from));
}

// Onglets : un seul choix à la fois, comme partout ailleurs [Jakob]. Le chiffre est toujours « ce qui reste ».
function tabs(v, pool, groups) {
  const tab = (id, label, n, ok) => h('button', { className: 'tab' + (id === 'all' || id === 'pool' ? '' : ' tg'), 'data-f': 'tab-' + id, 'aria-pressed': String(v === id), onclick: () => setView(id) },
    label, n ? h('span', { className: 'n' + (id === 'pool' ? ' hot' : ''), 'aria-label': plural(n, 'restant') }, n) : ok ? h('span', { className: 'ok', 'aria-label': 'terminé' }, '✓') : null);
  return h('nav', { className: 'tabs', 'aria-label': 'Afficher' }, tab('all', 'Tout'), tab('pool', 'À prendre', pool),
    groups.map(g => { const c = countOf(g); return tab(g.id, [h('span', { 'aria-hidden': 'true' }, g.emoji), h('span', { className: 'gn' }, g.name)], c.total - c.done, c.total); }));
}

function col(g) {
  const { list, extra } = listOf(g), key = g ? g.id : 'pool', mine = g && g.id === me();
  const all = [...extra.map(i => ({ i, from: itemOf(i.parent_id).name })), ...list.map(i => ({ i }))];
  const todo = all.filter(x => !x.i.done), fin = all.filter(x => x.i.done);
  const idle = !g && !all.length && tops().length && view() === 'all'; // rien à prendre : la réserve s'efface [Occam]
  const sub = [mine && 'vous', g && all.length ? (todo.length ? 'reste ' + todo.length : 'tout est fait') : null].filter(Boolean).join(', '); // même chiffre que l'onglet [Mental Model]
  return h('section', { className: 'col' + (g ? '' : ' pool') + (idle ? ' idle' : ''), 'data-gid': g ? g.id : '', color: g ? g.color : '#ffd53d' }, awning(),
    h('header', {}, h('span', { className: 'badge', 'aria-hidden': 'true' }, g ? g.emoji : todo.length || ''),
      h('div', { className: 'hd' }, h('h2', {}, g ? g.name : 'À prendre'), sub ? h('p', { className: 'note' }, sub) : null),
      g ? h('button', { className: 'icon', 'data-f': 'edit-' + g.id, 'aria-label': 'Modifier le groupe ' + g.name, title: 'Modifier le groupe', onclick: () => openGroup(g) }, icon('edit')) : null),
    todo.map(x => family(x.i, x.from)),
    !all.length ? h('p', { className: 'empty' }, g ? 'Rien pour le moment.' : tops().length ? 'Tout est pris.' : [crate(), "Écrivez le premier article en bas de l'écran."]) : null,
    fin.length ? h('details', { className: 'donefold', open: !!foldOpen[key], ontoggle: e => { foldOpen[key] = e.target.open; } },
      h('summary', { 'data-f': 'fold-' + key }, icon('next'), h('span', { className: 'lbl' }, plural(fin.length, 'fait'))), fin.map(x => family(x.i, x.from))) : null);
}
function family(i, from) {
  const kids = i.parent_id ? [] : kidsOf(i.id);
  return h('div', { className: 'family', 'data-id': i.id }, line(i, { from, kids }), kids.length ? h('div', { className: 'subs' }, kids.map(c => line(c, { parent: i }))) : null);
}
// Une ligne = une case à cocher et un nom. Tout le reste est dans la fiche [Hick, Choice Overload].
// Un seul « Prendre » par article : pour prendre juste un ingrédient, on passe par sa fiche.
function line(i, { from, kids = [], parent } = {}) {
  const g = groupOf(i.group_id), free = !i.done && !g && !parent;
  const elsewhere = parent && g && g.id !== parent.group_id;
  return h('div', { 'data-row': i.id, className: 'it' + (i.done ? ' done' : '') + (i.parent_id ? ' sub' : '') + (S.fresh?.has(i.id) ? ' fresh' : '') },
    i.parent_id ? null : h('span', { className: 'grip', 'aria-hidden': 'true', title: 'Glisser vers un groupe', onpointerdown: e => startDrag(e, i) }, '⠿'),
    h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: i.done, 'data-f': 'tick-' + i.id, 'aria-label': 'Fait : ' + i.name, onchange: e => setDone(i, e.target.checked) })),
    h('button', { className: 'nm', 'data-f': 'item-' + i.id, title: 'Modifier', onclick: () => openItem(i.id) },
      h('span', { className: 'tx' }, h('span', { className: 'name' }, i.name), i.qty ? ' ' : null, i.qty ? h('span', { className: 'qty' }, i.qty) : null,
        from ? h('span', { className: 'note' }, 'pour ' + from) : null,
        kids.length ? h('span', { className: 'note' }, `${kids.filter(c => c.done).length} sur ${kids.length} prêts`) : null),
      elsewhere ? h('span', { title: g.name }, g.emoji) : null, free ? null : icon('next')),
    free ? h('button', { className: 'take', 'data-f': 'take-' + i.id, 'aria-label': 'Prendre ' + i.name, onclick: () => take(i) }, 'Prendre') : null);
}
function take(i) { const m = me(); if (m) assign(i, m); else openTake(i); }

// ───────── ajout ─────────
// Découpe un texte collé en articles.
// Séparateurs : saut de ligne, « ; », « , » (sauf dans un nombre comme 1,5) et « • ». Puces, numéros, cases retirés.
// Quantité : « Pain x2 » ou « 2x pain ». Le « x » doit être détaché du mot (« Bordeaux 2015 » reste entier).
// Sous-articles : « Vin chaud : vin rouge, cannelle, orange » ou des lignes indentées sous l'article.
function parseLines(text) {
  const clean = l => l.replace(/^\s*(?:[-*•·–—]|\d+[.)](?!\d)|\[[ xX]?\]|[☐☑✅✔️]+)\s*/u, '').trim();
  const item = l => {
    const a = l.match(/^(.+?)\s+[x×]\s*(\d{1,3})$/i), b = l.match(/^(\d{1,3})\s*[x×]\s+(.+)$/i);
    const [name, n] = a ? [a[1], a[2]] : b ? [b[2], b[1]] : [l, null];
    return { name: name.slice(0, 120), qty: n ? 'x' + n : null, children: [] };
  };
  const split = t => t.split(/,(?!\d)|\s•\s/).map(clean).filter(Boolean).map(item);
  const out = [];
  for (const raw of text.split(/\r?\n|;/)) {
    if (!raw.trim()) continue;
    const body = clean(raw);
    const colon = body.match(/^([^:]+?)\s*:\s*(.*)$/);
    if (colon && !/^\d+$/.test(colon[1])) { const heads = split(colon[1]); if (heads.length) { heads[heads.length - 1].children = split(colon[2]); out.push(...heads); } continue; }
    if (/^(\s{2,}|\t)/.test(raw) && out.length) { out[out.length - 1].children.push(...split(body)); continue; }
    out.push(...split(body));
  }
  return out;
}
// Barre d'ajout unique, en bas : là où le pouce arrive sans effort [Fitts]. Gardée d'un rendu à l'autre.
// Même mot sans tenir compte des accents, majuscules et pluriels : « buche » retrouve « Bûche pas glacée » [Postel]
const words = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').split(/[^a-z0-9]+/).filter(w => w.length > 2).map(w => w.replace(/[sx]$/, ''));
const SMALL = new Set(['des', 'les', 'une', 'pour', 'avec', 'san', 'pas', 'aux', 'sur', 'plu', 'par', 'dan']);
function findTwin(name) {
  const a = words(name).filter(w => !SMALL.has(w)); if (!a.length) return null;
  return S.items.find(i => { const b = words(i.name); return a.every(w => b.includes(w)); }) || null;
}
let dock = null;
function makeDock() {
  const n = h('textarea', { rows: 1, 'aria-label': 'Nouvel article', enterKeyHint: 'send' });
  const to = h('button', { type: 'button', className: 'dest', onclick: openDest });
  const hint = h('p', { className: 'dock-hint' });
  let focused = false;
  const refresh = () => {
    if (!S) return;
    const g = groupOf(S.dest); if (!g) S.dest = null;
    to.hidden = !S.groups.length; to.replaceChildren(g ? h('span', {}, g.emoji) : icon('bag'), icon('down'));
    to.setAttribute('aria-label', 'Ajouter dans : ' + (g ? g.name : 'À prendre') + '. Changer');
    n.placeholder = g ? `Pour ${g.name}…` : 'Ajouter un article…';
    const rows = parseLines(n.value), sub = rows.reduce((a, r) => a + r.children.length, 0);
    n.style.height = 'auto'; n.style.height = (n.value ? Math.min(n.scrollHeight + 2, 160) : 48) + 'px';
    const many = rows.length > 1 || sub > 0;
    const twin = !many && rows.length ? findTwin(rows[0].name) : null; // on n'a pas à relire toute la liste avant d'ajouter [Working Memory]
    const dest = 'Pour ' + (g ? g.name : '« À prendre »'); // on n'a pas à retenir où l'on ajoute [Working Memory]
    hint.hidden = !many && !focused;
    hint.textContent = fr(many ? dest + ', ' + plural(rows.length, 'article') + (sub ? ' et ' + plural(sub, 'sous-article') : '') + ' : ' + rows.map(r => r.name + (r.qty ? ' ' + r.qty : '')).join(', ')
      : twin ? `Déjà dans la liste : « ${twin.name} » (${groupOf(twin.group_id)?.name || 'à prendre'}${twin.done ? ', fait' : ''})` : n.value ? dest : 'Une quantité : « Pain x2 ». Des ingrédients : « Vin chaud : vin, cannelle ».'); // l'aide arrive au moment utile [Paradox of the Active User]
  };
  const submit = () => {
    const rows = parseLines(n.value); if (!rows.length) return n.focus();
    const g = groupOf(S.dest), hiddenNow = view() !== 'all' && view() !== (g ? g.id : 'pool');
    addItems(rows, null, g ? g.id : null); n.value = ''; store.set('draft:' + S.slug, ''); refresh(); n.focus();
    if (hiddenNow || rows.length > 1) toast(`${rows.length > 1 ? rows.length + ' articles ajoutés' : '« ' + rows[0].name + ' » ajouté'} ${g ? 'pour ' + g.name : 'dans « À prendre »'}`);
  };
  n.value = store.get('draft:' + S.slug, ''); // une saisie interrompue est retrouvée [Zeigarnik]
  n.addEventListener('input', () => { store.set('draft:' + S.slug, n.value); refresh(); });
  n.addEventListener('focus', () => { focused = true; refresh(); });
  n.addEventListener('blur', () => { focused = false; refresh(); });
  n.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !/\n/.test(n.value)) { e.preventDefault(); submit(); } });
  const el = h('form', { className: 'dock', onsubmit: e => { e.preventDefault(); submit(); } },
    hint, h('div', { className: 'dock-row' }, to, n, h('button', { className: 'btn', 'aria-label': 'Ajouter', onpointerdown: e => e.preventDefault() }, icon('plus'))));
  return { el, refresh, input: n };
}

// ───────── feuilles ─────────
const choice = (emoji, label, on, onclick) => h('button', { type: 'button', className: 'choice', 'aria-pressed': String(!!on), onclick }, h('span', { className: 'e', 'aria-hidden': 'true' }, emoji), h('span', {}, label), on ? h('span', { className: 'ok' }, '✓') : null);
function openDest() {
  openSheet('Ajouter dans', h('div', { className: 'choices' }, [null, ...orderedGroups()].map(g =>
    choice(g ? g.emoji : icon('bag'), g ? g.name : 'À prendre', S.dest === (g ? g.id : null), () => { S.dest = g ? g.id : null; closeSheet(); dock.refresh(); dock.input.focus(); }))));
}
// Le groupe est demandé au premier « Prendre », pas avant ; ensuite un geste suffit [Tesler, Paradox of the Active User]
function openTake(i) {
  const keep = h('input', { type: 'checkbox', checked: !store.get('meSkip:' + S.slug, false) });
  openSheet('Qui prend « ' + i.name + ' » ?', h('div', { className: 'stack tight' }, h('div', { className: 'choices' },
    S.groups.map(g => choice(g.emoji, g.name, false, () => {
      if (keep.checked) setMe(g.id); else store.set('meSkip:' + S.slug, true);
      closeSheet(); assign(itemOf(i.id) || i, g.id);
    })),
    S.groups.length ? null : h('p', { className: 'note' }, 'Aucun groupe pour le moment.'),
    choice(icon('plus'), 'Nouveau groupe', false, () => openGroup(null, i))),
    S.groups.length ? h('label', { className: 'check' }, keep, h('span', {}, "C'est mon groupe, à retenir", h('span', { className: 'note' }, 'La prochaine fois, un seul geste suffira.'))) : null));
}
// Fiche d'un article : tout ce qu'on peut en faire, au même endroit [Common Region]
function openItem(id) {
  const i = itemOf(id); if (!i) return;
  const nm = h('input', { value: i.name, maxLength: 120, enterKeyHint: 'done', autocomplete: 'off' });
  const q = h('input', { value: i.qty || '', placeholder: 'Ex. x2', maxLength: 40, enterKeyHint: 'done', autocomplete: 'off' });
  const who = h('div', { className: 'chips' }), kids = h('div', { className: 'kids' });
  const draw = () => {
    const now = S && itemOf(id); if (!now) return;
    const parent = now.parent_id && itemOf(now.parent_id);
    const opt = (g, label) => h('button', { type: 'button', className: 'chip', color: g && g.color, 'aria-pressed': String((now.group_id || null) === (g ? g.id : null)), onclick: () => assign(itemOf(id), g ? g.id : null) }, label);
    who.replaceChildren(opt(null, parent && parent.group_id ? 'Comme « ' + parent.name + ' »' : 'Personne'), ...orderedGroups().map(g => opt(g, g.emoji + ' ' + g.name)));
    kids.replaceChildren(...kidsOf(id).map(c => h('div', { className: 'kid' }, h('span', {}, c.name, c.qty ? ' ' : null, c.qty ? h('span', { className: 'qty' }, c.qty) : null),
      h('button', { type: 'button', className: 'icon', 'aria-label': 'Supprimer ' + c.name, onclick: () => deleteItem(c.id) }, icon('x')))));
  };
  draw();
  const add = h('input', { placeholder: 'Ex. cannelle, oranges x3', maxLength: 400, enterKeyHint: 'enter', 'aria-label': 'Nouveau sous-article', autocomplete: 'off' });
  let deleted = false;
  const addKids = () => { const rows = parseLines(add.value); if (rows.length) addItems(rows, id); add.value = ''; };
  const body = h('div', { className: 'stack' },
    h('form', { className: 'two', onsubmit: e => { e.preventDefault(); closeSheet(); } },
      h('label', { className: 'field' }, h('span', { className: 'lab' }, 'Nom'), nm), h('label', { className: 'field' }, h('span', { className: 'lab' }, 'Quantité'), q), h('button', { hidden: true })),
    h('div', { className: 'field' }, h('span', { className: 'lab' }, "Qui s'en occupe ?"), who),
    i.parent_id ? null : h('div', { className: 'field' }, h('span', { className: 'lab' }, 'Sous-articles'), kids,
      h('form', { className: 'inline', onsubmit: e => { e.preventDefault(); addKids(); add.focus(); } }, add, h('button', { className: 'btn ghost' }, 'Ajouter'))),
    h('div', { className: 'foot' }, h('button', { type: 'button', className: 'textbtn danger', onclick: () => { deleted = true; closeSheet(); deleteItem(id); } }, 'Supprimer'),
      h('button', { type: 'button', className: 'btn', onclick: closeSheet }, 'Terminé')));
  const i0 = { name: i.name, qty: i.qty || null };
  openSheet(i.parent_id ? 'Sous-article' : 'Article', body, { refresh: draw, onclose: () => {
    const now = !deleted && S && itemOf(id); if (!now) return;
    if (add.value.trim()) addKids(); // un texte tapé n'est jamais perdu
    const patch = {}, v = nm.value.trim(), w = q.value.trim() || null;
    if (v && v !== i0.name) patch.name = v; if (w !== i0.qty) patch.qty = w;
    if (Object.keys(patch).length) patchItem(id, patch);
  } });
}
function openGroup(g, thenTake) {
  const n = S.groups.length, look = g ? { emoji: g.emoji, color: g.color } : { emoji: EMOJIS[n % EMOJIS.length], color: PALETTE[n % PALETTE.length] };
  const nm = h('input', { value: g ? g.name : '', placeholder: 'Ex. Les cousins', maxLength: 60, autocomplete: 'off' });
  const face = h('span', { className: 'look', 'aria-hidden': 'true' }), paint = () => { face.textContent = look.emoji; face.style.setProperty('--c', look.color); };
  const mine = h('input', { type: 'checkbox', checked: g ? g.id === me() : false });
  const owned = g ? S.items.filter(i => i.group_id === g.id).length : 0;
  openSheet(g ? 'Modifier le groupe' : 'Nouveau groupe', h('form', { className: 'stack', onsubmit: async e => {
    e.preventDefault(); const name = nm.value.trim(); if (!name) return nm.focus();
    if (g) {
      if (mine.checked) setMe(g.id); else if (me() === g.id) { setMe(null); store.set('meSkip:' + S.slug, true); }
      closeSheet(); patchGroup(g.id, { ...look, name });
    } else {
      closeSheet(); const id = await addGroup({ ...look, name }, mine.checked);
      if (thenTake && id && S) { const i = itemOf(thenTake.id); if (i) assign(i, id); }
    }
  } },
    h('label', { className: 'field' }, h('span', { className: 'lab' }, 'Nom'), nm),
    h('details', { className: 'lookfold' }, h('summary', {}, face, h('span', {}, "Changer l'emoji ou la couleur"), icon('down')), lookPicker(look, paint)), // [Hick, Occam]
    h('label', { className: 'check' }, mine, h('span', {}, "C'est mon groupe", h('span', { className: 'note' }, '« Prendre » lui attribue l\'article directement.'))),
    h('div', { className: 'foot' }, g ? h('button', { type: 'button', className: 'textbtn danger', onclick: () => { closeSheet(); deleteGroup(g.id); } }, 'Supprimer') : null,
      h('button', { className: 'btn' }, g ? 'Enregistrer' : 'Créer le groupe')),
    owned ? h('p', { className: 'note' }, `Si vous supprimez ce groupe, ${owned > 1 ? 'ses ' + owned + ' articles reviennent' : 'son article revient'} dans « À prendre ».`) : null));
  if (!g) nm.focus();
}
function openShare(fresh) {
  const pw = store.get('pw:' + S.slug, null);
  const url = linkFor(S.slug) + (pw ? '/k/' + pw : ''); // avec le mot de passe : un appui suffit, jamais besoin de le taper
  const text = `${S.ev.title} : qui prend quoi ? ${url}`;
  const copy = h('button', { type: 'button', className: navigator.share ? 'btn ghost' : 'btn', onclick: async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Lien copié ✓'; track('share', { method: 'copie' }); setTimeout(() => { copy.textContent = 'Copier le lien'; }, 2200); }
    catch { getSelection().selectAllChildren(code); copy.textContent = 'Lien sélectionné : copiez-le'; }
  } }, 'Copier le lien');
  const code = h('div', { className: 'code' }, url);
  openSheet(fresh ? 'Votre liste est prête' : 'Partager la liste', h('div', { className: 'stack' },
    h('p', { className: 'say' }, fresh ? 'Envoyez ce lien aux autres : ils pourront voir la liste et la modifier.' : 'Toute personne qui a ce lien peut voir la liste et la modifier.'),
    code, h('div', { className: 'foot fill' }, copy, navigator.share ? h('button', { type: 'button', className: 'btn', onclick: async () => {
      try { await navigator.share({ title: S.ev.title, text }); track('share', { method: 'partage' }); } catch (e) { if (e.name !== 'AbortError') copy.click(); }
    } }, 'Partager…') : null),
    pw ? h('details', { className: 'plain' }, h('summary', {}, 'Voir le mot de passe seul'), h('div', { className: 'code' }, pw)) : null));
}
shareBtn.addEventListener('click', () => { track('share_open'); openShare(); });

route();
})();
