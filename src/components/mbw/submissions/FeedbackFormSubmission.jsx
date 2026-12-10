import { useContext, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { AuthContext } from '../../../context/AuthContext';
import { feedbackFormUrl } from '../../../utils/feedbackForms';

/*
 * A feedback task whose form is known (`task.formUrl`): the form itself, inside
 * the lesson, with her details filled in.
 *
 * Google and Zoho do not tell another site that a form was sent, and their pages
 * cannot be read from here. What this page can see is the form's frame loading a
 * new page: that happens when she sends it (or moves to its next section). So
 * the button stays off until the form has moved past the page it opened on.
 * If she opens the form in a new tab instead, nothing here can see it, and the
 * button turns on once she has opened it.
 */
export default function FeedbackFormSubmission({ task, submission, canSubmit, onSubmit }) {
  const auth = useContext(AuthContext);
  const profile = auth?.profile || null;
  const [busy, setBusy] = useState(false);
  const [frameLoads, setFrameLoads] = useState(0);
  const [openedOutside, setOpenedOutside] = useState(false);
  const formMoved = frameLoads >= 2 || openedOutside;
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
        onLoad={() => setFrameLoads((n) => n + 1)}
      />
      <div className="feedback-form__foot">
        <a
          className="feedback-form__open"
          href={openSrc}
          target="_blank"
          rel="noreferrer"
          onClick={() => setOpenedOutside(true)}
        >
          <ExternalLink size={16} aria-hidden="true" />
          Open the form in a new tab
        </a>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canSubmit || busy || !formMoved}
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
        {formMoved
          ? 'Sent the form? Tap the button so the task is marked done.'
          : 'The button turns on once you have sent the form above.'}
      </p>
    </div>
  );
}
