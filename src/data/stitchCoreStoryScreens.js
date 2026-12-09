/**
 * Google Stitch — Core story practice (bm100-wk1-4), mobile redesign flow.
 */
export const STITCH_CORE_STORY_PROJECT_ID = '10753321586243168223';

export const STITCH_CORE_STORY_FLOW = [
  {
    id: 'session-recording',
    step: 0,
    title: 'Session recording',
    stitchTitle: 'Redesign — Session Recording & Task Connection (Mobile)',
    publicPath: '/screens/lms-redesign-session-bridge/SessionToTaskBridge.html',
    fileRel: 'public/screens/lms-redesign-session-bridge/SessionToTaskBridge.html',
    titleMatch: /session recording.*task connection/i,
    preferMobile: true,
  },
  {
    id: 'practice',
    step: 1,
    title: 'Core story practice',
    stitchTitle: 'Redesign — Core Story Practice Session (Mobile)',
    publicPath: '/screens/lms-redesign-core-story/CoreStoryPracticeRedesign.html',
    fileRel: 'public/screens/lms-redesign-core-story/CoreStoryPracticeRedesign.html',
    titleMatch: /core story practice session/i,
    preferMobile: true,
  },
  {
    id: 'story-3-submit',
    step: 2,
    title: 'Story 3 & submit',
    stitchTitle: 'Redesign — Core Story Practice: Story 3 & Submit (Mobile)',
    publicPath: '/screens/lms-redesign-core-story/CoreStoryStory3Submit.html',
    fileRel: 'public/screens/lms-redesign-core-story/CoreStoryStory3Submit.html',
    titleMatch: /story 3.*submit/i,
    preferMobile: true,
  },
  {
    id: 'milestone-practice',
    step: 3,
    title: 'Milestone table practice',
    stitchTitle: 'Redesign — Milestone Table Practice Session (Mobile)',
    publicPath: '/screens/lms-redesign-milestone-table/MilestoneTableRedesign.html',
    fileRel: 'public/screens/lms-redesign-milestone-table/MilestoneTableRedesign.html',
    titleMatch: /milestone table practice session/i,
    preferMobile: true,
  },
];