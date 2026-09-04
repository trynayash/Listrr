import React, { createContext, useContext, ReactNode } from 'react';

interface AdConsentContextType {
  isConsentReady: boolean;
  isPrivacyOptionsAvailable: boolean;
  canPersonalizeAds: boolean;
  openPrivacyOptions: () => Promise<boolean>;
  refreshConsentStatus: () => Promise<void>;
}

const AdConsentContext = createContext<AdConsentContextType>({
  isConsentReady: true,
  isPrivacyOptionsAvailable: false,
  canPersonalizeAds: false,
  openPrivacyOptions: async () => false,
  refreshConsentStatus: async () => {},
});

export const useAdConsent = () => useContext(AdConsentContext);

export const AdConsentProvider = ({ children }: { children: ReactNode }) => {
  return (
    <AdConsentContext.Provider
      value={{
        isConsentReady: true,
        isPrivacyOptionsAvailable: false,
        canPersonalizeAds: false,
        openPrivacyOptions: async () => false,
        refreshConsentStatus: async () => {},
      }}
    >
      {children}
    </AdConsentContext.Provider>
  );
};
