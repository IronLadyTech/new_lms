/**
 * Shared Stitch API helpers (https://stitch.withgoogle.com/docs/).
 * HTML is returned on files/:download as JSON { dataString }, not htmlCode.downloadUrl.
 */

export async function stitchFetch(apiKey, path, init = {}) {
  const res = await fetch(`https://stitch.googleapis.com/v1/${path}`, {
    ...init,
    headers: {
      'X-Goog-Api-Key': apiKey,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${path} → ${res.status}: ${text.slice(0, 400)}`);
  }
  return res.json();
}

export function pickStitchScreen(screens, spec) {
  let candidates = (screens || []).filter((s) => spec.titleMatch.test(s.title || ''));
  if (spec.preferDesktop) {
    const desktop = candidates.filter((s) => /\(desktop\)/i.test(s.title || ''));
    if (desktop.length) candidates = desktop;
  }
  if (spec.preferMobile) {
    const mobile = candidates.filter((s) => /\(mobile\)/i.test(s.title || ''));
    if (mobile.length) candidates = mobile;
  }
  return candidates[0] || null;
}

/** @param {{ name?: string, downloadUrl?: string } | null | undefined} htmlCode */
export async function downloadStitchHtml(apiKey, htmlCode) {
  if (!htmlCode) return null;
  if (htmlCode.downloadUrl) {
    const htmlRes = await fetch(htmlCode.downloadUrl);
    return htmlRes.ok ? htmlRes.text() : null;
  }
  const fileName = htmlCode.name;
  if (!fileName) return null;
  const payload = await stitchFetch(apiKey, `${fileName}:download`);
  return payload.dataString || null;
}

export async function fetchStitchFlow(apiKey, projectId, flow, rootDir) {
  const { mkdir, writeFile } = await import('node:fs/promises');
  const { dirname, join } = await import('node:path');

  const list = await stitchFetch(apiKey, `projects/${projectId}/screens`);
  const screens = list.screens || [];

  let wrote = 0;
  for (const spec of flow) {
    const match = pickStitchScreen(screens, spec);
    if (!match?.name) {
      console.warn('No Stitch screen for', spec.stitchTitle || spec.title, '— skip');
      continue;
    }
    const screenId = match.name.split('/').pop();
    const detail = await stitchFetch(apiKey, `projects/${projectId}/screens/${screenId}?view=FULL`);
    const html = await downloadStitchHtml(apiKey, detail.htmlCode);
    if (!html) {
      console.warn('No HTML for', match.title);
      continue;
    }
    const outPath = join(rootDir, spec.fileRel);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, html, 'utf8');
    console.log('Wrote', spec.fileRel);
    wrote += 1;
  }

  return wrote;
}