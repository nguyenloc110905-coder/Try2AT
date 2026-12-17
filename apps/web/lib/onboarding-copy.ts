export interface OnboardingStep {
  readonly order: 1 | 2 | 3 | 4;
  readonly id: 'select-lab' | 'open-environment' | 'find-flag' | 'submit-and-review';
  readonly title: string;
  readonly summary: string;
}

export interface PlatformBoundary {
  readonly title: string;
  readonly portalRole: string;
  readonly labRole: string;
  readonly outOfScope: readonly string[];
}

export interface PlatformHowItWorksCopy {
  readonly title: string;
  readonly readingTime: string;
  readonly lead: string;
  readonly flowSummary: string;
  readonly steps: readonly [OnboardingStep, OnboardingStep, OnboardingStep, OnboardingStep];
  readonly boundary: PlatformBoundary;
}

/** UXP-006: Concise 1-minute overview of how the Try2AT platform works. */
export const PLATFORM_HOW_IT_WORKS: PlatformHowItWorksCopy = {
  title: 'How the platform works',
  readingTime: '1 minute',
  lead: 'Try2AT trains web security on real applications with intentional vulnerabilities in four clear steps.',
  flowSummary:
    'Pick a lab → Open isolated environment → Capture your personal flag → Submit and review solution',
  steps: [
    {
      order: 1,
      id: 'select-lab',
      title: 'Pick a lab',
      summary: 'Read the target context and objective for your selected topic in the portal.',
    },
    {
      order: 2,
      id: 'open-environment',
      title: 'Open isolated environment',
      summary: 'Launch the target application in your own tenant-isolated session and database.',
    },
    {
      order: 3,
      id: 'find-flag',
      title: 'Capture your personal flag',
      summary:
        'Inspect traffic and exploit the flaw to retrieve your account-bound flag. Use the progressive hint ladder when stuck; chapter assessments do not provide content hints.',
    },
    {
      order: 4,
      id: 'submit-and-review',
      title: 'Submit and review solution',
      summary: 'Submit your flag in the portal to record progress and unlock the full solution.',
    },
  ],
  boundary: {
    title: 'Portal and lab boundaries',
    portalRole: 'The portal manages accounts, progress, progressive hints, and flag verification.',
    labRole: 'Each lab runs in an isolated scope and is the only authorized testing target.',
    outOfScope: [
      'Do not test the portal, scan shared infrastructure, or access another learner’s data.',
      'Do not submit another learner’s flag; flags are derived per account and cross-account submissions are flagged for instructor review.',
      'Report any portal bug or broken target directly to your instructor.',
    ],
  },
};

export function formatPlatformHowItWorksText(
  copy: PlatformHowItWorksCopy = PLATFORM_HOW_IT_WORKS,
): string {
  return [
    copy.title,
    copy.readingTime,
    copy.lead,
    copy.flowSummary,
    ...copy.steps.flatMap((step) => [step.title, step.summary]),
    copy.boundary.title,
    copy.boundary.portalRole,
    copy.boundary.labRole,
    ...copy.boundary.outOfScope,
  ].join('\n');
}
