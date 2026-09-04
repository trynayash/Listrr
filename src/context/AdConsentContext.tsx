import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { Platform } from 'react-native';
import * as TrackingTransparency from 'expo-tracking-transparency';
import { initializeMobileAds, isAdMobSupportedPlatform } from '../lib/admob';

// Loaded only when a real native AdMob module is available (see admob.ts) — Expo Go
// does not include this native module and importing it there crashes the app.
const GoogleMobileAds = isAdMobSupportedPlatform
  ? (require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads'))
  : null;
const AdsConsent = GoogleMobileAds?.AdsConsent;
const AdsConsentStatus = GoogleMobileAds?.AdsConsentStatus;
const AdsConsentPrivacyOptionsRequirementStatus = GoogleMobileAds?.AdsConsentPrivacyOptionsRequirementStatus;

interface AdConsentContextType {
  isConsentReady: boolean;
  isPrivacyOptionsAvailable: boolean;
  canPersonalizeAds: boolean;
  openPrivacyOptions: () => Promise<boolean>;
  refreshConsentStatus: () => Promise<void>;
}

const AdConsentContext = createContext<AdConsentContextType>({
  isConsentReady: false,
  isPrivacyOptionsAvailable: false,
  canPersonalizeAds: false,
  openPrivacyOptions: async () => false,
  refreshConsentStatus: async () => {},
});

export const useAdConsent = () => useContext(AdConsentContext);

export const AdConsentProvider = ({ children }: { children: ReactNode }) => {
  const [isConsentReady, setIsConsentReady] = useState<boolean>(!isAdMobSupportedPlatform);
  const [isPrivacyOptionsAvailable, setIsPrivacyOptionsAvailable] = useState<boolean>(false);
  const [canPersonalizeAds, setCanPersonalizeAds] = useState<boolean>(false);

  const initConsentFlow = useCallback(async () => {
    if (!isAdMobSupportedPlatform || !AdsConsent || !AdsConsentStatus || !AdsConsentPrivacyOptionsRequirementStatus) {
      setIsConsentReady(true);
      return;
    }

    try {
      // 1. Request Apple App Tracking Transparency (ATT) on iOS
      let attGranted = true;
      if (Platform.OS === 'ios') {
        try {
          const { status } = await TrackingTransparency.requestTrackingPermissionsAsync();
          attGranted = status === TrackingTransparency.PermissionStatus.GRANTED;
          console.log('[AdConsent] iOS ATT status:', status);
        } catch (attErr) {
          console.warn('[AdConsent] ATT request warning:', attErr);
        }
      }

      // 2. Request Google UMP (User Messaging Platform) Consent Info
      try {
        const consentInfo = await AdsConsent.requestInfoUpdate();
        console.log('[AdConsent] UMP Consent Info:', consentInfo);

        // If a GDPR / regulatory form is required in user's region, show it
        if (
          consentInfo.isConsentFormAvailable &&
          consentInfo.status === AdsConsentStatus.REQUIRED
        ) {
          await AdsConsent.loadAndShowConsentFormIfRequired();
        }

        // Check if Privacy Options Form (CMP management) is available/required
        setIsPrivacyOptionsAvailable(
          consentInfo.privacyOptionsRequirementStatus ===
            AdsConsentPrivacyOptionsRequirementStatus.REQUIRED
        );

        // Determine if personalization is permitted
        const currentStatus = (await AdsConsent.requestInfoUpdate()).status;
        const consentObtained =
          currentStatus === AdsConsentStatus.OBTAINED ||
          currentStatus === AdsConsentStatus.NOT_REQUIRED;

        setCanPersonalizeAds(attGranted && consentObtained);
      } catch (umpErr) {
        console.warn('[AdConsent] UMP flow info/form error (non-fatal):', umpErr);
        // Fall back gracefully
        setCanPersonalizeAds(attGranted);
      }

      // 3. Initialize Google Mobile Ads SDK
      await initializeMobileAds();
    } catch (err) {
      console.warn('[AdConsent] Error in overall consent flow:', err);
    } finally {
      setIsConsentReady(true);
    }
  }, []);

  useEffect(() => {
    initConsentFlow();
  }, [initConsentFlow]);

  // Open privacy options form (for European/UK users to alter ad choices in Profile screen)
  const openPrivacyOptions = useCallback(async (): Promise<boolean> => {
    if (!isAdMobSupportedPlatform || !AdsConsent || !AdsConsentStatus) {
      return false;
    }

    try {
      await AdsConsent.showPrivacyOptionsForm();
      const updatedInfo = await AdsConsent.requestInfoUpdate();
      const consentObtained =
        updatedInfo.status === AdsConsentStatus.OBTAINED ||
        updatedInfo.status === AdsConsentStatus.NOT_REQUIRED;
      setCanPersonalizeAds(consentObtained);
      return true;
    } catch (err) {
      console.warn('[AdConsent] Error showing privacy options form:', err);
      return false;
    }
  }, []);

  const refreshConsentStatus = useCallback(async () => {
    await initConsentFlow();
  }, [initConsentFlow]);

  return (
    <AdConsentContext.Provider
      value={{
        isConsentReady,
        isPrivacyOptionsAvailable,
        canPersonalizeAds,
        openPrivacyOptions,
        refreshConsentStatus,
      }}
    >
      {children}
    </AdConsentContext.Provider>
  );
};
