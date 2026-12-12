import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  OpenTask,
  OpenTaskEvaluation,
  PickedStudyFile,
  StudySession,
  SubscriptionTier,
  TeachingRole,
  TeachingSettings,
  TierModelSpec,
  UserProfile,
} from './types';

const STORAGE_KEYS = {
  AUTH_TOKEN: '@gemini_study/auth_token',
  CUSTOM_GEMINI_KEY: '@gemini_study/custom_gemini_key',
  CUSTOM_SERVER_URL: '@gemini_study/custom_server_url',
  CACHED_AUTH: '@gemini_study/cached_auth_v1',
  CACHED_SESSIONS: '@gemini_study/cached_sessions_v1',
  REMEMBERED_FORM: '@gemini_study/remembered_form_v1',
};

export interface CachedAuthState {
  user: UserProfile;
  activeTierSpec: TierModelSpec;
  tiers: TierModelSpec[];
}

export interface RememberedForm {
  email: string;
  name: string;
  selectedTier: SubscriptionTier;
}

export class ApiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function detectDefaultServerUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (Platform.OS !== 'web') {
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      const host = hostUri.split(':')[0];
      if (host) {
        return `http://${host}:4000`;
      }
    }
    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:4000';
    }
  }

  return 'http://localhost:4000';
}

class ApiClient {
  private token: string | null = null;
  private customGeminiKey: string = '';
  private customServerUrl: string = '';
  private rememberedForm: RememberedForm = {
    email: '',
    name: '',
    selectedTier: 'plus',
  };

  async init(): Promise<{
    token: string | null;
    cachedAuth: CachedAuthState | null;
    cachedSessions: StudySession[];
  }> {
    const [savedToken, savedKey, savedUrl, savedAuthRaw, savedSessionsRaw, savedFormRaw] =
      await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN),
        AsyncStorage.getItem(STORAGE_KEYS.CUSTOM_GEMINI_KEY),
        AsyncStorage.getItem(STORAGE_KEYS.CUSTOM_SERVER_URL),
        AsyncStorage.getItem(STORAGE_KEYS.CACHED_AUTH),
        AsyncStorage.getItem(STORAGE_KEYS.CACHED_SESSIONS),
        AsyncStorage.getItem(STORAGE_KEYS.REMEMBERED_FORM),
      ]);

    this.token = savedToken;
    this.customGeminiKey = savedKey || '';
    this.customServerUrl = savedUrl || '';

    if (savedFormRaw) {
      try {
        this.rememberedForm = {
          ...this.rememberedForm,
          ...(JSON.parse(savedFormRaw) as Partial<RememberedForm>),
        };
      } catch {
        // ignore corrupt cache
      }
    }

    let cachedAuth: CachedAuthState | null = null;
    if (savedAuthRaw) {
      try {
        cachedAuth = JSON.parse(savedAuthRaw) as CachedAuthState;
      } catch {
        cachedAuth = null;
      }
    }

    let cachedSessions: StudySession[] = [];
    if (savedSessionsRaw) {
      try {
        cachedSessions = JSON.parse(savedSessionsRaw) as StudySession[];
      } catch {
        cachedSessions = [];
      }
    }

    return { token: this.token, cachedAuth, cachedSessions };
  }

  getBaseUrl(): string {
    if (this.customServerUrl.trim()) {
      return this.customServerUrl.trim().replace(/\/+$/, '');
    }
    return detectDefaultServerUrl();
  }

  getCustomGeminiKey(): string {
    return this.customGeminiKey;
  }

  getRememberedForm(): RememberedForm {
    return this.rememberedForm;
  }

  async saveRememberedForm(partial: Partial<RememberedForm>) {
    this.rememberedForm = {
      ...this.rememberedForm,
      ...partial,
    };
    await AsyncStorage.setItem(STORAGE_KEYS.REMEMBERED_FORM, JSON.stringify(this.rememberedForm));
  }

  async saveCachedAuth(state: CachedAuthState | null) {
    if (state) {
      await AsyncStorage.setItem(STORAGE_KEYS.CACHED_AUTH, JSON.stringify(state));
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.CACHED_AUTH);
    }
  }

  async saveCachedSessions(sessions: StudySession[]) {
    await AsyncStorage.setItem(STORAGE_KEYS.CACHED_SESSIONS, JSON.stringify(sessions.slice(0, 40)));
  }

  async setCustomGeminiKey(key: string) {
    this.customGeminiKey = key.trim();
    if (this.customGeminiKey) {
      await AsyncStorage.setItem(STORAGE_KEYS.CUSTOM_GEMINI_KEY, this.customGeminiKey);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.CUSTOM_GEMINI_KEY);
    }
  }

  async setCustomServerUrl(url: string) {
    this.customServerUrl = url.trim().replace(/\/+$/, '');
    if (this.customServerUrl) {
      await AsyncStorage.setItem(STORAGE_KEYS.CUSTOM_SERVER_URL, this.customServerUrl);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.CUSTOM_SERVER_URL);
    }
  }

  async setAuthToken(token: string | null) {
    this.token = token;
    if (token) {
      await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    }
  }

  private buildHeaders(includeJsonContentType = true): Record<string, string> {
    const headers: Record<string, string> = {};
    if (includeJsonContentType) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    if (this.customGeminiKey) {
      headers['x-custom-gemini-key'] = this.customGeminiKey;
    }
    return headers;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.getBaseUrl()}${path}`;
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch {
      throw new Error(
        `Brak połączenia z serwerem (${this.getBaseUrl()}). Jeśli serwer na Renderze się wybudza, odczekaj chwilę i spróbuj ponownie.`
      );
    }

    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      throw new ApiHttpError(data.error || `Błąd serwera HTTP ${res.status}`, res.status);
    }
    return data;
  }

  async getHealth() {
    return this.request<{
      ok: boolean;
      hasServerGeminiKey: boolean;
      hasGoogleClientId: boolean;
      requiresInviteCode: boolean;
      tiers: TierModelSpec[];
    }>('/api/health', {
      method: 'GET',
      headers: this.buildHeaders(false),
    });
  }

  async verifyGeminiKey(apiKey: string) {
    return this.request<{
      valid: boolean;
      supportsPro: boolean;
      message: string;
    }>('/api/verify-key', {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ apiKey }),
    });
  }

  async signInWithGoogle(payload: {
    idToken?: string;
    accessToken?: string;
    demoEmail?: string;
    demoName?: string;
    demoPassword?: string;
    inviteCode?: string;
    subscriptionTier?: SubscriptionTier;
  }) {
    const resp = await this.request<{
      token: string;
      user: UserProfile;
      activeTierSpec: TierModelSpec;
      tiers: TierModelSpec[];
    }>('/api/auth/google', {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify(payload),
    });

    await this.setAuthToken(resp.token);
    await this.saveCachedAuth({
      user: resp.user,
      activeTierSpec: resp.activeTierSpec,
      tiers: resp.tiers,
    });
    await this.saveRememberedForm({
      email: resp.user.email,
      name: resp.user.name,
      selectedTier: resp.user.subscriptionTier,
    });
    return resp;
  }

  async getMe() {
    return this.request<{
      user: UserProfile;
      activeTierSpec: TierModelSpec;
      tiers: TierModelSpec[];
      hasServerGeminiKey: boolean;
    }>('/api/me', {
      method: 'GET',
      headers: this.buildHeaders(false),
    });
  }

  async updateSettings(payload: {
    subscriptionTier?: SubscriptionTier;
    defaultRole?: TeachingRole;
    settings?: Partial<TeachingSettings>;
  }) {
    const resp = await this.request<{
      token?: string;
      user: UserProfile;
      activeTierSpec: TierModelSpec;
    }>('/api/me/settings', {
      method: 'PATCH',
      headers: this.buildHeaders(true),
      body: JSON.stringify(payload),
    });
    if (resp.token) {
      await this.setAuthToken(resp.token);
    }
    await this.saveRememberedForm({
      selectedTier: resp.user.subscriptionTier,
    });
    return resp;
  }

  async listSessions() {
    return this.request<{ sessions: StudySession[] }>('/api/sessions', {
      method: 'GET',
      headers: this.buildHeaders(false),
    });
  }

  async deleteSession(sessionId: string) {
    return this.request<{ ok: boolean }>(`/api/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: this.buildHeaders(false),
    });
  }

  async uploadFileAndStartSession(file: PickedStudyFile, role: TeachingRole) {
    const formData = new FormData();
    formData.append('role', role);

    if (Platform.OS === 'web') {
      if (file.webFile) {
        formData.append('file', file.webFile, file.name);
      } else {
        const blobResp = await fetch(file.uri);
        const blob = await blobResp.blob();
        formData.append('file', blob, file.name);
      }
    } else {
      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || 'application/octet-stream',
      } as unknown as Blob);
    }

    return this.request<{ session: StudySession }>('/api/sessions/start', {
      method: 'POST',
      headers: this.buildHeaders(false),
      body: formData,
    });
  }

  async startSessionFromUrl(url: string, role: TeachingRole) {
    return this.request<{ session: StudySession }>('/api/sessions/start-url', {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ url: url.trim(), role }),
    });
  }

  async switchSessionRole(sessionId: string, role: TeachingRole, triggerIntro = true) {
    return this.request<{ session: StudySession }>(`/api/sessions/${sessionId}/role`, {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ role, triggerIntro }),
    });
  }

  async sendChatMessage(sessionId: string, message: string, roleOverride?: TeachingRole) {
    return this.request<{ session: StudySession }>(`/api/sessions/${sessionId}/chat`, {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ message, roleOverride }),
    });
  }

  async evaluateTask(sessionId: string, taskId: string, answer: string) {
    return this.request<{
      task: OpenTask;
      evaluation: OpenTaskEvaluation;
      session: StudySession;
    }>(`/api/sessions/${sessionId}/tasks/${taskId}/evaluate`, {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ answer }),
    });
  }

  async generateMorePractice(
    sessionId: string,
    difficultyAdjustment: 'easier' | 'same' | 'harder'
  ) {
    return this.request<{
      session: StudySession;
      newTasksCount: number;
      newQuizzesCount: number;
    }>(`/api/sessions/${sessionId}/generate-more`, {
      method: 'POST',
      headers: this.buildHeaders(true),
      body: JSON.stringify({ difficultyAdjustment }),
    });
  }
}

export const api = new ApiClient();
