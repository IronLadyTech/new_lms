import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Lock } from 'lucide-react';
import { taskTypeIcon } from '../mbw/program/taskTypeIcons';
import { getPrimaryStatus } from '../../utils/mbwDisplay';
import { splitSectionTitle } from '../lessons/lessonContext';
import {
  getLessonRowState,
  getSectionLockDisplay,
  getTaskDurationHint,
  getTaskTypeIcon,
} from '../../utils/lepProgramUtils';
import { LEP_PROGRAM_SECTIONS, LEP_SECTION_STATUS } from '../../data/lepProgramStructure';
import { SUBMISSION_STATUS } from '../../services/lepService';

/*
 * The LEP schedule: every section in course order, each opening onto its
 * lessons. Used twice — full width on the schedule, and compact beside a lesson
 * as its course contents — so a lesson row looks and behaves the same in both.
 */

/* What the chip on a row says. Locked rows carry a lock instead of a chip. */
function rowChip(ts, rowState, nextTaskId) {
  if (rowState.visual === 'locked') return null;
  if (!ts.isComplete && ts.task.id === nextTaskId) return { label: 'Up next', tone: 'next' };
  const primary = getPrimaryStatus(ts.status, ts.isComplete);
  /* "In progress" on every untouched lesson says nothing; leave it blank. */
  if (primary.tone === 'open' && !ts.submission) return null;
  /*
   * Handed in and waiting for the coach is not the same as finished, though
   * both read as done to the engine. Different chips, so the list says which.
   */
  if (ts.status === SUBMISSION_STATUS.SUBMITTED || ts.status === SUBMISSION_STATUS.UNDER_REVIEW) {
    return { label: 'Submitted', tone: 'review' };
  }
  return primary;
}

function LessonRow({ ts, index, activeTaskId, nextTaskId, onSelect, compact }) {
  const rowState = getLessonRowState(ts, activeTaskId, nextTaskId);
  const Icon = taskTypeIcon(getTaskTypeIcon(ts.task.type));
  const chip = rowChip(ts, rowState, nextTaskId);
  const active = ts.task.id === activeTaskId;
  const kind = getTaskDurationHint(ts.task);

  const body = (
    <>
      <span className={`ln-row__icon ln-row__icon--${rowState.visual}`} aria-hidden>
        {rowState.visual === 'done' ? (
          <Check size={16} strokeWidth={2.5} />
        ) : rowState.visual === 'locked' ? (
          <Lock size={14} strokeWidth={2.25} />
        ) : (
          <Icon size={16} strokeWidth={2} />
        )}
      </span>
      <span className="ln-row__text">
        <span className="ln-row__title">{ts.task.title}</span>
        <span className="ln-row__meta">
          {`Lesson ${index + 1}`}
          <span aria-hidden> · </span>
          {kind}
          {ts.task.optional ? (
            <>
              <span aria-hidden> · </span>
              Optional
            </>
          ) : null}
          {rowState.visual === 'locked' && !compact ? (
            <>
              <span aria-hidden> · </span>
              {rowState.reason}
            </>
          ) : null}
        </span>
        {rowState.reason && rowState.visual === 'current' && (
          <span className="ln-row__alert">{rowState.reason}</span>
        )}
      </span>
      {chip ? <span className={`ln-chip ln-chip--${chip.tone}`}>{chip.label}</span> : null}
      {rowState.clickable && !compact ? (
        <ChevronRight className="ln-row__chev" size={18} aria-hidden />
      ) : null}
    </>
  );

  if (!rowState.clickable) {
    return (
      <li>
        <div className="ln-row is-locked" aria-disabled="true" title={rowState.reason || undefined}>
          {body}
        </div>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        className={`ln-row is-${rowState.visual}${active ? ' is-active' : ''}`}
        aria-current={active ? 'page' : undefined}
        data-lesson-id={ts.task.id}
        onClick={() => onSelect(ts.task.id)}
      >
        {body}
      </button>
    </li>
  );
}

function SectionMarker({ status, done, total, n }) {
  if (status === LEP_SECTION_STATUS.DONE) {
    return (
      <span className="ln-sec__mark is-done" aria-hidden>
        <Check size={16} strokeWidth={2.75} />
      </span>
    );
  }
  if (status === LEP_SECTION_STATUS.LOCKED) {
    return (
      <span className="ln-sec__mark is-locked" aria-hidden>
        <Lock size={14} strokeWidth={2.25} />
      </span>
    );
  }
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <span className="ln-sec__mark is-open" style={{ '--pct': `${pct}%` }} aria-hidden>
      <span>{n}</span>
    </span>
  );
}

export default function LepJourney({
  sectionProgress,
  profile,
  taskStates,
  expandedSectionId,
  currentSectionId,
  onToggleSection,
  activeTaskId = null,
  nextTaskId = null,
  onSelectLesson,
  compact = false,
}) {
  const rootRef = useRef(null);

  /*
   * Beside a lesson, bring the open lesson into view in the contents column.
   * The column is scrolled by hand: scrollIntoView would also move the page
   * behind it, nudging the lesson the learner just opened.
   */
  useEffect(() => {
    if (!compact || !activeTaskId || !rootRef.current) return;
    const row = rootRef.current.querySelector(`[data-lesson-id="${CSS.escape(activeTaskId)}"]`);
    const column = rootRef.current.closest('.ln-rail');
    if (!row || !column) return;
    const rowBox = row.getBoundingClientRect();
    const colBox = column.getBoundingClientRect();
    if (rowBox.top < colBox.top || rowBox.bottom > colBox.bottom) {
      column.scrollTop += rowBox.top - colBox.top - colBox.height / 3;
    }
  }, [compact, activeTaskId]);

  return (
    <ol ref={rootRef} className={`ln-journey${compact ? ' ln-journey--compact' : ''}`}>
      {LEP_PROGRAM_SECTIONS.map((section, i) => {
        const p = sectionProgress[section.id] || { done: 0, total: 0, status: 'locked' };
        const lessons = taskStates.filter((ts) => ts.task.phase === section.id);
        const open = expandedSectionId === section.id;
        const lock = getSectionLockDisplay(section, sectionProgress, profile);
        const { eyebrow, name } = splitSectionTitle(section.title);
        const isCurrent = section.id === currentSectionId;
        const bodyId = `ln-sec-${section.id}${compact ? '-c' : ''}`;

        return (
          <li
            key={section.id}
            className={`ln-sec is-${p.status}${open ? ' is-open' : ''}${isCurrent ? ' is-current' : ''}`}
          >
            <button
              type="button"
              className="ln-sec__head"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => onToggleSection(section.id)}
            >
              <SectionMarker status={p.status} done={p.done} total={p.total} n={i + 1} />
              <span className="ln-sec__text">
                {eyebrow ? <span className="ln-sec__eyebrow">{eyebrow}</span> : null}
                <span className="ln-sec__name">{name}</span>
                {!compact && section.subtitle ? (
                  <span className="ln-sec__sub">{section.subtitle.split(' · ').pop()}</span>
                ) : null}
              </span>
              <span className="ln-sec__count">
                {p.status === LEP_SECTION_STATUS.LOCKED
                  ? 'Locked'
                  : `${p.done} of ${p.total || lessons.length}`}
              </span>
              <ChevronDown className="ln-sec__chev" size={18} aria-hidden />
            </button>

            {open && (
              <div id={bodyId} className="ln-sec__body">
                {lock ? (
                  <div className="ln-sec__lock" role="note">
                    <Lock size={16} aria-hidden />
                    <p>{lock.message}</p>
                    {lock.cta ? (
                      <Link className="ln-sec__lock-cta" to={lock.cta.href}>
                        {lock.cta.label}
                      </Link>
                    ) : null}
                  </div>
                ) : null}
                {lessons.length ? (
                  <ul className="ln-rows">
                    {lessons.map((ts, idx) => (
                      <LessonRow
                        key={ts.task.id}
                        ts={ts}
                        index={idx}
                        activeTaskId={activeTaskId}
                        nextTaskId={nextTaskId}
                        onSelect={onSelectLesson}
                        compact={compact}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="ln-sec__empty">Lessons for this section appear here when it opens.</p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
