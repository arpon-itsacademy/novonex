# NovoNex Mobile App (Android + iOS)

Native **React Native (Expo Router + TypeScript)** Student Learning App connected live to **`https://nexcourses.com/api`**.

## Auto-Sync Architecture (Backend → App)
Anything you update in the NovoNex Admin Dashboard automatically updates in Android & iOS without rebuilding the app:
- **Website Settings & Branding** (`/api/settings`) — logo, site name, manual bKash/Nagad payment numbers
- **Home Page Builder & Hero Discount Countdown** (`/api/pages/home`) — campaign ribbon, hero copy, live discount countdown timer, coupon pill, offer prices, auto-hide on expiry
- **Courses, Categories & Bundles** (`/api/courses`, `/api/categories`, `/api/bundles/featured`)
- **My Courses & Classroom Player** (`/api/student/my-courses`, `/api/learning/*`, VdoCipher DRM `/api/learning/lessons/{id}/vdocipher-otp`)
- **Exams & Student Routine** (`/api/student/exams/*`, `/api/student/routine`)
- **NexPilot AI Tutor** (`/api/student/nexpilot/*`)
- **Cart, Coupons, Dynamic Offers, Points & Orders** (`/api/coupons/validate`, `/api/dynamic-offers/evaluate`, `/api/orders/*`)
- **Notifications & Active Devices (Max 2)** (`/api/notifications`, `/api/user/devices`)

The app caches the last synced snapshot for instant startup and automatically re-syncs on app launch, foreground resume (`AppState`), and pull-to-refresh.

## Quick Start (Test on Your Phone in 1 Minute)
```bash
cd mobile
npm install
npx expo start
```
Scan the QR code with **Expo Go** on Android or iOS Camera.

## Build Real Android (.apk / .aab) & iOS (.ipa)
1. Install EAS CLI & log in:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Build Android APK (direct install to test on phone):
   ```bash
   npm run build:android:apk
   ```
3. Build Play Store AAB & App Store IPA:
   ```bash
   npm run build:android:aab
   npm run build:ios
   ```
