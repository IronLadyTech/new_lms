import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Lock, Search } from 'lucide-react';
import LepJourney from './LepJourney';
import CourseRecordingsPanel from '../course/CourseRecordingsPanel';
import MBWSubmissionsArchive from '../mbw/MBWSubmissionsArchive';
import { taskTypeIcon } from '../mbw/program/taskTypeIcons';
import { splitSectionTitle } from '../lessons/lessonContext';
import { getTaskDurationHint, getTaskTypeIcon } from '../../utils/lepProgramUtils';
import { LEP_PROGRAM_SECTIONS, LEP_SECTION_STATUS } from '../../data/lepProgramStructure';
import { PROGRAMS } from '../../data/programTypes';
import { SUBMISSION_STATUS } from '../../services/lepService';

/*
 * The LEP schedule, laid out as the learner app's My Program: the journey on
 * the left as phase cards, with tabs for recordings and her submissions; on the
 * right, a dark progress card with the one Continue, then anything a coach has
 * sent back, then what comes after.
 */

const sectionLabel = (phaseId) => {
  const s = LEP_PROGRAM_SECTIONS.find((x) => x.id === phaseId);
  return s ? Object.values(splitSectionTitle(s.title)).filter(Boolean).join(' · ') : '';
};

function MiniRow({ ts, onSelect, note }) {
  const Icon = taskTypeIcon(getTaskTypeIcon(ts.task.type));
  const locked = ts.status === SUBMISSION_STATUS.LOCKED;
  const inner = (
    <>
      <Icon className="ln-mini__icon" size={18} strokeWidth={1.75} aria-hidden />
      <span className="ln-mini__text">
        <span className="ln-mini__title">{ts.task.title}</span>
        <span className="ln-mini__meta">{note || sectionLabel(ts.task.phase)}</span>
      </span>
      {locked ? (
        <Lock size={14} className="ln-mini__end" aria-label="Locked" />
      ) : (
        <ChevronRight size={16} className="ln-mini__end" aria-hidden />
      )}
    </>
  );
  return (
    <li>
      {locked ? (
        <div className="ln-mini is-locked">{inner}</div>
      ) : (
        <button type="button" className="ln-mini" onClick={() => onSelect(ts.task.id)}>
          {inner}
        </button>
      )}
    </li>
  );
}

export default function LepScheduleView({
  profile,
  sectionProgress,
  currentSectionId,
  expandedSectionId,
  onToggleSection,
  taskStates,
  nextTaskState,
  nextTaskId,
  onSelectLesson,
  onResume,
  resumeLabel,
  awaitingFullPayment,
  lessonsDone,
  submissionCount,
  recordings,
  onOpenSearch,
  firstTime,
}) {
  const [tab, setTab] = useState('journey');
  const total = taskStates.length;
  const pct = total ? Math.round((lessonsDone / total) * 100) : 0;
  const sectionsDone = LEP_PROGRAM_SECTIONS.filter(
    (s) => sectionProgress[s.id]?.status === LEP_SECTION_STATUS.DONE
  ).length;
  const paymentBlocked = awaitingFullPayment && !nextTaskState;
  const NextIcon = nextTaskState ? taskTypeIcon(getTaskTypeIcon(nextTaskState.task.type)) : null;

  const sentBack = useMemo(
    () =>
      taskStates.filter(
        (ts) =>
          ts.submission &&
          (ts.status === SUBMISSION_STATUS.NEEDS_IMPROVEMENT ||
            ts.status === SUBMISSION_STATUS.REJECTED)
      ),
    [taskStates]
  );

  /* The three lessons after the next one, in course order. */
  const comingUp = useMemo(() => {
    const at = nextTaskState ? taskStates.findIndex((t) => t.task.id === nextTaskState.task.id) : -1;
    if (at < 0) return [];
    return taskStates.slice(at + 1).filter((t) => !t.isComplete).slice(0, 3);
  }, [taskStates, nextTaskState]);

  const tabs = [
    { id: 'journey', label: 'Journey' },
    ...(recordings?.length ? [{ id: 'recordings', label: 'Recordings', count: recordings.length }] : []),
    { id: 'submissions', label: 'My submissions', count: submissionCount },
  ];

  return (
    <div className="ln-schedule">
      <div className="ln-main">
        <div className="ln-tabs" role="tablist" aria-label="Program">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`ln-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`ln-panel-${t.id}`}
              className={`ln-tab${tab === t.id ? ' is-on' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.count ? <span className="ln-tab__count">{t.count}</span> : null}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`ln-panel-${tab}`} aria-labelledby={`ln-tab-${tab}`}>
          {tab === 'journey' && (
            <>
              <div className="ln-head">
                <h2 className="ln-head__title">Course</h2>
                <p className="ln-head__sub">Phase by phase. Open one to see its lessons.</p>
              </div>
              <LepJourney
                sectionProgress={sectionProgress}
                profile={profile}
                taskStates={taskStates}
                expandedSectionId={expandedSectionId}
                currentSectionId={currentSectionId}
                onToggleSection={onToggleSection}
                activeTaskId={null}
                nextTaskId={nextTaskId}
                onSelectLesson={onSelectLesson}
              />
            </>
          )}
          {tab === 'recordings' && (
            <div className="ln-panel">
              <CourseRecordingsPanel recordings={recordings} program={PROGRAMS.LEP} />
            </div>
          )}
          {tab === 'submissions' && (
            <div className="ln-panel">
              {submissionCount ? (
                <MBWSubmissionsArchive taskStates={taskStates} onOpenTask={onSelectLesson} compact />
              ) : (
                <p className="ln-empty">Work you hand in is kept here to look back on.</p>
              )}
            </div>
          )}
        </div>
      </div>

      <aside className="ln-side" aria-label="Your progress">
        <section className="ln-hero">
          <p className="ln-hero__eyebrow">Your progress</p>
          <p className="ln-hero__pct">{pct}% complete</p>
          <div
            className="ln-hero__bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Programme progress"
          >
            <i style={{ width: `${pct}%` }} />
          </div>
          <p className="ln-hero__counts">
            {lessonsDone} of {total} lessons · {sectionsDone} of {LEP_PROGRAM_SECTIONS.length} phases
          </p>

          <div className="ln-hero__next">
            {paymentBlocked ? (
              <>
                <p className="ln-hero__label">Next step</p>
                <p className="ln-hero__title">Full program payment opens Day 4 onwards</p>
                <Link className="ln-btn ln-btn--primary" to="/app/support">
                  Payment support
                </Link>
              </>
            ) : nextTaskState ? (
              <>
                <p className="ln-hero__label">{firstTime ? 'Start here' : 'Next up'}</p>
                <p className="ln-hero__title">{nextTaskState.task.title}</p>
                <p className="ln-hero__meta">
                  {NextIcon ? <NextIcon size={14} aria-hidden /> : null}
                  {getTaskDurationHint(nextTaskState.task)} · {sectionLabel(nextTaskState.task.phase)}
                </p>
                <button type="button" className="ln-btn ln-btn--primary" onClick={onResume}>
                  {resumeLabel}
                </button>
              </>
            ) : (
              <>
                <p className="ln-hero__label">All caught up</p>
                <p className="ln-hero__title">Every open lesson is done</p>
              </>
            )}
          </div>
        </section>

        {sentBack.length ? (
          <section className="ln-card ln-card--attention">
            <h2 className="ln-card__title">Needs your attention</h2>
            <p className="ln-card__sub">Your coach sent these back with feedback.</p>
            <ul className="ln-minis">
              {sentBack.map((ts) => (
                <MiniRow key={ts.task.id} ts={ts} onSelect={onSelectLesson} note="Review feedback and resubmit" />
              ))}
            </ul>
          </section>
        ) : null}

        {comingUp.length ? (
          <section className="ln-card">
            <h2 className="ln-card__title">Coming up</h2>
            <ul className="ln-minis">
              {comingUp.map((ts) => (
                <MiniRow key={ts.task.id} ts={ts} onSelect={onSelectLesson} />
              ))}
            </ul>
          </section>
        ) : null}

        <button type="button" className="ln-search" onClick={onOpenSearch}>
          <Search size={16} aria-hidden />
          <span>Find a lesson</span>
          <kbd>Ctrl K</kbd>
        </button>
      </aside>
    </div>
  );
}
