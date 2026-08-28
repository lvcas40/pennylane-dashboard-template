# Installer ce dashboard financier avec Claude Code

Ce document permet à **n'importe qui disposant d'un compte Pennylane** d'installer et
d'adapter ce dashboard à sa propre société, en le donnant simplement à lire à
**Claude Code** (ou tout autre agent de code).

> **Ce que c'est** : un dashboard financier privé (Next.js 16, App Router) qui lit vos
> factures clients et fournisseurs **Pennylane** et calcule automatiquement : MRR,
> rentabilité (EBITDA, résultat net, IS), BFR, trésorerie et prévisionnel 90 jours,
> bilan mensuel, projection à 24 mois+, CAC/LTV, rétention clients.
> Les données sont figées dans des **instantanés JSON committés** : aucun appel API au
> runtime, aucune base de données requise, hébergeable gratuitement sur Vercel Hobby.

---

## 🤖 Instructions pour Claude Code

Si vous êtes un agent : suivez les étapes 1 → 6 dans l'ordre. Demandez à l'utilisateur
son token Pennylane à l'étape 2 (ne le devinez jamais, ne le committez jamais).

---

## 1. Prérequis

| Outil | Version | Vérifier |
| --- | --- | --- |
| Node.js | ≥ 20 | `node -v` |
| npm | ≥ 10 | `npm -v` |
| git | — | `git -v` |
| Compte Pennylane | API v2 activée | Paramètres → API & Webhooks |
| (Optionnel) Compte Vercel | gratuit (Hobby) | pour la mise en ligne |

## 2. Cloner et configurer

```bash
git clone <URL_DE_CE_REPO> mon-dashboard
cd mon-dashboard
npm install
```

Créer un fichier **`.env.local`** à la racine (jamais committé, il est dans `.gitignore`) :

```bash
# --- Obligatoire ---
# Token API Pennylane (lecture seule suffit).
# ⚠️ Dans Pennylane, sélectionnez D'ABORD la bonne société, puis
# Paramètres → API & Webhooks → nouveau token.
# Scopes minimum : customer_invoices:readonly, customers:readonly,
# supplier_invoices:readonly, suppliers:readonly.
PENNYLANE_API_TOKEN=votre_token_ici

# Date de départ des données (premier jour d'activité à analyser)
DATA_START_DATE=2024-01-01

# Mot de passe d'accès au dashboard (20+ caractères recommandés)
DASHBOARD_PASSWORD=un_mot_de_passe_solide

# --- Optionnel ---
# Second utilisateur (un mot de passe par personne)
# DASHBOARD_PASSWORD_2=autre_mot_de_passe

# Stock lu depuis Supabase (si vous avez une app de gestion de stock) — sinon ignorer
# SUPABASE_URL=
# SUPABASE_SECRET_KEY=
```

## 3. Récupérer vos données (l'instantané)

Le dashboard ne parle **jamais** à Pennylane au runtime. Un script local récupère tout
et écrit des fichiers JSON dans `src/data/` :

```bash
npm run snapshot
```

Durée : 1 à 3 minutes selon le volume de factures. Le script écrit :

- `src/data/invoices.json` — factures clients + détail des lignes (classées)
- `src/data/suppliers.json` — factures fournisseurs
- `src/data/cashflow.json` — mouvements bancaires
- `src/data/stock.json` — stock (vide si pas de Supabase)

Pour rafraîchir les données plus tard : relancer `npm run snapshot` puis committer/pousser.

## 4. Lancer en local

```bash
npm run dev
```

Ouvrir http://localhost:3000 → page de connexion → votre `DASHBOARD_PASSWORD`.

## 5. Adapter à VOTRE société (étape clé)

Le code a été écrit pour une société de location de machines à café (revenu récurrent
mensuel + consommables + ventes ponctuelles). Trois fichiers concentrent tout ce qui
est spécifique — c'est là que Claude Code doit travailler :

### a) `src/lib/classify.ts` + `scripts/snapshot.mjs` (classification des lignes)

Chaque **ligne** de facture est classée en catégorie :

| Catégorie | Sens générique | Adapter les regex à… |
| --- | --- | --- |
| `entretien` / `location` | revenu **récurrent** (MRR) | vos libellés d'abonnement/forfait |
| `cafe` | revenu **variable** (consommables) | vos consommables/consommations |
| `oneoff` | ventes **ponctuelles** (matériel, prestations) | vos ventes non récurrentes |

Corrections client par client sans toucher au code : `src/lib/overrides.json`.

### b) `src/data/manual-config.json` (paramètres métier)

Salaires dirigeants, taux IS réduit, plancher de trésorerie, coût d'acquisition (CAC),
objectifs, associés (pour les comptes courants), etc. Tout est documenté par des clés
explicites — remplacer les valeurs par les vôtres, ou vider ce qui ne s'applique pas.

### c) Spécifique à supprimer si non pertinent

Le projet contient une logique « café du musée » (un point de vente physique séparé,
avec fermeture programmée) : recherchable via `museum` dans `src/lib/`. Si vous n'avez
pas d'équivalent, demandez à Claude Code de neutraliser cette logique (mettre les
montants musée à zéro suffit, rien ne casse).

### Vérifier

```bash
npm test        # la suite Vitest doit passer
npm run build   # le build Next doit passer
```

Puis comparer quelques chiffres du dashboard avec Pennylane (CA d'un mois, une facture
précise) avant de faire confiance aux agrégats.

## 6. Mettre en ligne (Vercel)

1. Pousser le repo sur votre GitHub (repo **privé** recommandé — les JSON de données
   committés contiennent vos chiffres).
2. Sur [vercel.com](https://vercel.com) : « Add New Project » → importer le repo.
3. Ajouter les variables d'environnement (Production) : `PENNYLANE_API_TOKEN`,
   `DATA_START_DATE`, `DASHBOARD_PASSWORD` (+ optionnelles).
4. Deploy. Chaque `git push` redéploie automatiquement.

> **Optionnel — persistance des réglages UI** : certains réglages (statuts clients,
> salaires de projection…) se sauvegardent dans un **Vercel KV / Upstash Redis**.
> Sans KV, l'app fonctionne avec les valeurs de `manual-config.json` (mode « seed »).
> Pour l'activer : Vercel → Storage → créer un KV → les variables `KV_REST_API_URL`
> et `KV_REST_API_TOKEN` sont injectées automatiquement.

---

## Architecture (repères pour l'agent)

```
scripts/snapshot.mjs     → récupère Pennylane (+ Supabase) → écrit src/data/*.json
src/lib/data.ts          → lit les instantanés (aucun appel API runtime)
src/lib/classify.ts      → classe chaque ligne de facture (récurrent/variable/ponctuel)
src/lib/dashboard.ts     → loadDashboard() : calcul unique partagé par toutes les pages
src/lib/kpis.ts          → MRR, top clients, impayés…
src/lib/profitability.ts → EBITDA, résultat, IS (barème 15 %/25 %)
src/lib/bilan.ts         → bilan mensuel + projection année pleine
src/lib/bfr.ts           → besoin en fonds de roulement
src/lib/cashflow.ts      → trésorerie + prévisionnel 90 jours
src/lib/projection.ts    → projection long terme (machines, embauches, financement)
src/proxy.ts             → protection par mot de passe (multi-utilisateurs)
src/app/…                → une page par thème, composants dans dashboardSections.tsx
```

**Points d'attention** (Next.js 16.3) : `searchParams` est une Promise dans les pages ;
le « middleware » s'appelle `proxy.ts`. Voir `AGENTS.md` pour les pièges connus.

---

## FAQ rapide

**Mes montants sont-ils envoyés quelque part ?** Non. Pennylane → JSON local → votre
repo → votre Vercel. Aucun service tiers.

**Pourquoi pas d'appels API en direct ?** Le détail des lignes = des centaines d'appels
Pennylane (rate limit), impossible en serverless < 60 s. L'instantané local n'a pas
cette limite et rend l'affichage instantané.

**Multi-utilisateurs ?** Un mot de passe par personne via des variables d'env
(`DASHBOARD_PASSWORD`, `DASHBOARD_PASSWORD_2`, …) — ajouter une ligne dans
`src/lib/auth.ts` pour chaque personne supplémentaire.
