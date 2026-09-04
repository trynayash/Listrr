import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Expo Go does not include the native AdMob module (it ships no custom native code),
// so react-native-google-mobile-ads must never be loaded while running inside it —
// importing/using it there crashes the app on launch. A dev client or standalone
// build reports the same executionEnvironment as Expo Go, so appOwnership is the
// only reliable signal to tell them apart.
export const isExpoGo = Constants.appOwnership === 'expo';
export const isAdMobSupportedPlatform =
  (Platform.OS === 'ios' || Platform.OS === 'android') && !isExpoGo;

const GoogleMobileAds = isAdMobSupportedPlatform
  ? (require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads'))
  : null;

const mobileAds = GoogleMobileAds?.default;
const TestIds = GoogleMobileAds?.TestIds;
const InterstitialAd = GoogleMobileAds?.InterstitialAd;
const AdEventType = GoogleMobileAds?.AdEventType;
const MaxAdContentRating = GoogleMobileAds?.MaxAdContentRating;

// Ad Unit IDs with automatic test ID fallback for safety and development
export const AdUnitIds = {
  banner: isAdMobSupportedPlatform
    ? Platform.select({
        ios: process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_ID || TestIds!.BANNER,
        android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID || TestIds!.BANNER,
        default: TestIds!.BANNER,
      })
    : undefined,
  interstitial: isAdMobSupportedPlatform
    ? Platform.select({
        ios: process.env.EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL_ID || TestIds!.INTERSTITIAL,
        android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL_ID || TestIds!.INTERSTITIAL,
        default: TestIds!.INTERSTITIAL,
      })
    : undefined,
  rewarded: isAdMobSupportedPlatform
    ? Platform.select({
        ios: process.env.EXPO_PUBLIC_ADMOB_IOS_REWARDED_ID || TestIds!.REWARDED,
        android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_REWARDED_ID || TestIds!.REWARDED,
        default: TestIds!.REWARDED,
      })
    : undefined,
};

let isInitialized = false;

/**
 * Configure and initialize Google Mobile Ads SDK safely
 */
export async function initializeMobileAds(): Promise<boolean> {
  if (!isAdMobSupportedPlatform || !mobileAds || !MaxAdContentRating) {
    return false;
  }

  if (isInitialized) {
    return true;
  }

  try {
    // Set child-directed and age-appropriate content parameters for COPPA & Google Play Families policy
    await mobileAds().setRequestConfiguration({
      maxAdContentRating: MaxAdContentRating.T,
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
    });

    const adapterStatuses = await mobileAds().initialize();
    isInitialized = true;
    console.log('[AdMob] SDK Initialized successfully', adapterStatuses);
    return true;
  } catch (error) {
    console.warn('[AdMob] Error initializing Mobile Ads SDK:', error);
    return false;
  }
}

// Cooldown tracker for Interstitial Ads to prevent spamming and comply with Better Ads standards
let lastInterstitialShownTimestamp = 0;
const INTERSTITIAL_COOLDOWN_MS = 60 * 1000; // 60 seconds

/**
 * Safely load and present an Interstitial Ad with built-in cooldown protection.
 * If the ad fails to load or is on cooldown, resolves immediately without blocking UX.
 */
export function showInterstitialAd(nonPersonalizedOnly: boolean = false): Promise<boolean> {
  return new Promise((resolve) => {
    if (!isAdMobSupportedPlatform || !InterstitialAd || !AdEventType) {
      resolve(false);
      return;
    }

    const now = Date.now();
    if (now - lastInterstitialShownTimestamp < INTERSTITIAL_COOLDOWN_MS) {
      // Cooldown active, skip showing ad to protect UX
      resolve(false);
      return;
    }

    const adUnitId = AdUnitIds.interstitial;
    if (!adUnitId) {
      resolve(false);
      return;
    }

    try {
      const interstitial = InterstitialAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: nonPersonalizedOnly,
      });

      let loaded = false;

      const unsubscribeLoaded = interstitial.addAdEventListener(AdEventType.LOADED, () => {
        loaded = true;
        try {
          interstitial.show();
          lastInterstitialShownTimestamp = Date.now();
        } catch (e) {
          console.warn('[AdMob] Failed to show interstitial:', e);
          cleanup();
          resolve(false);
        }
      });

      const unsubscribeClosed = interstitial.addAdEventListener(AdEventType.CLOSED, () => {
        cleanup();
        resolve(true);
      });

      const unsubscribeError = interstitial.addAdEventListener(AdEventType.ERROR, (error) => {
        console.warn('[AdMob] Interstitial failed to load/error:', error);
        cleanup();
        resolve(false);
      });

      const cleanup = () => {
        unsubscribeLoaded();
        unsubscribeClosed();
        unsubscribeError();
      };

      // Timeout fallback: do not hang if network or ad server is unresponsive
      setTimeout(() => {
        if (!loaded) {
          cleanup();
          resolve(false);
        }
      }, 7000);

      interstitial.load();
    } catch (err) {
      console.warn('[AdMob] Exception creating interstitial ad:', err);
      resolve(false);
    }
  });
}
