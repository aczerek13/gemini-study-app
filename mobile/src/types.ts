export type SubscriptionTier = 'free' | 'plus' | 'pro';

export type TeachingRole = 'lecturer' | 'tutor';

export interface TeachingSettings {
  detailLevel: 'concise' | 'balanced' | 'deep';
  difficultyPreference: 'adaptive' | 'exam_focus' | 'gentle';
}

export interface TierModelSpec {
  tier: SubscriptionTier;
  badgeName: string;
  googlePlanName: string;
  modelId: string;
  thinkingBudget: number;
  quizCount: number;
  taskCount: number;
  flashcardCount: number;
  description: string;
}

export interface UserProfile {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  picture?: string;
  subscriptionTier: SubscriptionTier;
  defaultRole: TeachingRole;
  settings: TeachingSettings;
  authMode: 'google_oauth' | 'demo_google';
  createdAt: string;
}

export interface LevelAnalysis {
  educationStage: string;
  difficultyScore: number;
  estimatedMinutes: number;
  scopeSummary: string;
  prerequisites: string[];
  keyTopics: string[];
}

export interface StudyModule {
  id: string;
  title: string;
  summary: string;
  importance: 'high' | 'medium' | 'foundational';
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
}

export interface OpenTaskEvaluation {
  score: number;
  verdict: 'correct' | 'partial' | 'needs_work';
  feedback: string;
  modelSolutionHint: string;
  evaluatedAt: string;
}

export interface OpenTask {
  id: string;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  problem: string;
  hint: string;
  expectedKeyPoints: string[];
  userAnswer?: string;
  evaluation?: OpenTaskEvaluation;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  mastered?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  roleAtTime: TeachingRole;
  text: string;
  modelUsed?: string;
  createdAt: string;
}

export interface UploadedFileInfo {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storedFileName: string;
}

export interface StudySession {
  id: string;
  userId: string;
  title: string;
  subject: string;
  activeRole: TeachingRole;
  tierUsed: SubscriptionTier;
  modelUsed: string;
  file: UploadedFileInfo;
  levelAnalysis: LevelAnalysis;
  studyPlan: StudyModule[];
  quizzes: QuizQuestion[];
  openTasks: OpenTask[];
  flashcards: Flashcard[];
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface PickedStudyFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  webFile?: File;
}
