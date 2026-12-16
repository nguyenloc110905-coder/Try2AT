import type { Home, LabSummary } from './types';

export const FIRST_LAB_ID = 'ch01-orders-idor';
export const FIRST_LAB_FALLBACK_TITLE = 'Đơn hàng của người khác';
export const FIRST_LAB_CTA_LABEL = 'Bắt đầu lab đầu tiên';

export interface FirstLabCandidate {
  id: string;
  title?: string;
  chapter?: number;
  tags?: readonly string[];
  inProgress?: boolean;
}

export interface FirstLabHomeInput {
  stats?: Pick<Home['stats'], 'solved'>;
  next?: Home['next'];
  nextLab?: FirstLabCandidate | null;
}

export interface FirstLabTarget {
  id: string;
  title: string;
  href: string;
  ctaLabel: string;
  chapter?: number;
  tags?: readonly string[];
  inProgress?: boolean;
}

/** Tạo đường dẫn tới lab đầu tiên từ mã lab hoặc dùng lab nhập môn mặc định. */
export function deriveFirstLabHref(labId?: string | null): string {
  const trimmed = labId?.trim();
  const id = trimmed && trimmed.length > 0 ? trimmed : FIRST_LAB_ID;
  return `/labs/${encodeURIComponent(id)}`;
}

/** Xác định người học chưa giải lab nào để hiển thị lối vào trực tiếp. */
export function isNewLearner(
  home?: FirstLabHomeInput | null,
  labs?: readonly LabSummary[] | null,
): boolean {
  if (home?.stats) return home.stats.solved === 0;
  if (labs && labs.length > 0) return labs.every((lab) => !lab.solved);
  return true;
}

function buildTarget(
  candidate: FirstLabCandidate,
  labsById: ReadonlyMap<string, LabSummary>,
): FirstLabTarget {
  const id = candidate.id.trim();
  const matched = labsById.get(id);
  const rawTitle = candidate.title?.trim() || matched?.title.trim();
  const title = rawTitle || (id === FIRST_LAB_ID ? FIRST_LAB_FALLBACK_TITLE : id);
  const chapter = candidate.chapter ?? matched?.chapter;
  const tags = candidate.tags ?? matched?.tags;
  const inProgress = candidate.inProgress ?? matched?.started;

  return {
    id,
    title,
    href: deriveFirstLabHref(id),
    ctaLabel: FIRST_LAB_CTA_LABEL,
    ...(chapter !== undefined ? { chapter } : {}),
    ...(tags !== undefined ? { tags } : {}),
    ...(inProgress !== undefined ? { inProgress } : {}),
  };
}

function pickHomeSuggestion(home?: FirstLabHomeInput | null): FirstLabCandidate | null {
  if (!home) return null;
  const candidates: (FirstLabCandidate | null | undefined)[] = [home.nextLab, home.next];
  for (const item of candidates) {
    if (item && item.id.trim().length > 0) return item;
  }
  return null;
}

function sortReadyLabs(labs: readonly LabSummary[]): LabSummary[] {
  return [...labs].sort((a, b) => {
    if (a.solved !== b.solved) return a.solved ? 1 : -1;
    if (a.chapter !== b.chapter) return a.chapter - b.chapter;
    if (a.mode !== b.mode) return a.mode === 'guided' ? -1 : 1;
    return 0;
  });
}

/**
 * Tự động chọn lab đầu tiên sẵn sàng cho người học mới:
 * ưu tiên lab nhập môn `ch01-orders-idor`, sau đó gợi ý từ `/api/home` khi chưa giải lab nào,
 * rồi đến lab sẵn sàng sớm nhất trong danh sách, cuối cùng rơi về mặc định an toàn.
 */
export function resolveFirstLabTarget(
  labs?: readonly LabSummary[] | null,
  home?: FirstLabHomeInput | null,
): FirstLabTarget {
  const validLabs = (labs ?? []).filter((lab) => lab.id.trim().length > 0);
  const labsById = new Map<string, LabSummary>(validLabs.map((lab) => [lab.id.trim(), lab]));
  const homeSuggestion = pickHomeSuggestion(home);
  const hasUnsolvedRecord = home?.stats ? home.stats.solved === 0 : true;

  const introLab = labsById.get(FIRST_LAB_ID);
  if (introLab && !introLab.solved) {
    const inProgress =
      introLab.started ||
      (homeSuggestion?.id.trim() === FIRST_LAB_ID && Boolean(homeSuggestion.inProgress));
    return buildTarget(
      {
        id: introLab.id,
        title: introLab.title,
        chapter: introLab.chapter,
        tags: introLab.tags,
        inProgress,
      },
      labsById,
    );
  }

  if (hasUnsolvedRecord && homeSuggestion) {
    return buildTarget(homeSuggestion, labsById);
  }

  if (validLabs.length > 0) {
    const sorted = sortReadyLabs(validLabs);
    const firstUnsolved = sorted.find((lab) => !lab.solved);
    const chosen = firstUnsolved ?? introLab ?? sorted[0];
    if (chosen) {
      return buildTarget(
        {
          id: chosen.id,
          title: chosen.title,
          chapter: chosen.chapter,
          tags: chosen.tags,
          inProgress: chosen.started,
        },
        labsById,
      );
    }
  }

  return {
    id: FIRST_LAB_ID,
    title: FIRST_LAB_FALLBACK_TITLE,
    href: deriveFirstLabHref(FIRST_LAB_ID),
    ctaLabel: FIRST_LAB_CTA_LABEL,
  };
}
