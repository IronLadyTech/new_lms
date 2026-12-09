import { SUBMISSION_STATUS } from '../services/mbwService';
import { PROGRAMS } from '../data/programTypes';
import { summaryForPhases } from './progressSummary';
import { MBW_PROGRAM_SECTIONS } from '../data/mbwProgramStructure';
import { BM100_PROGRAM_SECTIONS } from '../data/bm100ProgramStructure';

/** Phases currently live for CX dashboards — avoids diluting metrics with locked future quarters.
 *  Reviews always use the full task list (not this filter). */
export const CX_ACTIVE_PHASES = {
  [PROGRAMS.MBW]: ['pre-preparation', 'quarter-1'],
  [PROGRAMS.LEP]: [],
  [PROGRAMS.BM100]: [
    'preparation',
    'onboarding',
    'phase-1-foundation',
    'phase-2-pitch-strategy',
    'phase-3-board-ready',
    'phase-4-challenges',
    'graduation',
  ],
};

function getProgramSections(program = PROGRAMS.MBW) {
  if (program === PROGRAMS.BM100) return BM100_PROGRAM_SECTIONS;
  return MBW_PROGRAM_SECTIONS;
}

export function filterCxTasks(tasks, program = PROGRAMS.MBW) {
  const phases = CX_ACTIVE_PHASES[program];
  if (!phases?.length) return tasks;
  const scoped = (tasks || []).filter((t) => phases.includes(t.phase));
  return scoped.length ? scoped : tasks;
}

const MODULE_LABELS_MBW = Object.fromEntries(
  MBW_PROGRAM_SECTIONS.map((s) => [s.id, { title: s.title, subtitle: s.subtitle }])
);
const MODULE_LABELS_BM100 = Object.fromEntries(
  BM100_PROGRAM_SECTIONS.map((s) => [s.id, { title: s.title, subtitle: s.subtitle }])
);

/** Group tasks under program modules (Pre-Preparation, Quarter 1, …) in journey order. */
export function groupTasksByModule(tasks = [], program = PROGRAMS.MBW) {
  const programSections = getProgramSections(program);
  const moduleLabels = program === PROGRAMS.BM100 ? MODULE_LABELS_BM100 : MODULE_LABELS_MBW;
  const byPhase = {};
  tasks.forEach((t) => {
    const phase = t.phase || 'other';
    if (!byPhase[phase]) byPhase[phase] = [];
    byPhase[phase].push(t);
  });

  const groups = [];
  programSections.forEach((section) => {
    const list = byPhase[section.id];
    if (!list?.length) return;
    groups.push({
      id: section.id,
      title: section.title,
      subtitle: section.subtitle,
      tasks: [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    });
  });

  Object.keys(byPhase).forEach((phase) => {
    if (programSections.some((s) => s.id === phase)) return;
    const meta = moduleLabels[phase];
    groups.push({
      id: phase,
      title: meta?.title || phase.replace(/-/g, ' '),
      subtitle: meta?.subtitle || '',
      tasks: [...byPhase[phase]].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    });
  });

  return groups;
}

export function moduleCompletionPct(students, moduleTasks, submissions) {
  if (!students.length || !moduleTasks.length) return 0;
  const done = countCompletedCells(students, moduleTasks, submissions);
  const possible = students.length * moduleTasks.length;
  return possible ? Math.round((done / possible) * 100) : 0;
}

export function buildModuleTaskBreakdown(students, tasks, submissions, program = PROGRAMS.MBW) {
  const index = buildSubmissionIndex(submissions);

  return groupTasksByModule(tasks, program).map((mod) => ({
    ...mod,
    completionPct: moduleCompletionPct(students, mod.tasks, submissions),
    taskRows: mod.tasks.map((t) => ({
      task: t,
      completed: students.filter((s) => isCxSubmissionComplete(index[s.id]?.[t.id])),
      notCompleted: students.filter((s) => !isCxSubmissionComplete(index[s.id]?.[t.id])),
    })),
  }));
}

/** Matches learner completion: submitted or approved counts as done. */
export function isCxSubmissionComplete(submission) {
  if (!submission) return false;
  const status = submission.status;
  return (
    status === SUBMISSION_STATUS.COMPLETED ||
    status === SUBMISSION_STATUS.SUBMITTED ||
    status === SUBMISSION_STATUS.UNDER_REVIEW
  );
}

export function buildSubmissionIndex(submissions = []) {
  const map = {};
  submissions.forEach((s) => {
    if (!map[s.userId]) map[s.userId] = {};
    map[s.userId][s.taskId] = s;
  });
  return map;
}

export function countCompletedCells(students, tasks, submissions) {
  const index = buildSubmissionIndex(submissions);
  const phases = [...new Set((tasks || []).map((t) => t.phase).filter(Boolean))];

  let done = 0;
  students.forEach((student) => {
    /*
     * Each learner's own record first. It is kept current as they submit, so
     * the figure is the same either way — but this route does not need the
     * programme's submission history to be downloaded to produce it.
     */
    const rolled = summaryForPhases(student?.mbwProgress, phases);
    if (rolled) {
      done += rolled.complete;
      return;
    }
    tasks.forEach((task) => {
      const sub = index[student.id]?.[task.id];
      if (isCxSubmissionComplete(sub)) done += 1;
    });
  });
  return done;
}
