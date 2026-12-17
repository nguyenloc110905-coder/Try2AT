export interface NoSpoilersCopy {
  readonly title: string;
  readonly body: string;
}

/**
 * UXP-008: Concise, non-preachy explanation of why solutions remain locked until solved or after 7 days.
 */
export const NO_SPOILERS_COPY: NoSpoilersCopy = {
  title: 'Why solutions stay locked until you solve',
  body: 'Try2AT keeps each lab solution locked before completion because reading steps in advance shows the answer without building the habit of inspecting applications and testing hypotheses. Whenever you get stuck, you can use progressive hints L0–L3 or discuss your reasoning with an instructor; the full L4 solution unlocks immediately after you submit the correct flag or 7 days after your first launch.',
};

export function formatNoSpoilersText(copy: NoSpoilersCopy = NO_SPOILERS_COPY): string {
  return `${copy.title}\n${copy.body}`;
}
