import { useState } from 'react';
import { uploadBm100File } from '../../services/bm100Service';
import {
  PROMISES_PARTICIPANT,
  PROMISES_PARTICIPANT_INTRO,
  PROMISES_PARTICIPANT_TITLE,
  PROMISES_TEAM,
  PROMISES_TEAM_INTRO,
  PROMISES_TEAM_TITLE,
  PROMISES_WELCOME,
} from '../../data/promisesAgreementContent';

export const PROMISES_AGREEMENT_TEMPLATE_ID = 'promises-agreement';

/* Same choices as the app's profile salary picker. */
const SALARY_RANGES = ['Less than 5L', '5L - 10L', '10L - 20L', '20L - 30L', '30L - 50L', '50L - 1Cr', 'Above 1Cr'];

const EMPTY = {
  fullName: '',
  contactNo: '',
  email: '',
  linkedinUrl: '',
  salaryRange: '',
  agreementDate: '',
  signatureFileName: '',
  signatureUrl: '',
  agreed: false,
};

/** The saved form, whichever side wrote it: the app saves `form`, the LMS also `templateData.fields`. */
export function promisesFormFrom(submission) {
  return { ...EMPTY, ...(submission?.templateData?.fields || {}), ...(submission?.form || {}) };
}

/** What is still missing, in screen order (the app's rule: missingPromisesAgreementFields). */
export function missingPromisesFields(f) {
  const filled = (v) => Boolean(String(v || '').trim());
  const missing = [];
  if (!filled(f.fullName)) missing.push('Full name');
  if (!filled(f.contactNo)) missing.push('Contact no.');
  if (!filled(f.email)) missing.push('Email');
  if (!filled(f.agreementDate)) missing.push('Date');
  if (!filled(f.signatureUrl)) missing.push('Your signature');
  if (!f.agreed) missing.push('Tick that you have read the Promises and Agreements and agree');
  return missing;
}

function AgreementText() {
  return (
    <div className="promises__text">
      {PROMISES_WELCOME.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <h4>{PROMISES_TEAM_TITLE}</h4>
      {PROMISES_TEAM_INTRO.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <ol>
        {PROMISES_TEAM.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      <h4>{PROMISES_PARTICIPANT_TITLE}</h4>
      {PROMISES_PARTICIPANT_INTRO.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <ol>
        {PROMISES_PARTICIPANT.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Promises and Agreements, as the app has it: she reads the agreement, fills in
 * her details, uploads a photo of her signature and confirms she agrees.
 *
 * Saved as `{ templateId, fields }` (the LMS template shape) plus `form`, the
 * shape the app reads, so a signature given on either side shows on the other.
 */
export default function PromisesAgreementForm({ task, submission, userId, canSubmit, onSave }) {
  const [form, setForm] = useState(() => promisesFormFrom(submission));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const readOnly = !canSubmit;

  const pickSignature = async (file) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setError('Choose a photo or image of your signature (JPG or PNG).');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const uploaded = await uploadBm100File(userId, task.id, file, 'signature');
      if (!uploaded?.url) throw new Error('The signature did not upload.');
      setForm((prev) => ({ ...prev, signatureUrl: uploaded.url, signatureFileName: file.name }));
    } catch (e) {
      setError(`Your signature could not be uploaded. ${e?.message || ''}`.trim());
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const missing = missingPromisesFields(form);
    if (missing.length) {
      setError(`Still needed: ${missing.join(', ')}.`);
      return;
    }
    setError('');
    setSaving(true);
    try {
      const fields = { ...form };
      await onSave({ templateId: PROMISES_AGREEMENT_TEMPLATE_ID, fields });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="promises" onSubmit={submit} noValidate>
      <section className="promises__step">
        <h3>Step 1 · Read the agreement</h3>
        <div className="promises__scroll" tabIndex={0} aria-label="Promises and Agreements">
          <AgreementText />
        </div>
      </section>

      <section className="promises__step">
        <h3>Step 2 · Your agreement</h3>
        <p className="muted">Complete your details, upload your signature, and confirm you agree.</p>

        <div className="promises__grid">
          <label className="promises__field">
            <span>Full name *</span>
            <input value={form.fullName} onChange={(e) => set('fullName', e.target.value)} disabled={readOnly} autoComplete="name" />
          </label>
          <label className="promises__field">
            <span>Contact no. *</span>
            <input type="tel" value={form.contactNo} onChange={(e) => set('contactNo', e.target.value)} disabled={readOnly} autoComplete="tel" />
          </label>
          <label className="promises__field">
            <span>Email *</span>
            <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} disabled={readOnly} autoComplete="email" />
          </label>
          <label className="promises__field">
            <span>
              LinkedIn profile <small className="muted">(optional)</small>
            </span>
            <input type="url" value={form.linkedinUrl} onChange={(e) => set('linkedinUrl', e.target.value)} disabled={readOnly} />
          </label>
          <label className="promises__field">
            <span>
              Salary range <small className="muted">(optional)</small>
            </span>
            <select value={form.salaryRange} onChange={(e) => set('salaryRange', e.target.value)} disabled={readOnly}>
              <option value="">Choose…</option>
              {SALARY_RANGES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="promises__field">
            <span>Date *</span>
            <input type="date" value={form.agreementDate} onChange={(e) => set('agreementDate', e.target.value)} disabled={readOnly} />
          </label>
        </div>

        <div className="promises__signature">
          <span className="promises__label">Upload signature *</span>
          <p className="muted">Sign on paper and photograph it, or upload a clear image of your signature.</p>
          {form.signatureUrl ? (
            <img src={form.signatureUrl} alt="Your signature" className="promises__signature-img" />
          ) : null}
          {!readOnly ? (
            <label className="btn btn-outline btn-sm promises__pick">
              {uploading ? 'Uploading…' : form.signatureUrl ? 'Replace signature' : 'Choose signature image'}
              <input
                type="file"
                accept="image/*"
                className="promises__file"
                disabled={uploading}
                onChange={(e) => pickSignature(e.target.files?.[0])}
              />
            </label>
          ) : null}
        </div>

        <label className="promises__agree">
          <input type="checkbox" checked={Boolean(form.agreed)} onChange={(e) => set('agreed', e.target.checked)} disabled={readOnly} />
          <span>I have read the Promises and Agreements above and I agree</span>
        </label>

        {error ? (
          <p className="promises__error" role="alert">
            {error}
          </p>
        ) : null}

        {!readOnly ? (
          <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
            {saving ? 'Submitting…' : 'Submit agreement'}
          </button>
        ) : null}
      </section>
    </form>
  );
}
