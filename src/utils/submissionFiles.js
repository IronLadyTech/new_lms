/*
 * Several files on one task (graduation deck + report). Same shape as the
 * mobile app (app-new utils/taskSubmissionFiles.js): a `files` list, with the
 * single-file fields (fileUrl, fileName, fileType) set to the newest file so
 * older screens still show one.
 */
export function normalizeSubmissionFiles(sub) {
  const out = [];
  const push = (entry) => {
    const url = entry?.url || entry?.fileUrl || entry?.videoUrl;
    if (!url || out.some((x) => x.url === url)) return;
    out.push({
      url,
      name: entry.name || entry.fileName || 'Your file',
      type: entry.type || entry.fileType || null,
      kind: entry.kind || (entry.videoUrl ? 'video' : 'file'),
      uploadedAt: entry.uploadedAt || null,
    });
  };
  if (Array.isArray(sub?.files)) sub.files.forEach(push);
  if (sub?.fileUrl) push({ url: sub.fileUrl, name: sub.fileName, type: sub.fileType, kind: 'file' });
  if (sub?.videoUrl) push({ url: sub.videoUrl, name: sub.fileName, type: sub.fileType, kind: 'video' });
  return out;
}

/** The files already on the task, then the new ones, without repeats. */
export function appendSubmissionFiles(previous, added) {
  const fresh = added.filter((f) => f?.url);
  const urls = new Set(fresh.map((f) => f.url));
  return [...normalizeSubmissionFiles(previous).filter((f) => !urls.has(f.url)), ...fresh];
}
