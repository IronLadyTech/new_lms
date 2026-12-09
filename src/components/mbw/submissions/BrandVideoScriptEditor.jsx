import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clapperboard,
  Clock,
  Lightbulb,
  Star,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {
  TEMPLATE_IDS,
  createTemplateFields,
  getFormTemplate,
  isFieldValueFilled,
  isTemplateComplete,
  templateRequirements,
} from '../../../data/formTemplates/registry';
import {
  BRAND_VIDEO_UPCOMING_PARTS,
  groupsForWizardStep,
  hydrateBrandVideoFields,
} from '../../../data/formTemplates/brandVideoScriptTemplate';
import BrandVideoKeyStoriesPanel from './BrandVideoKeyStoriesPanel';
import BrandVideoFutureVisionPanel from './BrandVideoFutureVisionPanel';
import BrandVideoReviewPanel from './BrandVideoReviewPanel';
import { changedTemplateCells } from '../../../utils/submissionVersions';
import {
  clearTemplateDraft,
  readTemplateDraft,
  writeTemplateDraft,
} from '../../../utils/templateDrafts';
import BrandVideoScriptPreview from './BrandVideoScriptPreview';

const templateId = TEMPLATE_IDS.BRAND_VIDEO_SCRIPT;

const FIELD_ICONS = {
  user: User,
  briefcase: Briefcase,
  users: Users,
  star: Star,
  trophy: Trophy,
};

function groupFields(fields = []) {
  const groups = [];
  const seen = new Set();
  fields.forEach((field) => {
    const section = field.section || 'Details';
    if (!seen.has(section)) {
      seen.add(section);
      groups.push({
        section,
        fields: fields.filter((item) => (item.section || 'Details') === section),
      });
    }
  });
  return groups;
}

function ScriptField({ field, value, onChange, locked, changed }) {
  const Icon = field.icon ? FIELD_ICONS[field.icon] : null;
  const len = String(value || '').length;
  const max = field.maxLength;
  const isTextarea = field.type === 'textarea' || (!field.type && field.type !== 'text');

  return (
    <div
      className={`brand-video-field${changed?.has(field.key) ? ' is-changed' : ''}`}
      data-field={field.key}
    >
      <div className="brand-video-field__head">
        {Icon ? (
          <span className="brand-video-field__icon" aria-hidden="true">
            <Icon size={18} />
          </span>
        ) : (
          <span className="brand-video-field__num" aria-hidden="true">
            {field.storyIndex || ''}
          </span>
        )}
        <label className="brand-video-field__label" htmlFor={field.key}>
          {field.label}
        </label>
        {max ? (
          <span className="brand-video-field__count muted">
            {len}/{max}
          </span>
        ) : null}
      </div>
      {isTextarea ? (
        <textarea
          id={field.key}
          rows={field.rows || 3}
          readOnly={locked}
          value={value || ''}
          maxLength={max || undefined}
          placeholder={locked ? '' : field.placeholder}
          onChange={(e) => onChange(e.target.value)}
          required={!locked && field.required !== false}
        />
      ) : (
        <input
          id={field.key}
          type="text"
          readOnly={locked}
          value={value || ''}
          maxLength={max || undefined}
          placeholder={locked ? '' : field.placeholder}
          onChange={(e) => onChange(e.target.value)}
          required={!locked && field.required !== false}
        />
      )}
    </div>
  );
}

export default function BrandVideoScriptEditor({
  task,
  submission,
  canSubmit,
  onSave,
  guidance = false,
  submitLabel = '',
  compareTo = null,
  draftKey = '',
  locked = false,
  onDraftChange,
  onDiscard,
}) {
  const definition = getFormTemplate(templateId);
  const wizardSteps = definition.wizardSteps;

  const startingFields = () => {
    const saved = {
      ...createTemplateFields(templateId),
      ...(submission?.templateData?.templateId === templateId
        ? submission.templateData.fields
        : {}),
    };
    const draft = readTemplateDraft(draftKey);
    const merged = draft ? { ...saved, ...draft.fields } : saved;
    return hydrateBrandVideoFields(merged);
  };

  const [fields, setFields] = useState(startingFields);
  const [draftSavedAt, setDraftSavedAt] = useState(() => readTemplateDraft(draftKey)?.savedAt || null);
  const draftTimer = useRef(null);
  useEffect(() => () => clearTimeout(draftTimer.current), []);

  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const noteDraft = (at) => {
    setDraftSavedAt(at);
    onDraftChangeRef.current?.(at);
  };

  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [wizardIndex, setWizardIndex] = useState(0);
  const [focusStoryIndex, setFocusStoryIndex] = useState(1);

  useEffect(() => {
    setFields(startingFields());
    setValidationError('');
    setWizardIndex(0);
    noteDraft(readTemplateDraft(draftKey)?.savedAt || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, submission?.templateData, draftKey]);

  const changed = useMemo(
    () => (compareTo ? changedTemplateCells(definition, compareTo, fields) : null),
    [compareTo, definition, fields]
  );
  const noChanges = Boolean(changed) && changed.size === 0;
  const complete = useMemo(() => isTemplateComplete(templateId, { fields }), [fields]);
  const requirements = useMemo(
    () => (guidance ? templateRequirements(templateId, fields) : { items: [], reason: '' }),
    [guidance, fields]
  );
  const groups = useMemo(
    () =>
      groupFields(
        (definition?.fields || []).filter(
          (field) => !field.legacy || (locked && isFieldValueFilled(fields[field.key]))
        )
      ),
    [definition, locked, fields]
  );

  const activeWizard = wizardSteps?.[wizardIndex];
  const lastWizard = wizardSteps?.length ? wizardIndex >= wizardSteps.length - 1 : true;
  const visibleGroups = useMemo(() => {
    if (!wizardSteps?.length) return groups;
    return groupsForWizardStep(groups, wizardSteps[wizardIndex]);
  }, [groups, wizardSteps, wizardIndex]);

  const upcomingParts = BRAND_VIDEO_UPCOMING_PARTS.filter(
    (part) => wizardIndex < part.showBeforeStep
  );

  const patchFields = (patch) => {
    setFields((prev) => {
      const next = hydrateBrandVideoFields({ ...prev, ...patch });
      if (draftKey) {
        clearTimeout(draftTimer.current);
        draftTimer.current = setTimeout(() => {
          const at = writeTemplateDraft(draftKey, next);
          if (at) noteDraft(at);
        }, 800);
      }
      return next;
    });
    if (validationError) setValidationError('');
  };

  const updateField = (key, value) => {
    setFields((prev) => {
      const next = { ...prev, [key]: value };
      if (draftKey) {
        clearTimeout(draftTimer.current);
        draftTimer.current = setTimeout(() => {
          const at = writeTemplateDraft(draftKey, next);
          if (at) noteDraft(at);
        }, 800);
      }
      return next;
    });
    if (validationError) setValidationError('');
  };

  const handleSave = async () => {
    if (!complete) {
      setValidationError('Fill every required block before submitting.');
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

  const saveDraftNow = () => {
    clearTimeout(draftTimer.current);
    const at = writeTemplateDraft(draftKey, fields);
    if (at) noteDraft(at);
  };

  const storyFieldIndex = (key) => {
    const order = ['YearHeading', 'Villain', 'Heroine', 'Methodology', 'Outcome', 'Credibility'];
    const m = key.match(/^story(\d)(\w+)$/);
    if (!m) return null;
    const i = order.indexOf(m[2]);
    return i >= 0 ? i + 1 : null;
  };

  const showGuidance = !locked && guidance && canSubmit && requirements.items.length > 0;
  const isKeyStoriesStep = activeWizard?.sectionPrefix === 'Story ';
  const isFutureVisionStep = activeWizard?.sections?.includes('Part 3 — Future vision');

  return (
    <div
      className={`mbw-submission mbw-form-template brand-video-script${locked ? ' mbw-form-template--locked' : ''}`}
    >
      <header className="brand-video-script__hero">
        <div className="brand-video-script__hero-text">
          <Clapperboard size={28} strokeWidth={2} className="brand-video-script__clapper" aria-hidden />
          <div>
            <h2 className="brand-video-script__title">{definition.taskHeadline}</h2>
            <p className="brand-video-script__subtitle muted">{definition.taskSubtitle}</p>
          </div>
        </div>
        {definition.practiceBadge ? (
          <span className="brand-video-script__badge">Practice Task</span>
        ) : null}
      </header>

      <nav className="mbw-form-wizard brand-video-wizard" aria-label="Video script steps">
        <ol className="mbw-form-wizard__steps">
          {wizardSteps.map((step, i) => (
            <li
              key={step.step}
              className={
                i === wizardIndex
                  ? 'mbw-form-wizard__step is-active'
                  : i < wizardIndex
                    ? 'mbw-form-wizard__step is-done'
                    : 'mbw-form-wizard__step'
              }
            >
              <button
                type="button"
                className="mbw-form-wizard__step-btn"
                disabled={locked || i > wizardIndex}
                onClick={() => !locked && i <= wizardIndex && setWizardIndex(i)}
              >
                <span className="mbw-form-wizard__num">
                  {step.review ? (
                    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  ) : i < wizardIndex ? (
                    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    step.step
                  )}
                </span>
                <span className="mbw-form-wizard__title">{step.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="brand-video-script__workspace mbw-form-template__layout mbw-form-template--script-preview">
        <div className="mbw-form-template__main">
          {!activeWizard?.review ? (
            <>
              <div className="brand-video-part">
                <div className="brand-video-part__header">
                  <span className="brand-video-part__badge">{activeWizard?.step}</span>
                  <div>
                    <h3 className="brand-video-part__title">{activeWizard?.partTitle}</h3>
                    {activeWizard?.hint ? (
                      <p className="brand-video-part__hint muted">{activeWizard.hint}</p>
                    ) : null}
                  </div>
                  {activeWizard?.duration ? (
                    <span className="brand-video-part__duration">
                      <Clock size={14} aria-hidden="true" />
                      {activeWizard.duration}
                    </span>
                  ) : null}
                </div>

                {isKeyStoriesStep ? (
                  <BrandVideoKeyStoriesPanel
                    fields={fields}
                    locked={locked}
                    changed={changed}
                    onUpdate={updateField}
                    onPatch={patchFields}
                    onActiveStoryChange={setFocusStoryIndex}
                  />
                ) : isFutureVisionStep ? (
                  <BrandVideoFutureVisionPanel
                    fields={fields}
                    locked={locked}
                    changed={changed}
                    onUpdate={updateField}
                  />
                ) : (
                  visibleGroups.map((group) => (
                    <section key={group.section} className="brand-video-part__section">
                      {visibleGroups.length > 1 ? (
                        <h4 className="brand-video-part__story-title">{group.section}</h4>
                      ) : null}
                      {group.fields.map((field) => (
                        <ScriptField
                          key={field.key}
                          field={{ ...field, storyIndex: storyFieldIndex(field.key) }}
                          value={fields[field.key]}
                          locked={locked}
                          changed={changed}
                          onChange={(v) => updateField(field.key, v)}
                        />
                      ))}
                    </section>
                  ))
                )}

                {activeWizard?.stepProTip ? (
                  <div className="brand-video-part__protip" role="note">
                    <Lightbulb size={18} className="brand-video-part__protip-icon" aria-hidden />
                    <p>
                      <strong>Pro tip:</strong> {activeWizard.stepProTip}
                    </p>
                  </div>
                ) : null}

                {!locked && !lastWizard ? (
                  <div className="brand-video-part__footer">
                    <button
                      type="button"
                      className="btn btn-primary brand-video-part__continue"
                      onClick={() => setWizardIndex((i) => Math.min(i + 1, wizardSteps.length - 1))}
                    >
                      Save &amp; continue →
                    </button>
                  </div>
                ) : null}
              </div>

              {upcomingParts.length ? (
                <div className="brand-video-upcoming">
                  {upcomingParts.map((part) => (
                    <details key={part.title} className="brand-video-upcoming__item">
                      <summary>
                        <div className="brand-video-upcoming__summary">
                          <span className="brand-video-upcoming__title">{part.title}</span>
                          <span className="brand-video-upcoming__blurb muted">{part.blurb}</span>
                        </div>
                        <ChevronDown size={18} className="brand-video-upcoming__chevron" aria-hidden="true" />
                      </summary>
                    </details>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <BrandVideoReviewPanel fields={fields} proTip={definition.proTip} />
          )}
        </div>

        <BrandVideoScriptPreview
          fields={fields}
          focusStoryIndex={isKeyStoriesStep ? focusStoryIndex : null}
          compact={activeWizard?.review}
        />
      </div>

      {showGuidance && (
        <ul className="template-reqs" aria-label="Requirements">
          {requirements.items.map((item) => (
            <li key={item.key} className={item.met ? 'is-met' : undefined}>
              {item.met ? (
                <CheckCircle2 size={16} aria-hidden="true" />
              ) : (
                <Circle size={16} aria-hidden="true" />
              )}
              {item.label}
            </li>
          ))}
        </ul>
      )}

      {validationError ? (
        <p className="alert alert-error" role="alert">
          {validationError}
        </p>
      ) : null}

      {!locked && (
        <div className="mbw-submission__actions brand-video-script__submit">
          {showGuidance && (
            <p className="template-reqs__reason" aria-live="polite">
              {noChanges ? 'No changes yet.' : requirements.reason || 'Ready to submit.'}
            </p>
          )}
          {draftKey && draftSavedAt && !onDraftChange ? (
            <span className="template-draft">
              {`Draft saved on this device · ${new Date(draftSavedAt).toLocaleTimeString('en-IN', {
                hour: 'numeric',
                minute: '2-digit',
              })}`}
            </span>
          ) : null}
          {onDiscard ? (
            <button type="button" className="template-actions__discard" onClick={onDiscard}>
              Discard changes
            </button>
          ) : null}
          {draftKey ? (
            <button
              type="button"
              className="btn btn-outline"
              disabled={saving || noChanges}
              onClick={saveDraftNow}
            >
              Save draft
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={!canSubmit || saving || !complete || noChanges}
            onClick={handleSave}
          >
            {saving
              ? 'Saving…'
              : submitLabel || task.uploadSubmitLabel || definition.submitLabel || 'Submit'}
          </button>
        </div>
      )}
    </div>
  );
}