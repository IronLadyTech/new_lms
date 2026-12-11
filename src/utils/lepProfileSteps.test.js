import { describe, expect, it } from 'vitest';
import {
  experienceLabel,
  experienceNumber,
  isLepProfileInfoDone,
  isProfileStepDone,
  learnerBhagText,
  PROFILE_STEP,
} from './lepProfileSteps';
import { missingProfileFields } from '../components/lepNext/LepProfileStepForm';
import { computeSectionProgress, getCurrentSectionId, isPreparationComplete } from './lepProgramUtils';
import { LEP_STATIC_TASKS } from '../data/lepStaticTasks';
import { SUBMISSION_STATUS } from '../services/lepService';

describe('B-HAG, as the app reads it', () => {
  it('takes the goal saved in the app or on the Zoho lead', () => {
    expect(learnerBhagText({ bhag: 'Lead a team of 50' })).toBe('Lead a team of 50');
    expect(learnerBhagText({ zohoLead: { Month_B_HAG: 'Become CXO' } })).toBe('Become CXO');
    expect(learnerBhagText({ lead: { 'B-HAG (Next 3 month)': 'Start my firm' } })).toBe('Start my firm');
  });

  it('ignores placeholders and yes/no answers', () => {
    expect(learnerBhagText({ bhag: 'Yes' })).toBe('');
    expect(learnerBhagText({ bhag: 'N/A' })).toBe('');
    expect(isProfileStepDone(PROFILE_STEP.BHAG, {})).toBe(false);
  });
});

describe('profile details, as the app reads them', () => {
  it('needs city, field of work and experience', () => {
    expect(isLepProfileInfoDone({ city: 'Pune', domain: 'HR' })).toBe(false);
    expect(isLepProfileInfoDone({ city: 'Pune', domain: 'HR', experience: '8 years' })).toBe(true);
    expect(
      isLepProfileInfoDone({ city: 'Pune', leadershipRole: 'HR', zohoLead: { Total_Years_Of_Experience: 12 } })
    ).toBe(true);
  });

  it('saves experience the way the app does', () => {
    expect(experienceLabel('8')).toBe('8 years');
    expect(experienceLabel('8 yrs')).toBe('8 years');
    expect(experienceNumber('12 years')).toBe('12');
    expect(missingProfileFields(PROFILE_STEP.DETAILS, { city: 'Pune', domain: '', experience: '' })).toEqual([
      'your field of work',
      'your years of experience',
    ]);
  });
});

describe('Pre-Program profile steps never lock later lessons', () => {
  const prep = LEP_STATIC_TASKS.filter((t) => t.phase === 'pre-program');
  const states = (statusFor) =>
    prep.map((task) => ({ task, status: statusFor(task), isComplete: statusFor(task) === SUBMISSION_STATUS.COMPLETED }));

  it('counts preparation complete once NSDC is done, B-HAG or not', () => {
    const ts = states((t) => (t.profileStep ? SUBMISSION_STATUS.UNLOCKED : SUBMISSION_STATUS.COMPLETED));
    expect(isPreparationComplete(ts)).toBe(true);
    const progress = computeSectionProgress(ts, null);
    expect(progress['pre-program'].done).toBe(1);
    expect(progress['pre-program'].total).toBe(3);
    expect(getCurrentSectionId(progress)).not.toBe('pre-program');
  });

  it('keeps preparation open while NSDC is not done', () => {
    const ts = states(() => SUBMISSION_STATUS.UNLOCKED);
    expect(isPreparationComplete(ts)).toBe(false);
  });
});
