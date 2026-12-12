import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, SafeAreaView, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { api } from './src/api';
import { AuthScreen } from './src/components/AuthScreen';
import { HomeScreen } from './src/components/HomeScreen';
import { SettingsModal } from './src/components/SettingsModal';
import { StudySessionScreen } from './src/components/StudySessionScreen';
import { colors } from './src/theme';
import { StudySession, TierModelSpec, UserProfile } from './src/types';

export default function App() {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTierSpec, setActiveTierSpec] = useState<TierModelSpec | null>(null);
  const [tiers, setTiers] = useState<TierModelSpec[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [currentSession, setCurrentSession] = useState<StudySession | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const savedToken = await api.init();
        if (savedToken) {
          const me = await api.getMe();
          setUser(me.user);
          setActiveTierSpec(me.activeTierSpec);
          setTiers(me.tiers);
          const list = await api.listSessions();
          setSessions(list.sessions);
        }
      } catch {
        await api.setAuthToken(null);
      } finally {
        setBootstrapping(false);
      }
    })();
  }, []);

  const handleAuthenticated = async (data: {
    user: UserProfile;
    activeTierSpec: TierModelSpec;
    tiers: TierModelSpec[];
  }) => {
    setUser(data.user);
    setActiveTierSpec(data.activeTierSpec);
    setTiers(data.tiers);
    try {
      const list = await api.listSessions();
      setSessions(list.sessions);
    } catch {
      setSessions([]);
    }
  };

  const handleSessionCreated = (session: StudySession) => {
    setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
    setCurrentSession(session);
  };

  const handleSessionUpdated = (updated: StudySession) => {
    setCurrentSession(updated);
    setSessions((prev) => [updated, ...prev.filter((s) => s.id !== updated.id)]);
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (currentSession?.id === sessionId) {
        setCurrentSession(null);
      }
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    setSettingsOpen(false);
    setCurrentSession(null);
    setUser(null);
    setActiveTierSpec(null);
    setSessions([]);
    await api.setAuthToken(null);
  };

  if (bootstrapping) {
    return (
      <View style={styles.loaderScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={colors.primaryBright} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />

      {!user || !activeTierSpec ? (
        <AuthScreen onAuthenticated={handleAuthenticated} />
      ) : currentSession ? (
        <StudySessionScreen
          session={currentSession}
          onBack={() => setCurrentSession(null)}
          onSessionUpdated={handleSessionUpdated}
        />
      ) : (
        <HomeScreen
          user={user}
          activeTierSpec={activeTierSpec}
          sessions={sessions}
          onOpenSettings={() => setSettingsOpen(true)}
          onSessionCreated={handleSessionCreated}
          onOpenSession={(s) => setCurrentSession(s)}
          onDeleteSession={handleDeleteSession}
        />
      )}

      {user && (
        <SettingsModal
          visible={settingsOpen}
          user={user}
          tiers={tiers}
          onClose={() => setSettingsOpen(false)}
          onUpdated={(updatedUser, updatedSpec) => {
            setUser(updatedUser);
            setActiveTierSpec(updatedSpec);
          }}
          onSignOut={handleSignOut}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  loaderScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
