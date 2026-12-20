# Ortam — Commandes de matériel

Un site web avec deux espaces, chacun protégé par un code PIN à 6 chiffres :

- **Cuisine** : choisir les articles, mettre la quantité et l’unité, envoyer la demande, puis suivre son statut.
- **Patron** : valider ou refuser les demandes, consulter la liste de courses (les demandes identiques sont regroupées), cocher ce qui est acheté, consulter l’historique et gérer la liste des articles.

Le site existe en **français et en turc** : le bouton FR / TR en haut de chaque écran change la langue, et le choix est mémorisé sur le téléphone. Les noms d’articles, les catégories et les unités sont aussi traduits.

Aucune dépendance à installer : il faut seulement **Node.js 22.13 ou plus récent**. Les données sont stockées dans un fichier SQLite (`data/ortam.db`).

## Lancer en local (pour tester)

**Sous Windows, le plus simple :** double-cliquez sur `Lancer Ortam.bat`. Le navigateur s’ouvre tout seul. À chaque lancement, il télécharge d’abord la dernière version depuis GitHub (sans toucher aux commandes enregistrées dans `data`). Il faut Node.js installé, ou un dossier `node` contenant `node.exe` à côté du fichier (c’est le cas dans la version « prête à lancer »).

Sinon, en ligne de commande :

```bash
npm start
```

Ouvrez ensuite http://localhost:3000. Codes de démonstration : cuisine `123456`, patron `654321`.

## Mettre en ligne

Variables d’environnement à définir chez l’hébergeur :

| Variable | Valeur |
|---|---|
| `PIN_CUISINE` | code à 6 chiffres de la cuisine |
| `PIN_PATRON` | code à 6 chiffres du patron (différent de celui de la cuisine) |
| `NODE_ENV` | `production` (cookies sécurisés ; refuse de démarrer sans les codes) |
| `TRUST_PROXY` | `1` si l’hébergeur place le site derrière un proxy (Render, Railway…) |
| `DATA_DIR` | dossier d’un **disque persistant**, sinon l’historique est perdu à chaque redémarrage |

Commande de démarrage : `npm start`.

Pour changer un code PIN, modifiez la variable puis redémarrez le site.

## Sécurité

- Les codes ne sont jamais envoyés à la page. Ils sont vérifiés par le serveur et gardés uniquement sous forme hachée en mémoire.
- Après 5 codes faux, l’appareil est bloqué 5 minutes. Le blocage double à chaque récidive.
- Après 30 codes faux en une heure, tous appareils confondus, les nouvelles connexions sont suspendues 15 minutes. Les personnes déjà connectées ne sont pas déconnectées.
- La session est stockée dans un cookie `HttpOnly` / `SameSite=Strict` et se ferme après 12 h d’inactivité.
- Avec le code cuisine, il est impossible de valider, d’acheter ou de modifier les articles : le serveur le vérifie.
- En-têtes de sécurité (CSP, anti-iframe) ; le HTTPS est fourni par l’hébergeur.
