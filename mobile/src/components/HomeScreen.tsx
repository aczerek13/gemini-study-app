import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../api';
import { colors, getTierColors } from '../theme';
import {
  PickedStudyFile,
  StudySession,
  TeachingRole,
  TierModelSpec,
  UserProfile,
} from '../types';

interface HomeScreenProps {
  user: UserProfile;
  activeTierSpec: TierModelSpec;
  sessions: StudySession[];
  onOpenSettings: () => void;
  onSessionCreated: (session: StudySession) => void;
  onOpenSession: (session: StudySession) => void;
  onDeleteSession: (sessionId: string) => void;
}

const ANALYSIS_STEPS = [
  '📄 Odczytywanie zawartości pliku przez Gemini...',
  '🔍 Analiza zakresu materiału i poziomu trudności...',
  '🧩 Układanie planu nauki, autorskich zadań i fiszek...',
  '🎓 Przygotowywanie otwarcia sesji bez promptu...',
];

export function HomeScreen({
  user,
  activeTierSpec,
  sessions,
  onOpenSettings,
  onSessionCreated,
  onOpenSession,
  onDeleteSession,
}: HomeScreenProps) {
  const [selectedRole, setSelectedRole] = useState<TeachingRole>(user.defaultRole);
  const [urlInput, setUrlInput] = useState('');
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRole(user.defaultRole);
  }, [user.defaultRole]);

  useEffect(() => {
    if (!uploadingFileName) return;
    setStepIndex(0);
    const interval = setInterval(() => {
      setStepIndex((prev) => (prev < ANALYSIS_STEPS.length - 1 ? prev + 1 : prev));
    }, 2800);
    return () => clearInterval(interval);
  }, [uploadingFileName]);

  const startAutoSession = async (picked: PickedStudyFile) => {
    setErrorMsg(null);
    setUploadingFileName(picked.name);
    try {
      const { session } = await api.uploadFileAndStartSession(picked, selectedRole);
      onSessionCreated(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nie udało się przeanalizować pliku.';
      setErrorMsg(msg);
    } finally {
      setUploadingFileName(null);
    }
  };

  const handleStartFromUrl = async () => {
    const clean = urlInput.trim();
    if (!clean) {
      setErrorMsg('Wklej link URL (np. artykuł, Wikipedia, dokumentacja lub link do PDF).');
      return;
    }
    setErrorMsg(null);
    setUploadingFileName(`🔗 ${clean}`);
    try {
      const { session } = await api.startSessionFromUrl(clean, selectedRole);
      setUrlInput('');
      onSessionCreated(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nie udało się przeanalizować linku.';
      setErrorMsg(msg);
    } finally {
      setUploadingFileName(null);
    }
  };

  const handlePickAnyFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      await startAutoSession({
        uri: asset.uri,
        name: asset.name || 'dokument',
        mimeType: asset.mimeType || 'application/octet-stream',
        size: asset.size,
        webFile: asset.file,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd wyboru pliku.');
    }
  };

  const handlePickGalleryImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg('Brak uprawnień do galerii zdjęć.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      const fileName = asset.fileName || `notatka_${Date.now()}.jpg`;
      await startAutoSession({
        uri: asset.uri,
        name: fileName,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        webFile: (asset as unknown as { file?: File }).file,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd wyboru zdjęcia.');
    }
  };

  const handleTakePhoto = async () => {
    try {
      if (Platform.OS === 'web') {
        // On desktop web browsers camera fallback opens image picker cleanly
        await handlePickGalleryImage();
        return;
      }
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg('Brak uprawnień do aparatu.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      const fileName = asset.fileName || `zdjecie_${Date.now()}.jpg`;
      await startAutoSession({
        uri: asset.uri,
        name: fileName,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd aparatu.');
    }
  };

  const confirmDelete = (session: StudySession) => {
    if (Platform.OS === 'web') {
      onDeleteSession(session.id);
      return;
    }
    Alert.alert('Usuń sesję', `Czy usunąć sesję "${session.title}"?`, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Usuń', style: 'destructive', onPress: () => onDeleteSession(session.id) },
    ]);
  };

  const tc = getTierColors(user.subscriptionTier);
  const initials = user.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={styles.container}>
      {/* Top User & Model Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.profileRow} onPress={onOpenSettings}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || 'G'}</Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user.name}
            </Text>
            <View style={styles.tierRow}>
              <View style={[styles.tierBadge, { backgroundColor: tc.bg, borderColor: tc.border }]}>
                <Text style={[styles.tierBadgeText, { color: tc.accent }]}>{tc.shortLabel}</Text>
              </View>
              <Text style={styles.modelSubText} numberOfLines={1}>
                {activeTierSpec.modelId}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.settingsBtn} onPress={onOpenSettings}>
          <Text style={styles.settingsBtnText}>⚙️ Ustawienia</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Role Picker before dropping a file */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>TRYB PROWADZENIA SESJI AI</Text>
          <View style={styles.roleSwitchRow}>
            <TouchableOpacity
              style={[
                styles.roleCard,
                selectedRole === 'lecturer' && {
                  borderColor: colors.lecturer,
                  backgroundColor: colors.lecturerSoft,
                },
              ]}
              onPress={() => setSelectedRole('lecturer')}
            >
              <Text style={styles.roleEmoji}>🎓</Text>
              <Text style={styles.roleTitle}>Wykładowca</Text>
              <Text style={styles.roleDesc}>
                Strukturalny wykład, teoria, definicje i rozwiązane przykłady
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.roleCard,
                selectedRole === 'tutor' && {
                  borderColor: colors.tutor,
                  backgroundColor: colors.tutorSoft,
                },
              ]}
              onPress={() => setSelectedRole('tutor')}
            >
              <Text style={styles.roleEmoji}>🧠</Text>
              <Text style={styles.roleTitle}>Korepetytor</Text>
              <Text style={styles.roleDesc}>
                Aktywna nauka 1-na-1, pytania naprowadzające i wskazówki
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Zero-Prompt Upload Section */}
        <View style={styles.uploadCard}>
          <View style={styles.zeroPromptBadge}>
            <Text style={styles.zeroPromptBadgeText}>✨ ZERO PROMPTÓW — WRZUĆ I UCZ SIĘ</Text>
          </View>
          <Text style={styles.uploadHeadline}>Rozpocznij automatyczną sesję nauki</Text>
          <Text style={styles.uploadSub}>
            Wrzuć zdjęcie podręcznika/notatek, PDF, Word (.docx), plik tekstowy lub kod. Model{' '}
            <Text style={{ color: tc.accent, fontWeight: '700' }}>{activeTierSpec.modelId}</Text>{' '}
            sam odczyta dane, oceni poziom zakresu i stworzy zadania.
          </Text>

          {uploadingFileName ? (
            <View style={styles.analyzingBox}>
              <ActivityIndicator size="large" color={colors.primaryBright} />
              <Text style={styles.analyzingFile} numberOfLines={1}>
                Plik: {uploadingFileName}
              </Text>
              <Text style={styles.analyzingStep}>{ANALYSIS_STEPS[stepIndex]}</Text>
              <Text style={styles.analyzingModelHint}>
                Aktywny model ({activeTierSpec.badgeName}): {activeTierSpec.modelId}
              </Text>
            </View>
          ) : (
            <View style={styles.uploadButtonsGrid}>
              <TouchableOpacity style={styles.primaryUploadBtn} onPress={handlePickAnyFile}>
                <Text style={styles.primaryUploadIcon}>📄</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.primaryUploadTitle}>
                    Wrzuć PDF / DOCX / TXT / Dowolny plik
                  </Text>
                  <Text style={styles.primaryUploadHint}>
                    Skrypty z wykładów, prezentacje, arkusze, kod źródłowy
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.photoRow}>
                <TouchableOpacity style={styles.secondaryUploadBtn} onPress={handleTakePhoto}>
                  <Text style={styles.secondaryUploadIcon}>📷</Text>
                  <Text style={styles.secondaryUploadTitle}>Zrób zdjęcie</Text>
                  <Text style={styles.secondaryUploadHint}>Notatki / książka</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryUploadBtn}
                  onPress={handlePickGalleryImage}
                >
                  <Text style={styles.secondaryUploadIcon}>🖼️</Text>
                  <Text style={styles.secondaryUploadTitle}>Z galerii</Text>
                  <Text style={styles.secondaryUploadHint}>Zrzut ekranu / foto</Text>
                </TouchableOpacity>
              </View>

              {/* URL / Link to Lecture & Notes */}
              <View style={styles.urlSection}>
                <Text style={styles.urlSectionLabel}>
                  🔗 LUB WKLEJ LINK (URL STRONY / ARTYKUŁU / PDF)
                </Text>
                <View style={styles.urlInputRow}>
                  <TextInput
                    style={styles.urlInput}
                    value={urlInput}
                    onChangeText={setUrlInput}
                    placeholder="https://pl.wikipedia.org/wiki/... lub link do PDF"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="go"
                    onSubmitEditing={handleStartFromUrl}
                  />
                  <TouchableOpacity
                    style={[styles.urlSubmitBtn, !urlInput.trim() && { opacity: 0.5 }]}
                    disabled={!urlInput.trim()}
                    onPress={handleStartFromUrl}
                  >
                    <Text style={styles.urlSubmitBtnText}>Analizuj →</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
              {errorMsg.includes('GEMINI_API_KEY') && (
                <TouchableOpacity style={styles.fixKeyBtn} onPress={onOpenSettings}>
                  <Text style={styles.fixKeyBtnText}>Otwórz Ustawienia i wklej klucz API →</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Previous Study Sessions */}
        <View style={styles.historyHeader}>
          <Text style={styles.historyTitle}>Twoje sesje nauki ({sessions.length})</Text>
        </View>

        {sessions.length === 0 ? (
          <View style={styles.emptyHistoryBox}>
            <Text style={styles.emptyHistoryText}>
              Nie masz jeszcze zapisanych sesji. Wrzuć pierwszy plik powyżej, aby AI automatycznie
              rozpoczęło naukę!
            </Text>
          </View>
        ) : (
          sessions.map((s) => {
            const isLecturer = s.activeRole === 'lecturer';
            return (
              <TouchableOpacity
                key={s.id}
                style={styles.sessionItem}
                onPress={() => onOpenSession(s)}
              >
                <View style={styles.sessionTopRow}>
                  <View style={styles.subjectChip}>
                    <Text style={styles.subjectChipText}>{s.subject}</Text>
                  </View>
                  <View
                    style={[
                      styles.roleMiniChip,
                      {
                        backgroundColor: isLecturer ? colors.lecturerSoft : colors.tutorSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleMiniChipText,
                        { color: isLecturer ? colors.lecturer : colors.tutor },
                      ]}
                    >
                      {isLecturer ? '🎓 Wykładowca' : '🧠 Korepetytor'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.sessionTitle}>{s.title}</Text>
                <Text style={styles.sessionMeta}>
                  📎 {s.file.originalName} • Poziom: {s.levelAnalysis.educationStage} (
                  {s.levelAnalysis.difficultyScore}/10)
                </Text>

                <View style={styles.sessionFooter}>
                  <Text style={styles.sessionCounts}>
                    📝 {s.openTasks.length} zadań • ❓ {s.quizzes.length} quiz • 🗂️{' '}
                    {s.flashcards.length} fiszek
                  </Text>
                  <TouchableOpacity
                    onPress={() => confirmDelete(s)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Text style={styles.deleteText}>Usuń</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 15,
  },
  userName: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  tierBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  modelSubText: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  settingsBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  settingsBtnText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    letterSpacing: 0.9,
    marginBottom: 10,
  },
  roleSwitchRow: {
    flexDirection: 'row',
    gap: 10,
  },
  roleCard: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
  },
  roleEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  roleTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 3,
  },
  roleDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  uploadCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: colors.primary,
    marginBottom: 22,
  },
  zeroPromptBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 10,
  },
  zeroPromptBadgeText: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  uploadHeadline: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
  },
  uploadSub: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  uploadButtonsGrid: {
    gap: 10,
  },
  primaryUploadBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryUploadIcon: {
    fontSize: 28,
  },
  primaryUploadTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  primaryUploadHint: {
    color: '#E0E7FF',
    fontSize: 12,
    marginTop: 2,
  },
  photoRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryUploadBtn: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
  },
  secondaryUploadIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  secondaryUploadTitle: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryUploadHint: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  urlSection: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  urlSectionLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  urlInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  urlInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 13,
  },
  urlSubmitBtn: {
    backgroundColor: colors.surfaceSoft,
    borderWidth: 1,
    borderColor: colors.primaryBright,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  urlSubmitBtnText: {
    color: colors.primaryBright,
    fontWeight: '800',
    fontSize: 13,
  },
  analyzingBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  analyzingFile: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
    marginTop: 12,
  },
  analyzingStep: {
    color: colors.primaryBright,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  analyzingModelHint: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 8,
  },
  errorBox: {
    marginTop: 14,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    lineHeight: 18,
  },
  fixKeyBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fixKeyBtnText: {
    color: colors.primaryBright,
    fontWeight: '700',
    fontSize: 12,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  historyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  emptyHistoryBox: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyHistoryText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  sessionItem: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  sessionTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  subjectChip: {
    backgroundColor: colors.surfaceSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  subjectChipText: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '700',
  },
  roleMiniChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  roleMiniChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sessionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  sessionMeta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 10,
  },
  sessionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 9,
  },
  sessionCounts: {
    color: colors.textMuted,
    fontSize: 12,
  },
  deleteText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '600',
  },
});
