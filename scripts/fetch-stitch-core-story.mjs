/**
 * Download Core Story practice Stitch screens into public/screens/lms-redesign-core-story/
 */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fetchStitchFlow } from './stitchFetchLib.mjs';

const apiKey = process.env.STITCH_API_KEY || process.env.GOOGLE_STITCH_API_KEY;
if (!apiKey) {
  console.error('Set STITCH_API_KEY (or GOOGLE_STITCH_API_KEY) and retry.');
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { STITCH_CORE_STORY_FLOW, STITCH_CORE_STORY_PROJECT_ID } = await import(
  pathToFileURL(join(root, 'src/data/stitchCoreStoryScreens.js')).href
).then((m) => m);

const wrote = await fetchStitchFlow(apiKey, STITCH_CORE_STORY_PROJECT_ID, STITCH_CORE_STORY_FLOW, root);

if (!wrote) {
  console.error('Nothing written — check Stitch project', STITCH_CORE_STORY_PROJECT_ID);
  process.exit(1);
}