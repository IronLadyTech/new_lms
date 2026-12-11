import { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2 } from 'lucide-react';
import TemplateReadOnly from '../mbw/TemplateReadOnly';
import { submissionPreview } from '../../utils/mbwDisplay';
import { getSubmissionBlob, submissionBlobKey } from '../../utils/submissionBlobStore';
import { normalizeSubmissionFiles } from '../../utils/submissionFiles';
import { getSubmissionMediaUrls, hasCloudMedia } from '../../utils/submissionMedia';

function formatSubmissionDate(value) {
  if (!value) return '';
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  // '13 Nov 2026, 12:46 pm' reads the same for every learner; '11/13/2026' does not.
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function mediaKindFromType(fileType) {
  const type = typeof fileType === 'string' ? fileType : '';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  return 'file';
}

/**
 * Read-only view of the learner's own submission (video, file, text, etc.).
 */
export default function LearnerSubmissionPreview({ submission, task, userId, program = 'mbw' }) {
  const [localBlobUrl, setLocalBlobUrl] = useState(null);
  const [localMeta, setLocalMeta] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;

    async function loadLocalBlob() {
      if (!userId || !task?.id || !submission) return;

      const hasCloudMediaUrl = hasCloudMedia(submission);
      const needsLocal =
        submission.hasLocalRecording ||
        submission.storageSkipped ||
        (submission.fileName && !hasCloudMediaUrl);

      if (!needsLocal || hasCloudMediaUrl) return;

      try {
        const record = await getSubmissionBlob(submissionBlobKey(program, userId, task.id));
        if (cancelled || !record?.blob) return;
        objectUrl = URL.createObjectURL(record.blob);
        setLocalBlobUrl(objectUrl);
        setLocalMeta(record.meta || {});
      } catch {
        /* playback falls back to metadata message */
      }
    }

    loadLocalBlob();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [userId, task?.id, submission, program]);

  if (!submission) return null;

  const preview = submissionPreview(submission, task);
  const submittedLabel = formatSubmissionDate(submission.submittedAt || submission.updatedAt);
  const {
    videoUrl: cloudVideoUrl,
    audioUrl: cloudAudioUrl,
    fileUrl: cloudFileUrl,
  } = getSubmissionMediaUrls(submission);
  const localKind =
    localMeta?.kind || mediaKindFromType(submission.fileType || localMeta?.fileType);

  const videoUrl = cloudVideoUrl || (localKind === 'video' ? localBlobUrl : null);
  const audioUrl = cloudAudioUrl || (localKind === 'audio' ? localBlobUrl : null);
  const fileUrl = cloudFileUrl || (localKind === 'file' ? localBlobUrl : null);
  const isVideoTask = task?.type === 'video_record';

  const fileName = submission.fileName || localMeta?.fileName || 'Download file';
  const manyFiles = normalizeSubmissionFiles(submission).filter((f) => f.kind === 'file');
  const hasWeekEntries = (submission.weekEntries?.length ?? 0) > 0;
  const isRecurringPost = task?.type === 'recurring_post' || hasWeekEntries;
  // The ticked items are listed below, so a 'x/y practices done' line above them only repeats them.
  const hasChecklist = (submission.checkedItems?.length ?? 0) > 0;

  return (
    <div className="learner-submission-preview">
      {submittedLabel && (
        <p className="muted learner-submission-preview__meta">
          <CalendarCheck size={16} aria-hidden="true" />
          Submitted {submittedLabel}
        </p>
      )}

      {preview &&
        !submission.textValue &&
        !videoUrl &&
        !audioUrl &&
        !fileUrl &&
        !isRecurringPost &&
        !hasChecklist && <p className="muted learner-submission-preview__summary">{preview}</p>}

      {submission.textValue && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Your response</h3>
          <p className="cx-review-text">{submission.textValue}</p>
        </div>
      )}

      {submission.linkValue && !isRecurringPost && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Link</h3>
          <a href={submission.linkValue} target="_blank" rel="noreferrer">
            {submission.linkValue}
          </a>
        </div>
      )}

      {videoUrl && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Your recording</h3>
          <video
            src={videoUrl}
            controls
            playsInline
            preload="metadata"
            className="cx-review-video mbw-video-record__playback"
          >
            Your browser cannot play this video.
          </video>
          <a href={videoUrl} target="_blank" rel="noreferrer" className="cx-review-media-link">
            Open video in a new tab
          </a>
        </div>
      )}

      {audioUrl && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Your recording</h3>
          <audio src={audioUrl} controls preload="metadata" className="cx-review-audio">
            Your browser cannot play this audio.
          </audio>
        </div>
      )}

      {manyFiles.length > 1 && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Uploaded files</h3>
          <ul className="mbw-submission__files">
            {manyFiles.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noreferrer" download={f.name}>
                  {f.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {fileUrl && manyFiles.length <= 1 && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Uploaded file</h3>
          <a href={fileUrl} target="_blank" rel="noreferrer" download={fileName}>
            {fileName}
          </a>
        </div>
      )}

      {!videoUrl &&
        !audioUrl &&
        !fileUrl &&
        (submission.hasLocalRecording || submission.storageSkipped) && (
          <div className="alert alert-warning" role="status">
            <strong>
              {isVideoTask
                ? 'Recording saved on this device only.'
                : 'File saved on this device only.'}
            </strong>
            <span>
              {' '}
              Cloud playback is unavailable. Re-open this task on the same device, or upload again
              so your
              {isVideoTask ? ' video' : ' file'} is visible here and to your CX team.
            </span>
          </div>
        )}

      {!submission.templateData && submission.form && typeof submission.form === 'object' && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Template</h3>
          <TemplateReadOnly
            templateData={{ templateId: task?.templateId, fields: submission.form }}
            task={task}
          />
        </div>
      )}
      {submission.templateData &&
        (submission.templateData.rows || submission.templateData.fields) && (
          <div className="cx-review-block">
            <h3 className="cx-review-block__title">Template</h3>
            <TemplateReadOnly templateData={submission.templateData} task={task} />
          </div>
        )}

      {hasWeekEntries && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">Weekly posts</h3>
          <ul className="mbw-recurring__history learner-submission-preview__weeks">
            {submission.weekEntries.map((entry, index) => (
              <li key={index}>
                <span className="muted">{entry.weekLabel}</span>{' '}
                {(entry.links || [entry.linkValue]).filter(Boolean).map((link, linkIndex) => (
                  <a key={linkIndex} href={link} target="_blank" rel="noreferrer">
                    {link}
                  </a>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasChecklist && (
        <div className="cx-review-block">
          <h3 className="cx-review-block__title">What you confirmed</h3>
          <ul className="learner-checklist">
            {submission.checkedItems.map((item) => (
              <li key={item} className="learner-checklist__item">
                <CheckCircle2 size={20} aria-hidden="true" className="learner-checklist__icon" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(submission.watchCompleted || submission.status === 'completed') &&
        task?.type === 'watch_only' && (
          <div className="cx-review-block">
            <p className="success-text">You completed this session.</p>
          </div>
        )}
    </div>
  );
}
