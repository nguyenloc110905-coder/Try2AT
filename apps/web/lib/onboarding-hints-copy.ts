export type OnboardingHintLevelCode = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

export interface OnboardingHintLevelCopy {
  readonly level: OnboardingHintLevelCode;
  readonly title: string;
  readonly summary: string;
  readonly unlockCondition: string;
}

export interface OnboardingCapstoneNoteCopy {
  readonly title: string;
  readonly body: string;
}

export interface OnboardingHintsCopy {
  readonly title: string;
  readonly intro: string;
  readonly neutralTrackingNote: string;
  readonly activityNote: string;
  readonly levels: readonly [
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
  ];
  readonly capstoneNote: OnboardingCapstoneNoteCopy;
}

/**
 * UXP-007: Explains the 5-level progressive hint ladder before a learner unlocks their first hint.
 * Matches unlock rules in docs/HINTS-SYSTEM.md using calm, non-judgmental language.
 */
export const ONBOARDING_HINTS_COPY: OnboardingHintsCopy = {
  title: 'Five-level progressive hint ladder',
  intro:
    'Each topic lab includes five hint levels from L0 to L4 that unlock progressively based on your active effort and clearly display any remaining criteria.',
  neutralTrackingNote:
    'Using hints when stuck is completely normal. Unlocks are recorded so your instructor can see which concepts learners find most challenging.',
  activityNote:
    'Active time is counted only while you are working; idle gaps longer than 5 minutes are excluded.',
  levels: [
    {
      level: 'L0',
      title: 'Background concept',
      unlockCondition: 'Always open',
      summary: 'Explains the general vulnerability class without referencing the specific lab.',
    },
    {
      level: 'L1',
      title: 'Area to inspect',
      unlockCondition: 'Always open',
      summary: 'Points to the feature area worth examining without naming the exact bug.',
    },
    {
      level: 'L2',
      title: 'Guiding question',
      unlockCondition: '30 active minutes or 5 wrong submissions',
      summary: 'Poses a targeted question to help you validate your hypothesis against the server.',
    },
    {
      level: 'L3',
      title: 'Technique and references',
      unlockCondition: 'After L2 and a reflection note of at least 3 lines',
      summary: 'Names the technique and external documentation without providing exploit payloads.',
    },
    {
      level: 'L4',
      title: 'Full solution',
      unlockCondition: 'After solving the lab or 7 days from first launch',
      summary: 'Walks through the complete reasoning, exploitation path, and secure remediation.',
    },
  ],
  capstoneNote: {
    title: 'Chapter assessments',
    body: 'Chapter assessments do not provide content hints and only display your completed milestone count so you can verify progress independently.',
  },
};

export function formatOnboardingHintsText(
  copy: OnboardingHintsCopy = ONBOARDING_HINTS_COPY,
): string {
  return [
    copy.title,
    copy.intro,
    copy.neutralTrackingNote,
    copy.activityNote,
    ...copy.levels.flatMap((item) => [item.level, item.title, item.unlockCondition, item.summary]),
    copy.capstoneNote.title,
    copy.capstoneNote.body,
  ].join('\n');
}
