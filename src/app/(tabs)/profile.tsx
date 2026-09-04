import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Modal,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useLists } from '../../context/ListContext';
import { useAuth } from '../../context/AuthContext';
import { useAdConsent } from '../../context/AdConsentContext';

const MAX_AVATAR_SIZE_BYTES = 200 * 1024; // 200 KB limit for fast network transfers & no JWT bloat

export default function ProfileScreen() {
  const router = useRouter();
  const { user, username, email, avatarUrl, signOut, updateAvatar, deleteAccount } = useAuth();
  const { openPrivacyOptions, canPersonalizeAds, isPrivacyOptionsAvailable } = useAdConsent();
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);


  const handleManageAdPrivacy = async () => {
    if (isPrivacyOptionsAvailable) {
      await openPrivacyOptions();
    } else {
      const statusText = canPersonalizeAds
        ? 'Personalized Ads: Enabled (tailored to your preferences).'
        : 'Personalized Ads: Disabled (generic, non-personalized ads only).';
      
      const message = `${statusText}\n\nYou can manage ad tracking permissions from your device settings.`;
      
      if (Platform.OS === 'web') {
        alert(message);
      } else {
        Alert.alert('Ad Privacy & Consent', message, [{ text: 'OK' }]);
      }
    }
  };
  
  // Get lists state and dark mode handlers from context
  const {
    lists,
    isDarkMode,
    syncStatus,
    errorMessage,
    toggleDarkMode,
    refreshLists,
    isLoading,
  } = useLists();
  
  // Get responsive screen dimensions
  const { width } = useWindowDimensions();

  // Compute stats overview metrics from global lists data
  const archivedCount = lists.filter((l) => l.isArchived).length;
  const totalLists = lists.length;
  const totalItems = lists.reduce((acc, list) => acc + list.items.length, 0);
  const completedItems = lists.reduce(
    (acc, list) => acc + list.items.filter((item) => item.isCompleted).length,
    0
  );

  // Dynamic avatar size based on screen width
  const avatarSize = Math.min(width * 0.22, 90);

  // Derive user initials
  const initials = (username || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  // Theme color styles
  const dynamicStyles = {
    container: { backgroundColor: isDarkMode ? '#121212' : '#F2F2F7' },
    card: { backgroundColor: isDarkMode ? '#1E1E1E' : '#FFFFFF' },
    textPrimary: { color: isDarkMode ? '#FFFFFF' : '#000000' },
    textSecondary: { color: isDarkMode ? '#A0A0A0' : '#8E8E93' },
    divider: { backgroundColor: isDarkMode ? '#2C2C2E' : '#E5E5EA' },
  };

  // Cross-platform Sign Out handler
  const handleSignOut = async () => {
    if (Platform.OS === 'web') {
      const confirmSignOut =
        typeof window !== 'undefined'
          ? window.confirm('Are you sure you want to sign out?')
          : true;
      if (confirmSignOut) {
        await signOut();
      }
    } else {
      Alert.alert(
        'Sign Out',
        'Are you sure you want to sign out of your account?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign Out',
            style: 'destructive',
            onPress: async () => {
              await signOut();
            },
          },
        ],
        { cancelable: true }
      );
    }
  };

  // Cross-platform Account Deletion handler (Apple App Store Guideline 5.1.1(v))
  const handleDeleteAccount = async () => {
    const message =
      'Are you sure you want to delete your account? All your lists and account data will be permanently removed. This action cannot be undone.';
    if (Platform.OS === 'web') {
      const confirmDelete =
        typeof window !== 'undefined'
          ? window.confirm(message)
          : true;
      if (confirmDelete) {
        await deleteAccount();
      }
    } else {
      Alert.alert(
        'Delete Account',
        message,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await deleteAccount();
            },
          },
        ],
        { cancelable: true }
      );
    }
  };

  // Handle Pick Profile Picture with < 500 KB constraint
  const handlePickAvatar = async () => {
    setAvatarError(null);

    try {
      // Request permission
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        const msg = 'Please grant photo library permissions to change your avatar.';
        if (Platform.OS === 'web') alert(msg);
        else Alert.alert('Permission Required', msg);
        return;
      }

      // Launch image picker with square crop
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const selectedAsset = result.assets[0];
      
      // Calculate byte size (base64 length * 0.75 or fileSize)
      let estimatedSizeBytes = selectedAsset.fileSize || 0;
      if (!estimatedSizeBytes && selectedAsset.base64) {
        estimatedSizeBytes = Math.round(selectedAsset.base64.length * 0.75);
      }

      // Enforce 200 KB limit strictly for performance & mobile network efficiency
      if (estimatedSizeBytes > MAX_AVATAR_SIZE_BYTES) {
        const sizeInKb = (estimatedSizeBytes / 1024).toFixed(0);
        const errorMsg = `Image size (${sizeInKb} KB) exceeds the 200 KB limit. Please choose a smaller or cropped photo.`;
        setAvatarError(errorMsg);
        if (Platform.OS === 'web') alert(errorMsg);
        else Alert.alert('Image Too Large', errorMsg);
        return;
      }


      setIsUpdatingAvatar(true);

      // Create data URI
      const dataUri = selectedAsset.base64
        ? `data:image/jpeg;base64,${selectedAsset.base64}`
        : selectedAsset.uri;

      await updateAvatar(dataUri);
    } catch (err: any) {
      console.error('Error selecting avatar:', err);
      setAvatarError(err.message || 'Failed to update profile picture.');
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  // Handle Remove Profile Picture
  const handleRemoveAvatar = async () => {
    setIsUpdatingAvatar(true);
    try {
      await updateAvatar(null);
    } catch (err) {
      console.warn('Error removing avatar:', err);
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  return (
    <>
      <ScrollView
        style={[styles.container, dynamicStyles.container]}
        contentContainerStyle={styles.content}
      >

      {/* Profile avatar with edit badge & user info */}
      <View style={styles.profileHeader}>
        <View style={styles.avatarWrapper}>
          <TouchableOpacity
            style={[
              styles.avatar,
              {
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize / 2,
                backgroundColor: isDarkMode ? '#1A385C' : '#E6F4FE',
              },
            ]}
            onPress={handlePickAvatar}
            disabled={isUpdatingAvatar}
            activeOpacity={0.8}
          >
            {isUpdatingAvatar ? (
              <ActivityIndicator size="small" color="#208AEF" />
            ) : avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={[
                  styles.avatarImage,
                  {
                    width: avatarSize,
                    height: avatarSize,
                    borderRadius: avatarSize / 2,
                  },
                ]}
              />
            ) : (
              <Text style={[styles.avatarInitials, { fontSize: avatarSize * 0.38 }]}>
                {initials}
              </Text>
            )}
          </TouchableOpacity>

          {/* Edit Camera Badge */}
          <TouchableOpacity
            style={styles.cameraBadge}
            onPress={handlePickAvatar}
            activeOpacity={0.8}
          >
            <Ionicons name="camera" size={14} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <Text style={[styles.userName, dynamicStyles.textPrimary]}>{username}</Text>
        <Text style={[styles.userEmail, dynamicStyles.textSecondary]}>
          {email || 'Authenticated User'}
        </Text>

        {/* Change / Remove photo action row */}
        <View style={styles.avatarActionsRow}>
          <TouchableOpacity onPress={handlePickAvatar} style={styles.avatarActionBtn}>
            <Text style={styles.avatarActionText}>Change Photo (max 200KB)</Text>
          </TouchableOpacity>

          {avatarUrl && (
            <>
              <Text style={styles.avatarActionDivider}>•</Text>
              <TouchableOpacity onPress={handleRemoveAvatar} style={styles.avatarActionBtn}>
                <Text style={[styles.avatarActionText, { color: '#FF3B30' }]}>Remove</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {avatarError && (
          <Text style={styles.avatarErrorText}>{avatarError}</Text>
        )}
      </View>

      {/* Account Details Section */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        Account
      </Text>
      <View style={[styles.card, dynamicStyles.card]}>
        <View style={styles.infoRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons name="person-circle-outline" size={20} color="#208AEF" />
            <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>Username</Text>
          </View>
          <Text style={[styles.infoValue, dynamicStyles.textSecondary]}>{username}</Text>
        </View>

        <View style={[styles.divider, dynamicStyles.divider]} />

        <View style={styles.infoRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons name="mail-outline" size={20} color="#208AEF" />
            <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>Account ID</Text>
          </View>
          <Text style={[styles.infoValue, { color: '#8E8E93', fontSize: 13 }]}>
            {user?.id ? `${user.id.slice(0, 12)}...` : 'Local User'}
          </Text>
        </View>

        <View style={[styles.divider, dynamicStyles.divider]} />

        {/* Sign Out Button */}
        <TouchableOpacity
          style={styles.signOutRow}
          onPress={handleSignOut}
          activeOpacity={0.7}
        >
          <View style={styles.settingLabelGroup}>
            <Ionicons name="log-out-outline" size={20} color="#FF9500" />
            <Text style={[styles.infoLabel, { color: '#FF9500', fontWeight: '600' }]}>
              Sign Out
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#FF9500" />
        </TouchableOpacity>

        <View style={[styles.divider, dynamicStyles.divider]} />

        {/* Delete Account Button (Apple Guideline 5.1.1(v)) */}
        <TouchableOpacity
          style={styles.signOutRow}
          onPress={handleDeleteAccount}
          activeOpacity={0.7}
        >
          <View style={styles.settingLabelGroup}>
            <Ionicons name="trash-outline" size={20} color="#FF3B30" />
            <Text style={[styles.infoLabel, { color: '#FF3B30', fontWeight: '600' }]}>
              Delete Account & Data
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#FF3B30" />
        </TouchableOpacity>
      </View>

      {/* Database & Realtime Status */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        Database & Sync
      </Text>
      <View style={[styles.card, dynamicStyles.card]}>
        <View style={styles.infoRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons name="server-outline" size={20} color="#208AEF" />
            <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>Database Isolation</Text>
          </View>
          <Text style={[styles.infoValue, { color: '#34C759', fontWeight: '600' }]}>Private User RLS</Text>
        </View>
        <View style={[styles.divider, dynamicStyles.divider]} />
        <View style={styles.infoRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons name="pulse-outline" size={20} color={syncStatus === 'connected' ? '#34C759' : '#FF9500'} />
            <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>Realtime Sync</Text>
          </View>
          <View style={styles.statusPill}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    syncStatus === 'connected'
                      ? '#34C759'
                      : syncStatus === 'syncing'
                      ? '#FF9500'
                      : syncStatus === 'error'
                      ? '#FF3B30'
                      : '#8E8E93',
                },
              ]}
            />
            <Text
              style={[
                styles.infoValue,
                {
                  color:
                    syncStatus === 'connected'
                      ? '#34C759'
                      : syncStatus === 'syncing'
                      ? '#FF9500'
                      : '#8E8E93',
                  fontWeight: '600',
                  textTransform: 'capitalize',
                },
              ]}
            >
              {syncStatus}
            </Text>
          </View>
        </View>
        {syncStatus === 'error' && errorMessage && (
          <Text style={[styles.syncErrorHint, dynamicStyles.textSecondary]}>
            {errorMessage}
          </Text>
        )}
        <View style={[styles.divider, dynamicStyles.divider]} />
        <TouchableOpacity
          style={styles.syncBtnRow}
          onPress={() => refreshLists()}
          disabled={isLoading}
        >
          <Text style={[styles.syncBtnText, { color: '#208AEF' }]}>
            {isLoading ? 'Syncing...' : 'Force Sync with Supabase'}
          </Text>
          {isLoading ? (
            <ActivityIndicator size="small" color="#208AEF" />
          ) : (
            <Ionicons name="refresh" size={18} color="#208AEF" />
          )}
        </TouchableOpacity>
      </View>

      {/* App preferences settings (Dark mode toggle & Ad Privacy) */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        Preferences
      </Text>
      <View style={[styles.card, dynamicStyles.card]}>
        <View style={styles.settingRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons
              name={isDarkMode ? 'moon' : 'sunny'}
              size={20}
              color={isDarkMode ? '#FFD60A' : '#FF9500'}
            />
            <Text style={[styles.settingLabel, dynamicStyles.textPrimary]}>
              Dark Mode
            </Text>
          </View>
          <Switch
            value={isDarkMode}
            onValueChange={toggleDarkMode}
            trackColor={{ false: '#767577', true: '#208AEF' }}
            thumbColor={isDarkMode ? '#FFFFFF' : '#F4F3F4'}
          />
        </View>

        <View style={[styles.divider, dynamicStyles.divider]} />

        {/* Ad Privacy & Consent Settings (Google Play & App Store CMP Requirement) */}
        <TouchableOpacity
          style={styles.settingRow}
          onPress={handleManageAdPrivacy}
          activeOpacity={0.7}
        >
          <View style={styles.settingLabelGroup}>
            <Ionicons
              name="shield-checkmark-outline"
              size={20}
              color="#208AEF"
            />
            <Text style={[styles.settingLabel, dynamicStyles.textPrimary]}>
              Ad Privacy & Consent
            </Text>
          </View>
          <View style={styles.settingLabelGroup}>
            <Text style={[styles.infoValue, dynamicStyles.textSecondary, { fontSize: 13 }]}>
              {canPersonalizeAds ? 'Personalized' : 'Standard'}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={dynamicStyles.textSecondary.color}
            />
          </View>
        </TouchableOpacity>
      </View>

      {/* Navigation link to view archived lists */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        Archived Lists
      </Text>
      <TouchableOpacity
        style={[styles.card, dynamicStyles.card, styles.settingRow]}
        onPress={() => router.push('/archived')}
      >
        <View style={styles.settingLabelGroup}>
          <Ionicons name="archive-outline" size={20} color="#FF9500" />
          <Text style={[styles.settingLabel, dynamicStyles.textPrimary]}>
            View Archived Lists ({archivedCount})
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={20}
          color={dynamicStyles.textSecondary.color}
        />
      </TouchableOpacity>

      {/* Summary stats grid */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        Overview
      </Text>
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, dynamicStyles.card]}>
          <Text style={styles.statNumber}>{totalLists}</Text>
          <Text style={[styles.statLabel, dynamicStyles.textSecondary]}>
            Total Lists
          </Text>
        </View>
        <View style={[styles.statCard, dynamicStyles.card]}>
          <Text style={styles.statNumber}>{totalItems}</Text>
          <Text style={[styles.statLabel, dynamicStyles.textSecondary]}>
            Total Items
          </Text>
        </View>
        <View style={[styles.statCard, dynamicStyles.card]}>
          <Text style={styles.statNumber}>{completedItems}</Text>
          <Text style={[styles.statLabel, dynamicStyles.textSecondary]}>
            Completed
          </Text>
        </View>
      </View>

      {/* App info section */}
      <Text style={[styles.sectionTitle, dynamicStyles.textSecondary]}>
        About
      </Text>
      <View style={[styles.card, dynamicStyles.card]}>
        <View style={styles.aboutBrandRow}>
          <Image
            source={require('../../../assets/Branding/logo.png')}
            style={styles.aboutLogo}
            resizeMode="contain"
          />
          <View>
            <Text style={[styles.aboutBrandTitle, dynamicStyles.textPrimary]}>Listrr</Text>
            <Text style={[styles.aboutBrandSubtitle, dynamicStyles.textSecondary]}>
              Private Multi-Tenant Workspace
            </Text>
          </View>
        </View>
        <View style={[styles.divider, dynamicStyles.divider]} />
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>
            App Version
          </Text>
          <Text style={[styles.infoValue, dynamicStyles.textSecondary]}>
            1.0.0
          </Text>
        </View>
        <View style={[styles.divider, dynamicStyles.divider]} />
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>
            Multi-Tenant Security
          </Text>
          <Text style={[styles.infoValue, { color: '#34C759', fontWeight: '500' }]}>
            Row-Level Security Active
          </Text>
        </View>
        <View style={[styles.divider, dynamicStyles.divider]} />
        <TouchableOpacity
          style={styles.infoRow}
          onPress={() => setShowPrivacyModal(true)}
          activeOpacity={0.7}
        >
          <View style={styles.settingLabelGroup}>
            <Ionicons name="document-text-outline" size={20} color="#208AEF" />
            <Text style={[styles.infoLabel, dynamicStyles.textPrimary]}>
              Privacy Policy & Terms
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={dynamicStyles.textSecondary.color} />
        </TouchableOpacity>
      </View>
    </ScrollView>

    {/* In-App Privacy Policy & Terms of Service Modal (Store Review & Transparency) */}
    <Modal
      visible={showPrivacyModal}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => setShowPrivacyModal(false)}
    >
      <SafeAreaView style={[styles.modalContainer, { backgroundColor: isDarkMode ? '#121212' : '#FFFFFF' }]}>
        <View style={[styles.modalHeader, { borderBottomColor: dynamicStyles.divider.backgroundColor }]}>
          <Text style={[styles.modalTitle, dynamicStyles.textPrimary]}>Legal & Privacy</Text>
          <TouchableOpacity
            onPress={() => setShowPrivacyModal(false)}
            style={styles.modalCloseBtn}
          >
            <Text style={styles.modalCloseText}>Done</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={true}>
          <Text style={[styles.policyHeader, dynamicStyles.textPrimary]}>Listrr Privacy Policy & Data Safety</Text>
          <Text style={[styles.policyDate, dynamicStyles.textSecondary]}>Last Updated: September 2026</Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>1. Multi-Tenant Data Isolation & Storage</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            Listrr is engineered with strict multi-tenant architecture. Your personal lists, checklist items, and profile details are completely isolated using PostgreSQL Row Level Security (RLS). Other users cannot access, query, or view your records.
          </Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>2. Information We Collect</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            • Account Information: Your email or username and login credentials necessary to maintain your authenticated session.
            {"\n\n"}• User Content: Titles, tags, items, and completion statuses created within your private lists.
            {"\n\n"}• Advertising Identifiers: When consent is granted (via Apple App Tracking Transparency on iOS or Google Play Advertising ID on Android), Google AdMob collects advertising identifiers to provide tailored advertisements.
          </Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>3. Data Protection & Encryption</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            All network communication between Listrr and our backend database is strictly encrypted in transit using industry-standard Transport Layer Security (TLS 1.3 / HTTPS). Database storage is encrypted at rest.
          </Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>4. Self-Service Account & Data Deletion</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            In compliance with Apple App Store Guideline 5.1.1(v) and Google Play Data Safety policies, you have the right to delete your account at any time. Tapping "Delete Account & Data" in the Profile screen permanently removes your user account, lists, checklist items, and profile records immediately without retention.
          </Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>5. Advertising & User Consent Choices</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            Listrr integrates Google Mobile Ads (AdMob) to support free app features. We comply with European GDPR standards and the Google User Messaging Platform (UMP). You can inspect and alter your consent preferences at any time under "Ad Privacy & Consent".
          </Text>

          <Text style={[styles.policySectionTitle, dynamicStyles.textPrimary]}>6. Terms of Service</Text>
          <Text style={[styles.policyBody, dynamicStyles.textSecondary]}>
            Listrr is provided "as is" for personal productivity and task management. You agree to use the service in compliance with all applicable laws and regulations.
          </Text>

          <View style={styles.modalFooter}>
            <Text style={[styles.modalFooterText, dynamicStyles.textSecondary]}>
              Listrr • Private Multi-Tenant Workspace
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>
);
}


const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: '5%', paddingBottom: 40 },
  profileHeader: { alignItems: 'center', marginBottom: 20 },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  avatar: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontWeight: '800',
    color: '#208AEF',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#208AEF',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 3,
  },
  userName: { fontSize: 20, fontWeight: 'bold' },
  userEmail: { fontSize: 14, marginTop: 2 },
  avatarActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  avatarActionBtn: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  avatarActionText: {
    fontSize: 13,
    color: '#208AEF',
    fontWeight: '600',
  },
  avatarActionDivider: {
    color: '#8E8E93',
  },
  avatarErrorText: {
    fontSize: 12,
    color: '#FF3B30',
    marginTop: 6,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 16,
    textTransform: 'uppercase',
  },
  card: { borderRadius: 12, padding: 16, marginBottom: 8 },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  settingLabelGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  settingLabel: { fontSize: 16, fontWeight: '500' },
  statsGrid: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, padding: 12, borderRadius: 12, alignItems: 'center' },
  statNumber: { fontSize: 22, fontWeight: 'bold', color: '#208AEF' },
  statLabel: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  infoLabel: { fontSize: 15 },
  infoValue: { fontSize: 15 },
  statusPill: { flexDirection: 'row', alignItems: 'center' },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  syncErrorHint: { fontSize: 12, paddingBottom: 8, lineHeight: 16 },
  syncBtnRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 },
  syncBtnText: { fontSize: 15, fontWeight: '600' },
  signOutRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 },
  aboutBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  aboutLogo: { width: 36, height: 36, borderRadius: 8 },
  aboutBrandTitle: { fontSize: 16, fontWeight: '700' },
  aboutBrandSubtitle: { fontSize: 12, marginTop: 1 },
  divider: { height: 1, marginVertical: 10 },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalCloseBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  modalCloseText: { fontSize: 16, color: '#208AEF', fontWeight: '600' },
  modalContent: { padding: 20, paddingBottom: 40 },
  policyHeader: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  policyDate: { fontSize: 13, marginBottom: 20 },
  policySectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  policyBody: { fontSize: 14, lineHeight: 22 },
  modalFooter: { marginTop: 32, alignItems: 'center', paddingVertical: 12 },
  modalFooterText: { fontSize: 12, fontWeight: '500' },
});