# Tipar — récap du projet

*« Tipar », verlan de « partie ».*

Web app légère pour répartir les courses et les tâches d'un événement entre plusieurs groupes. L'idée vient des courses de Noël : on veut une liste commune, et chacun indique ce qu'il prend avec son emoji.

- **Accès par simple lien**, sans compte, sur iPhone, Android et ordinateur (c'est une page web).
- **Mot de passe optionnel**, généré à la création, à partager avec le lien.
- **Temps réel** : quand quelqu'un ajoute, prend ou coche un article, tout le monde le voit tout de suite.
- **Stack** : page statique sur GitHub Pages + Supabase (Postgres, Realtime, connexion anonyme).


---

## 0. À préparer de ton côté (avant que Claude code)

- [ ] **Supabase** : créer un projet dédié `tipar` (ou réutiliser l'existant)
- [ ] Authentication → Providers → activer **Anonymous sign-ins**
- [ ] Récupérer **Project URL** et **anon public key** (Settings → API) et les coller dans le chat (elles sont publiques, ça ne pose pas de problème). **Ne jamais donner la `service_role` key.**
- [ ] SQL Editor : exécuter le fichier `supabase/schema.sql` quand il sera écrit (tables, RLS, RPC, Realtime)
- [ ] GitHub : Settings → Pages → Source = branche `main`, dossier `/ (root)`
- [ ] Décider : partage des frais égal par groupe ou au prorata des personnes

## 1. Comment ça marche

1. **Créer un événement** (ex. « Noël 2026 »). L'app génère un lien d'invitation, et un mot de passe si on coche l'option.
2. **Créer les groupes**, chacun avec un nom, un emoji et une couleur. Exemple :
   - 💗 rose : Jiachuan & Steve
   - 🎅 : Sullivan & Mafalda
   - ⭐ : José
3. **Ajouter des articles** (glace, champagne, marrons…). Tout le monde peut en ajouter. Au départ, ils sont dans la réserve **« À prendre »** et n'appartiennent à personne.
4. **Prendre un article** : on le glisse dans son groupe sur ordinateur, ou on touche l'emoji de son groupe sur téléphone. L'emoji s'affiche alors à côté de l'article.
5. **Cocher** un article quand il est acheté ou fait. Une barre d'avancement montre où en est chaque groupe.
6. **Légende** en haut de la page : quel emoji correspond à quel groupe.
7. *(V2)* **Dépenses** : en cochant, on peut noter le prix. L'app fait le total par groupe et dit qui doit combien à qui, comme Tricount.

## 2. Écrans

| Écran | Contenu |
|---|---|
| Accueil `/` | Bouton « Créer un événement » et liste des événements déjà ouverts sur cet appareil (gardée en localStorage) |
| Rejoindre `/#/e/<slug>` | Mot de passe si l'événement en a un, puis choix de « mon groupe » (gardé en localStorage) |
| Événement `/#/e/<slug>` | Légende des groupes, réserve « À prendre », une colonne par groupe (sur téléphone : une liste avec un sélecteur d'emoji par article), champ d'ajout rapide |
| Réglages de l'événement | Renommer, gérer les groupes (emoji, couleur), régénérer le lien ou le mot de passe, archiver |
| *(V2)* Comptes | Total par groupe, solde, remboursements à faire |

Le routage par hash (`#/e/...`) évite les erreurs 404 sur GitHub Pages.

## 3. Modèle de données (Supabase)

```sql
create table events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,          -- jeton aléatoire long, utilisé dans le lien (ex. 22 caractères base62)
  title text not null,
  password_hash text,                 -- null = pas de mot de passe (bcrypt via pgcrypto)
  split_mode text default 'per_group',-- 'per_group' | 'per_person' (V2)
  created_at timestamptz default now()
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references events on delete cascade,
  name text not null,
  emoji text not null,
  color text,                         -- ex. '#ff6fae'
  size int default 1,                 -- nombre de personnes, pour le partage au prorata (V2)
  position int default 0
);

create table items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references events on delete cascade,
  name text not null,
  qty text,
  group_id uuid references groups on delete set null, -- null = « À prendre »
  done boolean default false,
  price_cents int,                    -- V2
  position int default 0,
  created_at timestamptz default now()
);

-- Qui a accès à quoi : une ligne par appareil (utilisateur anonyme Supabase) et par événement
create table members (
  event_id uuid references events on delete cascade,
  user_id uuid not null,              -- auth.uid() de la session anonyme
  group_id uuid references groups on delete set null,
  primary key (event_id, user_id)
);
```

## 4. Accès sans compte, mais protégé

Tout passe par la clé `anon` publique, donc toute la sécurité repose sur les règles RLS. Méthode proposée :

1. Au premier lancement, la page appelle `supabase.auth.signInAnonymously()`. L'appareil reçoit alors un `auth.uid()` stable, sans e-mail ni compte visible pour l'utilisateur. Il faut activer *Anonymous sign-ins* dans le tableau de bord Supabase.
2. La page appelle une fonction RPC `join_event(slug, password)` en `security definer`. Elle vérifie le mot de passe s'il y en a un (`crypt(password, password_hash) = password_hash`), puis ajoute une ligne dans `members`.
3. Règles RLS sur `groups` et `items` : lecture et écriture uniquement si `exists (select 1 from members m where m.event_id = items.event_id and m.user_id = auth.uid())`.
4. `events` n'est pas lisible directement. On passe par `join_event`, qui renvoie le titre et l'id, pour ne jamais exposer `password_hash`.
5. Une RPC `create_event(title, password)` crée l'événement avec un slug aléatoire, inscrit le créateur dans `members` et renvoie le slug.

Conséquence : sans le lien, impossible de deviner un événement, car le slug est long et aléatoire. Avec le mot de passe en plus, le lien seul ne suffit pas.

## 5. Temps réel

```js
supabase.channel('event:' + eventId)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'items',  filter: `event_id=eq.${eventId}` }, onItem)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'groups', filter: `event_id=eq.${eventId}` }, onGroup)
  .subscribe();
```

Il faut ajouter `items` et `groups` à la publication `supabase_realtime`. Le temps réel respecte le RLS, donc seuls les membres reçoivent les changements.

## 6. Dépenses (V2)

- `price_cents` est renseigné en cochant un article (champ facultatif).
- Total payé par groupe = somme des prix des articles de ce groupe.
- Part de chacun :
  - `per_group` : total ÷ nombre de groupes ;
  - `per_person` : total × `size` du groupe ÷ nombre total de personnes.
- Solde = payé − part. Pour les remboursements, on fait payer le plus gros débiteur au plus gros créancier, puis on recommence (3 groupes au plus : c'est vite réglé).
- **À décider** : partage égal entre groupes ou au prorata du nombre de personnes. On peut garder les deux en réglage.

## 7. Stack front

- Un seul `index.html` + `app.js` en JavaScript pur (pas d'étape de build), comme pour les autres pages sur GitHub Pages.
- `@supabase/supabase-js` chargé depuis un CDN, avec une version fixe.
- Glisser-déposer sur ordinateur : HTML5 drag & drop natif, ou SortableJS si besoin du tactile.
- Sur téléphone, le glisser est pénible : prévoir **un bouton emoji par article**. Un appui ouvre la liste des groupes, un autre appui choisit.
- L'URL et la clé `anon` Supabase vont dans `config.js`. Elles sont publiques par nature, c'est normal.

## 8. Plan pour le train (MVP)

- [ ] Projet Supabase : créer les tables, activer les connexions anonymes et Realtime
- [ ] Écrire les RPC `create_event` et `join_event`, puis les règles RLS
- [ ] Page d'accueil : créer un événement et copier le lien
- [ ] Page événement : légende, réserve « À prendre », colonnes par groupe, ajout rapide
- [ ] Prendre un article (glisser sur ordinateur, bouton emoji sur téléphone), cocher, supprimer
- [ ] Abonnement Realtime
- [ ] Test à deux : un iPhone et un navigateur d'ordinateur, sur le même lien
- [ ] Déploiement sur GitHub Pages

**V2** : dépenses et remboursements, mot de passe régénérable, archivage, export de la liste en texte (pour WhatsApp).

## 9. Questions ouvertes

- Partage des frais : égal par groupe ou au prorata des personnes ?
- Faut-il pouvoir assigner un article à une personne précise dans un groupe, ou le groupe suffit-il ?
- Faut-il garder les événements passés (archives) ou les supprimer après une date ?
