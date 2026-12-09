import { TEMPLATE_IDS } from './registry';

/** Design-only subtitles when Heading is empty (Stitch samples). */
export const CORE_STORY_HINT_TITLES = {
  1: 'Leadership Turnaround',
  2: 'Scale & Transformation',
  3: 'Boardroom Impact',
};

export const CORE_STORY_GUIDANCE =
  'Build your 3 core stories one at a time. Each story follows a 7-part boardroom arc from challenge to measurable credibility.';

export const CORE_STORY_ARC_FIELDS = [
  {
    suffix: 'Title',
    label: 'Heading',
    type: 'text',
    placeholder: 'Short title',
    paired: 'Timeline',
  },
  {
    suffix: 'Timeline',
    label: 'Timeline',
    type: 'text',
    placeholder: 'e.g. 2017–2020',
    paired: 'Title',
  },
  {
    suffix: 'Villain',
    label: 'Villain',
    type: 'text',
    placeholder: 'The problem or challenge you were up against',
  },
  {
    suffix: 'Heroine',
    label: 'Entry of Heroine',
    type: 'text',
    placeholder: 'When and how you stepped in',
  },
  {
    suffix: 'Methodology',
    label: 'Methodology / What I brought in',
    type: 'textarea',
    placeholder: 'What you did differently and what you brought to it',
    rows: 2,
  },
  {
    suffix: 'Outcome',
    label: 'Outcome / Climax',
    type: 'text',
    placeholder: 'The result, with numbers where you can',
    dividerBefore: true,
  },
  {
    suffix: 'Credibility',
    label: 'Credibility',
    type: 'text',
    placeholder: 'Proof: an award, recognition, feedback or numbers',
  },
];

export function coreStoryFieldKey(storyIndex, suffix) {
  return `story${storyIndex}${suffix}`;
}

const REQUIRED_SUFFIXES = ['Title', 'Timeline', 'Villain', 'Heroine', 'Methodology', 'Outcome', 'Credibility'];

/** One story row complete (same rules as registry required fields). */
export function isCoreStoryRowComplete(storyIndex, fields = {}) {
  return REQUIRED_SUFFIXES.every((suffix) =>
    String(fields[coreStoryFieldKey(storyIndex, suffix)] || '').trim()
  );
}

export function coreStoryDisplayTitle(storyIndex, fields = {}) {
  const heading = String(fields[coreStoryFieldKey(storyIndex, 'Title')] || '').trim();
  const hint = CORE_STORY_HINT_TITLES[storyIndex] || '';
  return heading || hint;
}

export const CORE_STORY_TEMPLATE_ID = TEMPLATE_IDS.CORE_BRAND_STORY;

export function sessionStartedStorageKey(taskId) {
  return `il:coreStoryStarted:${taskId}`;
}

export function sessionSkippedStorageKey(taskId) {
  return `il:coreStoryVideoSkipped:${taskId}`;
}