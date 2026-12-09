/**
 * Legacy spreadsheet labels — prefer `task.type` on bm100StaticTasks / Firestore `bm100_tasks`.
 * BM100TaskContent branches on TASK_TYPES, not this file.
 */
import { TASK_TYPES } from '../services/mbwService';
import { getBm100StaticTasks } from './bm100StaticTasks';

const TYPE_TO_METHOD = {
  [TASK_TYPES.WATCH_ONLY]: 'watch',
  [TASK_TYPES.TEXT]: 'text',
  [TASK_TYPES.LINK]: 'link',
  [TASK_TYPES.EDITABLE_TEMPLATE]: 'template',
  [TASK_TYPES.FILE_UPLOAD]: 'upload',
  [TASK_TYPES.VIDEO_RECORD]: 'video',
  [TASK_TYPES.CHECKLIST]: 'checklist',
  [TASK_TYPES.RECURRING_POST]: 'link',
};

/**
 * upload   — upload a file (e.g. resume)
 * text     — type short answer in LMS
 * link     — paste URL
 * video    — record or upload media
 * checklist — tick items in LMS
 * template — editable form/table in LMS
 * watch    — attend / watch session only
 */
export const BM100_SUBMISSION_METHOD = {
  UPLOAD: 'upload',
  TEXT: 'text',
  LINK: 'link',
  VIDEO: 'video',
  CHECKLIST: 'checklist',
  TEMPLATE: 'template',
  WATCH: 'watch',
};

/** @type {Record<string, { method: string, note?: string }>} */
export const BM100_SUBMISSION_SPEC = {
  'bm100-wk1-4': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Core Brand Story' },
  'bm100-wk1-3': { method: BM100_SUBMISSION_METHOD.CHECKLIST },
  'bm100-wk1-2': { method: BM100_SUBMISSION_METHOD.UPLOAD, note: 'Core Brand Story Template' },
  'bm100-prep-27-principles': { method: BM100_SUBMISSION_METHOD.WATCH, note: '27 Principles video' },
  'bm100-prep-5-rituals': { method: BM100_SUBMISSION_METHOD.WATCH, note: '5 Rituals video' },
  'bm100-wk1-1': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Milestone Table' },
  'bm100-wk1': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Core Brand Video Script' },
  'bm100-wk2': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk3': { method: BM100_SUBMISSION_METHOD.UPLOAD, note: 'Resume' },
  'bm100-wk4': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'ERRC Table' },
  'bm100-wk5': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Theme Table' },
  'bm100-wk6': { method: BM100_SUBMISSION_METHOD.TEXT },
  'bm100-wk7': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk8': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk9': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Pitch document' },
  'bm100-wk10': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk11': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk12': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Strategy problem statement' },
  'bm100-politics-pre': { method: BM100_SUBMISSION_METHOD.TEXT, note: 'Top 3 challenges' },
  'bm100-politics-session': { method: BM100_SUBMISSION_METHOD.TEXT, note: '5 steps practice' },
  'bm100-wk13': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Strategy document' },
  'bm100-wk14': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Updated strategy' },
  'bm100-wk15': { method: BM100_SUBMISSION_METHOD.UPLOAD, note: 'Progress Table' },
  'bm100-wk16': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk17': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk18': { method: BM100_SUBMISSION_METHOD.LINK },
  'bm100-wk19': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Super Power mapping' },
  'bm100-wk20': { method: BM100_SUBMISSION_METHOD.TEMPLATE, note: 'Milestone Table' },
  'bm100-wk21': { method: BM100_SUBMISSION_METHOD.VIDEO, note: 'Voice note' },
  'bm100-wk22': { method: BM100_SUBMISSION_METHOD.TEXT },
  'bm100-wk23': { method: BM100_SUBMISSION_METHOD.TEXT },
  'bm100-wk24': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk25': { method: BM100_SUBMISSION_METHOD.VIDEO },
  'bm100-wk26': { method: BM100_SUBMISSION_METHOD.WATCH },
};

export function getBm100SubmissionMethod(taskId) {
  const fromSpec = BM100_SUBMISSION_SPEC[taskId]?.method;
  if (fromSpec) return fromSpec;
  const task = getBm100StaticTasks().find((t) => t.id === taskId);
  if (!task?.type) return null;
  return TYPE_TO_METHOD[task.type] || null;
}
