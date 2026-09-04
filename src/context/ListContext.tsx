import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useColorScheme, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '../lib/safeAsyncStorage';

import { List, ListItem, ListType } from '../types/list';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from './AuthContext';

export type SyncStatus = 'connected' | 'offline' | 'unconfigured' | 'syncing' | 'error';

// Safe cross-platform UUID v4 generator
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Check if string is a valid UUID
export function isValidUUID(str: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
}

// Type definition for context state and helper actions
export interface ListContextType {
  lists: List[];
  isLoading: boolean;
  isDarkMode: boolean;
  isConfigured: boolean;
  syncStatus: SyncStatus;
  errorMessage: string | null;
  toggleDarkMode: () => void;
  refreshLists: () => Promise<void>;
  addList: (title: string, type: ListType, tag?: string, items?: string[]) => Promise<void>;
  updateList: (id: string, title: string, type: ListType, tag?: string, items?: string[]) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  togglePinList: (id: string) => Promise<void>;
  toggleArchiveList: (id: string) => Promise<void>;
  toggleItemComplete: (listId: string, itemId: string) => Promise<void>;
  addItemToList: (listId: string, text: string) => Promise<void>;
  reorderLists: (newLists: List[]) => Promise<void>;
}

const defaultListContext: ListContextType = {
  lists: [],
  isLoading: true,
  isDarkMode: false,
  isConfigured: isSupabaseConfigured,
  syncStatus: isSupabaseConfigured ? 'syncing' : 'unconfigured',
  errorMessage: null,
  toggleDarkMode: () => {},
  refreshLists: async () => {},
  addList: async () => {},
  updateList: async () => {},
  deleteList: async () => {},
  togglePinList: async () => {},
  toggleArchiveList: async () => {},
  toggleItemComplete: async () => {},
  addItemToList: async () => {},
  reorderLists: async () => {},
};

// React context initialization
const ListContext = createContext<ListContextType>(defaultListContext);

// Helper to transform raw Supabase join rows into frontend List objects
function transformSupabaseRows(data: any[]): List[] {
  return data.map((row) => {
    const rawItems: any[] = row.list_items || [];
    // Sort items by position ascending, then created_at
    const sortedItems = [...rawItems].sort((a, b) => {
      if (a.position !== undefined && b.position !== undefined && a.position !== b.position) {
        return a.position - b.position;
      }
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });

    return {
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : undefined,
      title: row.title || '',
      type: (row.type as ListType) || 'checklist',
      tag: row.tag || 'General',
      isPinned: Boolean(row.is_pinned),
      isArchived: Boolean(row.is_archived),
      position: row.position ?? 0,
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at,
      items: sortedItems.map((item) => ({
        id: String(item.id),
        listId: String(item.list_id || row.id),
        text: item.text || '',
        isCompleted: Boolean(item.is_completed),
        position: item.position ?? 0,
        createdAt: item.created_at,
      })),
    };
  });
}

export const ListProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading: isAuthLoading } = useAuth();
  const systemColorScheme = useColorScheme();
  const [isDarkMode, setIsDarkMode] = useState<boolean>(systemColorScheme === 'dark');

  // Database and UI states
  const [lists, setLists] = useState<List[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'unconfigured'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const listsRef = useRef<List[]>(lists);
  listsRef.current = lists;

  const currentUserId = user?.id;

  // Cache storage key unique to the authenticated user ID
  const cacheKey = currentUserId
    ? `@listrr_cached_lists_v2_${currentUserId}`
    : '@listrr_cached_lists_v2_guest';

  useEffect(() => {
    setIsDarkMode(systemColorScheme === 'dark');
  }, [systemColorScheme]);

  // Persist lists to AsyncStorage cache for current user
  const saveToLocalCache = useCallback(async (dataToCache: List[]) => {
    try {
      await AsyncStorage.setItem(cacheKey, JSON.stringify(dataToCache));
    } catch (e) {
      console.warn('Failed to cache lists locally:', e);
    }
  }, [cacheKey]);

  // Load from local AsyncStorage cache for current user
  const loadFromLocalCache = useCallback(async (): Promise<List[] | null> => {
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (e) {
      console.warn('Failed to load cached lists:', e);
    }
    return null;
  }, [cacheKey]);

  // Fetch real data from Supabase DB scoped to current authenticated user
  const fetchListsFromDB = useCallback(async (showLoading = false) => {
    if (isAuthLoading) return;

    // If user is not logged in, clear lists and show offline
    if (!currentUserId) {
      setLists([]);
      listsRef.current = [];
      setIsLoading(false);
      setSyncStatus('offline');
      return;
    }

    if (!isSupabaseConfigured) {
      const cached = await loadFromLocalCache();
      setLists(cached || []);
      listsRef.current = cached || [];
      setIsLoading(false);
      setSyncStatus('unconfigured');
      return;
    }

    if (showLoading) {
      setIsLoading(true);
    }
    setSyncStatus('syncing');

    try {
      const { data, error } = await supabase
        .from('lists')
        .select(`
          *,
          list_items (
            id,
            list_id,
            text,
            is_completed,
            position,
            created_at
          )
        `)
        .eq('user_id', currentUserId)
        .order('position', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      if (data && data.length > 0) {
        const parsedLists = transformSupabaseRows(data);
        setLists(parsedLists);
        listsRef.current = parsedLists;
        await saveToLocalCache(parsedLists);
        setSyncStatus('connected');
        setErrorMessage(null);
      } else {
        // User has 0 lists created yet in their private account
        setLists([]);
        listsRef.current = [];
        await saveToLocalCache([]);
        setSyncStatus('connected');
        setErrorMessage(null);
      }
    } catch (err: any) {
      setSyncStatus('error');
      if (err?.code === '42703' || String(err?.message).includes('lists.user_id does not exist')) {
        console.error('Error fetching user data from Supabase:', err);
        setErrorMessage('Database migration required: Please run supabase/schema.sql in your Supabase SQL editor.');
      } else if (err?.code === 'PGRST303' || String(err?.message).toLowerCase().includes('jwt issued at future')) {
        // The server rejected our auth token because its issued-at time is ahead of
        // its clock — this is a device clock skew problem, not a data/query bug.
        console.warn('[Sync] Rejected: this device\'s clock is out of sync with the server (JWT issued in the future).');
        setErrorMessage('Your device\'s date & time appears incorrect. Enable automatic date & time in Settings, then reopen the app.');
      } else {
        console.error('Error fetching user data from Supabase:', err);
        setErrorMessage(err.message || 'Failed to fetch your lists from database');
      }
      // Load cache as fallback
      const cached = await loadFromLocalCache();
      if (cached && cached.length > 0) {
        setLists(cached);
        listsRef.current = cached;
      } else {
        setLists([]);
        listsRef.current = [];
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId, isAuthLoading, loadFromLocalCache, saveToLocalCache]);

  // Initial load and Realtime Postgres Channel subscription when user is authenticated
  useEffect(() => {
    if (isAuthLoading) return;

    if (!currentUserId) {
      setLists([]);
      listsRef.current = [];
      setIsLoading(false);
      return;
    }

    fetchListsFromDB(true);

    if (!isSupabaseConfigured) return;

    // Subscribe to realtime database changes for authenticated user workspace:
    // 1. lists table changes are filtered by user_id at the Postgres subscription level
    // 2. list_items changes trigger a secure user-scoped fetchListsFromDB() query protected by RLS
    const channel = supabase
      .channel(`realtime_user_workspace_${currentUserId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'lists',
          filter: `user_id=eq.${currentUserId}`,
        },
        () => {
          fetchListsFromDB(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'list_items',
        },
        () => {
          fetchListsFromDB(false);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setSyncStatus('connected');
          setErrorMessage(null);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setSyncStatus('offline');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, isAuthLoading, fetchListsFromDB]);

  // Listen to AppState lifecycle changes: auto-reconnect and re-verify data when foregrounded
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active' && currentUserId && isSupabaseConfigured) {
        fetchListsFromDB(false);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [currentUserId, fetchListsFromDB]);

  // Toggle theme mode manually
  const toggleDarkMode = () => setIsDarkMode((prev) => !prev);

  // Manual refresh helper
  const refreshLists = async () => {
    await fetchListsFromDB(true);
  };

  // Add a new list to Supabase with user_id and client-generated UUIDs (with rollback on failure)
  const addList = async (
    title: string,
    type: ListType,
    tag?: string,
    itemTexts: string[] = []
  ) => {
    if (!currentUserId) return;

    const cleanTitle = title.trim().slice(0, 255);
    if (!cleanTitle) return;

    const listId = generateUUID();
    const tagValue = (tag?.trim() || 'General').slice(0, 50);
    const createdAt = new Date().toISOString();

    const previousLists = listsRef.current;

    const sanitizedItems: ListItem[] = itemTexts
      .map((t) => t.trim().slice(0, 5000))
      .filter((t) => t.length > 0)
      .map((text, idx) => ({
        id: generateUUID(),
        listId: listId,
        text,
        isCompleted: false,
        position: idx,
        createdAt,
      }));

    const optimisticList: List = {
      id: listId,
      userId: currentUserId,
      title: cleanTitle,
      type,
      tag: tagValue,
      isPinned: false,
      isArchived: false,
      position: 0,
      createdAt,
      items: sanitizedItems,
    };

    const nextLists = [optimisticList, ...previousLists];
    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured) {
      return;
    }

    try {
      // 1. Insert list row with explicit UUID and current user_id
      const { error: listError } = await supabase
        .from('lists')
        .insert({
          id: listId,
          user_id: currentUserId,
          title: cleanTitle,
          type,
          tag: tagValue,
          is_pinned: false,
          is_archived: false,
          position: 0,
        });

      if (listError) throw listError;

      // 2. Insert items with explicit UUIDs
      if (sanitizedItems.length > 0) {
        const itemsToInsert = sanitizedItems.map((item) => ({
          id: item.id,
          list_id: listId,
          text: item.text,
          is_completed: false,
          position: item.position ?? 0,
        }));

        const { error: itemsError } = await supabase
          .from('list_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }

      await fetchListsFromDB(false);
    } catch (err: any) {
      console.error('Error adding list to Supabase, rolling back:', err);
      // Roll back to previous snapshot to prevent phantom/unsynced entries
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
      setErrorMessage(err.message || 'Failed to save list to database.');
    }
  };

  // Update existing list attributes and items (with rollback on failure)
  const updateList = async (
    id: string,
    title: string,
    type: ListType,
    tag?: string,
    itemTexts: string[] = []
  ) => {
    if (!currentUserId) return;

    const cleanTitle = title.trim().slice(0, 255);
    if (!cleanTitle) return;

    const tagValue = (tag?.trim() || 'General').slice(0, 50);
    const previousLists = listsRef.current;

    const targetList = previousLists.find((l) => l.id === id);
    const updatedItems: ListItem[] = itemTexts
      .map((t) => t.trim().slice(0, 5000))
      .filter((t) => t.length > 0)
      .map((text, idx) => {
        const existing = targetList?.items[idx];
        return {
          id: existing && isValidUUID(existing.id) ? existing.id : generateUUID(),
          listId: id,
          text,
          isCompleted: existing?.isCompleted || false,
          position: idx,
        };
      });

    const nextLists = previousLists.map((list) => {
      if (list.id !== id) return list;
      return {
        ...list,
        title: cleanTitle,
        type,
        tag: tagValue,
        items: updatedItems,
      };
    });

    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(id)) {
      return;
    }

    try {
      // 1. Update list metadata
      const { error: listError } = await supabase
        .from('lists')
        .update({
          title: cleanTitle,
          type,
          tag: tagValue,
        })
        .eq('id', id)
        .eq('user_id', currentUserId);

      if (listError) throw listError;

      // 2. Refresh items
      const { error: deleteError } = await supabase
        .from('list_items')
        .delete()
        .eq('list_id', id);

      if (deleteError) throw deleteError;

      if (updatedItems.length > 0) {
        const itemsToInsert = updatedItems.map((item) => ({
          id: item.id,
          list_id: id,
          text: item.text,
          is_completed: item.isCompleted,
          position: item.position ?? 0,
        }));

        const { error: insertError } = await supabase
          .from('list_items')
          .insert(itemsToInsert);

        if (insertError) throw insertError;
      }

      await fetchListsFromDB(false);
    } catch (err: any) {
      console.error('Error updating list in Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
      setErrorMessage(err.message || 'Failed to update list in database.');
    }
  };

  // Remove a list permanently from database (with rollback on failure)
  const deleteList = async (id: string) => {
    if (!currentUserId) return;
    const previousLists = listsRef.current;
    const nextLists = previousLists.filter((list) => list.id !== id);
    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(id)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('lists')
        .delete()
        .eq('id', id)
        .eq('user_id', currentUserId);

      if (error) throw error;
    } catch (err: any) {
      console.error('Error deleting list from Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
      setErrorMessage(err.message || 'Failed to delete list.');
    }
  };

  // Toggle pin status for a specific list (with rollback on failure)
  const togglePinList = async (id: string) => {
    if (!currentUserId) return;
    const previousLists = listsRef.current;
    let targetNewPinned = true;
    const nextLists = previousLists.map((list) => {
      if (list.id === id) {
        targetNewPinned = !list.isPinned;
        return { ...list, isPinned: targetNewPinned };
      }
      return list;
    });

    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(id)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('lists')
        .update({ is_pinned: targetNewPinned })
        .eq('id', id)
        .eq('user_id', currentUserId);

      if (error) throw error;
    } catch (err: any) {
      console.error('Error toggling pin in Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
    }
  };

  // Toggle archive status for a specific list (with rollback on failure)
  const toggleArchiveList = async (id: string) => {
    if (!currentUserId) return;
    const previousLists = listsRef.current;
    let targetNewArchived = true;
    const nextLists = previousLists.map((list) => {
      if (list.id === id) {
        targetNewArchived = !list.isArchived;
        return { ...list, isArchived: targetNewArchived };
      }
      return list;
    });

    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(id)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('lists')
        .update({ is_archived: targetNewArchived })
        .eq('id', id)
        .eq('user_id', currentUserId);

      if (error) throw error;
    } catch (err: any) {
      console.error('Error toggling archive in Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
    }
  };

  // Toggle checklist item completion status in database (with rollback on failure)
  const toggleItemComplete = async (listId: string, itemId: string) => {
    if (!currentUserId) return;
    const previousLists = listsRef.current;
    let targetNewCompleted: boolean | null = null;

    const nextLists = previousLists.map((list) => {
      if (list.id !== listId) return list;
      return {
        ...list,
        items: list.items.map((item) => {
          if (item.id === itemId) {
            const nextCompleted = !item.isCompleted;
            targetNewCompleted = nextCompleted;
            return { ...item, isCompleted: nextCompleted };
          }
          return item;
        }),
      };
    });

    if (targetNewCompleted === null) return;

    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(itemId)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('list_items')
        .update({ is_completed: targetNewCompleted })
        .eq('id', itemId);

      if (error) throw error;
    } catch (err: any) {
      console.error('Error toggling item completion in Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
    }
  };

  // Append a single item entry to an existing list in database (with rollback on failure)
  const addItemToList = async (listId: string, text: string) => {
    if (!currentUserId) return;
    const trimmed = text.trim().slice(0, 5000);
    if (!trimmed) return;

    const previousLists = listsRef.current;
    const newItemId = generateUUID();
    let nextPosition = 0;

    const nextLists = previousLists.map((list) => {
      if (list.id !== listId) return list;
      nextPosition = list.items.length;
      return {
        ...list,
        items: [
          ...list.items,
          {
            id: newItemId,
            listId,
            text: trimmed,
            isCompleted: false,
            position: nextPosition,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });

    setLists(nextLists);
    listsRef.current = nextLists;
    await saveToLocalCache(nextLists);

    if (!isSupabaseConfigured || !isValidUUID(listId)) {
      return;
    }

    try {
      const { error } = await supabase.from('list_items').insert({
        id: newItemId,
        list_id: listId,
        text: trimmed,
        is_completed: false,
        position: nextPosition,
      });

      if (error) throw error;
      await fetchListsFromDB(false);
    } catch (err: any) {
      console.error('Error adding item to Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
    }
  };

  // Reorder lists and sync position index to database (atomic batching with rollback)
  const reorderLists = async (newLists: List[]) => {
    if (!currentUserId) return;

    const previousLists = listsRef.current;

    const updated = newLists.map((item, index) => ({
      ...item,
      position: index,
    }));

    setLists(updated);
    listsRef.current = updated;
    await saveToLocalCache(updated);

    if (!isSupabaseConfigured) {
      return;
    }

    try {
      const validLists = updated.filter((l) => isValidUUID(l.id));
      const ordersPayload = validLists.map((l) => ({ id: l.id, position: l.position }));

      // 1. Attempt atomic database-level batch update via RPC
      let rpcSucceeded = false;
      try {
        const { error: rpcError } = await supabase.rpc('reorder_user_lists', {
          p_orders: ordersPayload,
        });
        if (!rpcError) {
          rpcSucceeded = true;
        }
      } catch {
        // Fall back to chunked updates
      }

      // 2. Chunked sequential fallback if RPC is not yet registered
      if (!rpcSucceeded) {
        const chunkSize = 5;
        for (let i = 0; i < validLists.length; i += chunkSize) {
          const chunk = validLists.slice(i, i + chunkSize);
          await Promise.all(
            chunk.map((list) =>
              supabase
                .from('lists')
                .update({ position: list.position })
                .eq('id', list.id)
                .eq('user_id', currentUserId)
            )
          );
        }
      }
    } catch (err: any) {
      console.error('Error syncing reordered lists to Supabase, rolling back:', err);
      setLists(previousLists);
      listsRef.current = previousLists;
      await saveToLocalCache(previousLists);
    }
  };


  return (
    <ListContext.Provider
      value={{
        lists,
        isLoading: isLoading || isAuthLoading,
        isDarkMode,
        isConfigured: isSupabaseConfigured,
        syncStatus,
        errorMessage,
        toggleDarkMode,
        refreshLists,
        addList,
        updateList,
        deleteList,
        togglePinList,
        toggleArchiveList,
        toggleItemComplete,
        addItemToList,
        reorderLists,
      }}
    >
      {children}
    </ListContext.Provider>
  );
};

export const useLists = () => {
  const context = useContext(ListContext);
  return context || defaultListContext;
};