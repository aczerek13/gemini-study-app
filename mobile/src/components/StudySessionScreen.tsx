import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../api';
import { colors } from '../theme';
import { StudyModule, StudySession, TeachingRole } from '../types';
import { RichMathText } from './RichMathText';

interface StudySessionScreenProps {
  session: StudySession;
  onBack: () => void;
  onSessionUpdated: (updated: StudySession) => void;
}

type SessionTab = 'classroom' | 'tasks' | 'quiz' | 'flashcards';

const QUICK_CHIPS_LECTURER = [
  '📖 Wytłumacz to prościej na analogii',
  '🧪 Pokaż rozwiązany przykład krok po kroku',
  '📌 Podsumuj najważniejsze wzory i definicje',
  '🎯 Na co uważać na egzaminie z tego tematu?',
];

const QUICK_CHIPS_TUTOR = [
  '❓ Zadaj mi kolejne pytanie sprawdzające',
  '💡 Daj mi małą wskazówkę, nie gotową odpowiedź',
  '🧩 Rozbijmy ten temat na mniejsze kroki',
  '✅ Sprawdź, czy dobrze to rozumiem',
];

export function StudySessionScreen({
  session,
  onBack,
  onSessionUpdated,
}: StudySessionScreenProps) {
  const [activeTab, setActiveTab] = useState<SessionTab>('classroom');
  const [showAnalysisDetails, setShowAnalysisDetails] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [roleSwitching, setRoleSwitching] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Open Tasks state
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    session.openTasks.forEach((t) => {
      if (t.userAnswer) initial[t.id] = t.userAnswer;
    });
    return initial;
  });
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [evaluatingTaskId, setEvaluatingTaskId] = useState<string | null>(null);
  const [generatingMore, setGeneratingMore] = useState(false);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Flashcards state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});

  const chatScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const isLecturer = session.activeRole === 'lecturer';
  const roleAccent = isLecturer ? colors.lecturer : colors.tutor;
  const roleSoft = isLecturer ? colors.lecturerSoft : colors.tutorSoft;

  const handleToggleRole = async (newRole: TeachingRole) => {
    if (newRole === session.activeRole || roleSwitching) return;
    setRoleSwitching(true);
    setErrorBanner(null);
    try {
      const { session: updated } = await api.switchSessionRole(session.id, newRole, true);
      onSessionUpdated(updated);
      setActiveTab('classroom');
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 200);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Błąd przełączania trybu.');
    } finally {
      setRoleSwitching(false);
    }
  };

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || chatLoading) return;
    setChatInput('');
    setChatLoading(true);
    setErrorBanner(null);
    try {
      const { session: updated } = await api.sendChatMessage(session.id, clean);
      onSessionUpdated(updated);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 200);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Błąd odpowiedzi AI.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleModuleTap = (mod: StudyModule) => {
    const autoAction =
      session.activeRole === 'lecturer'
        ? `Przeprowadź teraz przejrzysty wykład z modułu: "${mod.title}" (${mod.summary}).`
        : `Przećwiczmy wspólnie moduł: "${mod.title}". Wyjaśnij krótko fundament i zadaj mi pytanie naprowadzające.`;
    sendMessage(autoAction);
  };

  const handleEvaluateTask = async (taskId: string) => {
    const draft = (taskDrafts[taskId] || '').trim();
    if (!draft) {
      setErrorBanner('Wpisz swoje rozwiązanie przed sprawdzeniem.');
      return;
    }
    setEvaluatingTaskId(taskId);
    setErrorBanner(null);
    try {
      const { session: updated } = await api.evaluateTask(session.id, taskId, draft);
      onSessionUpdated(updated);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Nie udało się ocenić zadania.');
    } finally {
      setEvaluatingTaskId(null);
    }
  };

  const handleGenerateMore = async (diff: 'easier' | 'same' | 'harder') => {
    if (generatingMore) return;
    setGeneratingMore(true);
    setErrorBanner(null);
    try {
      const { session: updated } = await api.generateMorePractice(session.id, diff);
      onSessionUpdated(updated);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Nie udało się stworzyć nowych zadań.');
    } finally {
      setGeneratingMore(false);
    }
  };

  const quizCorrectCount = session.quizzes.filter(
    (q) => quizAnswers[q.id] !== undefined && quizAnswers[q.id] === q.correctIndex
  ).length;
  const quizAnsweredCount = Object.keys(quizAnswers).length;

  const currentCard = session.flashcards[cardIndex] || null;
  const masteredCount = Object.values(masteredIds).filter(Boolean).length;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Session Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Wróć</Text>
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerSubject} numberOfLines={1}>
            {session.subject} • {session.modelUsed}
          </Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {session.title}
          </Text>
        </View>

        {/* Instant Role Switcher Pill */}
        <View style={styles.roleToggleWrap}>
          {roleSwitching ? (
            <ActivityIndicator size="small" color={roleAccent} style={{ paddingHorizontal: 14 }} />
          ) : (
            <>
              <TouchableOpacity
                style={[
                  styles.roleToggleBtn,
                  isLecturer && { backgroundColor: colors.lecturerSoft, borderColor: colors.lecturer },
                ]}
                onPress={() => handleToggleRole('lecturer')}
              >
                <Text
                  style={[
                    styles.roleToggleText,
                    isLecturer && { color: colors.lecturer, fontWeight: '800' },
                  ]}
                >
                  🎓 Wykład
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.roleToggleBtn,
                  !isLecturer && { backgroundColor: colors.tutorSoft, borderColor: colors.tutor },
                ]}
                onPress={() => handleToggleRole('tutor')}
              >
                <Text
                  style={[
                    styles.roleToggleText,
                    !isLecturer && { color: colors.tutor, fontWeight: '800' },
                  ]}
                >
                  🧠 Korepetytor
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* Navigation Tabs */}
      <View style={styles.tabBar}>
        {(
          [
            ['classroom', isLecturer ? '🎓 Wykład' : '🧠 Sesja'],
            ['tasks', `📝 Zadania (${session.openTasks.length})`],
            ['quiz', `❓ Quiz (${session.quizzes.length})`],
            ['flashcards', `🗂️ Fiszki (${session.flashcards.length})`],
          ] as const
        ).map(([tabKey, label]) => {
          const active = activeTab === tabKey;
          return (
            <TouchableOpacity
              key={tabKey}
              style={[styles.tabItem, active && { borderBottomColor: roleAccent }]}
              onPress={() => setActiveTab(tabKey)}
            >
              <Text style={[styles.tabLabel, active && { color: colors.text, fontWeight: '800' }]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {errorBanner && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>⚠️ {errorBanner}</Text>
          <TouchableOpacity onPress={() => setErrorBanner(null)}>
            <Text style={styles.errorClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* TAB 1: CLASSROOM (Level Analysis + Modules + AI Lecturer / Tutor Conversation) */}
      {activeTab === 'classroom' && (
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={chatScrollRef}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Automatic Scope & Level Analysis Card */}
            <View style={styles.analysisCard}>
              <TouchableOpacity
                style={styles.analysisHeaderRow}
                onPress={() => setShowAnalysisDetails((v) => !v)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.analysisLabel}>
                    📊 ANALIZA ZAKRESU: {session.levelAnalysis.educationStage.toUpperCase()}
                  </Text>
                  <Text style={styles.analysisMeta}>
                    Trudność: {session.levelAnalysis.difficultyScore}/10 • Czas nauki: ~
                    {session.levelAnalysis.estimatedMinutes} min • Plik: {session.file.originalName}
                  </Text>
                </View>
                <Text style={styles.collapseIcon}>{showAnalysisDetails ? '▲' : '▼'}</Text>
              </TouchableOpacity>

              {showAnalysisDetails && (
                <View style={styles.analysisBody}>
                  <RichMathText text={session.levelAnalysis.scopeSummary} style={styles.scopeText} />

                  <View style={styles.tagsWrap}>
                    {session.levelAnalysis.keyTopics.map((topic, idx) => (
                      <View key={idx} style={styles.topicChip}>
                        <Text style={styles.topicChipText}>#{topic}</Text>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.planSectionTitle}>
                    🗺️ Plan nauki (kliknij moduł, aby od razu go omówić bez pisania promptu):
                  </Text>
                  {session.studyPlan.map((mod, i) => (
                    <TouchableOpacity
                      key={mod.id}
                      style={styles.moduleRow}
                      onPress={() => handleModuleTap(mod)}
                      disabled={chatLoading}
                    >
                      <View style={styles.moduleIndex}>
                        <Text style={styles.moduleIndexText}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <RichMathText text={mod.title} style={styles.moduleTitle} />
                        <RichMathText text={mod.summary} style={styles.moduleSummary} />
                      </View>
                      <Text style={[styles.modulePlay, { color: roleAccent }]}>Start →</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* AI & Student Conversation Stream */}
            {session.messages.map((msg) => {
              const fromAi = msg.sender === 'ai';
              const msgIsLecturer = msg.roleAtTime === 'lecturer';
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.messageBubble,
                    fromAi ? styles.aiBubble : styles.userBubble,
                    fromAi && {
                      borderColor: msgIsLecturer ? colors.lecturer : colors.tutor,
                    },
                  ]}
                >
                  {fromAi && (
                    <View style={styles.aiBubbleHeader}>
                      <Text
                        style={[
                          styles.aiRoleTag,
                          { color: msgIsLecturer ? colors.lecturer : colors.tutor },
                        ]}
                      >
                        {msgIsLecturer ? '🎓 WYKŁADOWCA AI' : '🧠 KOREPETYTOR AI'}
                      </Text>
                      {msg.modelUsed && (
                        <Text style={styles.aiModelTag}>{msg.modelUsed}</Text>
                      )}
                    </View>
                  )}
                  <RichMathText text={msg.text} style={styles.messageText} />
                </View>
              );
            })}

            {chatLoading && (
              <View style={[styles.messageBubble, styles.aiBubble, { borderColor: roleAccent }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator size="small" color={roleAccent} />
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                    {isLecturer
                      ? 'Wykładowca opracowuje kolejną część wykładu...'
                      : 'Korepetytor analizuje Twoją odpowiedź...'}
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Zero-Prompt Quick Steering Chips + Optional Chat Input */}
          <View style={styles.composerArea}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickChipsRow}
            >
              {(isLecturer ? QUICK_CHIPS_LECTURER : QUICK_CHIPS_TUTOR).map((chip) => (
                <TouchableOpacity
                  key={chip}
                  style={[styles.quickChip, { backgroundColor: roleSoft, borderColor: roleAccent }]}
                  disabled={chatLoading}
                  onPress={() => sendMessage(chip)}
                >
                  <Text style={styles.quickChipText}>{chip}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.chatInput}
                value={chatInput}
                onChangeText={setChatInput}
                placeholder={
                  isLecturer
                    ? 'Dopytaj Wykładowcę o fragment materiału...'
                    : 'Odpowiedz Korepetytorowi lub poproś o podpowiedź...'
                }
                placeholderTextColor={colors.textMuted}
                multiline
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: roleAccent },
                  (!chatInput.trim() || chatLoading) && { opacity: 0.45 },
                ]}
                disabled={!chatInput.trim() || chatLoading}
                onPress={() => sendMessage(chatInput)}
              >
                <Text style={styles.sendBtnText}>Wyślij</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* TAB 2: OPEN TASKS CREATED AUTOMATICALLY BY AI */}
      {activeTab === 'tasks' && (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.tabIntroText}>
            AI utworzyło te zadania specjalnie na podstawie Twojego pliku (poziom:{' '}
            {session.levelAnalysis.educationStage}). Rozwiąż je i kliknij „Sprawdź z AI”, aby
            otrzymać ocenę i wskazówki!
          </Text>

          {session.openTasks.map((task, idx) => {
            const diffColor =
              task.difficulty === 'easy'
                ? colors.success
                : task.difficulty === 'hard'
                ? colors.danger
                : colors.warning;
            const diffLabel =
              task.difficulty === 'easy'
                ? 'ŁATWE'
                : task.difficulty === 'hard'
                ? 'TRUDNE'
                : 'ŚREDNIE';
            const isEvaluating = evaluatingTaskId === task.id;

            return (
              <View key={task.id} style={styles.taskCard}>
                <View style={styles.taskHeaderRow}>
                  <Text style={styles.taskNumber}>ZADANIE {idx + 1}</Text>
                  <View style={[styles.diffBadge, { borderColor: diffColor }]}>
                    <Text style={[styles.diffBadgeText, { color: diffColor }]}>{diffLabel}</Text>
                  </View>
                </View>

                <Text style={styles.taskTitle}>{task.title}</Text>
                <RichMathText text={task.problem} style={styles.taskProblem} />

                <TouchableOpacity
                  style={styles.hintToggle}
                  onPress={() =>
                    setRevealedHints((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                  }
                >
                  <Text style={styles.hintToggleText}>
                    {revealedHints[task.id] ? '💡 Ukryj wskazówkę' : '💡 Pokaż wskazówkę od AI'}
                  </Text>
                </TouchableOpacity>

                {revealedHints[task.id] && (
                  <View style={styles.hintBox}>
                    <RichMathText text={task.hint} style={styles.hintText} />
                  </View>
                )}

                <TextInput
                  style={styles.taskAnswerInput}
                  multiline
                  placeholder="Wpisz swoje rozwiązanie, tok rozumowania lub odpowiedź..."
                  placeholderTextColor={colors.textMuted}
                  value={taskDrafts[task.id] ?? ''}
                  onChangeText={(val) => setTaskDrafts((prev) => ({ ...prev, [task.id]: val }))}
                />

                <TouchableOpacity
                  style={styles.evaluateBtn}
                  disabled={isEvaluating}
                  onPress={() => handleEvaluateTask(task.id)}
                >
                  {isEvaluating ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.evaluateBtnText}>
                      ✅ Sprawdź odpowiedź ({isLecturer ? 'Wykładowca' : 'Korepetytor'})
                    </Text>
                  )}
                </TouchableOpacity>

                {task.evaluation && (
                  <View
                    style={[
                      styles.evalBox,
                      {
                        borderColor:
                          task.evaluation.verdict === 'correct'
                            ? colors.success
                            : task.evaluation.verdict === 'partial'
                            ? colors.warning
                            : colors.danger,
                      },
                    ]}
                  >
                    <View style={styles.evalTopRow}>
                      <Text style={styles.evalVerdict}>
                        {task.evaluation.verdict === 'correct'
                          ? '🎉 Świetnie rozwiązane!'
                          : task.evaluation.verdict === 'partial'
                          ? '👍 Dobry kierunek (częściowo poprawnie)'
                          : '🔧 Wymaga poprawy'}
                      </Text>
                      <Text style={styles.evalScore}>{task.evaluation.score}/100 pkt</Text>
                    </View>
                    <RichMathText text={task.evaluation.feedback} style={styles.evalFeedback} />
                    {Boolean(task.evaluation.modelSolutionHint) && (
                      <RichMathText
                        text={`👉 **Wskazówka / wzorzec:** ${task.evaluation.modelSolutionHint}`}
                        style={styles.evalModelHint}
                      />
                    )}
                  </View>
                )}
              </View>
            );
          })}

          {/* One-Tap Zero-Prompt Task Generator */}
          <View style={styles.morePracticeCard}>
            <Text style={styles.morePracticeTitle}>
              Potrzebujesz więcej praktyki? Wygeneruj nowe zadania jednym kliknięciem:
            </Text>
            {generatingMore ? (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator color={colors.primaryBright} />
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 6 }}>
                  Gemini tworzy nowe zadania i pytania quizowe...
                </Text>
              </View>
            ) : (
              <View style={styles.moreButtonsRow}>
                <TouchableOpacity
                  style={styles.moreBtn}
                  onPress={() => handleGenerateMore('easier')}
                >
                  <Text style={styles.moreBtnText}>🌱 Łatwiejsze</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.moreBtn}
                  onPress={() => handleGenerateMore('same')}
                >
                  <Text style={styles.moreBtnText}>➕ Kolejne</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.moreBtn}
                  onPress={() => handleGenerateMore('harder')}
                >
                  <Text style={styles.moreBtnText}>🔥 Trudniejsze</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {/* TAB 3: INTERACTIVE QUIZ ABCD */}
      {activeTab === 'quiz' && (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.quizSummaryBar}>
            <Text style={styles.quizSummaryText}>
              Wynik: {quizCorrectCount} / {session.quizzes.length} poprawnych (odpowiedziano:{' '}
              {quizAnsweredCount})
            </Text>
            {quizAnsweredCount > 0 && (
              <TouchableOpacity onPress={() => setQuizAnswers({})}>
                <Text style={styles.resetQuizText}>Resetuj quiz</Text>
              </TouchableOpacity>
            )}
          </View>

          {session.quizzes.map((q, qIdx) => {
            const picked = quizAnswers[q.id];
            const answered = picked !== undefined;
            return (
              <View key={q.id} style={styles.quizCard}>
                <Text style={styles.quizTopic}>
                  PYTANIE {qIdx + 1} • {q.topic.toUpperCase()}
                </Text>
                <RichMathText text={q.question} style={styles.quizQuestion} />

                {q.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === q.correctIndex;
                  const isPicked = picked === optIdx;

                  let borderColor = colors.border;
                  let bg = colors.surfaceElevated;
                  if (answered) {
                    if (isCorrect) {
                      borderColor = colors.success;
                      bg = colors.successSoft;
                    } else if (isPicked && !isCorrect) {
                      borderColor = colors.danger;
                      bg = colors.dangerSoft;
                    }
                  }

                  return (
                    <TouchableOpacity
                      key={optIdx}
                      style={[styles.quizOption, { borderColor, backgroundColor: bg }]}
                      disabled={answered}
                      onPress={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                    >
                      <Text style={styles.quizOptionLetter}>
                        {String.fromCharCode(65 + optIdx)}.
                      </Text>
                      <View style={{ flex: 1 }}>
                        <RichMathText text={opt} style={styles.quizOptionText} />
                      </View>
                    </TouchableOpacity>
                  );
                })}

                {answered && (
                  <View style={styles.quizExplanationBox}>
                    <RichMathText text={`💡 ${q.explanation}`} style={styles.quizExplanationText} />
                  </View>
                )}
              </View>
            );
          })}

          <TouchableOpacity
            style={styles.generateMoreQuizBtn}
            disabled={generatingMore}
            onPress={() => handleGenerateMore('same')}
          >
            {generatingMore ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.generateMoreQuizText}>➕ Wygeneruj kolejne pytania z pliku</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* TAB 4: FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.tabIntroText}>
            Opanowane fiszki: {masteredCount} / {session.flashcards.length}. Dotknij karty, aby ją
            odwrócić!
          </Text>

          {currentCard ? (
            <View style={styles.flashcardWrapper}>
              <TouchableOpacity
                activeOpacity={0.9}
                style={[
                  styles.flashcardBox,
                  cardFlipped && { borderColor: colors.primaryBright, backgroundColor: colors.surfaceElevated },
                ]}
                onPress={() => setCardFlipped((v) => !v)}
              >
                <Text style={styles.flashcardSideTag}>
                  {cardFlipped ? 'ODPOWIEDŹ / DEFINICJA' : 'POJĘCIE / PYTANIE'} (Karta{' '}
                  {cardIndex + 1} z {session.flashcards.length})
                </Text>
                <View style={styles.flashcardContentWrap}>
                  <RichMathText
                    text={cardFlipped ? currentCard.back : currentCard.front}
                    style={styles.flashcardMainText}
                  />
                </View>
                <Text style={styles.flashcardTapHint}>👆 Dotknij karty, aby odwrócić</Text>
              </TouchableOpacity>

              <View style={styles.flashcardControls}>
                <TouchableOpacity
                  style={styles.flashNavBtn}
                  onPress={() => {
                    setCardFlipped(false);
                    setCardIndex((prev) =>
                      prev > 0 ? prev - 1 : session.flashcards.length - 1
                    );
                  }}
                >
                  <Text style={styles.flashNavText}>← Poprzednia</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.masterBtn,
                    masteredIds[currentCard.id] && {
                      backgroundColor: colors.successSoft,
                      borderColor: colors.success,
                    },
                  ]}
                  onPress={() => {
                    setMasteredIds((prev) => ({
                      ...prev,
                      [currentCard.id]: !prev[currentCard.id],
                    }));
                  }}
                >
                  <Text
                    style={[
                      styles.masterBtnText,
                      masteredIds[currentCard.id] && { color: colors.success },
                    ]}
                  >
                    {masteredIds[currentCard.id] ? '✓ Opanowane' : 'Oznacz: Umiem'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.flashNavBtn}
                  onPress={() => {
                    setCardFlipped(false);
                    setCardIndex((prev) => (prev + 1) % session.flashcards.length);
                  }}
                >
                  <Text style={styles.flashNavText}>Następna →</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
              Brak fiszek w tej sesji.
            </Text>
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 8,
  },
  backBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 9,
  },
  backBtnText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 12,
  },
  headerCenter: {
    flex: 1,
  },
  headerSubject: {
    color: colors.primaryBright,
    fontSize: 10,
    fontWeight: '700',
  },
  headerTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  roleToggleWrap: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 2,
    gap: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  roleToggleText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderBottomWidth: 1,
    borderBottomColor: colors.danger,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorBannerText: {
    color: '#FCA5A5',
    fontSize: 12,
    flex: 1,
  },
  errorClose: {
    color: '#FCA5A5',
    fontWeight: '800',
    paddingLeft: 10,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  analysisCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  analysisHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  analysisLabel: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  analysisMeta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  collapseIcon: {
    color: colors.textMuted,
    fontSize: 13,
    paddingLeft: 8,
  },
  analysisBody: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  scopeText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  topicChip: {
    backgroundColor: colors.surfaceSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  topicChipText: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '600',
  },
  planSectionTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    marginBottom: 7,
    gap: 10,
  },
  moduleIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleIndexText: {
    color: colors.primaryBright,
    fontWeight: '800',
    fontSize: 12,
  },
  moduleTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  moduleSummary: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  modulePlay: {
    fontSize: 12,
    fontWeight: '800',
  },
  messageBubble: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  aiBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    alignSelf: 'flex-start',
    width: '96%',
  },
  userBubble: {
    backgroundColor: colors.primary,
    alignSelf: 'flex-end',
    maxWidth: '86%',
  },
  aiBubbleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  aiRoleTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  aiModelTag: {
    color: colors.textMuted,
    fontSize: 10,
  },
  messageText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  composerArea: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  quickChipsRow: {
    gap: 8,
    paddingBottom: 8,
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickChipText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  chatInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  sendBtnText: {
    color: '#0F172A',
    fontWeight: '800',
    fontSize: 13,
  },
  tabIntroText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  taskCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  taskHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  taskNumber: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '800',
  },
  diffBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  diffBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  taskTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  taskProblem: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  hintToggle: {
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  hintToggleText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  hintBox: {
    backgroundColor: colors.warningSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  hintText: {
    color: '#FDE68A',
    fontSize: 13,
    lineHeight: 18,
  },
  taskAnswerInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    color: colors.text,
    fontSize: 14,
    minHeight: 84,
    textAlignVertical: 'top',
    marginBottom: 10,
  },
  evaluateBtn: {
    backgroundColor: colors.primary,
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  evaluateBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  evalBox: {
    marginTop: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
  },
  evalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  evalVerdict: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 13,
  },
  evalScore: {
    color: colors.primaryBright,
    fontWeight: '800',
    fontSize: 13,
  },
  evalFeedback: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  evalModelHint: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 8,
    lineHeight: 17,
  },
  morePracticeCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 4,
  },
  morePracticeTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },
  moreButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  moreBtn: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  moreBtnText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  quizSummaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  quizSummaryText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  resetQuizText: {
    color: colors.primaryBright,
    fontWeight: '700',
    fontSize: 12,
  },
  quizCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  quizTopic: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 5,
  },
  quizQuestion: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    marginBottom: 12,
  },
  quizOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1.5,
    borderRadius: 11,
    padding: 11,
    marginBottom: 8,
    gap: 8,
  },
  quizOptionLetter: {
    color: colors.primaryBright,
    fontWeight: '800',
    fontSize: 14,
  },
  quizOptionText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    flex: 1,
  },
  quizExplanationBox: {
    marginTop: 6,
    backgroundColor: colors.surfaceSoft,
    borderRadius: 10,
    padding: 10,
  },
  quizExplanationText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
  generateMoreQuizBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  generateMoreQuizText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  flashcardWrapper: {
    marginTop: 10,
  },
  flashcardBox: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 22,
    minHeight: 260,
    padding: 24,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flashcardSideTag: {
    color: colors.primaryBright,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  flashcardContentWrap: {
    width: '100%',
    marginVertical: 18,
    paddingHorizontal: 6,
  },
  flashcardMainText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 26,
  },
  flashcardTapHint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  flashcardControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    gap: 8,
  },
  flashNavBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  flashNavText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  masterBtn: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  masterBtnText: {
    color: colors.textSecondary,
    fontWeight: '700',
    fontSize: 13,
  },
});
