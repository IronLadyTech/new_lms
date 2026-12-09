import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Play, SkipForward } from 'lucide-react';
import {
  TEMPLATE_IDS,
  createTemplateFields,
  getFormTemplate,
  isTemplateComplete,
} from '../../../data/formTemplates/registry';
import {
  CORE_STORY_ARC_FIELDS,
  CORE_STORY_GUIDANCE,
  coreStoryDisplayTitle,
  coreStoryFieldKey,
  isCoreStoryRowComplete,
  sessionSkippedStorageKey,
  sessionStartedStorageKey,
} from '../../../data/formTemplates/coreStoryPracticeTemplate';
import CoreStorySessionConnect from './CoreStorySessionConnect';
import {
  clearTemplateDraft,
  readTemplateDraft,
  writeTemplateDraft,
} from '../../../utils/templateDrafts';

const templateId = TEMPLATE_IDS.CORE_BRAND_STORY;

function readStarted(taskId) {
  try {
    return sessionStorage.getItem(sessionStartedStorageKey(taskId)) === '1';
  } catch {
    return false;
  }
}

function writeStarted(taskId) {
  try {
    sessionStorage.setItem(sessionStartedStorageKey(taskId), '1');
  } catch {
    /* ignore */
  }
}

function readSkipped(taskId) {
  try {
    return sessionStorage.getItem(sessionSkippedStorageKey(taskId)) === '1';
  } catch {
    return false;
  }
}

function writeSkipped(taskId) {
  try {
    sessionStorage.setItem(sessionSkippedStorageKey(taskId), '1');
  } catch {
    /* ignore */
  }
}

function StoryField({ storyIndex, spec, value, locked, onChange }) {
  const id = `${storyIndex}-${spec.suffix}`;
  const common = {
    id,
    readOnly: locked,
    value: value || '',
    placeholder: locked ? '' : spec.placeholder,
    onChange: (e) => onChange(e.target.value),
    className: 'core-story-field__input',
  };

  return (
    <div
      className={`core-story-field${spec.dividerBefore ? ' core-story-field--divider' : ''}${
        spec.paired ? ' core-story-field--half' : ''
      }`}
    >
      <label className="core-story-field__label" htmlFor={id}>
        {spec.label}
      </label>
      {spec.type === 'textarea' ? (
        <textarea {...common} rows={spec.rows || 2} />
      ) : (
        <input type="text" {...common} />
      )}
    </div>
  );
}

export default function CoreStoryPracticeEditor({
  task,
  submission,
  canSubmit,
  onSave,
  submitLabel = '',
  draftKey = '',
  locked = false,
  onDraftChange,
  onDiscard,
  lessonVideoUrl = '',
  watchPercent = 0,
  watchThreshold = 0.9,
  onWatchProgress,
  onWatchMarkComplete,
}) {
  const definition = getFormTemplate(templateId);

  const startingFields = () => {
    const saved = {
      ...createTemplateFields(templateId),
      ...(submission?.templateData?.templateId === templateId ? submission.templateData.fields : {}),
    };
    const draft = readTemplateDraft(draftKey);
    return draft ? { ...saved, ...draft.fields } : saved;
  };

  const [fields, setFields] = useState(startingFields);
  const [activeStory, setActiveStory] = useState(1);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [draftSavedAt, setDraftSavedAt] = useState(() => readTemplateDraft(draftKey)?.savedAt || null);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [videoSkipped, setVideoSkipped] = useState(() => readSkipped(task.id));
  const draftTimer = useRef(null);

  const videoWatched = Boolean(
    submission?.watchCompleted || watchPercent >= watchThreshold || (watchPercent >= 1 && lessonVideoUrl)
  );
  const hasVideo = Boolean(String(lessonVideoUrl || '').trim());
  const showConnect = !locked && bridgeOpen;

  useEffect(() => {
    if (!hasVideo && !locked) writeStarted(task.id);
  }, [hasVideo, locked, task.id]);

  useEffect(() => {
    setFields(startingFields());
    setValidationError('');
    setActiveStory(1);
    setBridgeOpen(false);
    setVideoSkipped(readSkipped(task.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, submission?.templateData, draftKey]);

  useEffect(() => () => clearTimeout(draftTimer.current), []);

  const noteDraft = (at) => {
    setDraftSavedAt(at);
    onDraftChange?.(at);
  };

  const persistFields = (next) => {
    setFields(next);
    if (draftKey) {
      clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(() => {
        const at = writeTemplateDraft(draftKey, next);
        if (at) noteDraft(at);
      }, 800);
    }
    if (validationError) setValidationError('');
  };

  const updateField = (storyIndex, suffix, value) => {
    persistFields({ ...fields, [coreStoryFieldKey(storyIndex, suffix)]: value });
  };

  const saveDraftNow = () => {
    clearTimeout(draftTimer.current);
    const at = writeTemplateDraft(draftKey, fields);
    if (at) noteDraft(at);
  };

  const enterPractice = ({ skipped = false, markWatched = false } = {}) => {
    if (markWatched && onWatchMarkComplete) onWatchMarkComplete();
    if (skipped) {
      writeSkipped(task.id);
      setVideoSkipped(true);
    }
    writeStarted(task.id);
    setBridgeOpen(false);
  };

  const handleSave = async () => {
    if (!isTemplateComplete(templateId, { fields })) {
      setValidationError('Fill every required field in all three stories before submitting.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ templateId, fields });
      clearTimeout(draftTimer.current);
      clearTemplateDraft(draftKey);
      noteDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    if (activeStory < 3) {
      setActiveStory(activeStory + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    handleSave();
  };

  const storyDone = useMemo(
    () => ({
      1: isCoreStoryRowComplete(1, fields),
      2: isCoreStoryRowComplete(2, fields),
      3: isCoreStoryRowComplete(3, fields),
    }),
    [fields]
  );

  const complete = useMemo(() => isTemplateComplete(templateId, { fields }), [fields]);
  const nextLabel = activeStory < 3 ? 'Save & Next Story' : 'Submit Core Stories';
  const showWatchedBar = videoWatched && !videoSkipped;
  const showSkippedBar = videoSkipped && !videoWatched;
  const showSessionCard = !videoSkipped && !videoWatched;

  if (showConnect) {
    return (
      <div className="core-story-practice core-story-practice--connect">
        <CoreStorySessionConnect
          taskId={task.id}
          videoUrl={lessonVideoUrl}
          title={task.title}
          watchPercent={watchPercent}
          threshold={watchThreshold}
          captionsUrl={task.captionsUrl || task.captionUrl || ''}
          onWatchProgress={onWatchProgress}
          onWatchComplete={onWatchMarkComplete}
          onContinueWatched={() => enterPractice({ markWatched: true })}
          onContinueSkipped={() => enterPractice({ skipped: true })}
        />
      </div>
    );
  }

  const setupPair = CORE_STORY_ARC_FIELDS.filter((f) => f.suffix === 'Title' || f.suffix === 'Timeline');
  const narrativeFields = CORE_STORY_ARC_FIELDS.filter(
    (f) => f.suffix !== 'Title' && f.suffix !== 'Timeline'
  );

  return (
    <div className={`core-story-practice${locked ? ' core-story-practice--locked' : ''}`}>
      <header className="core-story-practice__header">
        <div className="core-story-practice__header-row">
          <div>
            <span className="core-story-practice__kicker">100 Board Members · Prep 1</span>
            <h2 className="core-story-practice__title">Core story Practice</h2>
          </div>
        </div>
        <div className="core-story-practice__progress" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`core-story-practice__progress-seg${
                n <= activeStory ? ' is-filled' : ''
              }${storyDone[n] ? ' is-done' : ''}`}
            />
          ))}
        </div>
      </header>

      {showWatchedBar && (
        <button
          type="button"
          className="core-story-practice__rec-bar core-story-practice__rec-bar--watched"
          onClick={() => setBridgeOpen(true)}
        >
          <CheckCircle2 size={20} className="core-story-practice__rec-icon" aria-hidden="true" />
          <span>Session 1 Recording · Watched</span>
          <span className="core-story-practice__rec-action">Rewatch</span>
        </button>
      )}

      {showSkippedBar && (
        <div className="core-story-practice__rec-bar">
          <span>Session Recording skipped</span>
          <button
            type="button"
            className="core-story-practice__rec-action"
            onClick={() => {
              setVideoSkipped(false);
              try {
                sessionStorage.removeItem(sessionSkippedStorageKey(task.id));
              } catch {
                /* ignore */
              }
              setBridgeOpen(true);
            }}
          >
            Watch anytime
          </button>
        </div>
      )}

      {showSessionCard && (
        <section className="core-story-practice__rec-card">
          <div className="core-story-practice__rec-card-head">
            <div>
              <span className="core-story-practice__rec-duration">Session Recording · Optional</span>
              <p className="core-story-practice__rec-name">Core Story Masterclass</p>
            </div>
          </div>
          <p className="core-story-practice__rec-hint muted">
            Watch the session recording first, or skip the video and complete your 3 stories right away.
          </p>
          <div className="core-story-practice__rec-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setBridgeOpen(true)}
            >
              <Play size={16} aria-hidden="true" />
              Watch Session
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                writeSkipped(task.id);
                setVideoSkipped(true);
              }}
            >
              <SkipForward size={16} aria-hidden="true" />
              Skip Video
            </button>
          </div>
        </section>
      )}

      <p className="core-story-practice__guidance">{CORE_STORY_GUIDANCE}</p>

      <div className="core-story-practice__tabs" role="tablist" aria-label="Core stories">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            id={`core-story-tab-${n}`}
            role="tab"
            aria-selected={activeStory === n}
            className={`core-story-practice__tab${activeStory === n ? ' is-active' : ''}${
              storyDone[n] && activeStory !== n ? ' is-complete' : ''
            }`}
            onClick={() => !locked && setActiveStory(n)}
          >
            {storyDone[n] && activeStory !== n ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : null}
            Story {n}
          </button>
        ))}
      </div>

      <section
        className="core-story-practice__card"
        role="tabpanel"
        aria-labelledby={`core-story-tab-${activeStory}`}
      >
        <header className="core-story-practice__card-head">
          <h3 className="core-story-practice__card-title">
            Story {activeStory} · {coreStoryDisplayTitle(activeStory, fields)}
          </h3>
          <span className="core-story-practice__card-badge">{activeStory} of 3</span>
        </header>

        <div className="core-story-practice__setup-row">
          {setupPair.map((spec) => (
            <StoryField
              key={spec.suffix}
              storyIndex={activeStory}
              spec={spec}
              value={fields[coreStoryFieldKey(activeStory, spec.suffix)]}
              locked={locked}
              onChange={(v) => updateField(activeStory, spec.suffix, v)}
            />
          ))}
        </div>

        {narrativeFields.map((spec) => (
          <StoryField
            key={spec.suffix}
            storyIndex={activeStory}
            spec={spec}
            value={fields[coreStoryFieldKey(activeStory, spec.suffix)]}
            locked={locked}
            onChange={(v) => updateField(activeStory, spec.suffix, v)}
          />
        ))}
      </section>

      {validationError ? (
        <p className="alert alert-error" role="alert">
          {validationError}
        </p>
      ) : null}

      {!locked && (
        <footer className="core-story-practice__footer">
          {draftKey ? (
            <button type="button" className="btn btn-outline" onClick={saveDraftNow}>
              Save Draft
            </button>
          ) : null}
          {onDiscard ? (
            <button type="button" className="template-actions__discard" onClick={onDiscard}>
              Discard changes
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-lg core-story-practice__submit"
            disabled={!canSubmit || saving || (activeStory === 3 && !complete)}
            onClick={handleNext}
          >
            {saving ? 'Saving…' : activeStory === 3 ? submitLabel || definition.submitLabel : nextLabel}
          </button>
        </footer>
      )}

      {draftSavedAt && !onDraftChange ? (
        <p className="muted core-story-practice__draft-note">
          Draft saved on this device ·{' '}
          {new Date(draftSavedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
        </p>
      ) : null}
    </div>
  );
}