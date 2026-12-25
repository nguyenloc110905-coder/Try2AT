export const targetFrame = () =>
  document.querySelector<HTMLIFrameElement>('iframe[title^="Live lab target"]');

/** Addressed by the frame's URL, not its greeting: a page can load before the panel listens. */
export function tellTarget(message: Record<string, unknown>) {
  const frame = targetFrame();
  if (frame?.src) frame.contentWindow?.postMessage(message, new URL(frame.src).origin);
}
