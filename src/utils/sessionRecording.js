/** Links our player cannot play: they open in a new tab instead. */
const OPENS_OUTSIDE =
  /(^|\.)(zoom\.us|zoom\.com|drive\.google\.com|docs\.google\.com|loom\.com|vimeo\.com|sharepoint\.com|teams\.microsoft\.com)$/i;

export function opensOutside(url) {
  try {
    return OPENS_OUTSIDE.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

const isBm100 = (task) => String(task?.id || '').startsWith('bm100-');

/**
 * What to show for a lesson's session recording.
 * - The server's link first: this batch's own recording, added by CX.
 * - 100BM: else the standard recording in the task list.
 * - 100BM with neither: a placeholder, until CX adds the link.
 * @returns {{ kind: 'player'|'link'|'placeholder'|'none', url: string }}
 */
export function sessionRecording(task, asset) {
  const served = String(asset?.url || '').trim();
  const standard = isBm100(task) && !asset?.loading ? String(task?.videoUrl || '').trim() : '';
  const url = served || standard;
  if (url) return { kind: opensOutside(url) ? 'link' : 'player', url };
  return { kind: isBm100(task) && !asset?.loading ? 'placeholder' : 'none', url: '' };
}
