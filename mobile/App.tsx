import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { api, ApiHttpError } from './src/api';
import { AuthScreen } from './src/components/AuthScreen';
import { HomeScreen } from './src/components/HomeScreen';
import { SettingsModal } from './src/components/SettingsModal';
import { StudySessionScreen } from './src/components/StudySessionScreen';
import { colors } from './src/theme';
import { StudySession, TierModelSpec, UserProfile } from './src/types';

function mergeSessions(serverList: StudySession[], localList: StudySession[]): StudySession[] {
  const byId = new Map<string, StudySession>();
  for (const s of localList) {
    byId.set(s.id, s);
  }
  for (const s of serverList) {
    byId.set(s.id, s);
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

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
        const { token, cachedAuth, cachedSessions } = await api.init();

        // 1. Instant restore from local device storage (works immediately even while Render wakes up!)
        if (token && cachedAuth) {
          setUser(cachedAuth.user);
          setActiveTierSpec(cachedAuth.activeTierSpec);
          setTiers(cachedAuth.tiers);
          setSessions(cachedSessions);
          setBootstrapping(false);
        }

        // 2. Sync with backend in background
        if (token) {
          try {
            const me = await api.getMe();
            setUser(me.user);
            setActiveTierSpec(me.activeTierSpec);
            setTiers(me.tiers);
            await api.saveCachedAuth({
              user: me.user,
              activeTierSpec: me.activeTierSpec,
              tiers: me.tiers,
            });

            const list = await api.listSessions();
            const merged = mergeSessions(list.sessions, cachedSessions);
            setSessions(merged);
            await api.saveCachedSessions(merged);
          } catch (err) {
            // Only log out if server explicitly rejected an old/invalid token with HTTP 401
            if (err instanceof ApiHttpError && err.status === 401) {
              await api.setAuthToken(null);
              await api.saveCachedAuth(null);
              setUser(null);
              setActiveTierSpec(null);
            }
          }
        }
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
      await api.saveCachedSessions(list.sessions);
    } catch {
      // keep existing cached sessions if offline
    }
  };

  const handleSessionCreated = (session: StudySession) => {
    setSessions((prev) => {
      const next = [session, ...prev.filter((s) => s.id !== session.id)];
      api.saveCachedSessions(next);
      return next;
    });
    setCurrentSession(session);
  };

  const handleSessionUpdated = (updated: StudySession) => {
    setCurrentSession(updated);
    setSessions((prev) => {
      const next = [updated, ...prev.filter((s) => s.id !== updated.id)];
      api.saveCachedSessions(next);
      return next;
    });
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.deleteSession(sessionId);
    } catch {
      // also remove locally even if server restarted
    }
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      api.saveCachedSessions(next);
      return next;
    });
    if (currentSession?.id === sessionId) {
      setCurrentSession(null);
    }
  };

  const handleSignOut = async () => {
    setSettingsOpen(false);
    setCurrentSession(null);
    setUser(null);
    setActiveTierSpec(null);
    setSessions([]);
    await api.setAuthToken(null);
    await api.saveCachedAuth(null);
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
            api.saveCachedAuth({
              user: updatedUser,
              activeTierSpec: updatedSpec,
              tiers,
            });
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
