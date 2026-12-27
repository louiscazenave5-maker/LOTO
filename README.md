# Loto LTD Little Seoul • Vercel

Application Next.js avec PostgreSQL. Les grilles, noms, téléphones RP et résultats restent en base entre deux déploiements si le projet conserve la même base. La base démarre vide. Le ZIP ne contient aucune donnée du site ChatGPT.

## Déploiement Windows sans GitHub

1. Installe Node.js 24 depuis https://nodejs.org/ puis extrais tout le ZIP. Dans le dossier contenant package.json, ouvre la barre d'adresse de l'Explorateur, tape cmd et valide.
2. Exécute les deux commandes suivantes, une à la fois.

```bat
npx vercel@latest login
npx vercel@latest link
```

3. Sélectionne ton compte. Crée un nouveau projet nommé loto-ltd dans le dossier courant (./). Conserve les paramètres Next.js et les commandes par défaut.
4. Sur https://vercel.com/marketplace/neon installe Neon Postgres et connecte une base dédiée au projet loto-ltd pour Production. Dans les paramètres du projet, vérifie que Environment Variables contient DATABASE_URL. Si elle manque, ajoute la chaîne PostgreSQL fournie par Neon (connexion pooled avec TLS) sous ce nom.
5. Ajoute dans Production la variable LTD_PASSWORD. Choisis un mot de passe unique et aléatoire de 24 caractères ou plus, réservé aux employés de confiance. Le minimum accepté est 16. Ne mets aucun secret dans les fichiers du projet ou dans GitHub.
6. Reviens dans le terminal ouvert au même endroit et exécute la commande suivante.

```bat
npx vercel@latest deploy --prod
```

7. Ouvre l'adresse de production affichée puis connecte-toi avec le mot de passe LTD. Les tables ltd_tickets et ltd_draws se créent automatiquement. Si tu modifies les variables, redéploie.

## Avec GitHub

Dépose le contenu extrait dans un dépôt privé, avec package.json à la racine. Importe le dépôt dans Vercel via https://vercel.com/new et conserve Next.js. Après création du projet, suis les étapes 4 et 5 puis relance le déploiement depuis Deployments.

## Utilisation

Le mot de passe donne accès à toutes les grilles, aux coordonnées RP et à la validation définitive des tirages. Ne le partage pas avec les joueurs. Utilise uniquement des identités et numéros fictifs. La session dure huit heures. Le bouton Déconnexion se trouve en bas de page.

## Développement local facultatif

Avec Node.js 24, copie .env.example en .env.local et remplis les deux valeurs avec une base de test séparée. Exécute npm ci puis npm run dev. Ouvre http://localhost:3000. Pour vérifier la compilation, exécute npm run build.

## Dépannage

- Si le site indique une configuration manquante, vérifie les noms exacts des variables, la cible Production et la longueur du mot de passe, puis redéploie.
- Si la connexion à PostgreSQL échoue, vérifie la chaîne de connexion et le droit de créer les tables dans la base dédiée.
- Les commandes doivent être lancées dans le dossier contenant package.json.
