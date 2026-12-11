import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';
import { updateUserProfile } from './userService';

/**
 * Saves the learner's B-HAG and profile details the way the app does:
 * city, field of work and B-HAG through `updateMyWelcomeProfile` (it writes her
 * user doc and her Zoho lead: City, Industry_Field_of_Work, Month_B_HAG);
 * years of experience straight to her user doc, which the callable does not take.
 *
 * If the callable is unreachable, the same fields still land on her user doc so
 * the step counts as done; Zoho catches up the next time she saves.
 */
export async function saveLearnerProfileFields(uid, { bhag, city, domain, experience } = {}) {
  if (!uid) throw new Error('Sign in again to save your details.');
  const viaCallable = {};
  if (bhag) viaCallable.bhag = bhag;
  if (city) viaCallable.city = city;
  if (domain) viaCallable.domain = domain;

  const direct = {};
  if (experience) direct.experience = experience;

  if (Object.keys(viaCallable).length) {
    let synced = false;
    if (functions) {
      try {
        await httpsCallable(functions, 'updateMyWelcomeProfile')(viaCallable);
        synced = true;
      } catch (e) {
        console.warn('updateMyWelcomeProfile failed; saving to the profile only:', e?.message);
      }
    }
    if (!synced) {
      Object.assign(direct, viaCallable);
      if (domain) direct.leadershipRole = domain;
    }
  }

  if (Object.keys(direct).length) await updateUserProfile(uid, direct);
}
