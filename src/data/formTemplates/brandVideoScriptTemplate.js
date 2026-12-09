/**
 * Session 1 — Board Member Image Creation (Core Brand Video Script).
 * Mirrors the app (`d:/app-new/constants/brandVideoScriptTemplate.js`).
 */

export const BRAND_VIDEO_TASK_HEADLINE = 'Core Brand Video Script';
export const BRAND_VIDEO_TASK_SUBTITLE =
  'Craft your personal brand story and showcase what makes you unique.';

export const BRAND_VIDEO_SCRIPT_WIZARD = [
  {
    step: 1,
    title: 'Introduction',
    hint: 'Tell us who you are and what makes you unique.',
    sections: ['Part 1 — Introduction'],
    partTitle: 'Part 1 – Introduction & Professional Positioning',
    duration: '~5 min',
    stepProTip: 'Be authentic and highlight what makes you unique.',
  },
  {
    step: 2,
    title: 'Key Stories',
    hint: 'Share two career stories that show your impact.',
    sectionPrefix: 'Story ',
    partTitle: 'Part 2 – Key Stories',
    duration: '~15 min',
    stepProTip: 'Include numbers in outcomes and credibility where you can.',
  },
  {
    step: 3,
    title: 'Future Vision',
    hint: 'Share your experience and where you see yourself heading.',
    sections: ['Part 3 — Future vision'],
    partTitle: 'Part 3 – Future Vision',
    duration: '~5 min',
    stepProTip: 'Connect your past experience to where you are headed.',
  },
  {
    step: 4,
    title: 'Review & Submit',
    hint: 'Read your full script, then submit when you are ready.',
    review: true,
  },
];

export const BRAND_VIDEO_UPCOMING_PARTS = [
  {
    showBeforeStep: 2,
    title: 'Part 2 – Key Stories',
    blurb: 'Share 2–3 defining stories with challenge, methodology and results.',
  },
  {
    showBeforeStep: 3,
    title: 'Part 3 – Future Vision',
    blurb: 'Share your experience and where you see yourself heading.',
  },
];

const currentYear = new Date().getFullYear();
export const STORY_YEAR_OPTIONS = Array.from({ length: currentYear - 1984 }, (_, i) =>
  String(currentYear - i)
);

export const BRAND_VIDEO_STORY_FRAMEWORK = [
  {
    suffix: 'Villain',
    label: 'What was the challenge?',
    icon: 'mountain',
    placeholder: 'Describe the problem or pressure you were facing.',
    required: true,
  },
  {
    suffix: 'Methodology',
    label: 'What did you do?',
    icon: 'cog',
    placeholder: 'What actions did you take and what did you bring to it?',
    required: true,
  },
  {
    suffix: 'Outcome',
    label: 'What changed?',
    icon: 'chart',
    placeholder: 'Share the result — include numbers where you can.',
    required: true,
  },
  {
    suffix: 'Credibility',
    label: 'What supports the result?',
    icon: 'award',
    placeholder: 'Proof: awards, recognition, feedback, or sustained impact.',
    required: true,
  },
];

export const BRAND_VIDEO_PRACTICE_STORY = {
  story1Year: '2019',
  story1YearHeading: 'Cut month-end close from 10 to 6 days',
  story1Villain:
    'Our finance team took 10 days to close the books each month, delaying decisions for the business.',
  story1Methodology:
    'I led a redesign of the reconciliation process, trained the team on new checkpoints, and worked with IT to automate three manual steps.',
  story1Outcome: 'We reduced the close to six days within one quarter — about 40% faster.',
  story1Credibility: 'The process ran reliably for 12+ months and was adopted by two other business units.',
};

export function storyHasContent(fields, n) {
  const keys = [
    `story${n}Year`,
    `story${n}YearHeading`,
    `story${n}Villain`,
    `story${n}Heroine`,
    `story${n}Methodology`,
    `story${n}Outcome`,
    `story${n}Credibility`,
  ];
  return keys.some((k) => String(fields?.[k] || '').trim().length > 0);
}

function storyFields(n, required) {
  const section = `Story ${n}`;
  const storyRequired = required;
  return [
    {
      key: `story${n}Year`,
      label: 'Year',
      type: 'text',
      required: storyRequired,
      section,
    },
    {
      key: `story${n}YearHeading`,
      label: 'Story heading',
      type: 'text',
      placeholder: 'e.g. Cut month-end close from 10 to 6 days',
      required: storyRequired,
      section,
    },
    ...BRAND_VIDEO_STORY_FRAMEWORK.map((row) => ({
      key: `story${n}${row.suffix}`,
      label: row.label,
      type: 'textarea',
      rows: 3,
      placeholder: row.placeholder,
      required: storyRequired && row.required !== false,
      section,
    })),
    {
      key: `story${n}Heroine`,
      label: 'Your entry (earlier answer)',
      type: 'textarea',
      rows: 3,
      legacy: true,
      required: false,
      section,
    },
    ...(n < 3
      ? [
          {
            key: `story${n}`,
            label: 'Full story (earlier answer)',
            type: 'textarea',
            rows: 4,
            legacy: true,
            section,
          },
        ]
      : []),
  ];
}

/** Split legacy “2019 — Heading” values into year + heading fields. */
export function hydrateBrandVideoFields(fields = {}) {
  const out = { ...fields };
  for (let n = 1; n <= 3; n += 1) {
    const yearKey = `story${n}Year`;
    const headingKey = `story${n}YearHeading`;
    if (!String(out[yearKey] || '').trim() && String(out[headingKey] || '').trim()) {
      const m = String(out[headingKey]).match(/^(\d{4})\s*[—–-]\s*(.+)$/);
      if (m) {
        out[yearKey] = m[1];
        out[headingKey] = m[2].trim();
      }
    }
  }
  return out;
}

export function isBrandVideoScriptComplete(fields = {}) {
  const req = (key) => String(fields[key] || '').trim().length > 0;
  const introKeys = [
    'introName',
    'specialistRole',
    'coreValueAdd',
    'functionFocus',
    'specialization',
  ];
  if (!introKeys.every(req)) return false;

  const storyComplete = (n) => {
    if (!req(`story${n}Year`) || !req(`story${n}YearHeading`)) return false;
    return BRAND_VIDEO_STORY_FRAMEWORK.every((row) => req(`story${n}${row.suffix}`));
  };
  if (!storyComplete(1) || !storyComplete(2)) return false;

  if (storyHasContent(fields, 3)) {
    const anyFramework = BRAND_VIDEO_STORY_FRAMEWORK.some((row) =>
      req(`story3${row.suffix}`)
    );
    if (anyFramework && !storyComplete(3)) return false;
  }

  return req('experience') && req('futureMission');
}

export function brandVideoScriptFields() {
  return [
    {
      key: 'introName',
      label: "Hi, I'm… (Your name)",
      type: 'text',
      placeholder: "e.g. Hi, I'm Priya Sharma",
      icon: 'user',
      maxLength: 100,
      required: true,
      section: 'Part 1 — Introduction',
    },
    {
      key: 'specialistRole',
      label: 'I am a… (Specialist / Role / Expertise)',
      type: 'text',
      placeholder: 'e.g. Senior Data Engineer',
      icon: 'briefcase',
      maxLength: 100,
      required: true,
      section: 'Part 1 — Introduction',
    },
    {
      key: 'coreValueAdd',
      label: 'I support organisations / people in…',
      type: 'textarea',
      placeholder: 'e.g. Build data-driven solutions for businesses',
      icon: 'users',
      maxLength: 280,
      required: true,
      section: 'Part 1 — Introduction',
      rows: 3,
    },
    {
      key: 'functionFocus',
      label: 'While most professionals in my field focus on…',
      type: 'textarea',
      placeholder: 'e.g. Day-to-day delivery and reporting',
      icon: 'star',
      maxLength: 280,
      required: true,
      section: 'Part 1 — Introduction',
      rows: 2,
    },
    {
      key: 'specialization',
      label: 'I specialise in… (key differentiation)',
      type: 'textarea',
      placeholder: 'e.g. Operational efficiency, innovation, stakeholder alignment',
      icon: 'star',
      maxLength: 280,
      required: true,
      section: 'Part 1 — Introduction',
      rows: 2,
    },
    {
      key: 'awardsCredentials',
      label: 'Awards, certifications, recognitions and top companies (Optional)',
      type: 'textarea',
      placeholder: 'e.g. AWS Certified, worked at Nike, etc.',
      icon: 'trophy',
      maxLength: 280,
      required: false,
      section: 'Part 1 — Introduction',
      rows: 2,
    },
    ...storyFields(1, true),
    ...storyFields(2, true),
    ...storyFields(3, false),
    {
      key: 'experience',
      label: 'My Experience & Methodology Mastered',
      type: 'textarea',
      required: true,
      section: 'Part 3 — Future vision',
      rows: 4,
    },
    {
      key: 'futureMission',
      label: 'My Future Mission / Contribution',
      type: 'textarea',
      required: true,
      section: 'Part 3 — Future vision',
      rows: 4,
    },
  ];
}

const trim = (v) => String(v ?? '').trim();

export function buildStoryNarrative(fields = {}, n) {
  const year = trim(fields[`story${n}Year`]);
  const heading = trim(fields[`story${n}YearHeading`]);
  const villain = trim(fields[`story${n}Villain`]);
  const heroine = trim(fields[`story${n}Heroine`]);
  const methodology = trim(fields[`story${n}Methodology`]);
  const outcome = trim(fields[`story${n}Outcome`]);
  const credibility = trim(fields[`story${n}Credibility`]);
  const action = methodology || heroine;
  const bits = [year, heading, villain, action, outcome, credibility].filter(Boolean);
  if (!bits.length) return '';

  const sentences = [];
  if (year && heading) {
    sentences.push(`In ${year}, ${heading.endsWith('.') ? heading : `${heading}.`}`);
  } else if (heading) {
    sentences.push(heading.endsWith('.') ? heading : `${heading}.`);
  } else if (year) {
    sentences.push(`In ${year}.`);
  }
  if (villain) sentences.push(villain.endsWith('.') ? villain : `${villain}.`);
  if (action) sentences.push(action.endsWith('.') ? action : `${action}.`);
  if (outcome) sentences.push(outcome.endsWith('.') ? outcome : `The result: ${outcome}.`);
  if (credibility) sentences.push(credibility.endsWith('.') ? credibility : `${credibility}.`);
  return sentences.join(' ');
}

export function buildBrandVideoScriptPreview(fields = {}) {
  const lines = [];
  let introHighlight = '';

  const name = trim(fields.introName);
  const role = trim(fields.specialistRole);
  const value = trim(fields.coreValueAdd);
  const focus = trim(fields.functionFocus);
  const spec = trim(fields.specialization);
  const awards = trim(fields.awardsCredentials);

  if (name) {
    introHighlight = name;
    lines.push({ kind: 'intro', text: `Hi, I'm ${name}.`, highlight: name });
  }
  const roleLine = [role && `I am a ${role}.`, value && `I support organisations to ${value}.`]
    .filter(Boolean)
    .join(' ');
  if (roleLine) lines.push({ kind: 'body', text: roleLine });
  if (focus || spec) {
    lines.push({
      kind: 'body',
      text: `While most professionals in my field focus on ${focus || '…'}, I specialise in ${spec || '…'}.`,
    });
  }
  if (awards) lines.push({ kind: 'body', text: awards });

  for (let n = 1; n <= 3; n += 1) {
    const text = buildStoryNarrative(fields, n);
    if (!text) continue;
    lines.push({ kind: 'story', title: `Story ${n}`, text, storyIndex: n });
  }

  const experience = trim(fields.experience);
  const future = trim(fields.futureMission);
  if (experience) lines.push({ kind: 'section', title: 'My experience', text: experience });
  if (future) lines.push({ kind: 'section', title: 'Looking ahead', text: future });

  const fullScript = lines.map((l) => l.text).join('\n\n');
  return { lines, fullScript, introHighlight, hasContent: lines.length > 0 };
}

export function groupsForWizardStep(groups, stepDef) {
  if (!stepDef) return groups;
  if (stepDef.review) return [];
  if (stepDef.sections?.length) {
    return groups.filter((g) => stepDef.sections.includes(g.section));
  }
  if (stepDef.sectionPrefix) {
    return groups.filter((g) => String(g.section || '').startsWith(stepDef.sectionPrefix));
  }
  return groups;
}