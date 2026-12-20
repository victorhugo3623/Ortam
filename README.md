# Ortam — Commandes de matériel

Un site web avec deux espaces, chacun protégé par un code PIN à 6 chiffres :

- **Cuisine** : choisir les articles, mettre la quantité et l’unité, envoyer la demande, puis suivre son statut.
- **Patron** : valider ou refuser les demandes, consulter la liste de courses (les demandes identiques sont regroupées), cocher ce qui est acheté, consulter l’historique et gérer la liste des articles.

Le site existe en **français et en turc** : le bouton FR / TR en haut de chaque écran change la langue, et le choix est mémorisé sur le téléphone. Les noms d’articles, les catégories et les unités sont aussi traduits.

Deux façons de l’utiliser, avec le même code :

- **En ligne, gratuit, sur Cloudflare** (`worker.js`) : les données sont dans une base Cloudflare D1.
- **Sur un PC** (`server.js`) : aucune dépendance, il faut seulement **Node.js 22.13 ou plus récent**. Les données sont dans `data/ortam.db`.

Toute la logique (connexion, demandes, articles) est dans `src/app.js`.

## Lancer en local (pour tester)

**Sous Windows, le plus simple :** double-cliquez sur `Lancer Ortam.bat`. Le navigateur s’ouvre tout seul. À chaque lancement, il télécharge d’abord la dernière version depuis GitHub (sans toucher aux commandes enregistrées dans `data`). Il faut Node.js installé, ou un dossier `node` contenant `node.exe` à côté du fichier (c’est le cas dans la version « prête à lancer »).

Sinon, en ligne de commande :

```bash
npm start
```

Ouvrez ensuite http://localhost:3000. Codes de démonstration : cuisine `123456`, patron `654321`.

## Mettre en ligne gratuitement (Cloudflare)

1. Créez un compte gratuit sur https://dash.cloudflare.com.
2. **Workers & Pages** → **Créer** → **Importer un dépôt** → reliez GitHub et choisissez ce dépôt.
3. Nom du projet : `ortam` (il doit être identique au `name` de `wrangler.jsonc`). Laissez les commandes proposées (`npx wrangler deploy`).
4. Déployez. La base de données D1 est créée toute seule au premier déploiement, et la liste des articles est remplie à la première ouverture.
5. Dans le Worker : **Paramètres** → **Variables et secrets** → ajoutez deux variables de type **Secret** :
   `PIN_CUISINE` et `PIN_PATRON` (6 chiffres chacun, différents).
6. Ouvrez l’adresse `https://ortam.<votre-sous-domaine>.workers.dev`.

Ensuite, chaque modification envoyée sur la branche `main` de GitHub est mise en ligne automatiquement.
Pour changer un code PIN, modifiez le secret : il s’applique tout de suite.

Plan gratuit Cloudflare : 100 000 requêtes par jour, 5 Go de base de données, pas de mise en veille.

Tester la version Cloudflare sur un ordinateur : `npm install`, créez un fichier `.dev.vars` contenant `PIN_CUISINE=…` et `PIN_PATRON=…`, puis `npm run dev:cloudflare`.

## Héberger la version Node ailleurs

Variables d’environnement :

| Variable | Valeur |
|---|---|
| `PIN_CUISINE` | code à 6 chiffres de la cuisine |
| `PIN_PATRON` | code à 6 chiffres du patron (différent de celui de la cuisine) |
| `NODE_ENV` | `production` (cookies sécurisés ; refuse de démarrer sans les codes) |
| `TRUST_PROXY` | `1` si l’hébergeur place le site derrière un proxy |
| `DATA_DIR` | dossier d’un **disque persistant**, sinon l’historique est perdu à chaque redémarrage |

Commande de démarrage : `npm start`.

## Sécurité

- Les codes ne sont jamais envoyés à la page. Ils sont vérifiés par le serveur et gardés uniquement sous forme d’empreinte en mémoire.
- Après 5 codes faux, l’appareil est bloqué 5 minutes. Le blocage double à chaque récidive. Les essais sont comptés avant la vérification : envoyer beaucoup d’essais en même temps ne permet pas d’en tester plus de 5.
- Après 30 codes faux en une heure, tous appareils confondus, les nouvelles connexions sont suspendues 15 minutes. Les personnes déjà connectées ne sont pas déconnectées.
- La session est stockée dans un cookie `HttpOnly` / `SameSite=Strict` et se ferme après 12 h d’inactivité. La base ne garde que l’empreinte du jeton de session.
- Avec le code cuisine, il est impossible de valider, d’acheter ou de modifier les articles : le serveur le vérifie.
- En-têtes de sécurité (CSP, anti-iframe) ; le HTTPS est fourni par l’hébergeur.
