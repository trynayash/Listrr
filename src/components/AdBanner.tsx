import React, { useState } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import type { BannerAdSize as BannerAdSizeType } from 'react-native-google-mobile-ads';
import { AdUnitIds, isAdMobSupportedPlatform } from '../lib/admob';
import { useAdConsent } from '../context/AdConsentContext';
import { useLists } from '../context/ListContext';

// Loaded only when a real native AdMob module is available (see admob.ts) — Expo Go
// does not include this native module and importing it there crashes the app.
const GoogleMobileAds = isAdMobSupportedPlatform
  ? (require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads'))
  : null;
const BannerAd = GoogleMobileAds?.BannerAd;
const BannerAdSize = GoogleMobileAds?.BannerAdSize;

interface AdBannerProps {
  size?: BannerAdSizeType | string;
  style?: StyleProp<ViewStyle>;
}

export const AdBanner: React.FC<AdBannerProps> = ({ size, style }) => {
  const { isConsentReady, canPersonalizeAds } = useAdConsent();
  const { isDarkMode } = useLists();
  const [adLoaded, setAdLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  // If not on iOS/Android, running in Expo Go, or if ad failed to load, do not render broken containers
  if (!isAdMobSupportedPlatform || hasError || !BannerAd || !BannerAdSize) {
    return null;
  }

  // Ad unit ID lookup
  const adUnitId = AdUnitIds.banner;
  if (!adUnitId) {
    return null;
  }

  const containerBg = isDarkMode ? '#121212' : '#F2F2F7';

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: containerBg },
        style,
      ]}
    >
      {isConsentReady && (
        <BannerAd
          unitId={adUnitId}
          size={size ?? BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{
            requestNonPersonalizedAdsOnly: !canPersonalizeAds,
          }}
          onAdLoaded={() => {
            setAdLoaded(true);
            setHasError(false);
          }}
          onAdFailedToLoad={(error) => {
            console.warn('[AdMob] Banner failed to load:', error);
            setHasError(true);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    overflow: 'hidden',
  },
});

export default AdBanner;
