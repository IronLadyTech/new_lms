/** Delta / Milestone table — matches Iron Lady Delta Table template. */
export const DELTA_TEMPLATE_ID = 'delta';

export const DELTA_STITCH_BORDER = '#DCD9CC';

export const DELTA_COLUMNS = [
  { key: 'bhag', label: 'BHAG' },
  { key: 'focusAreas', label: 'Focus Areas' },
  { key: 'kaizen', label: 'Kaizen' },
];

export const DELTA_PRACTICE_FIELDS = [
  { key: 'bhag', label: 'BHAG (Big Hairy Audacious Goal)', hint: 'Target' },
  { key: 'focusAreas', label: 'Focus Areas', hint: 'Priorities' },
  { key: 'kaizen', label: 'Kaizen', hint: 'Daily Habit' },
];

export const DELTA_PRACTICE_PLACEHOLDERS = [
  {
    bhag: 'What bold, measurable milestone will you achieve in 90 days?',
    focusAreas: 'Top 2–3 strategic priorities or leadership pillars to focus on',
    kaizen: 'Weekly habits, feedback loops, or 1% improvements to sustain momentum',
  },
  {
    bhag: 'What bold, measurable milestone will you achieve in 6 months?',
    focusAreas: 'Key capability shifts, stakeholder visibility, or boardroom initiatives',
    kaizen: 'Consistent weekly practices to keep compounding your executive presence',
  },
  {
    bhag: 'What bold, measurable milestone will you achieve in 9 months?',
    focusAreas: 'Strategic levers, sponsorship, and measurable business outcomes',
    kaizen: 'Monthly review checkpoints and leadership rituals that compound',
  },
  {
    bhag: 'Your defining 12-month breakthrough at the board or C-suite level',
    focusAreas: 'Strategic levers, sponsorship, and measurable business outcomes',
    kaizen: 'Long-term leadership rituals and monthly review checkpoints',
  },
];

export const DELTA_TIMELINES = ['3 Months', '6 Months', '9 Months', '1 Year'];

/** Stitch milestone card titles (`MilestoneTableRedesign.html`). */
export const DELTA_TIMELINE_SUBTITLES = {
  '3 Months': 'Quick Wins',
  '6 Months': 'Momentum',
  '9 Months': 'Scale',
  '1 Year': 'Boardroom Scale',
};

export function deltaTimelineHeading(timeline) {
  const subtitle = DELTA_TIMELINE_SUBTITLES[timeline];
  return subtitle ? `${timeline} · ${subtitle}` : timeline;
}

export function createDeltaRows() {
  return DELTA_TIMELINES.map((timeline) => ({
    timeline,
    bhag: '',
    focusAreas: '',
    kaizen: '',
  }));
}

export function isDeltaTableComplete(rows = []) {
  if (!rows.length) return false;
  return rows.every((row) =>
    DELTA_COLUMNS.every((col) => String(row[col.key] || '').trim().length > 0)
  );
}
