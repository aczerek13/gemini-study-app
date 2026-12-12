import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../api';
import { colors, getTierColors } from '../theme';
import {
  SubscriptionTier,
  TeachingRole,
  TeachingSettings,
  TierModelSpec,
  UserProfile,
} from '../types';

interface SettingsModalProps {
  visible: boolean;
  user: UserProfile;
  tiers: TierModelSpec[];
  onClose: () => void;
  onUpdated: (user: UserProfile, activeTierSpec: TierModelSpec) => void;
  onSignOut: () => void;
}

export function SettingsModal({
  visible,
  user,
  tiers,
  onClose,
  onUpdated,
  onSignOut,
}: SettingsModalProps) {
  const [tier, setTier] = useState<SubscriptionTier>(user.subscriptionTier);
  const [defaultRole, setDefaultRole] = useState<TeachingRole>(user.defaultRole);
  const [detailLevel, setDetailLevel] = useState<TeachingSettings['detailLevel']>(
    user.settings.detailLevel
  );
  const [difficultyPref, setDifficultyPref] = useState<TeachingSettings['difficultyPreference']>(
    user.settings.difficultyPreference
  );
  const [customKey, setCustomKey] = useState(api.getCustomGeminiKey());
  const [serverUrl, setServerUrl] = useState(api.getBaseUrl());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.setCustomGeminiKey(customKey);
      await api.setCustomServerUrl(serverUrl);
      const resp = await api.updateSettings({
        subscriptionTier: tier,
        defaultRole,
        settings: {
          detailLevel,
          difficultyPreference: difficultyPref,
        },
      });
      onUpdated(resp.user, resp.activeTierSpec);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać ustawień.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Ustawienia konta i AI</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>Zamknij</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Account Info */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>ZALOGOWANE KONTO GOOGLE</Text>
            <Text style={styles.accountName}>{user.name}</Text>
            <Text style={styles.accountEmail}>{user.email}</Text>
            <Text style={styles.authModeNote}>
              Tryb autoryzacji:{' '}
              {user.authMode === 'google_oauth'
                ? 'Zweryfikowany Google OAuth 2.0'
                : 'Konto Google (tryb deweloperski)'}
            </Text>
          </View>

          {/* Subscription Tier -> Model Mapping */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>POZIOM SUBSKRYPCJI → DOBÓR MODELU GEMINI</Text>
            <Text style={styles.hint}>
              Zmień plan przypisany do konta, aby przełączyć silnik AI używany do analizy plików,
              wykładów i tworzenia zadań:
            </Text>

            {tiers.map((spec) => {
              const active = tier === spec.tier;
              const tc = getTierColors(spec.tier);
              return (
                <TouchableOpacity
                  key={spec.tier}
                  style={[
                    styles.optionBox,
                    active && { borderColor: tc.border, backgroundColor: tc.bg },
                  ]}
                  onPress={() => setTier(spec.tier)}
                >
                  <View style={styles.optionHeader}>
                    <Text style={styles.optionTitle}>{spec.badgeName}</Text>
                    <Text style={[styles.modelTag, { color: tc.accent }]}>{spec.modelId}</Text>
                  </View>
                  <Text style={styles.optionDesc}>{spec.description}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Default Role & Pedagogical Preferences */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>DOMYŚLNA ROLA I STYL NAUCZANIA</Text>

            <Text style={styles.fieldLabel}>Domyślna rola po wrzuceniu pliku:</Text>
            <View style={styles.pillRow}>
              <TouchableOpacity
                style={[styles.pill, defaultRole === 'lecturer' && styles.pillActive]}
                onPress={() => setDefaultRole('lecturer')}
              >
                <Text style={styles.pillText}>🎓 Wykładowca</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pill, defaultRole === 'tutor' && styles.pillActive]}
                onPress={() => setDefaultRole('tutor')}
              >
                <Text style={styles.pillText}>🧠 Korepetytor</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Szczegółowość wyjaśnień:</Text>
            <View style={styles.pillRow}>
              {(
                [
                  ['concise', 'Zwięźle'],
                  ['balanced', 'Zbalansowanie'],
                  ['deep', 'Głęboko (akademicko)'],
                ] as const
              ).map(([val, label]) => (
                <TouchableOpacity
                  key={val}
                  style={[styles.pill, detailLevel === val && styles.pillActive]}
                  onPress={() => setDetailLevel(val)}
                >
                  <Text style={styles.pillText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Styl prowadzenia i zadań:</Text>
            <View style={styles.pillRow}>
              {(
                [
                  ['gentle', 'Od podstaw'],
                  ['adaptive', 'Adaptacyjny'],
                  ['exam_focus', 'Pod egzamin'],
                ] as const
              ).map(([val, label]) => (
                <TouchableOpacity
                  key={val}
                  style={[styles.pill, difficultyPref === val && styles.pillActive]}
                  onPress={() => setDifficultyPref(val)}
                >
                  <Text style={styles.pillText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Custom Gemini Key & Server URL */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>POŁĄCZENIE Z GEMINI API (OPCJA WŁASNEGO KLUCZA)</Text>
            <Text style={styles.hint}>
              Jeśli chcesz korzystać z własnego klucza z Google AI Studio (zamiast klucza serwera),
              wklej go tutaj:
            </Text>
            <TextInput
              style={styles.input}
              value={customKey}
              onChangeText={setCustomKey}
              placeholder="Własny klucz AIzaSy... (opcjonalnie)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              secureTextEntry
            />

            <Text style={styles.fieldLabel}>Adres serwera backendu:</Text>
            <TextInput
              style={styles.input}
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder="http://localhost:4000"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Zapisz ustawienia</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
            <Text style={styles.signOutText}>Wyloguj z konta Google</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 8,
  },
  closeBtnText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 13,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryBright,
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  accountName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  accountEmail: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  authModeNote: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 6,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  optionBox: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  optionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  optionTitle: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  modelTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  pill: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pillActive: {
    borderColor: colors.primaryBright,
    backgroundColor: colors.primarySoft,
  },
  pillText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
    marginBottom: 8,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  signOutBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
  },
  signOutText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 14,
  },
});
