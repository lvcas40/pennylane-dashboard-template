# Dashboard financier Pennylane

Template de dashboard financier privé pour TPE/PME utilisant **Pennylane** :
MRR, rentabilité (EBITDA, résultat, IS), BFR, trésorerie + prévisionnel 90 jours,
bilan mensuel, projection long terme, CAC/LTV, rétention clients.

> **Stack** : Next.js 16 (App Router) · TypeScript · Tailwind · Recharts · Vitest.
> Aucune base de données : les données Pennylane sont figées dans des instantanés
> JSON committés (`npm run snapshot`), hébergeable gratuitement sur Vercel Hobby.
> Accès protégé par mot de passe (multi-utilisateurs).

**👉 Installation et adaptation complète : [docs/INSTALLATION.md](docs/INSTALLATION.md)**

Le guide est conçu pour être donné tel quel à **Claude Code** (ou tout agent de
code) : prérequis, token Pennylane, récupération des données, adaptation de la
classification des factures à votre activité, déploiement Vercel.

## Démarrage rapide

```bash
npm install
cp .env.example .env.local   # puis remplir les variables
npm run snapshot             # récupère vos données Pennylane (~1-3 min)
npm run dev                  # http://localhost:3000
```

## Important

- Ce template est livré **sans données** : le dashboard est vide tant que
  `npm run snapshot` n'a pas tourné.
- Les instantanés `src/data/*.json` contiennent VOS chiffres une fois générés :
  gardez votre copie du repo **privée**.
- Le code d'exemple modélise une activité de location de machines à café
  (abonnement + consommables + ventes) : les règles de classification
  (`src/lib/classify.ts`, `scripts/snapshot.mjs`, `src/lib/overrides.json`)
  sont à adapter à vos libellés de facture — voir le guide.
