import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { saveLearnerProfileFields } from '../../services/welcomeProfileService';
import {
  FIELDS_OF_WORK,
  PROFILE_STEP,
  experienceLabel,
  experienceNumber,
  isProfileStepDone,
  learnerBhagText,
  learnerProfileDetails,
} from '../../utils/lepProfileSteps';

function initialValues(step, profile) {
  if (step === PROFILE_STEP.BHAG) return { bhag: learnerBhagText(profile) };
  const { city, domain, experience } = learnerProfileDetails(profile);
  return { city, domain, experience: experienceNumber(experience) };
}

/** What is missing, in the words of the form. Empty when it can be saved. */
export function missingProfileFields(step, values) {
  if (step === PROFILE_STEP.BHAG) return values.bhag?.trim() ? [] : ['your B-HAG'];
  const missing = [];
  if (!values.city?.trim()) missing.push('your city');
  if (!values.domain?.trim()) missing.push('your field of work');
  if (!values.experience?.toString().trim()) missing.push('your years of experience');
  return missing;
}

/**
 * Pre-Program "Update your B-HAG" and "Complete your profile details", as in the
 * app's Profile. These save to her profile, not as a submission: the step is
 * done when the profile has them, wherever she filled them in.
 */
export default function LepProfileStepForm({ task }) {
  const { user, profile, refreshProfile } = useAuth();
  const step = task.profileStep;
  const done = isProfileStepDone(step, profile);
  const [editing, setEditing] = useState(!done);
  const [values, setValues] = useState(() => initialValues(step, profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (key, value) => setValues((prev) => ({ ...prev, [key]: value }));

  const save = async (e) => {
    e.preventDefault();
    const missing = missingProfileFields(step, values);
    if (missing.length) {
      setError(`Add ${missing.join(', ')} to save.`);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveLearnerProfileFields(
        user?.uid,
        step === PROFILE_STEP.BHAG
          ? { bhag: values.bhag.trim() }
          : {
              city: values.city.trim(),
              domain: values.domain.trim(),
              experience: experienceLabel(values.experience),
            }
      );
      await refreshProfile?.();
      setEditing(false);
    } catch (err) {
      setError(`Your details were not saved. ${err?.message || 'Try again.'}`.trim());
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    const saved = initialValues(step, profile);
    return (
      <div className="profile-step profile-step--done">
        {step === PROFILE_STEP.BHAG ? (
          <blockquote className="profile-step__bhag">{saved.bhag}</blockquote>
        ) : (
          <dl className="promises-readonly">
            <div>
              <dt>Current city</dt>
              <dd>{saved.city}</dd>
            </div>
            <div>
              <dt>Field of work</dt>
              <dd>{saved.domain}</dd>
            </div>
            <div>
              <dt>Years of experience</dt>
              <dd>{experienceLabel(saved.experience)}</dd>
            </div>
          </dl>
        )}
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setValues(saved);
            setEditing(true);
          }}
        >
          {step === PROFILE_STEP.BHAG ? 'Edit my B-HAG' : 'Edit my details'}
        </button>
      </div>
    );
  }

  return (
    <form className="promises profile-step" onSubmit={save} noValidate>
      {step === PROFILE_STEP.BHAG ? (
        <label className="promises__field">
          <span>My B-HAG (Big Hairy Audacious Goal)</span>
          <small className="muted">Write it in one sentence. We use it across LEP.</small>
          <textarea
            rows={3}
            value={values.bhag}
            onChange={(e) => set('bhag', e.target.value)}
            placeholder="Name the goal big enough to scare you"
            maxLength={500}
          />
        </label>
      ) : (
        <div className="profile-step__fields">
          <label className="promises__field">
            <span>Current city</span>
            <small className="muted">Find nearby mentors and peers</small>
            <input
              value={values.city}
              onChange={(e) => set('city', e.target.value)}
              placeholder="Your city, for example Bengaluru"
              autoComplete="address-level2"
            />
          </label>
          <label className="promises__field">
            <span>Field of work</span>
            <select value={values.domain} onChange={(e) => set('domain', e.target.value)}>
              <option value="">Choose…</option>
              {values.domain && !FIELDS_OF_WORK.includes(values.domain) ? (
                <option value={values.domain}>{values.domain}</option>
              ) : null}
              {FIELDS_OF_WORK.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label className="promises__field">
            <span>Years of experience</span>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="60"
              value={values.experience}
              onChange={(e) => set('experience', e.target.value)}
              placeholder="For example 8"
            />
          </label>
        </div>
      )}
      {error ? (
        <p className="promises__error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="profile-step__actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : step === PROFILE_STEP.BHAG ? 'Save my B-HAG' : 'Save my details'}
        </button>
        {done ? (
          <button type="button" className="btn btn-outline" onClick={() => setEditing(false)} disabled={saving}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
