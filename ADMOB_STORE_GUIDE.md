# Complete Google AdMob & App Store / Google Play Store Setup Guide

This guide details how to configure **Google AdMob**, publish **Listrr** to the **Apple App Store** and **Google Play Store**, and fulfill all privacy, GDPR/UMP, and App Tracking Transparency (ATT) requirements without rejections or policy violations.

---

## Table of Contents
1. [AdMob Console Setup (iOS & Android)](#1-admob-console-setup-ios--android)
2. [Configuring Environment Variables](#2-configuring-environment-variables)
3. [Apple App Store Connect Submission Guide](#3-apple-app-store-connect-submission-guide)
4. [Google Play Console Submission Guide](#4-google-play-console-submission-guide)
5. [GDPR & UMP Consent Setup in AdMob](#5-gdpr--ump-consent-setup-in-admob)
6. [Building & Testing AdMob](#6-building--testing-admob)

---

## 1. AdMob Console Setup (iOS & Android)

1. Go to the [Google AdMob Console](https://apps.admob.com/).
2. Click **Apps** > **Add App**.
3. Create **two separate apps**:
   - **Listrr (iOS)**: Select Platform `iOS` > Is the app listed on a supported app store? (Select `No` if not yet published, then link later).
   - **Listrr (Android)**: Select Platform `Android` > Is the app listed on a supported app store? (Select `No` if not yet published, then link later).
4. Note down your **AdMob App IDs**:
   - iOS App ID format: `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`
   - Android App ID format: `ca-app-pub-XXXXXXXXXXXXXXXX~ZZZZZZZZZZ`
5. Create **Ad Units** for each platform:
   - **Banner Ad Unit** (iOS and Android): Choose **Adaptive Banner** format.
   - **Interstitial Ad Unit** (iOS and Android): Standard Interstitial format.

---

## 2. Configuring Environment Variables

### In `app.json`:
Replace the sample test App IDs with your real AdMob App IDs:
```json
[
  "react-native-google-mobile-ads",
  {
    "androidAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~ZZZZZZZZZZ",
    "iosAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY",
    "userTrackingUsageDescription": "Listrr uses this identifier to deliver personalized ads tailored to your preferences."
  }
]
```

### In `.env` (or EAS Secrets):
Configure your production Ad Unit IDs:
```bash
# Banner Ad Unit IDs
EXPO_PUBLIC_ADMOB_IOS_BANNER_ID=ca-app-pub-XXXXXXXXXXXXXXXX/AAAAAAAAAA
EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID=ca-app-pub-XXXXXXXXXXXXXXXX/BBBBBBBBBB

# Interstitial Ad Unit IDs
EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL_ID=ca-app-pub-XXXXXXXXXXXXXXXX/CCCCCCCCCC
EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL_ID=ca-app-pub-XXXXXXXXXXXXXXXX/DDDDDDDDDD
```

> [!NOTE]
> During development or when these variables are not provided, Listrr automatically falls back to official Google sample test ad units, preventing accidental policy bans from self-clicking or test impressions.

---

## 3. Apple App Store Connect Submission Guide

When submitting Listrr to the iOS App Store, complete the **App Privacy** questionnaire as follows:

### A. App Tracking Transparency (ATT)
- **Included in Listrr**: `expo-tracking-transparency` and `NSUserTrackingUsageDescription`.
- When asked: *"Does this app collect data that is used to track the user?"*
  - Answer: **Yes** (because AdMob requests IDFA when permitted for personalized advertising).
- When asked for the tracking usage description:
  - Text: *"Listrr uses this identifier to deliver personalized ads tailored to your preferences."*

### B. App Privacy Nutrition Label
- Under **Data Types**, select:
  - **Identifiers** > **Device ID** (used by Google AdMob).
- For **Device ID**:
  - **Used for Tracking**: Yes.
  - **Linked to the user**: No (unless tied to account credentials).
  - **Purposes**: **Third-Party Advertising** and **Analytics**.

### C. Guideline 5.1.1(v) - Account Deletion
- Listrr already includes a self-serve **Delete Account & Data** button in the Profile screen that permanently wipes user records and authentication data.

---

## 4. Google Play Console Submission Guide

When submitting Listrr to Google Play Console:

### A. Advertising ID Declaration
1. Go to **Policy and programmes** > **App content** > **Advertising ID**.
2. Does your app use advertising ID?
   - Select **Yes**.
3. Why does your app need to use advertising ID?
   - Check **Advertising or marketing**.
   - Check **Analytics**.

### B. Data Safety Form
1. Go to **App content** > **Data safety**.
2. **Data collection and security**:
   - Does your app collect or share any user data? **Yes**.
   - Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS/TLS).
   - Do you provide a way for users to request that their data is deleted? **Yes** (Account deletion in Profile).
3. **Data types declared for Google Mobile Ads**:
   - **Location**: Approximate location (Optional/AdMob network).
   - **Device or other IDs**: Device or other IDs (Collected: Yes, Shared: Yes, Purpose: Advertising or marketing, Analytics).

### C. Target Audience and Content (Families Policy)
1. Go to **App content** > **Target audience and content**.
2. Target age groups: Select **13-15**, **16-17**, and **18 and over** (Avoid selecting under 13 unless you have configured COPPA child-directed treatment exclusively).
3. Could your store listing appeal to children? Select **No**.

---

## 5. GDPR & UMP Consent Setup in AdMob

Google requires all publishers serving ads to European Economic Area (EEA) and UK users to use a Google-certified Consent Management Platform (CMP).

Listrr has integrated the **Google User Messaging Platform (UMP)** SDK directly:
1. In the [AdMob Console](https://apps.admob.com/), click **Privacy & messaging** in the left menu.
2. Under **European regulations**, click **Create message**.
3. Select your iOS and Android apps.
4. Choose default styling and publish the message.
5. Listrr will automatically:
   - Detect if the user is located in the EEA/UK.
   - Present the Google-certified GDPR consent dialog on launch.
   - Expose the **Ad Privacy & Consent** option in the **Profile** screen so users can modify or withdraw consent at any time (as required by IAB TCF v2.2 rules).

---

## 6. Building & Testing AdMob

Because Google Mobile Ads includes native code (Objective-C/Swift for iOS and Java/Kotlin for Android), testing native ads requires a **Development Build** or **EAS Build** (native ads are not bundled in standard Expo Go).

### Create a Development Build:
```bash
# Build Android APK / Development Client locally
npx expo run:android

# Build iOS Development Client locally (macOS only)
npx expo run:ios

# Or build via EAS cloud
eas build --profile development --platform android
eas build --profile development --platform ios
```

### Production EAS Build:
```bash
eas build --profile production --platform all
```

---

## Summary of Completed Integration in Listrr

| Component | Path | Description |
|---|---|---|
| Ad Configuration & Interstitials | `src/lib/admob.ts` | Test ID fallbacks, platform detection, rate-limited interstitials |
| ATT & UMP Consent Provider | `src/context/AdConsentContext.tsx` | Apple ATT dialog + Google UMP GDPR CMP flow |
| Adaptive Banner Component | `src/components/AdBanner.tsx` | Error boundary, dark mode aware, non-blocking layout |
| App Plugins & Permissions | `app.json` | `AD_ID` permission, `NSUserTrackingUsageDescription`, SKAdNetwork |
| Profile Screen Consent Option | `src/app/(tabs)/profile.tsx` | In-app user consent management for Google Play & App Store compliance |
