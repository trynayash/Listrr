export const isAdMobSupportedPlatform = false;

// Web mock ad unit IDs
export const AdUnitIds = {
  banner: undefined,
  interstitial: undefined,
  rewarded: undefined,
};

/**
 * Web fallback for Google Mobile Ads SDK initialization
 */
export async function initializeMobileAds(): Promise<boolean> {
  return false;
}

/**
 * Web fallback for Interstitial Ad presentation
 */
export function showInterstitialAd(): Promise<boolean> {
  return Promise.resolve(false);
}
