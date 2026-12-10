import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, ChevronDown, ChevronRight, Circle, Lock } from 'lucide-react';
import { taskTypeIcon } from '../mbw/program/taskTypeIcons';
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
 * The LEP journey, drawn as the learner app draws it (LepMyProgramScreen):
 * one card per phase; the open phase gets a teal outline, a small red status
 * line and a serif title, then its lessons as rows. Done is a teal tick, the
 * lesson to do now carries the one red Continue, locked phases are dashed.
 *
 * Used full width on the schedule and compact beside a lesson, so a row looks
 * and behaves the same in both places.
 */

const NEEDS_CHANGES = new Set([SUBMISSION_STATUS.NEEDS_IMPROVEMENT, SUBMISSION_STATUS.REJECTED]);
const IN_REVIEW = new Set([SUBMISSION_STATUS.SUBMITTED, SUBMISSION_STATUS.UNDER_REVIEW]);

/* What sits at the right of a row. */
function RowEnd({ ts, rowState, isNext, compact }) {
  if (rowState.visual === 'locked') {
    return <Lock className="ln-row__end-lock" size={16} aria-label="Locked" />;
  }
  if (NEEDS_CHANGES.has(ts.status)) {
    return <span className="ln-chip ln-chip--changes">Needs changes</span>;
  }
  if (isNext && !ts.isComplete) {
    return <span className="ln-chip ln-chip--go">{compact ? 'Now' : 'Continue'}</span>;
  }
  if (ts.isComplete) {
    return (
      <span className="ln-row__done">
        {IN_REVIEW.has(ts.status) && !compact ? (
          <span className="ln-chip ln-chip--review">In review</span>
        ) : null}
        <CheckCircle2 size={20} strokeWidth={2.25} aria-label={IN_REVIEW.has(ts.status) ? 'Submitted' : 'Done'} />
      </span>
    );
  }
  return compact ? null : <ChevronRight className="ln-row__chev" size={18} aria-hidden />;
}

function LessonRow({ ts, activeTaskId, nextTaskId, onSelect, compact }) {
  const rowState = getLessonRowState(ts, activeTaskId, nextTaskId);
  const Icon = taskTypeIcon(getTaskTypeIcon(ts.task.type));
  const active = ts.task.id === activeTaskId;
  const isNext = ts.task.id === nextTaskId;

  const body = (
    <>
      <Icon className="ln-row__icon" size={compact ? 18 : 20} strokeWidth={1.75} aria-hidden />
      <span className="ln-row__text">
        <span className="ln-row__title">{ts.task.title}</span>
        <span className="ln-row__meta">
          {getTaskDurationHint(ts.task)}
          {ts.task.optional ? ' · Optional' : ''}
          {rowState.visual === 'locked' && !compact ? ` · ${rowState.reason}` : ''}
        </span>
      </span>
      <RowEnd ts={ts} rowState={rowState} isNext={isNext} compact={compact} />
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
        className={`ln-row${active ? ' is-active' : ''}${isNext && !ts.isComplete ? ' is-next' : ''}`}
        aria-current={active ? 'page' : undefined}
        data-lesson-id={ts.task.id}
        onClick={() => onSelect(ts.task.id)}
      >
        {body}
      </button>
    </li>
  );
}

function PhaseDot({ status, isCurrent }) {
  if (status === LEP_SECTION_STATUS.LOCKED) {
    return (
      <span className="ln-dot is-locked" aria-hidden>
        <Lock size={13} strokeWidth={2.25} />
      </span>
    );
  }
  if (status === LEP_SECTION_STATUS.DONE) {
    return (
      <span className="ln-dot is-done" aria-hidden>
        <Check size={15} strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className={`ln-dot${isCurrent ? ' is-current' : ''}`} aria-hidden>
      <Circle size={isCurrent ? 9 : 12} strokeWidth={isCurrent ? 0 : 2} fill={isCurrent ? 'currentColor' : 'none'} />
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
    const column = rootRef.current.closest('.ln-rail__list, .ln-rail');
    if (!row || !column) return;
    const rowBox = row.getBoundingClientRect();
    const colBox = column.getBoundingClientRect();
    if (rowBox.top < colBox.top || rowBox.bottom > colBox.bottom) {
      column.scrollTop += rowBox.top - colBox.top - colBox.height / 3;
    }
  }, [compact, activeTaskId]);

  return (
    <ol ref={rootRef} className={`ln-journey${compact ? ' ln-journey--compact' : ''}`}>
      {LEP_PROGRAM_SECTIONS.map((section) => {
        const p = sectionProgress[section.id] || { done: 0, total: 0, status: 'locked' };
        const lessons = taskStates.filter((ts) => ts.task.phase === section.id);
        const total = p.total || lessons.length;
        const open = expandedSectionId === section.id;
        const locked = p.status === LEP_SECTION_STATUS.LOCKED;
        const done = p.status === LEP_SECTION_STATUS.DONE;
        const lock = getSectionLockDisplay(section, sectionProgress, profile);
        const { eyebrow, name } = splitSectionTitle(section.title);
        const isCurrent = section.id === currentSectionId;
        const bodyId = `ln-sec-${section.id}${compact ? '-c' : ''}`;
        const when = section.subtitle ? section.subtitle.split(' · ').pop() : '';
        const sub = [eyebrow, locked ? '' : `${total} lessons`, when].filter(Boolean).join(' · ');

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
              <PhaseDot status={p.status} isCurrent={isCurrent} />
              <span className="ln-sec__text">
                {open && !locked ? (
                  <span className="ln-sec__status">
                    {done ? 'Complete' : 'In progress'} · {p.done} of {total}
                  </span>
                ) : null}
                <span className="ln-sec__name">{name}</span>
                {!open || locked ? (
                  <span className="ln-sec__sub">
                    {locked && lock?.message && !compact
                      ? [eyebrow, lock.message].filter(Boolean).join(' · ')
                      : sub}
                  </span>
                ) : (
                  <span className="ln-sec__sub">{[eyebrow, when].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              {!open && !locked && !compact ? (
                <span className="ln-sec__count">
                  {p.done}/{total}
                </span>
              ) : null}
              <ChevronDown className="ln-sec__chev" size={18} aria-hidden />
            </button>

            {open && (
              <div id={bodyId} className="ln-sec__body">
                {lock ? (
                  <div className="ln-sec__lock" role="note">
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
                    {lessons.map((ts) => (
                      <LessonRow
                        key={ts.task.id}
                        ts={ts}
                        activeTaskId={activeTaskId}
                        nextTaskId={nextTaskId}
                        onSelect={onSelectLesson}
                        compact={compact}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="ln-sec__empty">Lessons for this phase appear here when it opens.</p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
