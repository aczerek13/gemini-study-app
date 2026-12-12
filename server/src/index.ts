import dotenv from 'dotenv';
dotenv.config();

import path from 'path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { GoogleGenAI } from '@google/genai';
import {
  AuthenticatedRequest,
  createOrUpdateSessionForGoogleUser,
  issueRefreshedToken,
  requireAuth,
  sanitizeUser,
  verifyGoogleCredentials,
} from './auth';
import {
  analyzeFileAndStartSession,
  continueSessionChat,
  evaluateTaskSubmission,
  generateAdditionalPractice,
} from './geminiService';
import { storage, UPLOADS_DIR } from './storage';
import { getAllTierSpecs, getTierModelSpec } from './tierConfig';
import { SubscriptionTier, TeachingRole, TeachingSettings } from './types';
import { fetchUrlAsUploadedFile } from './urlProcessor';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '25mb' }));

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '');
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 30 * 1024 * 1024, // 30 MB
  },
});

// 1. Health & Tier->Model mapping info
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    hasGoogleClientId: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID.trim()),
    requiresInviteCode: Boolean(process.env.INVITE_CODE && process.env.INVITE_CODE.trim()),
    tiers: getAllTierSpecs(),
  });
});

// 1b. Live validation of a friend's Google AI Studio API Key (BYOK)
app.post('/api/verify-key', async (req, res) => {
  const { apiKey } = req.body as { apiKey?: string };
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    res.status(400).json({ valid: false, error: 'Wklej najpierw klucz API z Google AI Studio.' });
    return;
  }
  try {
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    await ai.models.get({ model: 'gemini-3.8-flash' });
    res.json({
      valid: true,
      supportsPro: true,
      message: 'Klucz działa! Obsługuje Gemini 3.8 Flash (tryby Low / Medium / High Thinking).',
    });
  } catch {
    res.status(400).json({
      valid: false,
      error: 'Klucz API jest nieprawidłowy lub nieaktywny. Sprawdź klucz w Google AI Studio.',
    });
  }
});

// 2. Google Login / OAuth exchange
app.post('/api/auth/google', async (req, res) => {
  try {
    const {
      idToken,
      accessToken,
      demoEmail,
      demoName,
      demoPassword,
      inviteCode,
      subscriptionTier,
    } = req.body as {
      idToken?: string;
      accessToken?: string;
      demoEmail?: string;
      demoName?: string;
      demoPassword?: string;
      inviteCode?: string;
      subscriptionTier?: SubscriptionTier;
    };

    const identity = await verifyGoogleCredentials({
      idToken,
      accessToken,
      demoEmail,
      demoName,
      demoPassword,
      inviteCode,
      subscriptionTier,
    });

    const { token, user } = createOrUpdateSessionForGoogleUser(identity, subscriptionTier);
    const activeTierSpec = getTierModelSpec(user.subscriptionTier);

    res.json({
      token,
      user,
      activeTierSpec,
      tiers: getAllTierSpecs(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Błąd autoryzacji Google.';
    res.status(400).json({ error: message });
  }
});

// 3. Current user profile & settings
app.get('/api/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  res.json({
    user: sanitizeUser(user),
    activeTierSpec: getTierModelSpec(user.subscriptionTier),
    tiers: getAllTierSpecs(),
    hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
  });
});

// 4. Update user tier / role / teaching settings
app.patch('/api/me/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { subscriptionTier, defaultRole, settings } = req.body as {
    subscriptionTier?: SubscriptionTier;
    defaultRole?: TeachingRole;
    settings?: Partial<TeachingSettings>;
  };

  if (subscriptionTier && ['free', 'plus', 'pro'].includes(subscriptionTier)) {
    user.subscriptionTier = subscriptionTier;
  }
  if (defaultRole && ['lecturer', 'tutor'].includes(defaultRole)) {
    user.defaultRole = defaultRole;
  }
  if (settings) {
    user.settings = {
      ...user.settings,
      ...settings,
    };
  }

  storage.upsertUser(user);
  const refreshedToken = issueRefreshedToken(user);
  res.json({
    token: refreshedToken,
    user: sanitizeUser(user),
    activeTierSpec: getTierModelSpec(user.subscriptionTier),
  });
});

// 5. List user's study sessions
app.get('/api/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
  const sessions = storage.getUserSessions(req.user!.id);
  res.json({ sessions });
});

// 6. Get single study session
app.get('/api/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const session = storage.getSession(req.params.id);
  if (!session || session.userId !== req.user!.id) {
    res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
    return;
  }
  res.json({ session });
});

// 7. Delete study session
app.delete('/api/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const session = storage.getSession(req.params.id);
  if (!session || session.userId !== req.user!.id) {
    res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
    return;
  }
  storage.deleteSession(session.id);
  res.json({ ok: true });
});

// 8. ZERO-PROMPT FILE UPLOAD -> AUTO START STUDY SESSION
app.post(
  '/api/sessions/start',
  requireAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      if (!req.file) {
        res.status(400).json({ error: 'Nie przesłano żadnego pliku.' });
        return;
      }

      const requestedRole = req.body?.role as TeachingRole | undefined;
      const role: TeachingRole =
        requestedRole && ['lecturer', 'tutor'].includes(requestedRole)
          ? requestedRole
          : user.defaultRole;

      // Fix UTF-8 filename encoding from multipart headers
      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

      const session = await analyzeFileAndStartSession({
        userId: user.id,
        tier: user.subscriptionTier,
        role,
        settings: user.settings,
        fileInfo: {
          originalName,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          storedFileName: req.file.filename,
        },
        customGeminiKey: req.customGeminiKey,
      });

      storage.saveSession(session);
      res.json({ session });
    } catch (err) {
      console.error('Error starting session:', err);
      const message =
        err instanceof Error ? err.message : 'Nie udało się przeanalizować pliku w Gemini.';
      res.status(500).json({ error: message });
    }
  }
);

// 8b. ZERO-PROMPT URL -> FETCH WEBPAGE / PDF / LINK & AUTO START STUDY SESSION
app.post('/api/sessions/start-url', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const { url, role: requestedRole } = req.body as {
      url?: string;
      role?: TeachingRole;
    };

    if (!url || !url.trim()) {
      res.status(400).json({ error: 'Wklej adres URL artykułu, notatek lub pliku PDF.' });
      return;
    }

    const role: TeachingRole =
      requestedRole && ['lecturer', 'tutor'].includes(requestedRole)
        ? requestedRole
        : user.defaultRole;

    const fileInfo = await fetchUrlAsUploadedFile(url);

    const session = await analyzeFileAndStartSession({
      userId: user.id,
      tier: user.subscriptionTier,
      role,
      settings: user.settings,
      fileInfo,
      customGeminiKey: req.customGeminiKey,
    });

    storage.saveSession(session);
    res.json({ session });
  } catch (err) {
    console.error('Error starting session from URL:', err);
    const message =
      err instanceof Error ? err.message : 'Nie udało się przeanalizować podanego linku w Gemini.';
    res.status(500).json({ error: message });
  }
});

// 9. Switch active role (Wykładowca <-> Korepetytor) inside a live session (with optional instant AI transition!)
app.post('/api/sessions/:id/role', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const session = storage.getSession(req.params.id);
    if (!session || session.userId !== user.id) {
      res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
      return;
    }

    const { role, triggerIntro } = req.body as {
      role: TeachingRole;
      triggerIntro?: boolean;
    };
    if (!['lecturer', 'tutor'].includes(role)) {
      res.status(400).json({ error: 'Nieprawidłowy tryb prowadzącego.' });
      return;
    }

    session.activeRole = role;
    session.updatedAt = new Date().toISOString();
    storage.saveSession(session);

    if (triggerIntro) {
      const transitionPrompt =
        role === 'lecturer'
          ? 'Przełączyliśmy tryb na WYKŁADOWCĘ. Podsumuj krótko i klarownie w formie mini-wykładu najważniejszy aktualny wątek z materiału.'
          : 'Przełączyliśmy tryb na KOREPETYTORA. Przejmij prowadzenie i zadaj mi teraz jedno konkretne pytanie sprawdzające lub mini-zadanie z materiału.';

      try {
        const { aiMessage, modelUsed } = await continueSessionChat({
          session,
          tier: user.subscriptionTier,
          role,
          settings: user.settings,
          userMessage: transitionPrompt,
          customGeminiKey: req.customGeminiKey,
        });
        session.messages.push(aiMessage);
        session.modelUsed = modelUsed;
        storage.saveSession(session);
      } catch {
        // Role switch still succeeds even if Gemini has a temporary 503 overload spike
        session.messages.push({
          id: uuidv4(),
          sender: 'ai',
          roleAtTime: role,
          text:
            role === 'lecturer'
              ? '🎓 **Przełączono na tryb Wykładowcy.** Kliknij dowolny moduł z planu nauki lub szybki przycisk poniżej, abym poprowadził wykład.'
              : '🧠 **Przełączono na tryb Korepetytora.** Napisz, od czego chcesz zacząć, albo kliknij **„❓ Zadaj mi kolejne pytanie sprawdzające”** poniżej!',
          createdAt: new Date().toISOString(),
        });
        storage.saveSession(session);
      }
    }

    res.json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Błąd zmiany roli AI.';
    res.status(500).json({ error: message });
  }
});

// 10. Interactive Chat / Quick Action (e.g. tapping a Study Module without typing!)
app.post('/api/sessions/:id/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const session = storage.getSession(req.params.id);
    if (!session || session.userId !== user.id) {
      res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
      return;
    }

    const { message, roleOverride } = req.body as {
      message?: string;
      roleOverride?: TeachingRole;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Pusta wiadomość.' });
      return;
    }

    if (roleOverride && ['lecturer', 'tutor'].includes(roleOverride)) {
      session.activeRole = roleOverride;
    }

    const userMsg = {
      id: uuidv4(),
      sender: 'user' as const,
      roleAtTime: session.activeRole,
      text: message.trim(),
      createdAt: new Date().toISOString(),
    };

    const { aiMessage, modelUsed } = await continueSessionChat({
      session,
      tier: user.subscriptionTier,
      role: session.activeRole,
      settings: user.settings,
      userMessage: userMsg.text,
      customGeminiKey: req.customGeminiKey,
    });

    session.messages.push(userMsg, aiMessage);
    session.modelUsed = modelUsed;
    session.tierUsed = user.subscriptionTier;
    session.updatedAt = new Date().toISOString();

    storage.saveSession(session);
    res.json({ session, aiMessage });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Błąd komunikacji z Gemini.';
    res.status(500).json({ error: message });
  }
});

// 11. Evaluate open-ended task answer
app.post(
  '/api/sessions/:id/tasks/:taskId/evaluate',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const session = storage.getSession(req.params.id);
      if (!session || session.userId !== user.id) {
        res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
        return;
      }

      const task = session.openTasks.find((t) => t.id === req.params.taskId);
      if (!task) {
        res.status(404).json({ error: 'Nie znaleziono zadania.' });
        return;
      }

      const { answer } = req.body as { answer?: string };
      if (!answer || !answer.trim()) {
        res.status(400).json({ error: 'Wpisz swoją odpowiedź przed sprawdzeniem.' });
        return;
      }

      const evaluation = await evaluateTaskSubmission({
        session,
        task,
        userAnswer: answer.trim(),
        tier: user.subscriptionTier,
        role: session.activeRole,
        settings: user.settings,
        customGeminiKey: req.customGeminiKey,
      });

      task.userAnswer = answer.trim();
      task.evaluation = evaluation;
      session.updatedAt = new Date().toISOString();
      storage.saveSession(session);

      res.json({ task, evaluation, session });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nie udało się ocenić zadania.';
      res.status(500).json({ error: message });
    }
  }
);

// 12. Generate more tasks & quizzes with one tap (Zero Prompt!)
app.post('/api/sessions/:id/generate-more', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const session = storage.getSession(req.params.id);
    if (!session || session.userId !== user.id) {
      res.status(404).json({ error: 'Nie znaleziono sesji nauki.' });
      return;
    }

    const { difficultyAdjustment = 'same' } = req.body as {
      difficultyAdjustment?: 'easier' | 'same' | 'harder';
    };

    const { newTasks, newQuizzes } = await generateAdditionalPractice({
      session,
      difficultyAdjustment,
      tier: user.subscriptionTier,
      customGeminiKey: req.customGeminiKey,
    });

    session.openTasks.push(...newTasks);
    session.quizzes.push(...newQuizzes);
    session.updatedAt = new Date().toISOString();
    storage.saveSession(session);

    res.json({ session, newTasksCount: newTasks.length, newQuizzesCount: newQuizzes.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Nie udało się wygenerować nowych zadań.';
    res.status(500).json({ error: message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Gemini Study Server działa na http://0.0.0.0:${PORT}`);
});
