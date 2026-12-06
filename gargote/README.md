# Livra — application mobile de gestion des livraisons

Livra remplace l’application de gestion de restaurant Gargote par une application mobile destinée au suivi des colis. L’interface est construite avec Vue 3 et Vite, empaquetée en APK Android avec Capacitor, et utilise Firebase pour l’authentification, les données, les photos et les notifications.

## Fonctionnalités

- Connexion et création de compte avec Firebase Authentication (e-mail / mot de passe).
- Création et suivi des livraisons : destinataire, téléphone, adresse, instructions et montant à encaisser.
- Liste filtrable, compteurs et fiche détaillée en temps réel avec Cloud Firestore.
- Parcours de statut : à préparer → en livraison → livrée, avec possibilité de signaler un échec.
- Une photo JPG, PNG ou WebP (5 Mo maximum) est obligatoire pour confirmer une livraison. Les fichiers sont stockés dans Firebase Storage.
- Notifications push Android lors de la création d’une livraison ou d’un changement de statut, via Firebase Cloud Functions et FCM.
- Interface responsive prévue pour l’utilisation sur téléphone.

## Structure

```text
gargote/
├── frontend/                    Application Vue 3 + Capacitor
│   ├── src/App.vue              Connexion, tableau de bord, formulaires et fiches
│   ├── src/services/            Firebase Auth, Firestore, Storage et notifications
│   ├── .env.example             Variables publiques de configuration Firebase
│   └── capacitor.config.json    Configuration Android
├── backend/functions/           Cloud Functions Firebase (notifications)
├── database/
│   ├── firestore.rules          Autorisations et transitions de statut
│   └── storage.rules            Contrôle des preuves photo
└── firebase.json                Configuration de déploiement Firebase
```

Les anciens fichiers PHP/PostgreSQL sont conservés dans le dépôt, mais l’application Livra ne les utilise plus. Les règles et le backend actifs sont ceux de Firebase ci-dessus.

## Configuration Firebase

1. Créez un projet dans la console Firebase.
2. Activez **Authentication > E-mail/Mot de passe**, **Cloud Firestore**, **Storage** et **Cloud Messaging**.
3. Créez une application Web Firebase et copiez sa configuration dans `frontend/.env` (à partir de `.env.example`) :

   ```dotenv
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=mon-projet.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=mon-projet
   VITE_FIREBASE_STORAGE_BUCKET=mon-projet.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

4. Pour Android, téléchargez `google-services.json` depuis les paramètres du projet Firebase et placez-le dans `frontend/android/app/google-services.json` après l’ajout de la plateforme Android.
5. Connectez la CLI Firebase au projet avec `firebase login` puis `firebase use --add`. Ne publiez pas de fichier `.env` contenant la configuration de votre projet.

## Lancer l’interface

```bash
cd frontend
npm install
cp .env.example .env
# Remplir ensuite les valeurs Firebase dans .env
npm run dev
```

Sans configuration Firebase, l’application affiche un message explicite au lieu d’utiliser des données fictives.

## Déployer les règles et notifications

Depuis la racine du projet, avec la CLI Firebase installée et le projet sélectionné :

```bash
cd backend/functions
npm install
cd ../..
firebase deploy --only functions,firestore:rules,storage
```

Les Cloud Functions sont déployées en `europe-west1`. Le déploiement de fonctions peut nécessiter le forfait Firebase Blaze. Les jetons FCM des appareils sont enregistrés dans `users/{uid}` ; les notifications sont envoyées aux appareils inscrits de l’équipe.

## Générer l’APK Android

Un JDK et Android Studio avec le SDK Android sont nécessaires.

```bash
cd frontend
npm install
npx cap add android       # une seule fois
npm run android:sync      # construit dist/ et synchronise Android
npm run android:open      # ouvre le projet dans Android Studio
```

Dans Android Studio, utilisez **Build > Build Bundle(s) / APK(s) > Build APK(s)**. Le fichier APK de débogage est généré dans `frontend/android/app/build/outputs/apk/debug/`.

## Modèle de données Firestore

Une livraison dans `deliveries/{id}` contient `clientName`, `phone`, `address`, `notes`, `amount`, `status`, `createdBy`, les dates de création/mise à jour, et les champs de preuve photo. Les règles Firestore limitent les transitions de statut et exigent une preuve avant le statut `delivered`. Les règles Storage limitent les preuves à des images de 5 Mo maximum.
