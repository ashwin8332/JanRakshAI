# JanRakshAI Patrol (React Native mobile app)

The patrol-unit field app for JanRakshAI, built with **React Native** and **Expo** (SDK 58, Expo Router, TypeScript). It talks to the same FastAPI backend as the web app (`../backend`).

## Features

| Screen | What it does |
|---|---|
| **Sign in** | Email and password, or one tap on the demo patrol account. The server address can be changed on this screen. |
| **Shift** | One-tap **SOS** to the command center, current patrol progress, next stop and the evidence for it, check-in, GPS location sharing, end patrol, today's risk in your zone hour by hour with the reasons, and open alerts. |
| **Route** | Native map (Apple Maps or Google Maps) with the zone boundary, route, numbered stops and your last shared position. Tap a stop for walking directions in the phone's maps app. |
| **Field FIR** | File an FIR from the scene with GPS, up to 3 evidence photos from the camera or gallery (compressed on the device), and a draft saved on the phone. FIRs are linked to your patrol and zone. |
| **Alerts** | Open, emergency and all alerts, with acknowledgement. Refreshes every 30 seconds and on pull-down. |
| **History** | Your patrols with stops visited, incidents and durations. |
| **Assistant** | The multilingual assistant (13 Indian languages) for shift briefings, zones, alerts and FIRs, answered from live data. |

Light and dark themes follow the phone's setting. The sign-in token is kept in the device's secure storage (Keychain or Keystore).

## Run it

You need Node.js 20+ and the JanRakshAI backend running (see the main README).

```bash
cd mobile
npm install
cp .env.example .env          # set EXPO_PUBLIC_API_URL to your backend
npx expo start
```

Then press `a` for an Android emulator, `i` for the iOS simulator, or scan the QR code with **Expo Go** on your phone.

**Which backend address to use**

- Deployed backend: `https://<your-backend>.vercel.app`
- Android emulator with a local backend: `http://10.0.2.2:8000`
- Real phone with a local backend: your computer's network address, for example `http://192.168.1.20:8000`. Start the backend with `uvicorn app:app --host 0.0.0.0 --port 8000` so the phone can reach it.

You can also change the address on the sign-in screen under **Server**.

**Demo login:** tap **Try the demo patrol account**, or sign in as `p.kulkarni@janrakshai.demo` / `demo@1234` (needs `SEED_DEMO_DATA=true` on the backend).

## Web version on Vercel

The same code also runs in a browser (React Native for Web). `vercel.json` builds it with `expo export --platform web` and forwards `/api/*` to the JanRakshAI backend, so the browser never needs CORS. To deploy it, create a Vercel project from this repository with **Root Directory** set to `mobile`. Change the backend address in `vercel.json` if yours is different. In the browser the route map is replaced by a link to OpenStreetMap; the full native map needs the Android or iOS app.

## Build an installable app

```bash
npx eas-cli@latest build --platform android --profile preview   # APK to install directly
npx eas-cli@latest build --platform ios                         # needs an Apple developer account
```

For Android release builds, Google Maps needs an API key: add it under `android.config.googleMaps.apiKey` in `app.json`. Expo Go and iOS (Apple Maps) work without one.

## Checks

```bash
npm run typecheck
npm run lint
```

## Project structure

```
src/
  app/                 Screens (Expo Router)
    _layout.tsx        Root stack and session provider
    login.tsx          Sign in
    assistant.tsx      Multilingual assistant (modal)
    (tabs)/            Shift, Route, Field FIR, Alerts, History
  components/
    ui.tsx             Cards, buttons, badges, risk bars, driver list
    RouteMap.tsx       Native map (react-native-maps)
    RouteMap.web.tsx   Browser fallback
  lib/
    api.ts             API client for the JanRakshAI backend
    session.tsx        Sign-in state and secure token storage
    hooks.ts           Data loading with polling, GPS
    theme.ts           Light and dark colours
```

## Not in the mobile app yet

- The body camera (the web patrol app has it; it would use `expo-camera`).
- The administrator command center, which stays in the web app.
- Push notifications for new alerts (alerts are polled while the app is open).
