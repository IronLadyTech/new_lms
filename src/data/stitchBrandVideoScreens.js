/**
 * Google Stitch project 10753321586243168223 — Session 1 Board Member Image Creation flow.
 * Export each HTML into public/ at `publicPath` (same folder layout as sourceUri).
 */
export const STITCH_BRAND_VIDEO_PROJECT_ID = '10753321586243168223';

/** Learner order: watch session → wizard parts 1–3 → review & submit */
export const STITCH_BRAND_VIDEO_FLOW = [
  {
    id: 'session-video',
    step: 0,
    title: 'Session 1 video',
    stitchTitle: 'LMS — Session 1 Video Player (Desktop)',
    publicPath: '/screens/lms-task-session-player/SessionVideoPlayer.html',
    fileRel: 'public/screens/lms-task-session-player/SessionVideoPlayer.html',
    titleMatch: /session 1 video player/i,
    preferDesktop: true,
  },
  {
    id: 'part-1-intro',
    step: 1,
    title: 'Part 1 — Introduction',
    stitchTitle: 'LMS Task — Core Brand Video Script (Desktop)',
    publicPath: '/screens/lms-task-brand-script/CoreBrandVideoScript.html',
    fileRel: 'public/screens/lms-task-brand-script/CoreBrandVideoScript.html',
    titleMatch: /core brand video script/i,
    preferDesktop: true,
  },
  {
    id: 'part-2-stories',
    step: 2,
    title: 'Part 2 — Key Stories',
    stitchTitle: 'LMS Task — Part 2: Key Stories (Desktop)',
    publicPath: '/screens/lms-task-part2-stories/KeyStories.html',
    fileRel: 'public/screens/lms-task-part2-stories/KeyStories.html',
    titleMatch: /part 2.*key stories/i,
    preferDesktop: true,
  },
  {
    id: 'part-3-vision',
    step: 3,
    title: 'Part 3 — Future Vision',
    stitchTitle: 'LMS Task — Part 3: Future Vision (Desktop)',
    publicPath: '/screens/lms-task-part3-vision/FutureVision.html',
    fileRel: 'public/screens/lms-task-part3-vision/FutureVision.html',
    titleMatch: /part 3.*future vision/i,
    preferDesktop: true,
  },
  {
    id: 'review-submit',
    step: 4,
    title: 'Review & Submit',
    stitchTitle: 'LMS Task — Review & Submit (Desktop)',
    publicPath: '/screens/lms-task-review-submit/CoreBrandVideoReview.html',
    fileRel: 'public/screens/lms-task-review-submit/CoreBrandVideoReview.html',
    titleMatch: /review.*submit/i,
    preferDesktop: true,
  },
];