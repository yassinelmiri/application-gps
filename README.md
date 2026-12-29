# TRAKSYLA GPS Mobile Tracker

React Native + Expo application that turns an Android phone into a GPS tracker for the TRAKSYLA fleet platform.

## Features

- Foreground and Android background location updates.
- Sends GPS coordinates, calculated speed, heading and timestamp to `/api/gps/ingest`.
- Optional manually entered fuel percentage.
- Stores the device token using Expo SecureStore.
- Keeps up to 300 unsent GPS points in an encrypted local queue when the network is unavailable.
- Dark TRAKSYLA interface.

## Connect a phone

1. In TRAKSYLA, open **GPS Devices** and create a device.
2. Use a numeric virtual IMEI (8–32 digits), provider `TRAKSYLA Mobile`, protocol `HTTP JSON`.
3. Copy the one-time Device Token returned by TRAKSYLA.
4. In this app, enter the same IMEI and token, verify the API URL, then test the connection.
5. Assign that GPS device to a vehicle in TRAKSYLA.
6. Allow precise location and background location, then start tracking.

The app's IMEI is a virtual device identifier, not the handset's physical IMEI. The app does not read or expose the phone's hardware IMEI.

## Fuel data

The manual fuel percentage is sent with each GPS update. Automatic fuel readings require a compatible vehicle sensor or telematics adapter; a phone's GPS cannot measure tank level. This app does not invent engine state, odometer, battery voltage or RPM.

## Run locally

```bash
npm install
npx expo start
```

For Android native testing:

```bash
npx expo prebuild --platform android
npx expo run:android
```

## Build an installable APK

An EAS preview profile is configured in `eas.json`:

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

The preview profile uses internal distribution and produces an APK. Background location requires a native build; Expo Go is not sufficient for production background tracking.

## Important Android settings

For reliable tracking, grant **Allow all the time** location permission, enable precise location, disable battery optimization for TRAKSYLA where the handset allows it, and keep the persistent tracking notification enabled. Android vendors may still restrict background work.
