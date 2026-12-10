import { Link } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import LepJourney from './LepJourney';
import CourseRecordingsPanel from '../course/CourseRecordingsPanel';
import MBWSubmissionsArchive from '../mbw/MBWSubmissionsArchive';
import { taskTypeIcon } from '../mbw/program/taskTypeIcons';
import { splitSectionTitle } from '../lessons/lessonContext';
import { getTaskDurationHint, getTaskTypeIcon } from '../../utils/lepProgramUtils';
import { LEP_PROGRAM_SECTIONS, LEP_SECTION_STATUS } from '../../data/lepProgramStructure';
import { PROGRAMS } from '../../data/programTypes';

/*
 * The LEP schedule in the Home (next) design: what to do next and how far she
 * has come, then the whole programme section by section, with the session
 * recordings and her own submissions beside it.
 */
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
  archiveOpen,
  onToggleArchive,
  recordings,
  onOpenSearch,
  firstTime,
}) {
  const total = taskStates.length;
  const pct = total ? Math.round((lessonsDone / total) * 100) : 0;
  const sectionsDone = LEP_PROGRAM_SECTIONS.filter(
    (s) => sectionProgress[s.id]?.status === LEP_SECTION_STATUS.DONE
  ).length;

  const nextSection = nextTaskState
    ? LEP_PROGRAM_SECTIONS.find((s) => s.id === nextTaskState.task.phase)
    : null;
  const nextSectionLabel = nextSection
    ? Object.values(splitSectionTitle(nextSection.title)).filter(Boolean).join(' · ')
    : '';
  const NextIcon = nextTaskState ? taskTypeIcon(getTaskTypeIcon(nextTaskState.task.type)) : null;
  const paymentBlocked = awaitingFullPayment && !nextTaskState;

  return (
    <div className="ln-schedule">
      <section className="ln-hero" aria-label="Where you are">
        <div className="ln-next">
          {paymentBlocked ? (
            <>
              <p className="ln-next__label">Your next step</p>
              <h2 className="ln-next__title">Full program payment opens Day 4 onwards</h2>
              <p className="ln-next__meta">
                Orientation through Day 3 is done. The rest of the programme opens once the full
                fee is paid.
              </p>
              <Link className="ln-btn ln-btn--primary" to="/app/support">
                Payment support
              </Link>
            </>
          ) : nextTaskState ? (
            <>
              <p className="ln-next__label">{firstTime ? 'Start here' : 'Up next'}</p>
              <h2 className="ln-next__title">{nextTaskState.task.title}</h2>
              <p className="ln-next__meta">
                {NextIcon ? <NextIcon size={16} aria-hidden /> : null}
                <span>{getTaskDurationHint(nextTaskState.task)}</span>
                {nextSectionLabel ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{nextSectionLabel}</span>
                  </>
                ) : null}
              </p>
              <button type="button" className="ln-btn ln-btn--primary" onClick={onResume}>
                {resumeLabel}
              </button>
            </>
          ) : (
            <>
              <p className="ln-next__label">All caught up</p>
              <h2 className="ln-next__title">Every open lesson is done</h2>
              <p className="ln-next__meta">
                New lessons appear here as each section of the programme opens.
              </p>
            </>
          )}
        </div>

        <div className="ln-progress">
          <p className="ln-progress__figure">
            <span className="ln-progress__value">{lessonsDone}</span>
            <span className="ln-progress__of">of {total} lessons</span>
          </p>
          <div
            className="ln-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Programme progress"
          >
            <i style={{ width: `${pct}%` }} />
          </div>
          <p className="ln-progress__note">
            {sectionsDone} of {LEP_PROGRAM_SECTIONS.length} sections complete
          </p>
          <button type="button" className="ln-search" onClick={onOpenSearch}>
            <Search size={16} aria-hidden />
            <span>Find a lesson</span>
            <kbd>Ctrl K</kbd>
          </button>
        </div>
      </section>

      <div className="ln-cols">
        <section className="ln-card ln-card--journey" aria-labelledby="ln-journey-title">
          <div className="ln-card__head">
            <h2 id="ln-journey-title" className="ln-card__title">
              Program schedule
            </h2>
            <p className="ln-card__sub">Sections open in order as you finish the one before.</p>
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
        </section>

        <aside className="ln-side">
          {recordings?.length ? (
            <section className="ln-card ln-card--recordings">
              <CourseRecordingsPanel recordings={recordings} program={PROGRAMS.LEP} />
            </section>
          ) : null}

          <section className="ln-card ln-card--subs">
            <button
              type="button"
              className="ln-subs__toggle"
              aria-expanded={archiveOpen}
              onClick={onToggleArchive}
              disabled={!submissionCount}
            >
              <span className="ln-card__title">My submissions</span>
              <span className="ln-subs__count">{submissionCount}</span>
              {submissionCount ? (
                <ChevronDown
                  size={18}
                  className={`ln-subs__chev${archiveOpen ? ' is-open' : ''}`}
                  aria-hidden
                />
              ) : null}
            </button>
            {!submissionCount ? (
              <p className="ln-card__sub">Work you hand in is kept here to look back on.</p>
            ) : null}
            {archiveOpen && submissionCount ? (
              <div className="ln-subs__body">
                <MBWSubmissionsArchive taskStates={taskStates} onOpenTask={onSelectLesson} compact />
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
