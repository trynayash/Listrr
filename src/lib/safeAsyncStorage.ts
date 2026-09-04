import AsyncStorage from '@react-native-async-storage/async-storage';
import { isExpoGo } from './env';

// Expo Go's bundled native modules don't include this AsyncStorage version, so any
// call throws "Native module is null, cannot access legacy storage". Fall back to an
// in-memory store there so local caching/session persistence degrades gracefully
// (data just won't survive an app restart) instead of spamming errors; a dev-client
// or standalone build always uses the real, persistent AsyncStorage below.
function createInMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: async (key: string) => {
      store.delete(key);
    },
    getAllKeys: async () => Array.from(store.keys()),
  };
}

const safeAsyncStorage = isExpoGo
  ? (createInMemoryStorage() as unknown as typeof AsyncStorage)
  : AsyncStorage;

export default safeAsyncStorage;
