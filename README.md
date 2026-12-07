# Carnet de cours · Che, on danse !

Le carnet réunit les cours datés, deux lecteurs par cours, une bibliothèque audio, les notes, les commentaires, les ressources et le diaporama de présentation.

## Essai sur l’ordinateur

Node.js 22 ou une version plus récente suffit. Le projet n’installe aucune dépendance.

```sh
npm run demo
```

Ouvrir [le carnet local](http://127.0.0.1:8080/?demo=1). La démonstration contient deux cours fictifs et des exercices sonores. Le code élève est `danse-essai`. Le code professeur est `onlineclases`. Dans cette démonstration, les changements restent dans le navigateur. Pour essayer le stockage du serveur avec une bibliothèque vide, ouvrir la même adresse sans `?demo=1`. Les codes d’essai sont réservés à l’exécution locale.

## Utilisation pendant la semaine

1. Entrer dans l’espace professeur et ouvrir **Nouveau cours**. Saisir le titre et la date.
2. Dans **Lecteur des élèves**, cliquer sur **Importer ou glisser des MP3** ou déposer les fichiers directement sur ce bouton. Le lecteur de représentation propose le même bouton. Pour un morceau déjà chargé, utiliser la bibliothèque. Signaler les morceaux utilisés. Les autres apparaissent avec le statut **Prévu, non utilisé**.
3. Dans **Lecteur de représentation**, composer l’ordre du spectacle. Changer le numéro d’une piste décale les autres. Les deux lecteurs ont leur propre **Tout lire**.
4. Régler les débuts, les fins et le volume des pistes. Pour un raccord, régler sur le morceau sortant le temps de superposition, les volumes et les fondus. Le morceau qui arrive commence à son point de départ propre. Utiliser **Écouter le raccord**. Si un passage est trop court, la superposition est réduite pour prévenir le croisement de trois morceaux.
5. Utiliser la barre de lecture pour placer le curseur. L’éditeur **Repères et notes** permet d’ajouter et de nommer les barres. Après enregistrement, cliquer sur un repère pour lire depuis ce point. Le panneau **Boucle entre deux points** offre aussi une saisie manuelle de A et B.
6. Joindre le flyer, les images et les PDF dans la fiche ou les ressources d’un morceau. Pour sa région d’origine, indiquer une commune ou une région en France. Les vidéos YouTube et Vimeo s’ouvrent dans la fenêtre du carnet. Les autres hébergeurs s’ouvrent dans un onglet.
7. Modifier le **Diaporama des cours en ligne** avec tes images et ton lien d’inscription. Le bouton de présentation se trouve dans l’en-tête du cours publié.
8. Cliquer sur **Enregistrer le cours**. L’élève retrouve les cours avec le code partagé. Ses commentaires sont visibles aux autres membres du carnet.

Le décompte est activé par défaut dans le lecteur de représentation. Il se règle séparément dans chaque lecteur pour les départs déclenchés à la main. Pendant un enchaînement, il ne revient pas entre les pistes. Les raccords sont programmés avec l’horloge audio du navigateur. Pour la scène, il est utile de lancer un essai sur l’ordinateur et la connexion qui serviront à la représentation. Le premier morceau est chargé avant le décompte, puis le carnet prépare les suivants à l’avance.

La limite de l’éditeur est de 100 pistes par lecteur et 200 repères par piste. Le serveur accepte des fichiers jusqu’à 64 Mio et ne garde qu’une seule copie de chaque fichier identique, même si son nom change. Les contenus importés et les réglages de cours sont enregistrés dans le dossier de données du serveur.

## Déploiement GitHub Pages avec un serveur audio privé

Le dépôt contient le code et la configuration de publication. Une interface est publiée sur GitHub Pages. Un serveur Node séparé vérifie les codes, conserve les PDF, images, commentaires et fiches de cours, et envoie les MP3 vers les Releases du dépôt public lorsque ce mode est configuré. Prévoir un hôte HTTPS et un volume persistant pour ce serveur. Le projet fournit un `Dockerfile`. Utiliser un seul processus serveur par volume et sauvegarder régulièrement le dossier de données.

1. Créer ton dépôt GitHub, y pousser le projet et activer **GitHub Actions** dans les réglages **Pages**.
2. Configurer le serveur avec des codes distincts et imprévisibles. Renseigner `STUDENT_CODE`, `ADMIN_CODE`, `SESSION_SECRET`, `DATA_DIR`, `HOST=0.0.0.0`, `PORT` et `SITE_ORIGIN`. Pour `SITE_ORIGIN`, mettre l’origine de GitHub Pages, sans chemin ni barre finale. Par exemple `https://mon-compte.github.io`. L’origine doit correspondre au domaine réellement utilisé.
3. Sur GitHub, définir la variable d’environnement du dépôt `CHE_API_URL` avec l’origine HTTPS du serveur audio, puis lancer le workflow de publication. Le workflow écrit l’URL publique de l’API dans la configuration du navigateur. Les codes et clés restent dans les variables du serveur.
4. Pour placer les MP3 dans le dépôt public, configurer côté serveur `GITHUB_MEDIA_REPO` (propriétaire/dépôt), `GITHUB_MEDIA_TOKEN` (jeton limité à ce dépôt, permission Contents en lecture et écriture) et éventuellement `GITHUB_MEDIA_TAG` (par défaut `bibliotheque-audio`). La publication des MP3 sous **Releases** est automatique à l’import. Aucun jeton n’est envoyé au navigateur.
5. Vérifier l’accès avec le code élève et importer les médias depuis l’espace professeur. Chaque MP3 reste un fichier séparé, réutilisable dans les deux lecteurs et dans d’autres cours. Les téléchargements directs depuis le dépôt public restent accessibles indépendamment du code du carnet.

Pour une installation sans GitHub Pages, le serveur sert également l’interface et le fichier `public/config.js` peut rester vide. Placer le serveur derrière HTTPS. Avec des variables dans un fichier local, lancer `node --env-file=.env server.mjs`. Le fichier d’exemple indique les noms de variables.

Le code élève donne accès aux cours du carnet. La séparation élève et professeur est déjà en place pour remplacer ultérieurement le code partagé par des comptes individuels si une formule payante est mise en place.

## Vérification

```sh
npm test
```

Les tests vérifient la lecture de la configuration des raccords, la restriction d’accès aux médias, l’enregistrement d’un cours de 15 pistes avec dix repères, le partage d’un fichier entre lecteurs et cours, les commentaires et la réouverture après redémarrage du serveur.
