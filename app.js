// Tipar — page unique, JavaScript pur. Données : Supabase (RLS + Realtime).
(() => {
const { SUPABASE_URL, SUPABASE_KEY } = window.TIPAR_CONFIG;
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');
const hTitle = document.getElementById('hTitle');
const shareBtn = document.getElementById('shareBtn');

// ───────── utilitaires ─────────
// Statistiques (Google Analytics, seulement si le visiteur a accepté le bandeau) : aucun titre, lien ni contenu envoyé.
const track = (name, params = {}) => { try { window.gtag && window.gtag('event', name, { app: 'tipar', ...params }); } catch {} };
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('tipar:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tipar:' + k, JSON.stringify(v)); } catch {} },
};
const PALETTE = ['#e8508f', '#2f80ed', '#f2a33a', '#27ae60', '#9b51e0', '#eb5757', '#00a3a3'];
const EMOJIS = ['💗', '🎅', '⭐', '🦌', '🎄', '❄️', '🍪', '🎁', '🐱', '🌸', '🍷', '🧀'];
const EMOJI_LIST = ['💗','❤️','🧡','💛','💚','💙','💜','🖤','🤍','🌸','🌻','🌈','⭐','🌟','✨','🔥','❄️','☃️','🎄','🎅','🤶','🦌','🎁','🔔',
  '🍪','🍰','🧁','🍫','🍷','🥂','🍾','🧀','🥖','🍕','🍣','🥟','🐱','🐶','🐻','🐼','🦊','🐰','🐸','🐧','🦄','🐝','🐙','🦋',
  '😀','😎','🤓','🥳','😈','👻','🤖','👑','⚽','🎸','🎮','🚲','🏊','🎨','🌍','🏠'];

// Champ emoji : un bouton qui ouvre une grille ; « Autre » pour taper n'importe quel emoji au clavier.
let epop = null;
function closeEmojiPop() { if (epop) { epop.remove(); epop = null; } }
function emojiField(value) {
  const hidden = h('input', { type: 'hidden', value });
  const btn = h('button', { type: 'button', className: 'emoji-btn', 'aria-label': 'Choisir un emoji' }, value);
  const set = v => { hidden.value = v; btn.textContent = v; };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (epop) return closeEmojiPop();
    const other = h('input', { placeholder: 'Autre : clavier 😀', maxLength: 8, style: { width: '100%', marginTop: '6px' } });
    other.addEventListener('input', () => { const v = other.value.trim(); if (v) set(v); });
    other.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); closeEmojiPop(); } });
    epop = h('div', { className: 'menu emoji-pop' },
      h('div', { className: 'egrid' }, EMOJI_LIST.map(em => h('button', { type: 'button', onclick: () => { set(em); closeEmojiPop(); } }, em))),
      other);
    document.body.append(epop);
    const r = btn.getBoundingClientRect(), w = epop.offsetWidth, hh = epop.offsetHeight;
    epop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    epop.style.top = (r.bottom + hh + 8 > innerHeight ? Math.max(8, r.top - hh - 6) : r.bottom + 6) + 'px';
  });
  return h('span', { className: 'emoji-wrap' }, hidden, btn);
}
function genPassword() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = new Uint32Array(8); crypto.getRandomValues(b);
  return Array.from(b, n => a[n % a.length]).join('').replace(/^(.{4})/, '$1-');
}
const linkFor = slug => location.origin + location.pathname + '#/e/' + slug;
function errText(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (m.includes('bad_password')) return 'Mot de passe incorrect.';
  if (m.includes('not_found')) return 'Ce lien ne correspond à aucun événement.';
  if (m.toLowerCase().includes('anonymous')) return "Connexion anonyme désactivée dans Supabase (Authentication → Providers).";
  return 'Erreur : ' + m;
}

async function ensureSession() {
  const { data } = await sb.auth.getSession();
  if (data.session) return;
  const { error } = await sb.auth.signInAnonymously();
  if (error) throw error;
}

// ───────── routage ─────────
let channel = null;
async function route() {
  closeMenu();
  if (channel) { sb.removeChannel(channel); channel = null; }
  shareBtn.hidden = true; hTitle.textContent = '';
  const m = location.hash.match(/^#\/e\/([A-Za-z0-9_-]{10,})(?:\/k\/([A-Za-z0-9-]+))?/);
  if (m && m[2]) { // lien complet : le mot de passe est dans le lien, on le garde et on le retire de la barre d'adresse
    store.set('pw:' + m[1], m[2]);
    history.replaceState(null, '', '#/e/' + m[1]);
  }
  try {
    await ensureSession();
    if (m) await showEvent(m[1]); else showHome();
  } catch (e) {
    app.replaceChildren(h('p', { className: 'err', style: { marginTop: '24px' } }, errText(e)));
  }
}
window.addEventListener('hashchange', route);

// ───────── accueil : créer un événement ─────────
function showHome() {
  const groupsBox = h('div', { className: 'stack' });
  const addGroupRow = (g = {}) => {
    const i = groupsBox.children.length;
    const row = h('div', { className: 'grow-row' },
      emojiField(g.emoji || EMOJIS[i % EMOJIS.length]),
      h('input', { placeholder: 'Nom du groupe', value: g.name || '', maxLength: 60 }),
      h('input', { type: 'color', value: g.color || PALETTE[i % PALETTE.length], 'aria-label': 'Couleur' }),
      h('button', { type: 'button', className: 'x', 'aria-label': 'Retirer', onclick: () => row.remove() }, '×'));
    groupsBox.append(row);
  };
  addGroupRow(); addGroupRow(); addGroupRow();

  const title = h('input', { placeholder: 'Ex. Noël 2026', required: true, maxLength: 120, className: 'grow' });
  const pwOn = h('input', { type: 'checkbox', id: 'pwOn', checked: true });
  const msg = h('p', { className: 'err', hidden: true });
  const submit = h('button', { className: 'btn', type: 'submit' }, "Créer l'événement");

  const form = h('form', { className: 'panel stack', onsubmit: async e => {
    e.preventDefault(); msg.hidden = true; submit.disabled = true;
    const groups = [...groupsBox.children].map(r => {
      const [em, nm, co] = r.querySelectorAll('input');
      return { emoji: em.value.trim() || '⭐', name: nm.value.trim(), color: co.value };
    }).filter(g => g.name);
    const password = pwOn.checked ? genPassword() : null;
    const { data: slug, error } = await sb.rpc('create_event', { p_title: title.value.trim(), p_password: password, p_groups: groups });
    submit.disabled = false;
    if (error) { msg.textContent = errText(error); msg.hidden = false; return; }
    if (password) store.set('pw:' + slug, password);
    remember(slug, title.value.trim()); track('event_create');
    store.set('justCreated', { slug, password });
    location.hash = '#/e/' + slug;
  } },
    h('label', { className: 'stack', style: { gap: '6px' } }, h('h2', {}, 'Événement'), title),
    h('div', { className: 'stack', style: { gap: '8px' } }, h('h2', {}, 'Groupes'), groupsBox,
      h('button', { type: 'button', className: 'btn ghost', style: { justifySelf: 'start' }, onclick: () => addGroupRow() }, '+ Ajouter un groupe')),
    h('label', { className: 'check' }, pwOn, h('span', {}, 'Protéger avec un mot de passe (généré automatiquement)')),
    msg, h('div', {}, submit));

  const recent = store.get('recent', []);
  app.replaceChildren(...[
    h('h1', {}, 'Qui prend quoi ?'),
    h('p', { className: 'lead' }, "Créez un événement, partagez le lien, et chacun glisse dans son groupe ce qu'il apporte. Pas besoin de compte."),
    form,
    openLinkForm(),
    recent.length ? h('section', { className: 'recent', style: { marginTop: '28px' } }, h('h2', {}, 'Mes événements'),
      recent.map(r => h('a', { href: '#/e/' + r.slug }, r.title))) : null].filter(Boolean));
}
// Coller un lien reçu (WhatsApp…) pour ouvrir la liste : utile dans l'app installée, qui ne reçoit pas les liens.
function openLinkForm() {
  const inp = h('input', { placeholder: 'Collez le lien reçu', className: 'grow', autocomplete: 'off', inputMode: 'url' });
  const msg = h('p', { className: 'err', hidden: true });
  const go = () => {
    const m = inp.value.match(/#\/e\/[A-Za-z0-9_-]{10,}(?:\/k\/[A-Za-z0-9-]+)?/);
    if (!m) { msg.textContent = "Ce lien ne ressemble pas à un lien Tipar."; msg.hidden = false; return; }
    msg.hidden = true; location.hash = m[0];
  };
  inp.addEventListener('paste', () => setTimeout(() => { if (/#\/e\//.test(inp.value)) go(); }, 0));
  return h('form', { className: 'panel stack', style: { marginTop: '16px' }, onsubmit: e => { e.preventDefault(); go(); } },
    h('h2', {}, 'Ouvrir une liste partagée'),
    h('div', { className: 'row' }, inp, h('button', { className: 'btn' }, 'Ouvrir')), msg);
}
function remember(slug, title) {
  const r = store.get('recent', []).filter(x => x.slug !== slug);
  r.unshift({ slug, title }); store.set('recent', r.slice(0, 20));
}

// ───────── événement ─────────
let S = null; // { ev, slug, groups, items }

async function showEvent(slug) {
  let pw = store.get('pw:' + slug, null);
  let joined = await sb.rpc('join_event', { p_slug: slug, p_password: pw });
  if (joined.error && /bad_password/.test(joined.error.message)) {
    pw = await askPassword(slug);
    return; // askPassword relance la route
  }
  if (joined.error) throw joined.error;
  const ev = joined.data[0];
  remember(slug, ev.title); track('event_open');
  const [g, it] = await Promise.all([
    sb.from('groups').select('*').eq('event_id', ev.id).order('position'),
    sb.from('items').select('*').eq('event_id', ev.id).order('created_at'),
  ]);
  if (g.error) throw g.error; if (it.error) throw it.error;
  S = { ev, slug, groups: g.data, items: it.data }; addFormEl = null; subAdd = null; editing = null; groupAdd = null;
  hTitle.textContent = ev.title; shareBtn.hidden = false;
  subscribe();
  renderEvent();
  const jc = store.get('justCreated', null);
  if (jc && jc.slug === slug) { store.set('justCreated', null); openShare(); }
}

function askPassword(slug) {
  const inp = h('input', { placeholder: 'Mot de passe', autocomplete: 'off', className: 'grow' });
  const msg = h('p', { className: 'err', hidden: true });
  app.replaceChildren(h('h1', {}, 'Mot de passe'),
    h('p', { className: 'lead' }, 'Cet événement est protégé. Entrez le mot de passe partagé avec le lien.'),
    h('form', { className: 'panel stack', onsubmit: async e => {
      e.preventDefault();
      const { error } = await sb.rpc('join_event', { p_slug: slug, p_password: inp.value.trim() });
      if (error) { msg.textContent = errText(error); msg.hidden = false; return; }
      store.set('pw:' + slug, inp.value.trim()); route();
    } }, h('div', { className: 'row' }, inp, h('button', { className: 'btn' }, 'Entrer')), msg));
  inp.focus();
}

function subscribe() {
  const id = S.ev.id;
  const apply = (list, p) => {
    const arr = S[list];
    if (p.eventType === 'DELETE') { S[list] = arr.filter(x => x.id !== p.old.id); return; }
    const row = p.new; const i = arr.findIndex(x => x.id === row.id);
    if (i >= 0) arr[i] = row; else arr.push(row);
  };
  channel = sb.channel('ev:' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'event_id=eq.' + id }, p => { apply('items', p); renderEvent(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups', filter: 'event_id=eq.' + id }, p => {
      apply('groups', p); S.groups.sort((a, b) => a.position - b.position); renderEvent();
    })
    .subscribe();
}

// Écritures : mise à jour locale tout de suite, Supabase derrière.
async function patchItem(id, patch) {
  const it = S.items.find(x => x.id === id); if (!it) return;
  Object.assign(it, patch); renderEvent();
  const { error } = await sb.from('items').update(patch).eq('id', id);
  if (error) return alert(errText(error));
  // Sous-article coché/décoché : l'article parent se coche tout seul quand tout est prêt
  if ('done' in patch && it.parent_id) {
    const parent = S.items.find(x => x.id === it.parent_id);
    const allDone = S.items.filter(x => x.parent_id === it.parent_id).every(x => x.done);
    if (parent && parent.done !== allDone) patchItem(parent.id, { done: allDone });
  }
}
async function addItems(rows, parentId = null, groupId = null) {
  const { data, error } = await sb.from('items').insert(rows.map(r => ({ event_id: S.ev.id, name: r.name, qty: r.qty,
    ...(parentId ? { parent_id: parentId } : {}), ...(groupId ? { group_id: groupId } : {}) }))).select();
  if (error) return alert(errText(error));
  for (const d of data) if (!S.items.some(x => x.id === d.id)) S.items.push(d);
  renderEvent();
  // sous-articles : une fois les parents créés (même ordre que l'insertion)
  for (let k = 0; k < rows.length; k++) if (rows[k].children && rows[k].children.length && data[k]) await addItems(rows[k].children, data[k].id, groupId);
}
async function deleteItem(id) {
  S.items = S.items.filter(x => x.id !== id && x.parent_id !== id); renderEvent();
  const { error } = await sb.from('items').delete().eq('id', id);
  if (error) alert(errText(error));
}
async function patchGroup(id, patch) {
  const g = S.groups.find(x => x.id === id); if (!g) return;
  Object.assign(g, patch); renderEvent();
  const { error } = await sb.from('groups').update(patch).eq('id', id);
  if (error) alert(errText(error));
}
async function deleteGroup(id) {
  S.groups = S.groups.filter(x => x.id !== id);
  S.items.forEach(i => { if (i.group_id === id) i.group_id = null; }); renderEvent();
  const { error } = await sb.from('groups').delete().eq('id', id);
  if (error) alert(errText(error));
}
async function addGroup(g) {
  const { data, error } = await sb.from('groups').insert({ ...g, event_id: S.ev.id, position: S.groups.length }).select().single();
  if (error) return alert(errText(error));
  if (!S.groups.some(x => x.id === data.id)) { S.groups.push(data); renderEvent(); }
}

// Glisser-déposer au doigt et à la souris (Pointer Events) : on attrape la poignée ⠿.
let drag = null;
function colAt(x, y) { const el = document.elementFromPoint(x, y); return el && el.closest('.col'); }
function startDrag(e, item) {
  e.preventDefault();
  const card = e.currentTarget.closest('.it'); const r = card.getBoundingClientRect();
  const ghost = card.cloneNode(true); ghost.classList.add('drag-ghost');
  Object.assign(ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
  document.body.append(ghost); card.classList.add('dragging');
  drag = { item, card, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null, x: e.clientX, y: e.clientY, raf: 0 };
  const scroll = () => { // défilement auto près des bords
    if (!drag) return;
    const edge = 70; const v = drag.y < edge ? -12 : drag.y > innerHeight - edge ? 12 : 0;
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
function endDrag() {
  if (!drag) return;
  const d = drag; drag = null; cancelAnimationFrame(d.raf);
  removeEventListener('pointermove', moveDrag); removeEventListener('pointerup', endDrag); removeEventListener('pointercancel', endDrag);
  d.ghost.remove(); d.card.classList.remove('dragging'); d.over?.classList.remove('over');
  const c = colAt(d.x, d.y); if (!c) return;
  const gid = c.dataset.gid || null;
  if ((d.item.group_id || null) !== gid) patchItem(d.item.id, { group_id: gid });
}
function renderEvent() {
  if (!S) return;
  const gById = Object.fromEntries(S.groups.map(g => [g.id, g]));
  const legend = h('div', { className: 'legend' },
    S.groups.map(g => {
      const mine = S.items.filter(i => i.group_id === g.id);
      return h('button', { className: 'chip', style: { cursor: 'pointer' }, title: 'Modifier le groupe', onclick: e => openEditGroup(e, g) }, h('span', { className: 'e' }, g.emoji), h('span', { className: 'n' }, g.name),
        h('span', { className: 'c' }, `${mine.filter(i => i.done).length}/${mine.length}`));
    }),
    h('button', { className: 'chip', style: { cursor: 'pointer' }, onclick: openAddGroup }, '+ Groupe'));

  // Filtre d'affichage (par appareil) : quelles colonnes montrer
  const fkey = 'show:' + S.slug; let shown = store.get(fkey, null); // null = tout
  const ids = ['pool', ...S.groups.map(g => g.id)];
  const isOn = id => !shown || shown.includes(id);
  const toggle = id => {
    let cur = shown ? [...shown] : []; // depuis « Tout », toucher un groupe = ne montrer que lui
    cur = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    store.set(fkey, cur.length && cur.length < ids.length ? cur : null); renderEvent();
  };
  const filters = S.groups.length ? h('div', { className: 'filters' }, h('span', { className: 'note' }, 'Afficher :'),
    h('button', { className: 'fchip', 'aria-pressed': String(!shown), onclick: () => { store.set(fkey, null); renderEvent(); } }, 'Tout'),
    h('button', { className: 'fchip', 'aria-pressed': String(!!shown && shown.includes('pool')), onclick: () => toggle('pool') }, 'À prendre'),
    S.groups.map(g => h('button', { className: 'fchip', 'aria-pressed': String(!!shown && shown.includes(g.id)), onclick: () => toggle(g.id) }, g.emoji + ' ' + g.name))) : null;

  const col = (g) => {
    const list = S.items.filter(i => !i.parent_id && (i.group_id || null) === (g ? g.id : null));
    const byId = Object.fromEntries(S.items.map(i => [i.id, i]));
    const extra = g ? S.items.filter(i => i.parent_id && i.group_id === g.id && byId[i.parent_id] && byId[i.parent_id].group_id !== g.id) : [];
    const done = list.filter(i => i.done).length;
    const zone = h('section', { className: 'col', style: { '--c': g ? g.color : '' },
      'data-gid': g ? g.id : '' },
      h('h3', {}, g ? h('span', { className: 'e' }, g.emoji) : null, g ? g.name : 'À prendre',
        h('span', { className: 'note', style: { marginLeft: 'auto', fontFamily: 'Inter' } }, g ? `${done}/${list.length}` : String(list.length))),
      g ? h('div', { className: 'bar' }, h('i', { style: { width: (list.length ? done / list.length * 100 : 0) + '%' } })) : null,
      g ? groupAddEl(g) : addForm(),
      extra.length ? h('div', { className: 'subs', style: { margin: '0 0 8px' } }, extra.map(c => subCard(c, gById, byId[c.parent_id].name))) : null,
      list.length ? list.map(i => itemCard(i, gById)) : extra.length ? null : h('p', { className: 'empty' }, g ? 'Glissez un article ici (poignée ⠿) ou touchez son ＋.' : (S.items.length ? 'Tout est pris 🎉' : 'Rien pour l\'instant : ajoutez le premier article.')));
    if (g) zone.style.setProperty('--c', g.color);
    return zone;
  };
  app.replaceChildren(legend, filters || '', h('div', { className: 'board' },
    isOn('pool') ? col(null) : null, S.groups.filter(g => isOn(g.id)).map(col)));
}

// Découpe un texte collé en articles.
// Séparateurs : saut de ligne, « ; », « , » (sauf dans un nombre comme 1,5) et « • ». Puces, numéros, cases retirés ; « x2 » en fin = quantité.
// Sous-articles : « Vin chaud : vin rouge, cannelle, orange » ou des lignes indentées sous l'article.
function parseLines(text) {
  const clean = l => l.replace(/^\s*(?:[-*•·–—]|\d+[.)]|\[[ xX]?\]|[☐☑✅✔️]+)\s*/u, '').trim();
  const item = l => {
    const m = l.match(/^(.*?)\s*[x×]\s*(\d+)$/i);
    return m && m[1] ? { name: m[1].slice(0, 120), qty: 'x' + m[2], children: [] } : { name: l.slice(0, 120), qty: null, children: [] };
  };
  const split = t => t.split(/,(?!\d)|\s•\s/).map(clean).filter(Boolean).map(item);
  const out = [];
  for (const raw of text.split(/\r?\n|;/)) {
    if (!raw.trim()) continue;
    const body = clean(raw);
    const colon = body.match(/^([^:]+?)\s*:\s*(.*)$/);
    if (colon && !/^\d+$/.test(colon[1])) { out.push({ ...item(colon[1]), children: split(colon[2]) }); continue; }
    if (/^(\s{2,}|\t)/.test(raw) && out.length) { out[out.length - 1].children.push(...split(body)); continue; }
    out.push(...split(body));
  }
  return out;
}
// Ajout direct dans la colonne d'un groupe (quand on sait déjà qui apporte quoi)
let groupAdd = null; // { gid, el }
function groupAddEl(g) {
  if (groupAdd && groupAdd.gid === g.id) return groupAdd.el;
  return h('button', { type: 'button', className: 'linkish', style: { margin: '0 0 6px' }, onclick: () => openGroupAdd(g) }, '＋ Ajouter pour ' + g.emoji);
}
function openGroupAdd(g) {
  const n = h('input', { placeholder: 'Article (ou liste)', maxLength: 400, enterKeyHint: 'enter' });
  const q = h('input', { placeholder: 'Qté', maxLength: 40 });
  const el = h('form', { className: 'add-row', onsubmit: e => {
    e.preventDefault(); const rows = parseLines(n.value); if (!rows.length) return;
    const qv = q.value.trim(); if (qv && rows.length === 1) rows[0].qty = qv;
    addItems(rows, null, g.id); n.value = ''; q.value = ''; n.focus();
  } }, n, q, h('button', { className: 'btn', 'aria-label': 'Ajouter' }, '+'),
    h('button', { type: 'button', className: 'x', 'aria-label': 'Fermer', onclick: () => { groupAdd = null; renderEvent(); } }, '×'));
  groupAdd = { gid: g.id, el }; renderEvent(); n.focus();
  setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}
let addFormEl = null; // gardé d'un rendu à l'autre pour ne pas perdre ce qu'on tape quand la liste bouge
function addForm() {
  if (addFormEl) return addFormEl;
  const n = h('textarea', { placeholder: 'Ajouter un article…', rows: 1, className: 'grow add-ta' });
  const q = h('input', { placeholder: 'Qté', maxLength: 40, style: { width: '72px' }, 'aria-label': 'Quantité' });
  const grow = () => { n.style.height = 'auto'; n.style.height = Math.min(n.scrollHeight, 220) + 'px'; };
  const hint = h('p', { className: 'note', style: { margin: '4px 2px 0', flexBasis: '100%' } }, 'Astuce : collez une liste (retours à la ligne, virgules ou points-virgules). « Vin chaud : vin rouge, cannelle » crée des sous-articles.');
  const submit = () => {
    const rows = parseLines(n.value); if (!rows.length) return;
    const qv = q.value.trim(); if (qv && rows.length === 1) rows[0].qty = qv;
    addItems(rows); n.value = ''; q.value = ''; grow(); refresh(); n.focus();
  };
  const refresh = () => {
    const rows = parseLines(n.value); const k = rows.length; const sub = rows.reduce((a, r) => a + r.children.length, 0);
    q.hidden = k > 1 || sub > 0; hint.textContent = k > 1 || sub ? k + ' article' + (k > 1 ? 's' : '') + (sub ? ' + ' + sub + ' sous-article' + (sub > 1 ? 's' : '') : '') + ' seront ajoutés.' : 'Astuce : collez une liste (retours à la ligne, virgules ou points-virgules). « Vin chaud : vin rouge, cannelle » crée des sous-articles.';
  };
  n.addEventListener('input', () => { grow(); refresh(); });
  n.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !/\n/.test(n.value)) { e.preventDefault(); submit(); } });
  addFormEl = h('form', { className: 'row', style: { marginBottom: '10px', alignItems: 'flex-start' }, onsubmit: e => { e.preventDefault(); submit(); } },
    n, q, h('button', { className: 'btn', style: { padding: '10px 14px' } }, '+'), hint);
  return addFormEl;
}
// Formulaire « sous-article » ouvert sous un article (gardé d'un rendu à l'autre)
let subAdd = null; // { parentId, el }
function openSubAdd(parentId) {
  const n = h('input', { placeholder: 'Sous-article (ex. cannelle)', maxLength: 120, enterKeyHint: 'enter' });
  const q = h('input', { placeholder: 'Qté', maxLength: 40 });
  const el = h('form', { className: 'add-row sub-add', onsubmit: e => {
    e.preventDefault(); const rows = parseLines(n.value).map(r => ({ ...r, children: [] })); if (!rows.length) return;
    const qv = q.value.trim(); if (qv && rows.length === 1) rows[0].qty = qv;
    addItems(rows, parentId); n.value = ''; q.value = ''; n.focus(); // reste ouvert pour enchaîner
  } }, n, q, h('button', { className: 'btn', 'aria-label': 'Ajouter' }, '+'),
    h('button', { type: 'button', className: 'x', 'aria-label': 'Fermer', onclick: () => { subAdd = null; renderEvent(); } }, '×'));
  subAdd = { parentId, el }; renderEvent(); n.focus();
  setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}
function itemCard(i, gById) {
  const kids = S.items.filter(c => c.parent_id === i.id).sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
  const card = baseCard(i, gById);
  const open = subAdd && subAdd.parentId === i.id;
  const done = kids.filter(c => c.done).length;
  return h('div', { className: 'family' }, card, h('div', { className: 'subs' + (kids.length || open ? '' : ' bare') },
    kids.length ? h('div', { className: 'note', style: { fontSize: '13px', margin: '0 0 4px 4px' } }, `${done}/${kids.length} prêt${kids.length > 1 ? 's' : ''}`) : null,
    kids.map(c => subCard(c, gById)),
    open ? subAdd.el : h('button', { type: 'button', className: 'linkish', onclick: () => openSubAdd(i.id) }, '＋ sous-article')));
}
function subCard(c, gById, parentName) {
  if (editing && editing.id === c.id) return editing.el;
  const g = gById[c.group_id];
  const who = h('button', { className: 'who small' + (g ? ' set' : ''), title: 'Qui prend ?', onclick: e => openPicker(e.currentTarget, c) }, g ? g.emoji : '＋');
  if (g) who.style.setProperty('--c', g.color);
  return h('div', { className: 'it sub' + (c.done ? ' done' : '') },
    h('input', { type: 'checkbox', checked: c.done, 'aria-label': 'Fait', onchange: e => patchItem(c.id, { done: e.target.checked }) }),
    h('div', { className: 'nm', style: { cursor: 'pointer' }, onclick: e => openEditItem(e, c) },
      parentName ? h('span', { className: 'qty' }, parentName + ' › ') : null, c.name, c.qty ? h('span', { className: 'qty' }, ' · ' + c.qty) : null),
    who,
    h('button', { className: 'x', 'aria-label': 'Supprimer', onclick: () => { if (confirm('Supprimer « ' + c.name + ' » ?')) deleteItem(c.id); } }, '×'));
}
function baseCard(i, gById) {
  if (editing && editing.id === i.id) return editing.el;
  const g = gById[i.group_id];
  const who = h('button', { className: 'who' + (g ? ' set' : ''), title: 'Qui prend ?', onclick: e => openPicker(e.currentTarget, i) }, g ? g.emoji : '＋');
  if (g) who.style.setProperty('--c', g.color);
  return h('div', { className: 'it' + (i.done ? ' done' : '') },
    h('span', { className: 'grip', 'aria-hidden': 'true', onpointerdown: e => startDrag(e, i) }, '⠿'),
    h('input', { type: 'checkbox', checked: i.done, 'aria-label': 'Fait', onchange: e => patchItem(i.id, { done: e.target.checked }) }),
    h('div', { className: 'nm', style: { cursor: 'pointer' }, title: 'Modifier', onclick: e => openEditItem(e, i) }, i.name, i.qty ? h('span', { className: 'qty' }, ' · ' + i.qty) : null),
    who,
    h('button', { className: 'x', 'aria-label': 'Supprimer', onclick: () => { if (confirm('Supprimer « ' + i.name + ' » ?')) deleteItem(i.id); } }, '×'));
}

// ───────── menus ─────────
let menu = null;
function closeMenu() { closeEmojiPop(); if (menu) { menu.remove(); menu = null; } }
document.addEventListener('click', e => {
  if (epop && !epop.contains(e.target)) closeEmojiPop();
  if (menu && !menu.contains(e.target) && !e.target.closest('.who, .emoji-pop')) closeMenu();
});
function placeMenu(anchor, el) {
  closeMenu(); menu = el; document.body.append(el);
  const r = anchor.getBoundingClientRect(); const w = el.offsetWidth, hgt = el.offsetHeight;
  if (el.tagName === 'FORM' && innerWidth < 700) { // formulaire sur téléphone : en haut, au-dessus du clavier
    el.style.left = Math.max(8, (innerWidth - w) / 2) + 'px'; el.style.top = 'calc(env(safe-area-inset-top,0px) + 76px)'; return;
  }
  el.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
  el.style.top = (r.bottom + hgt + 8 > innerHeight ? Math.max(8, r.top - hgt - 6) : r.bottom + 6) + 'px';
}
function openPicker(anchor, item) {
  if (menu) return closeMenu();
  if (!S.groups.length) { // pas encore de groupe : on propose d'en créer un tout de suite
    return placeMenu(anchor, h('div', { className: 'menu' },
      h('p', { className: 'note', style: { margin: '6px 10px' } }, "Aucun groupe pour l'instant."),
      h('button', { onclick: e => { closeMenu(); openAddGroup(e, anchor); } }, h('span', { style: { fontSize: '20px' } }, '＋'), 'Créer un groupe')));
  }
  placeMenu(anchor, h('div', { className: 'menu' },
    S.groups.map(g => h('button', { onclick: () => { closeMenu(); patchItem(item.id, { group_id: g.id }); } },
      h('span', { style: { fontSize: '20px' } }, g.emoji), g.name, item.group_id === g.id ? ' ✓' : '')),
    item.group_id ? h('button', { onclick: () => { closeMenu(); patchItem(item.id, { group_id: null }); } }, h('span', { style: { fontSize: '20px' } }, '👤'), 'Personne') : null));
}
function openAddGroup(e, anchorEl) {
  e.stopPropagation();
  const i = S.groups.length;
  const emF = emojiField(EMOJIS[i % EMOJIS.length]); const em = emF.querySelector('input');
  const nm = h('input', { placeholder: 'Nom du groupe', maxLength: 60, className: 'grow' });
  const co = h('input', { type: 'color', value: PALETTE[i % PALETTE.length] });
  placeMenu(anchorEl || e.currentTarget, h('form', { className: 'menu stack', style: { padding: '12px', width: 'min(340px,92vw)' }, onsubmit: ev => {
    ev.preventDefault(); if (!nm.value.trim()) return;
    addGroup({ emoji: em.value.trim() || '⭐', name: nm.value.trim(), color: co.value }); closeMenu();
  } }, h('div', { className: 'row' }, emF, nm, co), h('button', { className: 'btn' }, 'Ajouter le groupe')));
  nm.focus();
}

function openEditGroup(e, g) {
  e.stopPropagation();
  if (menu) return closeMenu();
  const emF = emojiField(g.emoji); const em = emF.querySelector('input');
  const nm = h('input', { value: g.name, maxLength: 60, className: 'grow' });
  const co = h('input', { type: 'color', value: g.color });
  const n = S.items.filter(i => i.group_id === g.id).length;
  placeMenu(e.currentTarget, h('form', { className: 'menu stack', style: { padding: '12px', width: 'min(340px,92vw)' }, onsubmit: ev => {
    ev.preventDefault(); if (!nm.value.trim()) return;
    patchGroup(g.id, { emoji: em.value.trim() || g.emoji, name: nm.value.trim(), color: co.value }); closeMenu();
  } }, h('div', { className: 'row' }, emF, nm, co), h('button', { className: 'btn' }, 'Enregistrer'),
    h('button', { type: 'button', style: { color: 'var(--brand2)' }, onclick: () => {
      if (confirm(`Supprimer « ${g.name} » ?` + (n ? ` Ses ${n} article(s) reviendront dans « À prendre ».` : ''))) { closeMenu(); deleteGroup(g.id); }
    } }, 'Supprimer le groupe')));
}

// Modification dans la carte elle-même : le clavier fait défiler jusqu'au champ, rien n'est caché.
let editing = null; // { id, el }
function openEditItem(e, i) {
  e.stopPropagation(); closeMenu();
  const nm = h('input', { value: i.name, maxLength: 120, enterKeyHint: 'done' });
  const q = h('input', { value: i.qty || '', placeholder: 'Qté', maxLength: 40, enterKeyHint: 'done' });
  const stop = () => { editing = null; renderEvent(); };
  const el = h('form', { className: 'it editing', onsubmit: ev => {
    ev.preventDefault(); const v = nm.value.trim(); if (!v) return;
    editing = null; patchItem(i.id, { name: v, qty: q.value.trim() || null });
  } }, h('div', { className: 'edit-row' }, nm, q,
      h('button', { className: 'btn', style: { padding: '10px 14px' }, 'aria-label': 'Enregistrer' }, '✓'),
      h('button', { type: 'button', className: 'x', 'aria-label': 'Annuler', onclick: stop }, '×')));
  editing = { id: i.id, el };
  renderEvent();
  nm.focus(); nm.setSelectionRange(nm.value.length, nm.value.length);
  setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}

// ───────── partage ─────────
function openShare() {
  const pw = store.get('pw:' + S.slug, null);
  const url = linkFor(S.slug) + (pw ? '/k/' + pw : ''); // avec le mot de passe : un appui suffit, jamais besoin de le taper
  const text = `${S.ev.title} — qui prend quoi ? ${url}`;
  const copied = h('span', { className: 'note' });
  placeMenu(shareBtn, h('div', { className: 'menu share', style: { padding: '12px', width: 'min(360px,92vw)' } },
    h('strong', {}, 'Lien à partager'), h('div', { className: 'code' }, url),
    pw ? [h('p', { className: 'note', style: { margin: 0 } }, 'Ce lien contient le mot de passe : il suffit de le rouvrir pour revenir, même après avoir vidé le navigateur.'),
      h('strong', {}, 'Mot de passe seul'), h('div', { className: 'code' }, pw)] : null,
    h('div', { className: 'row' },
      h('button', { className: 'btn', onclick: async () => {
        if (navigator.share) { try { await navigator.share({ title: S.ev.title, text }); track('share', { method: 'partage' }); return; } catch {} }
        try { await navigator.clipboard.writeText(text); copied.textContent = 'Copié !'; track('share', { method: 'copie' }); } catch { copied.textContent = 'Copiez le texte ci-dessus.'; }
      } }, navigator.share ? 'Partager…' : 'Copier'), copied)));
}
shareBtn.addEventListener('click', e => { e.stopPropagation(); if (!menu) track('share_open'); menu ? closeMenu() : openShare(); });

route();
})();
