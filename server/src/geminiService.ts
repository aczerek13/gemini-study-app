import path from 'path';
import { GoogleGenAI, Type, Part } from '@google/genai';
import { v4 as uuidv4 } from 'uuid';
import { buildGeminiPartFromFile } from './fileProcessor';
import { UPLOADS_DIR } from './storage';
import { getTierModelSpec } from './tierConfig';
import {
  ChatMessage,
  Flashcard,
  LevelAnalysis,
  OpenTask,
  OpenTaskEvaluation,
  QuizQuestion,
  StudyModule,
  StudySession,
  SubscriptionTier,
  TeachingRole,
  TeachingSettings,
  UploadedFileInfo,
} from './types';

function resolveClient(customKey?: string): GoogleGenAI {
  const apiKey = customKey || process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'Brak klucza GEMINI_API_KEY. Wklej swój klucz Google AI Studio w Ustawieniach aplikacji mobilnej lub ustaw GEMINI_API_KEY w pliku server/.env.'
    );
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('500') ||
    msg.includes('INTERNAL')
  );
}

function formatFriendlyGeminiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  ) {
    return new Error(
      'Serwery Google Gemini są chwilowo bardzo obciążone (503). Spróbuj ponownie za kilka sekund.'
    );
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new Error(
      'Osiągnięto chwilowy limit zapytań dla Twojego klucza Gemini API (429). Odczekaj chwilę i spróbuj ponownie.'
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry(
  ai: GoogleGenAI,
  request: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxAttempts = 3
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(request);
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err) || attempt === maxAttempts) {
        break;
      }
      await sleep(attempt * 1500);
    }
  }
  throw formatFriendlyGeminiError(lastErr);
}

function getPersonaInstruction(role: TeachingRole, settings: TeachingSettings): string {
  const detailHint =
    settings.detailLevel === 'concise'
      ? 'Pisz zwięźle i konkretnie, skupiając się na najważniejszych punktach.'
      : settings.detailLevel === 'deep'
      ? 'Wchodź głęboko w szczegóły, podawaj wyprowadzenia, kontekst i niuanse.'
      : 'Zachowaj świetny balans między przystępnością a precyzją merytoryczną.';

  const styleHint =
    settings.difficultyPreference === 'exam_focus'
      ? 'Zwracaj szczególną uwagę na typowe pułapki egzaminacyjne i kryteria oceniania.'
      : settings.difficultyPreference === 'gentle'
      ? 'Tłumacz bardzo łagodnie, od podstaw, używając prostych analogii z życia codziennego.'
      : 'Dopasowuj poziom trudności adaptacyjnie do wykrytego zakresu materiału.';

  if (role === 'lecturer') {
    return `Pełnisz rolę WYKŁADOWCY AKADEMICKIEGO (tryb: Wykładowca).
Twoje zadania:
- Prowadzisz klarowny, uporządkowany wykład po polsku na podstawie dostarczonego materiału.
- Dzielisz wiedzę na logiczne sekcje (definicje, intuicja, wzory/zasady, przykłady zastosowania, podsumowanie).
- Tłumaczysz pełny obraz zagadnienia zanim przejdziesz dalej, podajesz rozwiązane przykłady krok po kroku.
${detailHint}
${styleHint}`;
  }

  return `Pełnisz rolę OSOBISTEGO KOREPETYTORA 1-na-1 (tryb: Korepetytor).
Twoje zadania:
- Uczysz metodą sokratejską i aktywną po polsku na podstawie dostarczonego materiału.
- Nie podajesz wszystkiego na tacy jak suchy podręcznik: tłumaczysz kluczową myśl w krótkim kroku, a następnie zadajesz studentowi jedno trafne pytanie naprowadzające lub mini-ćwiczenie, by sprawdzić zrozumienie.
- Gdy uczeń błądzi, dajesz wskazówki i naprowadzasz zamiast od razu zdradzać gotowiec (chyba że wprost o to poprosi).
- Chwalisz za dobre rozumowanie i budujesz pewność siebie.
${detailHint}
${styleHint}`;
}

export async function analyzeFileAndStartSession(params: {
  userId: string;
  tier: SubscriptionTier;
  role: TeachingRole;
  settings: TeachingSettings;
  fileInfo: UploadedFileInfo;
  customGeminiKey?: string;
}): Promise<StudySession> {
  const ai = resolveClient(params.customGeminiKey);
  const tierSpec = getTierModelSpec(params.tier);
  const fullFilePath = path.join(UPLOADS_DIR, params.fileInfo.storedFileName);

  const filePart: Part = await buildGeminiPartFromFile(
    fullFilePath,
    params.fileInfo.originalName,
    params.fileInfo.mimeType
  );

  const personaPrompt = getPersonaInstruction(params.role, params.settings);

  const promptText = `Użytkownik wrzucił plik "${params.fileInfo.originalName}" bez wpisywania żadnego promptu.
Przeanalizuj dokładnie cały materiał z pliku (tekst, wzory, wykresy, zdjęcia notatek, slajdy lub kod) i automatycznie przygotuj kompletną, interaktywną sesję nauki po polsku.

Wymagania dla wygenerowanej sesji:
1. Rozpoznaj temat, przedmiot oraz dokładny poziom edukacyjny i zakres materiału (levelAnalysis).
2. Ułóż logiczny plan nauki podzielony na 3-5 modułów (studyPlan).
3. Przygotuj wiadomość otwierającą sesję (initialMessage) w swojej aktywnej roli:
   - Jeśli jesteś WYKŁADOWCĄ: przeprowadź od razu świetny, przejrzysty wykład wprowadzający obejmujący najważniejszą wiedzę z wrzuconego pliku (z nagłówkami, wyjaśnieniem pojęć i przykładem).
   - Jeśli jesteś KOREPETYTOREM: krótko przywitaj ucznia, podsumuj w 3-4 zdaniach co ciekawego znalazłeś w pliku i na jakim to jest poziomie, krótko wyjaśnij pierwszy fundament i od razu zadaj pierwsze angażujące pytanie naprowadzające, aby rozpocząć wspólną naukę!
4. Stwórz dokładnie ${tierSpec.quizCount} pytań quizowych jednokrotnego wyboru (4 opcje odpowiedzi, correctIndex 0-3, z wyjaśnieniem).
5. Stwórz dokładnie ${tierSpec.taskCount} autorskich zadań otwartych/praktycznych dopasowanych do poziomu pliku (z podpowiedzią i kluczowymi punktami rozwiązania).
6. Stwórz dokładnie ${tierSpec.flashcardCount} fiszek (przód / tył) do szybkiej powtórki najważniejszych pojęć lub wzorów.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Krótki, chwytliwy tytuł sesji nauki po polsku' },
      subject: { type: Type.STRING, description: 'Nazwa przedmiotu / dziedziny (np. Fizyka, Analiza Matematyczna, Biologia, Programowanie)' },
      levelAnalysis: {
        type: Type.OBJECT,
        properties: {
          educationStage: { type: Type.STRING, description: 'Wykryty etap edukacji, np. Liceum - poziom rozszerzony, Studia I stopnia' },
          difficultyScore: { type: Type.INTEGER, description: 'Ocena trudności od 1 do 10' },
          estimatedMinutes: { type: Type.INTEGER, description: 'Szacowany czas nauki w minutach' },
          scopeSummary: { type: Type.STRING, description: 'Zwięzłe podsumowanie zakresu materiału z pliku (2-3 zdania)' },
          prerequisites: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Wymagana wiedza wstępna (2-4 punkty)',
          },
          keyTopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Główne pojęcia wykryte w pliku (4-7 haseł)',
          },
        },
        required: [
          'educationStage',
          'difficultyScore',
          'estimatedMinutes',
          'scopeSummary',
          'prerequisites',
          'keyTopics',
        ],
      },
      studyPlan: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            importance: { type: Type.STRING, enum: ['high', 'medium', 'foundational'] },
          },
          required: ['title', 'summary', 'importance'],
        },
      },
      initialMessage: {
        type: Type.STRING,
        description: 'Pierwsza wypowiedź AI rozpoczynająca sesję (sformatowana czytelnie w Markdown/tekście)',
      },
      quizzes: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            topic: { type: Type.STRING },
          },
          required: ['question', 'options', 'correctIndex', 'explanation', 'topic'],
        },
      },
      openTasks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
            problem: { type: Type.STRING },
            hint: { type: Type.STRING },
            expectedKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'difficulty', 'problem', 'hint', 'expectedKeyPoints'],
        },
      },
      flashcards: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING },
            back: { type: Type.STRING },
          },
          required: ['front', 'back'],
        },
      },
    },
    required: [
      'title',
      'subject',
      'levelAnalysis',
      'studyPlan',
      'initialMessage',
      'quizzes',
      'openTasks',
      'flashcards',
    ],
  };

  let rawText = '';
  let usedModel = tierSpec.modelId;
  try {
    const response = await generateWithRetry(ai, {
      model: tierSpec.modelId,
      contents: [{ role: 'user', parts: [filePart, { text: promptText }] }],
      config: {
        systemInstruction: personaPrompt,
        responseMimeType: 'application/json',
        responseSchema,
        thinkingConfig: { thinkingLevel: tierSpec.thinkingLevel },
      },
    });
    rawText = response.text || '{}';
  } catch (err) {
    // Only retry without thinkingConfig on non-503/429 config errors
    if (isTransientGeminiError(err)) {
      throw err;
    }
    usedModel = 'gemini-3.8-flash';
    const fallbackResponse = await generateWithRetry(ai, {
      model: usedModel,
      contents: [{ role: 'user', parts: [filePart, { text: promptText }] }],
      config: {
        systemInstruction: personaPrompt,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });
    rawText = fallbackResponse.text || '{}';
  }

  const parsed = JSON.parse(rawText) as {
    title: string;
    subject: string;
    levelAnalysis: LevelAnalysis;
    studyPlan: Array<Omit<StudyModule, 'id'>>;
    initialMessage: string;
    quizzes: Array<Omit<QuizQuestion, 'id'>>;
    openTasks: Array<Omit<OpenTask, 'id'>>;
    flashcards: Array<Omit<Flashcard, 'id'>>;
  };

  const now = new Date().toISOString();

  const session: StudySession = {
    id: uuidv4(),
    userId: params.userId,
    title: parsed.title || params.fileInfo.originalName,
    subject: parsed.subject || 'Materiał edukacyjny',
    activeRole: params.role,
    tierUsed: params.tier,
    modelUsed: usedModel,
    file: params.fileInfo,
    levelAnalysis: parsed.levelAnalysis,
    studyPlan: (parsed.studyPlan || []).map((m) => ({ ...m, id: uuidv4() })),
    quizzes: (parsed.quizzes || []).map((q) => ({
      ...q,
      id: uuidv4(),
      correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex || 0)),
    })),
    openTasks: (parsed.openTasks || []).map((t) => ({ ...t, id: uuidv4() })),
    flashcards: (parsed.flashcards || []).map((f) => ({ ...f, id: uuidv4(), mastered: false })),
    messages: [
      {
        id: uuidv4(),
        sender: 'ai',
        roleAtTime: params.role,
        text: parsed.initialMessage,
        modelUsed: tierSpec.modelId,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return session;
}

export async function continueSessionChat(params: {
  session: StudySession;
  tier: SubscriptionTier;
  role: TeachingRole;
  settings: TeachingSettings;
  userMessage: string;
  customGeminiKey?: string;
}): Promise<{ aiMessage: ChatMessage; modelUsed: string }> {
  const ai = resolveClient(params.customGeminiKey);
  const tierSpec = getTierModelSpec(params.tier);
  const fullFilePath = path.join(UPLOADS_DIR, params.session.file.storedFileName);
  const filePart = await buildGeminiPartFromFile(
    fullFilePath,
    params.session.file.originalName,
    params.session.file.mimeType
  );

  const personaPrompt = `${getPersonaInstruction(params.role, params.settings)}
Kontekst sesji:
- Przedmiot: ${params.session.subject}
- Tytuł: ${params.session.title}
- Wykryty poziom: ${params.session.levelAnalysis.educationStage}
Zawsze opieraj się na przesłanym pliku oraz dotychczasowej rozmowie. Odpowiadaj po polsku.`;

  const recentHistory = params.session.messages.slice(-12);
  const contents: Array<{ role: 'user' | 'model'; parts: Part[] }> = [
    {
      role: 'user',
      parts: [
        filePart,
        {
          text: `Oto mój materiał do nauki ("${params.session.file.originalName}"). Rozpocznijmy sesję w trybie ${
            params.role === 'lecturer' ? 'Wykładowcy' : 'Korepetytora'
          }.`,
        },
      ],
    },
  ];

  for (const msg of recentHistory) {
    contents.push({
      role: msg.sender === 'ai' ? 'model' : 'user',
      parts: [{ text: msg.text }],
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: params.userMessage }],
  });

  const response = await generateWithRetry(ai, {
    model: tierSpec.modelId,
    contents,
    config: {
      systemInstruction: personaPrompt,
    },
  });

  const aiMessage: ChatMessage = {
    id: uuidv4(),
    sender: 'ai',
    roleAtTime: params.role,
    text: response.text || 'Przepraszam, nie udało się wygenerować odpowiedzi.',
    modelUsed: tierSpec.modelId,
    createdAt: new Date().toISOString(),
  };

  return { aiMessage, modelUsed: tierSpec.modelId };
}

export async function evaluateTaskSubmission(params: {
  session: StudySession;
  task: OpenTask;
  userAnswer: string;
  tier: SubscriptionTier;
  role: TeachingRole;
  settings: TeachingSettings;
  customGeminiKey?: string;
}): Promise<OpenTaskEvaluation> {
  const ai = resolveClient(params.customGeminiKey);
  const tierSpec = getTierModelSpec(params.tier);
  const personaPrompt = getPersonaInstruction(params.role, params.settings);

  const evalSchema = {
    type: Type.OBJECT,
    properties: {
      score: { type: Type.INTEGER, description: 'Wynik punktowy od 0 do 100' },
      verdict: { type: Type.STRING, enum: ['correct', 'partial', 'needs_work'] },
      feedback: {
        type: Type.STRING,
        description:
          'Szczegółowa informacja zwrotna napisana w stylu wybranej roli (Wykładowca = dokładne omówienie akademickie; Korepetytor = pochwała za dobre kroki i naprowadzenie na poprawę błędów)',
      },
      modelSolutionHint: {
        type: Type.STRING,
        description: 'Wzorcowy tok rozumowania lub następny krok do wykonania',
      },
    },
    required: ['score', 'verdict', 'feedback', 'modelSolutionHint'],
  };

  const prompt = `Oceń odpowiedź ucznia na zadanie z sesji "${params.session.title}" (${params.session.subject}).

Zadanie: ${params.task.title}
Treść polecenia: ${params.task.problem}
Oczekiwane kluczowe elementy: ${params.task.expectedKeyPoints.join('; ')}

Odpowiedź ucznia:
"""
${params.userAnswer}
"""

Oceń rzetelnie i życzliwie po polsku.`;

  const response = await generateWithRetry(ai, {
    model: tierSpec.modelId,
    contents: prompt,
    config: {
      systemInstruction: personaPrompt,
      responseMimeType: 'application/json',
      responseSchema: evalSchema,
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Omit<OpenTaskEvaluation, 'evaluatedAt'>;

  return {
    score: Math.max(0, Math.min(100, parsed.score ?? 0)),
    verdict: parsed.verdict || 'partial',
    feedback: parsed.feedback || 'Sprawdzono odpowiedź.',
    modelSolutionHint: parsed.modelSolutionHint || '',
    evaluatedAt: new Date().toISOString(),
  };
}

export async function generateAdditionalPractice(params: {
  session: StudySession;
  difficultyAdjustment: 'easier' | 'same' | 'harder';
  tier: SubscriptionTier;
  customGeminiKey?: string;
}): Promise<{ newTasks: OpenTask[]; newQuizzes: QuizQuestion[] }> {
  const ai = resolveClient(params.customGeminiKey);
  const tierSpec = getTierModelSpec(params.tier);
  const fullFilePath = path.join(UPLOADS_DIR, params.session.file.storedFileName);
  const filePart = await buildGeminiPartFromFile(
    fullFilePath,
    params.session.file.originalName,
    params.session.file.mimeType
  );

  const diffDesc =
    params.difficultyAdjustment === 'easier'
      ? 'nieco ŁATWIEJSZYM i bardziej podstawowym (rozgrzewkowym)'
      : params.difficultyAdjustment === 'harder'
      ? 'TRUDNIEJSZYM, przekrojowym i bardziej wymagającym (egzaminacyjnym)'
      : 'podobnym do wykrytego poziomu materiału';

  const existingTitles = params.session.openTasks.map((t) => t.title).join(', ');

  const schema = {
    type: Type.OBJECT,
    properties: {
      openTasks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
            problem: { type: Type.STRING },
            hint: { type: Type.STRING },
            expectedKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'difficulty', 'problem', 'hint', 'expectedKeyPoints'],
        },
      },
      quizzes: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            topic: { type: Type.STRING },
          },
          required: ['question', 'options', 'correctIndex', 'explanation', 'topic'],
        },
      },
    },
    required: ['openTasks', 'quizzes'],
  };

  const response = await generateWithRetry(ai, {
    model: tierSpec.modelId,
    contents: [
      {
        role: 'user',
        parts: [
          filePart,
          {
            text: `Wygeneruj po polsku nową porcję ćwiczeń na poziomie ${diffDesc}:
- 2 nowe zadania otwarte (inne niż dotychczasowe: ${existingTitles})
- 3 nowe pytania quizowe (4 opcje odpowiedzi).`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    openTasks: Array<Omit<OpenTask, 'id'>>;
    quizzes: Array<Omit<QuizQuestion, 'id'>>;
  };

  return {
    newTasks: (parsed.openTasks || []).map((t) => ({ ...t, id: uuidv4() })),
    newQuizzes: (parsed.quizzes || []).map((q) => ({
      ...q,
      id: uuidv4(),
      correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex || 0)),
    })),
  };
}
