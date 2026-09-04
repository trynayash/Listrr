import Constants from 'expo-constants';

// True only in Expo Go itself, not in a dev-client or standalone build (both of
// which report the same executionEnvironment as Expo Go). Expo Go ships a fixed
// set of native modules, so third-party native modules can silently be missing
// there even when they work in every real build.
export const isExpoGo = Constants.appOwnership === 'expo';
