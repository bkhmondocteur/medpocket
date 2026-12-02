# MedPocket — Gestion d’Échantillons Médicaux & Traçabilité Terrain (Tunisie)

**MedPocket** est une application web progressive (**PWA Offline-First**) conçue pour les délégués médicaux en Tunisie, inspirée de l'architecture et de l'ergonomie de **DocPocket Medocs**. Elle permet de gérer plusieurs catalogues laboratoires via Excel, suivre le stock physique par lot selon la règle **FEFO** (*First Expired, First Out*), et enregistrer les visites et remises d'échantillons en moins de 30 secondes avec **signature électronique tactile**.

---

## Fonctionnalités principales

- **PWA Installable & 100 % Hors-Ligne :**
  - Fonctionne sans connexion internet grâce au Service Worker (`sw.js`) et à la persistance locale (`IndexedDB` + repli `localStorage`).
  - Bannière et bouton d'installation (`beforeinstallprompt`) + indicateur temps réel En ligne / Hors-ligne.
- **Module A — Catalogues Laboratoires (Excel `.xlsx` / `.csv`) :**
  - Bouton **Télécharger le modèle Excel** pré-formaté pour la Tunisie.
  - Mappage automatique des colonnes, écran d'aperçu avec détection d'anomalies et anti-doublons (`Numéro AMM` ou `Laboratoire + Nom + Forme + Présentation`).
  - Support multi-laboratoires et filtrage global.
- **Module B — Stock Physique & Lots (FEFO) :**
  - Séparation stricte entre Catalogue Produits et Lots physiques (N° lot, péremption, quantité reçue, date de réception).
  - Alertes visuelles : < 90 jours (orange), périmé (rouge avec blocage de distribution), stock critique (< 5 boîtes).
- **Module C — Annuaire Praticiens & Pharmaciens (Tunisie) :**
  - Gestion des 24 gouvernorats tunisiens, médecins (libre pratique / hospitalier) et pharmaciens (officine / hospitalier), code CNAM/Matricule, ajout rapide et import Excel.
- **Module D — Visite & Remise d’Échantillons (< 30 sec) :**
  - Sélection rapide ou création instantanée du contact, sélection FEFO automatique sans dépassement de stock, capture de signature tactile HTML5 Canvas (ou option « Cachet / Signature différée »), horodatage automatique et géolocalisation GPS optionnelle.
- **Module E — Tableau de Bord & Rapports Superviseur :**
  - KPIs en temps réel, graphiques par produit et par laboratoire, journal d'audit filtrable avec visualisation des signatures.
  - Export **Excel** multi-feuilles et **PDF** professionnel (*État Récapitulatif des Échantillons & Stock* avec vignettes de signatures intégrées).

---

## Développement local

```bash
npm install
npm run dev
```

Pour générer la version de production :

```bash
npm run build
npm run preview
```

---

## Déploiement automatique sur GitHub Pages

Le projet est préconfiguré pour **GitHub Pages** (`base: './'` dans `vite.config.ts`, génération automatique du cache PWA dans `dist/sw.js` et workflow `.github/workflows/deploy.yml`).

### Étapes de mise en ligne :
1. Créez un nouveau dépôt sur GitHub (ex. `MedPocket`) et poussez le code sur la branche `main` :
   ```bash
   git init
   git add .
   git commit -m "Initialisation MedPocket PWA"
   git branch -M main
   git remote add origin https://github.com/<votre-compte>/MedPocket.git
   git push -u origin main
   ```
2. Dans GitHub, ouvrez **Settings → Pages**.
3. Dans **Build and deployment → Source**, sélectionnez **GitHub Actions**.
4. À chaque `git push` sur `main`, le workflow `.github/workflows/deploy.yml` compile l'application et la publie automatiquement sur `https://<votre-compte>.github.io/MedPocket/`.
5. Ouvrez l'URL sur votre smartphone Android (Chrome) ou iOS (Safari → *Sur l'écran d'accueil*) pour installer **MedPocket** en plein écran.
