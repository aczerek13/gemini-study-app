import { ThinkingLevel } from '@google/genai';
import { SubscriptionTier } from './types';

export interface TierModelSpec {
  tier: SubscriptionTier;
  badgeName: string;
  googlePlanName: string;
  modelId: string;
  thinkingLevel: ThinkingLevel;
  quizCount: number;
  taskCount: number;
  flashcardCount: number;
  description: string;
}

const DEFAULT_MODEL = 'gemini-3.8-flash';

function resolveSafeModel(envValue: string | undefined): string {
  const val = (envValue || '').trim();
  if (!val || val === 'gemini-2.5-pro' || val === 'gemini-2.5-flash') {
    return DEFAULT_MODEL;
  }
  return val;
}

export function getTierModelSpec(tier: SubscriptionTier): TierModelSpec {
  const freeModel = resolveSafeModel(process.env.MODEL_TIER_FREE);
  const plusModel = resolveSafeModel(process.env.MODEL_TIER_PLUS);
  const proModel = resolveSafeModel(process.env.MODEL_TIER_PRO);

  switch (tier) {
    case 'pro':
      return {
        tier: 'pro',
        badgeName: 'Google One AI Pro',
        googlePlanName: 'Subskrypcja Google One AI Pro',
        modelId: proModel,
        thinkingLevel: ThinkingLevel.HIGH,
        quizCount: 6,
        taskCount: 4,
        flashcardCount: 8,
        description:
          'Najwyższy tryb głębokiego rozumowania (Thinking: HIGH) dla Gemini 3.8 Flash — idealny do trudnych PDF-ów, matematyki, fizyki, kodu i rozbudowanych wykładów.',
      };
    case 'plus':
      return {
        tier: 'plus',
        badgeName: 'Google One AI Plus',
        googlePlanName: 'Subskrypcja Google One AI Plus',
        modelId: plusModel,
        thinkingLevel: ThinkingLevel.MEDIUM,
        quizCount: 5,
        taskCount: 3,
        flashcardCount: 7,
        description:
          'Zbalansowany tryb rozumowania (Thinking: MEDIUM) w Gemini 3.8 Flash oraz zwiększony pakiet autorskich zadań, quizów i fiszek.',
      };
    case 'free':
    default:
      return {
        tier: 'free',
        badgeName: 'Google Standard (Free)',
        googlePlanName: 'Podstawowe konto Google',
        modelId: freeModel,
        thinkingLevel: ThinkingLevel.LOW,
        quizCount: 4,
        taskCount: 2,
        flashcardCount: 5,
        description:
          'Szybki, multimodalny model Gemini 3.8 Flash (Thinking: LOW) — błyskawiczna analiza zdjęć notatek, dokumentów i podstawowa sesja nauki.',
      };
  }
}

export function getAllTierSpecs(): TierModelSpec[] {
  return [getTierModelSpec('free'), getTierModelSpec('plus'), getTierModelSpec('pro')];
}
