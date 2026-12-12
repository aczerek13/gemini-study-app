import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { api } from '../api';
import { colors, getTierColors } from '../theme';
import { SubscriptionTier, TierModelSpec, UserProfile } from '../types';

WebBrowser.maybeCompleteAuthSession();

interface AuthScreenProps {
  onAuthenticated: (data: {
    user: UserProfile;
    activeTierSpec: TierModelSpec;
    tiers: TierModelSpec[];
  }) => void;
}

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '';
const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

function RealGoogleOAuthButton({
  selectedTier,
  onSuccess,
  onError,
}: {
  selectedTier: SubscriptionTier;
  onSuccess: (accessToken?: string, idToken?: string) => void;
  onError: (msg: string) => void;
}) {
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: GOOGLE_CLIENT_ID || undefined,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || GOOGLE_CLIENT_ID || undefined,
    iosClientId: GOOGLE_IOS_CLIENT_ID || GOOGLE_CLIENT_ID || undefined,
    clientId: GOOGLE_CLIENT_ID || undefined,
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const accessToken = response.authentication?.accessToken;
      const idToken = response.params?.id_token;
      onSuccess(accessToken, idToken);
    } else if (response?.type === 'error') {
      onError(response.error?.message || 'Logowanie Google OAuth nie powiodło się.');
    }
  }, [response, selectedTier]);

  return (
    <TouchableOpacity
      style={[styles.googlePrimaryBtn, !request && { opacity: 0.6 }]}
      disabled={!request}
      onPress={() => promptAsync()}
    >
      <View style={styles.googleLogoBadge}>
        <Text style={styles.googleLogoText}>G</Text>
      </View>
      <Text style={styles.googlePrimaryBtnText}>Zaloguj przez Google OAuth</Text>
    </TouchableOpacity>
  );
}

const TIER_OPTIONS: Array<{
  tier: SubscriptionTier;
  title: string;
  model: string;
  desc: string;
}> = [
  {
    tier: 'free',
    title: 'Google Standard (Free)',
    model: 'gemini-3.8-flash (Fast)',
    desc: 'Szybki model multimodalny do zdjęć notatek, dokumentów i podstawowych sesji nauki.',
  },
  {
    tier: 'plus',
    title: 'Google One AI Plus',
    model: 'gemini-3.8-flash (Thinking)',
    desc: 'Włączony tryb rozumowania (Medium Thinking) i zwiększony pakiet zadań, quizów oraz fiszek.',
  },
  {
    tier: 'pro',
    title: 'Google One AI Pro',
    model: 'gemini-3.8-flash (Deep Pro)',
    desc: 'Najwyższy poziom głębokiego rozumowania (High Thinking) do trudnych PDF-ów, matematyki i wykładów.',
  },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const remembered = api.getRememberedForm();
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(
    remembered.selectedTier || 'plus'
  );
  const [email, setEmail] = useState(remembered.email || '');
  const [name, setName] = useState(remembered.name || '');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [geminiKey, setGeminiKey] = useState(api.getCustomGeminiKey());
  const [serverHasKey, setServerHasKey] = useState<boolean>(false);
  const [requiresInvite, setRequiresInvite] = useState<boolean>(false);
  const [keyCheckStatus, setKeyCheckStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [checkingKey, setCheckingKey] = useState(false);

  const [showAdvancedServer, setShowAdvancedServer] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(api.getBaseUrl());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasOAuthConfig = Boolean(
    GOOGLE_CLIENT_ID || GOOGLE_ANDROID_CLIENT_ID || GOOGLE_IOS_CLIENT_ID
  );

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        setServerHasKey(h.hasServerGeminiKey);
        setRequiresInvite(Boolean(h.requiresInviteCode));
      })
      .catch(() => {});
  }, [serverUrlInput]);

  const handleOpenAiStudio = () => {
    Linking.openURL('https://aistudio.google.com/apikey');
  };

  const handleVerifyKey = async () => {
    if (!geminiKey.trim()) {
      setKeyCheckStatus({ ok: false, text: 'Najpierw wklej klucz API z Google AI Studio.' });
      return;
    }
    setCheckingKey(true);
    setKeyCheckStatus(null);
    try {
      if (serverUrlInput.trim()) {
        await api.setCustomServerUrl(serverUrlInput.trim());
      }
      await api.setCustomGeminiKey(geminiKey.trim());
      const res = await api.verifyGeminiKey(geminiKey.trim());
      setKeyCheckStatus({ ok: true, text: res.message });
    } catch (err) {
      setKeyCheckStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Nie udało się zweryfikować klucza.',
      });
    } finally {
      setCheckingKey(false);
    }
  };

  const completeSignIn = async (payload: {
    idToken?: string;
    accessToken?: string;
    demoEmail?: string;
    demoName?: string;
    demoPassword?: string;
  }) => {
    setError(null);
    if (!serverHasKey && !geminiKey.trim()) {
      setError(
        'Wklej swój darmowy klucz Gemini z Google AI Studio w kroku 2 (kliknij przycisk „Pobierz klucz z Google AI Studio”).'
      );
      return;
    }

    setLoading(true);
    try {
      if (serverUrlInput.trim()) {
        await api.setCustomServerUrl(serverUrlInput.trim());
      }
      if (geminiKey.trim()) {
        await api.setCustomGeminiKey(geminiKey.trim());
      }
      const result = await api.signInWithGoogle({
        ...payload,
        inviteCode: inviteCode.trim() || undefined,
        subscriptionTier: selectedTier,
      });
      onAuthenticated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zalogować.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.heroBox}>
          <View style={styles.heroIconWrap}>
            <Text style={styles.heroEmoji}>🎓</Text>
          </View>
          <Text style={styles.appTitle}>Gemini Akademia AI</Text>
          <Text style={styles.appSubtitle}>
            Wrzuć zdjęcie notatek, PDF lub dowolny plik — AI samo rozpozna poziom, ułoży plan nauki
            i poprowadzi Cię jako Wykładowca lub Korepetytor bez wpisywania promptów.
          </Text>
        </View>

        {/* Step 1: Account Subscription Tier Mapping */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>1. WYBIERZ PLAN GOOGLE → MODEL AI</Text>
          <Text style={styles.sectionHint}>
            Wybierz poziom swojego planu Google, aby aplikacja dopasowała silnik i głębokość sesji:
          </Text>

          {TIER_OPTIONS.map((opt) => {
            const active = selectedTier === opt.tier;
            const tc = getTierColors(opt.tier);
            return (
              <TouchableOpacity
                key={opt.tier}
                style={[
                  styles.tierOption,
                  active && { borderColor: tc.border, backgroundColor: tc.bg },
                ]}
                onPress={() => setSelectedTier(opt.tier)}
              >
                <View style={styles.tierHeaderRow}>
                  <Text style={styles.tierTitle}>{opt.title}</Text>
                  <View style={[styles.modelChip, { borderColor: tc.border }]}>
                    <Text style={[styles.modelChipText, { color: tc.accent }]}>{opt.model}</Text>
                  </View>
                </View>
                <Text style={styles.tierDesc}>{opt.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Step 2: Friend's Personal Google AI Studio Key (BYOK - 0 zł for host!) */}
        <View style={[styles.card, { borderColor: colors.primary }]}>
          <Text style={styles.sectionLabel}>
            2. TWÓJ KLUCZ GEMINI Z KONTA GOOGLE {serverHasKey ? '(OPCJONALNIE)' : '(WYMAGANY - DARMOWY)'}
          </Text>
          <Text style={styles.sectionHint}>
            Każdy korzysta z własnego limitu na swoim koncie Google. Kliknij poniżej, zaloguj się w
            Google AI Studio, kliknij „Create API key” i wklej go tutaj:
          </Text>

          <TouchableOpacity style={styles.aiStudioLinkBtn} onPress={handleOpenAiStudio}>
            <Text style={styles.aiStudioLinkText}>🔑 Pobierz darmowy klucz z Google AI Studio ↗</Text>
          </TouchableOpacity>

          <View style={styles.keyInputRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Wklej swój klucz: AIzaSy..."
              placeholderTextColor={colors.textMuted}
              value={geminiKey}
              onChangeText={(v) => {
                setGeminiKey(v);
                setKeyCheckStatus(null);
                api.setCustomGeminiKey(v);
              }}
              autoCapitalize="none"
              secureTextEntry
            />
            <TouchableOpacity
              style={styles.verifyKeyBtn}
              onPress={handleVerifyKey}
              disabled={checkingKey}
            >
              {checkingKey ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.verifyKeyBtnText}>Sprawdź</Text>
              )}
            </TouchableOpacity>
          </View>

          {keyCheckStatus && (
            <View
              style={[
                styles.keyStatusBox,
                {
                  borderColor: keyCheckStatus.ok ? colors.success : colors.danger,
                  backgroundColor: keyCheckStatus.ok ? colors.successSoft : colors.dangerSoft,
                },
              ]}
            >
              <Text
                style={{
                  color: keyCheckStatus.ok ? '#6EE7B7' : '#FCA5A5',
                  fontSize: 12,
                  fontWeight: '600',
                }}
              >
                {keyCheckStatus.ok ? '✓ ' : '⚠️ '}
                {keyCheckStatus.text}
              </Text>
            </View>
          )}
        </View>

        {/* Step 3: Google Account Login */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>3. TWOJE KONTO (SYNCHRONIZACJA SESJI NAUKI)</Text>

          {requiresInvite && (
            <>
              <Text style={styles.fieldLabel}>Kod zaproszenia od właściciela aplikacji</Text>
              <TextInput
                style={styles.input}
                value={inviteCode}
                onChangeText={setInviteCode}
                placeholder="Wpisz kod dla znajomych..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            </>
          )}

          {hasOAuthConfig && (
            <View style={{ marginBottom: 14 }}>
              <RealGoogleOAuthButton
                selectedTier={selectedTier}
                onSuccess={(accessToken, idToken) => completeSignIn({ accessToken, idToken })}
                onError={(msg) => setError(msg)}
              />
            </View>
          )}

          <Text style={styles.sectionHint}>
            {hasOAuthConfig
              ? 'Lub zaloguj się adresem Gmail i swoim PIN-em:'
              : 'Podaj swój adres Gmail oraz własne hasło/PIN (chroni Twoje zapisane sesje na wspólnym serwerze):'}
          </Text>

          <Text style={styles.fieldLabel}>Twój adres Gmail</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="twoj.email@gmail.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.fieldLabel}>Twoje imię / ksywka</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Np. Kuba"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.fieldLabel}>Własny PIN / hasło do konta (opcjonalnie, zalecane)</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Ustaw PIN lub wpisz swój PIN..."
            placeholderTextColor={colors.textMuted}
            secureTextEntry
          />

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.googlePrimaryBtn}
            disabled={loading}
            onPress={() =>
              completeSignIn({
                demoEmail: email,
                demoName: name,
                demoPassword: password,
              })
            }
          >
            {loading ? (
              <ActivityIndicator color="#0F172A" />
            ) : (
              <>
                <View style={styles.googleLogoBadge}>
                  <Text style={styles.googleLogoText}>G</Text>
                </View>
                <Text style={styles.googlePrimaryBtnText}>Wejdź do aplikacji</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.advancedToggle}
            onPress={() => setShowAdvancedServer((v) => !v)}
          >
            <Text style={styles.advancedToggleText}>
              {showAdvancedServer ? '▲ Ukryj adres serwera API' : `⚙️ Serwer API: ${serverUrlInput}`}
            </Text>
          </TouchableOpacity>

          {showAdvancedServer && (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.fieldLabel}>Adres wspólnego serwera (np. z Render.com):</Text>
              <TextInput
                style={styles.input}
                value={serverUrlInput}
                onChangeText={setServerUrlInput}
                placeholder="https://twoja-aplikacja.onrender.com"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 32,
    paddingBottom: 48,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  heroBox: {
    alignItems: 'center',
    marginBottom: 20,
  },
  heroIconWrap: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroEmoji: {
    fontSize: 32,
  },
  appTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.3,
  },
  appSubtitle: {
    marginTop: 7,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 15,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryBright,
    letterSpacing: 0.9,
    marginBottom: 6,
  },
  sectionHint: {
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  tierOption: {
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
  },
  tierHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  tierTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  modelChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  modelChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tierDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  aiStudioLinkBtn: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBright,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  aiStudioLinkText: {
    color: colors.primaryBright,
    fontWeight: '700',
    fontSize: 13,
  },
  keyInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  verifyKeyBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyKeyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  keyStatusBox: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 5,
  },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
    marginBottom: 11,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    lineHeight: 18,
  },
  googlePrimaryBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  googleLogoBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleLogoText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
  },
  googlePrimaryBtnText: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
  },
  advancedToggle: {
    marginTop: 14,
    alignItems: 'center',
  },
  advancedToggleText: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
