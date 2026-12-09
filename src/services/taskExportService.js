import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

/** Learner photos uploaded before Day 1 (LEP task "Your photograph before Day 1"). */
export const LEP_PHOTO_TASK_ID = 'lep-photo-day1';

/**
 * Every file learners uploaded for one task, zipped on the server and named after each learner.
 * @returns {{ ok: boolean, count: number, skipped: number, url?: string, fileName?: string, reason?: string }}
 */
export async function exportTaskFiles({ program = 'lep', taskId, batchId = '' }) {
  const fn = httpsCallable(functions, 'exportTaskFiles', { timeout: 300000 });
  const { data } = await fn({ program, taskId, batchId });
  return data || { ok: false, count: 0, skipped: 0, reason: 'No answer from the server.' };
}
