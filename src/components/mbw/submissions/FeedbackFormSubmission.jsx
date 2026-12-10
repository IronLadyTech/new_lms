import { useContext, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { AuthContext } from '../../../context/AuthContext';
import { feedbackFormUrl } from '../../../utils/feedbackForms';

/*
 * A feedback task whose form is known (`task.formUrl`): the form itself, inside
 * the lesson, with her details filled in. A form in another site's frame cannot
 * tell this page it was sent, so she confirms with one button, and the task is
 * handed in with the form's address, as the mobile app does.
 */
export default function FeedbackFormSubmission({ task, submission, canSubmit, onSubmit }) {
  const auth = useContext(AuthContext);
  const profile = auth?.profile || null;
  const [busy, setBusy] = useState(false);
  const sent = Boolean(submission?.linkValue || submission?.submittedAt) && !canSubmit;

  if (sent) {
    return (
      <div className="mbw-submission feedback-form feedback-form--done" role="status">
        <strong>Thank you. Your feedback is in.</strong>
        <p>It shapes what we reinforce in the sessions ahead.</p>
      </div>
    );
  }

  const embedSrc = feedbackFormUrl(task.formUrl, profile, { embed: true });
  const openSrc = feedbackFormUrl(task.formUrl, profile);

  return (
    <div className="mbw-submission feedback-form">
      <iframe
        className="feedback-form__frame"
        src={embedSrc}
        title={`${task.title} form`}
        loading="lazy"
      />
      <div className="feedback-form__foot">
        <a className="feedback-form__open" href={openSrc} target="_blank" rel="noreferrer">
          <ExternalLink size={16} aria-hidden="true" />
          Open the form in a new tab
        </a>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canSubmit || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSubmit({ linkValue: task.formUrl });
            } finally {
              setBusy(false);
            }
          }}
        >
          I have submitted the form
        </button>
      </div>
      <p className="feedback-form__note">
        Submit the form first, then tap the button so the task is marked done.
      </p>
    </div>
  );
}
