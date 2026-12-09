/**
 * Download Session 1 Stitch screens into public/screens/…
 * Requires STITCH_API_KEY — see https://stitch.withgoogle.com/docs/
 */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fetchStitchFlow } from './stitchFetchLib.mjs';

const PROJECT_ID = '10753321586243168223';

const apiKey = process.env.STITCH_API_KEY || process.env.GOOGLE_STITCH_API_KEY;
if (!apiKey) {
  console.error('Set STITCH_API_KEY (or GOOGLE_STITCH_API_KEY) and retry.');
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { STITCH_BRAND_VIDEO_FLOW, STITCH_BRAND_VIDEO_PROJECT_ID } = await import(
  pathToFileURL(join(root, 'src/data/stitchBrandVideoScreens.js')).href
).then((m) => m);

const projectId = STITCH_BRAND_VIDEO_PROJECT_ID || PROJECT_ID;
const wrote = await fetchStitchFlow(apiKey, projectId, STITCH_BRAND_VIDEO_FLOW, root);

if (!wrote) {
  console.error('Nothing written — check Stitch project', projectId);
  process.exit(1);
}