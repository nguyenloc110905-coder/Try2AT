export type AcademyTrack =
  | 'Server-Side Vulnerabilities'
  | 'Client-Side Security'
  | 'Authentication & Business Logic'
  | 'API & Modern Architecture'
  | 'AI, Cloud & Frontier';

export type DiagramType =
  | 'request-flow'
  | 'auth-boundary'
  | 'query-binding'
  | 'browser-origin'
  | 'api-gateway'
  | 'ai-tool-boundary';

export interface AcademyTrackMeta {
  id: AcademyTrack;
  shortLabel: string;
  description: string;
}

export const ACADEMY_TRACKS: AcademyTrackMeta[] = [
  {
    id: 'Server-Side Vulnerabilities',
    shortLabel: 'Server-Side',
    description:
      'Injection boundaries, file and parser isolation, deserialization safety, and internal network controls.',
  },
  {
    id: 'Client-Side Security',
    shortLabel: 'Client-Side',
    description:
      'Same-origin defenses, output encoding, DOM sinks, framing policies, and browser channel integrity.',
  },
  {
    id: 'Authentication & Business Logic',
    shortLabel: 'Auth & Logic',
    description:
      'Authorization invariants, session lifecycle, token cryptography, federated identity, and concurrency safety.',
  },
  {
    id: 'API & Modern Architecture',
    shortLabel: 'API & Modern',
    description:
      'GraphQL and REST contract hardening, HTTP framing consistency, cache isolation, and error hygiene.',
  },
  {
    id: 'AI, Cloud & Frontier',
    shortLabel: 'AI & Frontier',
    description:
      'Cryptographic primitives, LLM prompt and output boundaries, and least-privilege MCP tool protocols.',
  },
];

export interface AcademyCallout {
  variant: 'info' | 'warning' | 'defense';
  title: string;
  text: string;
}

export interface AcademySection {
  id: string;
  heading: string;
  bodyParagraphs: string[];
  callout?: AcademyCallout;
}

export interface AcademyCodeDiff {
  language: string;
  title: string;
  vulnerableLabel: string;
  secureLabel: string;
  vulnerableCode: string;
  secureCode: string;
  explanation: string;
}

export interface AcademyQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AcademyTopicContent {
  slug: string;
  title: string;
  category: AcademyTrack;
  estimatedReadMinutes: number;
  cweIds: string[];
  owaspRef: string;
  summary: string;
  keyTakeaways: string[];
  sections: AcademySection[];
  diagramType: DiagramType;
  diagramCaption: string;
  codeDiff: AcademyCodeDiff;
  quiz: AcademyQuizQuestion[];
  defenseChecklist: string[];
}
