import React, { useState } from 'react';
import { View, StyleSheet, Platform, StyleProp, ViewStyle } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { AdUnitIds, isAdMobSupportedPlatform } from '../lib/admob';
import { useAdConsent } from '../context/AdConsentContext';
import { useLists } from '../context/ListContext';

interface AdBannerProps {
  size?: BannerAdSize | string;
  style?: StyleProp<ViewStyle>;
}

export const AdBanner: React.FC<AdBannerProps> = ({
  size = BannerAdSize.ANCHORED_ADAPTIVE_BANNER,
  style,
}) => {
  const { isConsentReady, canPersonalizeAds } = useAdConsent();
  const { isDarkMode } = useLists();
  const [adLoaded, setAdLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  // If not on iOS/Android or if ad failed to load, do not render broken containers
  if (!isAdMobSupportedPlatform || hasError) {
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
          size={size}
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
