import { SubscriptionTier } from './types';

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

export function getTierModelSpec(tier: SubscriptionTier): TierModelSpec {
  const freeModel = process.env.MODEL_TIER_FREE || 'gemini-2.5-flash';
  const plusModel = process.env.MODEL_TIER_PLUS || 'gemini-2.5-flash';
  const proModel = process.env.MODEL_TIER_PRO || 'gemini-2.5-pro';

  switch (tier) {
    case 'pro':
      return {
        tier: 'pro',
        badgeName: 'Google One AI Pro',
        googlePlanName: 'Subskrypcja Google One AI Pro',
        modelId: proModel,
        thinkingBudget: 4096,
        quizCount: 6,
        taskCount: 4,
        flashcardCount: 8,
        description:
          'Najmocniejszy model Gemini 2.5 Pro z głębokim rozumowaniem do trudnych PDF-ów, matematyki, fizyki, kodu i rozbudowanych wykładów.',
      };
    case 'plus':
      return {
        tier: 'plus',
        badgeName: 'Google One AI Plus',
        googlePlanName: 'Subskrypcja Google One AI Plus',
        modelId: plusModel,
        thinkingBudget: 2048,
        quizCount: 5,
        taskCount: 3,
        flashcardCount: 7,
        description:
          'Model Gemini 2.5 Flash z włączonym trybem rozumowania (Thinking) i zwiększonym pakietem autorskich zadań, quizów oraz fiszek.',
      };
    case 'free':
    default:
      return {
        tier: 'free',
        badgeName: 'Google Standard (Free)',
        googlePlanName: 'Podstawowe konto Google',
        modelId: freeModel,
        thinkingBudget: 0,
        quizCount: 4,
        taskCount: 2,
        flashcardCount: 5,
        description:
          'Szybki, multimodalny model Gemini 2.5 Flash — błyskawiczna analiza zdjęć notatek, dokumentów i podstawowa sesja nauki.',
      };
  }
}

export function getAllTierSpecs(): TierModelSpec[] {
  return [getTierModelSpec('free'), getTierModelSpec('plus'), getTierModelSpec('pro')];
}
