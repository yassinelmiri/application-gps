# TRAKSYLA GPS Mobile

Application Android Expo qui transforme un téléphone en traceur GPS mobile et transmet les positions à TRAKSYLA GPS.

## Fonctionnalités
- Suivi GPS en arrière-plan avec service Android et notification persistante.
- Envoi HTTPS vers `/api/gps/ingest`.
- Authentification par IMEI + token individuel du traceur.
- Stockage du token dans Android Keystore via Expo SecureStore.
- Configuration de l'intervalle de transmission.
- Saisie manuelle facultative du niveau de carburant, du volume en litres et du kilométrage.
- Indication de la dernière transmission et des erreurs API.

## Provisionner le téléphone dans TRAKSYLA
1. Ouvrir TRAKSYLA GPS > Gestion des appareils GPS.
2. Enregistrer un appareil avec un IMEI numérique unique de 8 à 32 chiffres.
3. Copier le token affiché une seule fois.
4. Affecter cet appareil GPS au véhicule voulu.
5. Saisir l'IMEI et le token dans l'application mobile.

Android récent ne donne généralement pas accès à l'IMEI matériel aux applications ordinaires. Utiliser un identifiant numérique unique attribué pour ce téléphone dans TRAKSYLA (8 à 32 chiffres), et non l'IMEI privé d'un autre appareil.

## Développement
```bash
npm install
npx expo start
npm run typecheck
```

## Générer un APK Android
Un build APK téléchargeable doit être lancé avec un compte Expo/EAS :
```bash
npm install -g eas-cli
eas login
eas build:configure
```
Après configuration, EAS ajoute le projectId dans app.json. Lancer ensuite :
```bash
eas build --platform android --profile preview
```
Le profil `preview` génère un APK installable. Le build cloud nécessite une connexion Expo/EAS et ne peut pas être lancé sans autorisation de build.

## Limites matérielles
Le téléphone fournit position, vitesse GPS estimée, cap et horodatage. Le carburant et le kilométrage peuvent être saisis manuellement. Le niveau réel de carburant, le kilométrage ECU, le régime moteur et l'état du moteur nécessitent un traceur/boîtier OBD compatible.
