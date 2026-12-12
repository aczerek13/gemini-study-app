import { SubscriptionTier } from './types';

export const colors = {
  bg: '#0B1020',
  surface: '#131B31',
  surfaceElevated: '#1B2542',
  surfaceSoft: '#222F54',
  border: '#2B3A67',
  primary: '#6366F1',
  primaryBright: '#818CF8',
  primarySoft: 'rgba(99, 102, 241, 0.16)',
  lecturer: '#38BDF8',
  lecturerSoft: 'rgba(56, 189, 248, 0.16)',
  tutor: '#A855F7',
  tutorSoft: 'rgba(168, 85, 247, 0.18)',
  success: '#10B981',
  successSoft: 'rgba(16, 185, 129, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
};

export function getTierColors(tier: SubscriptionTier) {
  switch (tier) {
    case 'pro':
      return {
        accent: '#818CF8',
        bg: 'rgba(129, 140, 248, 0.18)',
        border: '#818CF8',
        shortLabel: 'AI PRO',
      };
    case 'plus':
      return {
        accent: '#38BDF8',
        bg: 'rgba(56, 189, 248, 0.18)',
        border: '#38BDF8',
        shortLabel: 'AI PLUS',
      };
    case 'free':
    default:
      return {
        accent: '#34D399',
        bg: 'rgba(52, 211, 153, 0.15)',
        border: '#34D399',
        shortLabel: 'STANDARD',
      };
  }
}
