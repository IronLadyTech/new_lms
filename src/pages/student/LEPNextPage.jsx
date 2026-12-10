/*
 * LEP in the Home (next) design — the live /app/lep (the old page is at /app/lep-old).
 *
 * Same task engine, same submissions, same lesson content as LEPPage: only the
 * frame around them is new. The schedule and the lesson column are drawn here;
 * the lesson itself is BM100LessonView, restyled under `.lep-next` in
 * lepNext.css, so every hand-in (forms, uploads, recordings, checklists, links,
 * weekly posts) keeps working exactly as it does on the live page.
 *
 * When this replaces /app/lep, LEPPage goes: the logic below is a copy of it,
 * kept separate so the live page is untouched until the switch.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ListTree, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useLepTaskEngine from '../../hooks/useLepTaskEngine';
import useLepEnrollment from '../../hooks/useLepEnrollment';
import useBatchRecordings from '../../hooks/useBatchRecordings';
import useMediaQuery from '../../hooks/useMediaQuery';
import { useLessonSearchShortcut } from '../../hooks/useLessonSearchShortcut';
import StitchPage from '../../components/stitchHome/StitchPage';
import MBWToast from '../../components/mbw/MBWToast';
import GuestLockedPanel from '../../components/GuestLockedPanel';
import ProgramLockedPanel from '../../components/ProgramLockedPanel';
import MBWProgramSkeleton from '../../components/mbw/program/MBWProgramSkeleton';
import BM100LessonView from '../../components/bm100/views/BM100LessonView';
import LessonSearchDialog from '../../components/ui/LessonSearchDialog';
import LepScheduleView from '../../components/lepNext/LepScheduleView';
import LepJourney from '../../components/lepNext/LepJourney';
import { splitSectionTitle } from '../../components/lessons/lessonContext';
import { countSavedSubmissions } from '../../utils/mbwSubmissionUtils';
import {
  computeSectionProgress,
  getCurrentSectionId,
  getCohortLabel,
} from '../../utils/lepProgramUtils';
import { getModuleLabel } from '../../utils/mbwDisplay';
import { getProgramAccessState } from '../../utils/programAccess';
import { applyBatchRecordingsToTaskStates } from '../../utils/batchRecordingSessions';
import { PROGRAMS } from '../../data/programTypes';
import { PROGRAM_UI } from '../../data/programUiAdapters';
import { LEP_PROGRAM_SECTIONS } from '../../data/lepProgramStructure';
import { SUBMISSION_STATUS as LEP_SUBMISSION_STATUS } from '../../services/lepService';
import '../../styles/lepNext.css';

const LEP_UI = PROGRAM_UI[PROGRAMS.LEP];
/* Shared with the live page: hiding the contents column is one preference. */
const LESSON_EXPANDED_KEY = 'lep-lesson-expanded';
const lessonSearchLabel = (ts) => getModuleLabel(ts?.task ?? ts);

function Frame({ subtitle = '', children }) {
  return (
    <StitchPage activeId="my-courses" title={LEP_UI.meta.title} subtitle={subtitle}>
      <div className="lep-next">{children}</div>
    </StitchPage>
  );
}

export default function LEPNextPage() {
  const { user, profile, isGuest } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { enrolled, courses } = useLepEnrollment();
  const { recordings } = useBatchRecordings();

  const [expandedSectionId, setExpandedSectionId] = useState(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [successBanner, setSuccessBanner] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const topRef = useRef(null);

  /* Below 1100px the contents column becomes a drawer. */
  const railDrawer = useMediaQuery('(max-width: 1099px)');
  const [lessonExpanded, setLessonExpanded] = useState(() => {
    try {
      return window.localStorage.getItem(LESSON_EXPANDED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleLessonExpanded = useCallback(() => {
    setLessonExpanded((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(LESSON_EXPANDED_KEY, next ? '1' : '0');
      } catch {
        /* Storage blocked: the choice holds for this visit. */
      }
      return next;
    });
  }, []);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  useLessonSearchShortcut(openSearch);

  const lessonIdFromUrl = searchParams.get('lesson');

  useEffect(() => {
    setOutlineOpen(false);
  }, [lessonIdFromUrl]);
  useEffect(() => {
    if (!outlineOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOutlineOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [outlineOpen]);

  const {
    taskStates,
    loading,
    error,
    completedCount,
    nextTaskState,
    awaitingFullPayment,
    getNextTaskId,
    getNextSequentialTaskState,
    getPrevTaskId,
    reload,
    setWatchProgressForTask,
    markWatchComplete,
    submitTask,
    saveTemplate,
    addRecurringPost,
    WATCH_THRESHOLD,
    submissions,
  } = useLepTaskEngine(user?.uid);

  const mergedTaskStates = useMemo(
    () => applyBatchRecordingsToTaskStates(taskStates, recordings),
    [taskStates, recordings]
  );
  const sectionProgress = useMemo(
    () => computeSectionProgress(mergedTaskStates, profile),
    [mergedTaskStates, profile]
  );
  const currentSectionId = useMemo(() => getCurrentSectionId(sectionProgress), [sectionProgress]);
  const nextTaskId = nextTaskState?.task?.id || null;
  const hasLocalOnly = useMemo(
    () => Object.values(submissions || {}).some((s) => s._local),
    [submissions]
  );

  const activeState = useMemo(
    () => (lessonIdFromUrl ? mergedTaskStates.find((t) => t.task.id === lessonIdFromUrl) : null),
    [mergedTaskStates, lessonIdFromUrl]
  );
  const lessonMode = Boolean(activeState);
  const activeTaskId = activeState?.task.id || null;
  const nextFromCurrent = activeTaskId ? getNextTaskId(activeTaskId) : null;
  const prevFromCurrent = activeTaskId ? getPrevTaskId(activeTaskId) : null;
  const nextLessonState = useMemo(
    () => (nextFromCurrent ? mergedTaskStates.find((t) => t.task.id === nextFromCurrent) : null),
    [nextFromCurrent, mergedTaskStates]
  );
  const prevLessonTitle = useMemo(
    () =>
      prevFromCurrent
        ? mergedTaskStates.find((t) => t.task.id === prevFromCurrent)?.task.title || ''
        : '',
    [prevFromCurrent, mergedTaskStates]
  );

  /* The next lesson in order when it is still locked, and what opens it. */
  const lockedNext = useMemo(() => {
    const next = activeTaskId ? getNextSequentialTaskState(activeTaskId) : null;
    if (!next || next.status !== LEP_SUBMISSION_STATUS.LOCKED) return null;
    const note =
      next.phaseLocked && next.lockedBy === 'payment'
        ? 'Opens with full program payment'
        : next.phaseLocked
          ? 'Opens when this section is finished'
          : 'Unlocks when you finish this lesson';
    return { title: next.task.title, note };
  }, [activeTaskId, getNextSequentialTaskState]);

  const activeSection = activeState
    ? LEP_PROGRAM_SECTIONS.find((s) => s.id === activeState.task.phase)
    : null;
  const activeSectionLabel = activeSection
    ? Object.values(splitSectionTitle(activeSection.title)).filter(Boolean).join(' · ')
    : '';

  const lessonContext = useMemo(() => {
    if (!activeState) return null;
    const inSection = mergedTaskStates.filter((t) => t.task.phase === activeState.task.phase);
    const index = inSection.findIndex((t) => t.task.id === activeState.task.id);
    return {
      programTitle: LEP_UI.meta.title,
      sectionLabel: activeSectionLabel,
      position: index >= 0 ? { index: index + 1, total: inSection.length } : null,
    };
  }, [activeState, mergedTaskStates, activeSectionLabel]);

  const lessonsDone = useMemo(
    () => mergedTaskStates.filter((t) => t.isComplete).length,
    [mergedTaskStates]
  );
  const submissionCount = useMemo(
    () => countSavedSubmissions(mergedTaskStates),
    [mergedTaskStates]
  );

  /* A lesson id that does not exist (or no longer does) falls back to the schedule. */
  useEffect(() => {
    if (lessonIdFromUrl && mergedTaskStates.length && !activeState) {
      setSearchParams({}, { replace: true });
    }
  }, [lessonIdFromUrl, mergedTaskStates, activeState, setSearchParams]);

  useEffect(() => {
    if (currentSectionId && !expandedSectionId) setExpandedSectionId(currentSectionId);
  }, [currentSectionId, expandedSectionId]);

  useEffect(() => {
    if (lessonMode && activeState?.task.phase) setExpandedSectionId(activeState.task.phase);
  }, [lessonMode, activeState?.task.phase]);

  const scrollToTop = useCallback(() => {
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  }, []);

  const openTask = useCallback(
    (taskId) => {
      if (!taskId) return;
      setSuccessBanner('');
      setSearchParams({ lesson: taskId }, { replace: true });
      scrollToTop();
    },
    [setSearchParams, scrollToTop]
  );

  const closeLesson = useCallback(() => {
    setSuccessBanner('');
    setSearchParams({}, { replace: true });
    scrollToTop();
  }, [setSearchParams, scrollToTop]);

  const handleToggleSection = useCallback((sectionId) => {
    setExpandedSectionId((prev) => (prev === sectionId ? null : sectionId));
  }, []);

  const handleResume = useCallback(() => {
    if (awaitingFullPayment && !nextTaskState) return;
    const target =
      nextTaskState?.task?.id ||
      mergedTaskStates.find((t) => t.status !== 'locked' && !t.isComplete)?.task?.id ||
      mergedTaskStates.find((t) => t.status !== 'locked')?.task?.id ||
      mergedTaskStates[0]?.task?.id;
    openTask(target);
  }, [awaitingFullPayment, nextTaskState, mergedTaskStates, openTask]);

  const handleActionComplete = useCallback(
    (result) => {
      if (!result?.message) return;
      const nextId = result.blocked ? null : getNextTaskId(result.taskId);
      const sequentialNext = getNextSequentialTaskState(result.taskId);
      const paymentReminder =
        result.paymentRequired || (!nextId && sequentialNext?.phaseLocked)
          ? ' Day 4 onwards unlocks after full program payment — contact Payment support when ready.'
          : '';
      const message = `${result.message}${paymentReminder}`;
      if (lessonIdFromUrl) {
        setSuccessBanner(
          nextId && !result.blocked ? `${message} Tap Next lesson below when you're ready.` : message
        );
      } else {
        setToast(message);
      }
    },
    [getNextTaskId, getNextSequentialTaskState, lessonIdFromUrl]
  );

  const goToNextTask = useCallback(() => {
    if (!activeTaskId) return;
    openTask(getNextTaskId(activeTaskId));
  }, [activeTaskId, getNextTaskId, openTask]);

  const goToPreviousTask = useCallback(() => {
    if (!activeTaskId) return;
    openTask(getPrevTaskId(activeTaskId));
  }, [activeTaskId, getPrevTaskId, openTask]);

  if (isGuest) {
    return (
      <Frame>
        <GuestLockedPanel title="LEP program locked" />
      </Frame>
    );
  }

  if (enrolled === false) {
    const access = getProgramAccessState(PROGRAMS.LEP, profile, courses);
    return (
      <Frame>
        <ProgramLockedPanel
          title="LEP is locked for your account"
          message={access.message}
          state={access.state}
          programLabel="LEP"
        />
      </Frame>
    );
  }

  const resumeLabel =
    awaitingFullPayment && !nextTaskState
      ? 'Payment required'
      : completedCount === 0
        ? 'Start the program'
        : 'Continue';

  const showRail = lessonMode && (railDrawer ? outlineOpen : !lessonExpanded);

  return (
    <Frame subtitle={getCohortLabel(profile) || ''}>
      <div ref={topRef} className="ln-top" />

      {loading && mergedTaskStates.length === 0 ? (
        <MBWProgramSkeleton />
      ) : (
        <>
          {(error || hasLocalOnly) && (
            <div className="ln-notice ln-notice--warn" role="status">
              <p>
                {error ? `${error} ` : ''}
                {hasLocalOnly
                  ? 'Some work is saved on this device only. Your coach cannot review it until it syncs.'
                  : ''}
              </p>
              <button type="button" className="ln-btn ln-btn--quiet" onClick={reload}>
                Retry sync
              </button>
            </div>
          )}

          {/* As on the old page: while full payment is pending, say what it unlocks and where to pay. */}
          {!lessonMode && awaitingFullPayment && nextTaskState && (
            <div className="ln-notice ln-notice--warn" role="status">
              <p>
                You have registration access (Orientation through Day 3). Day 4 through your
                certificate unlock after full program payment.
              </p>
              <Link className="ln-btn ln-btn--quiet" to="/app/support">
                Payment support
              </Link>
            </div>
          )}

          {lessonMode ? (
            <div
              className={`ln-lesson${showRail && !railDrawer ? ' has-rail' : ''}`}
              id={`${LEP_UI.key}-lesson-panel`}
            >
              <div className="ln-lesson__bar">
                <button type="button" className="ln-back" onClick={closeLesson}>
                  <ArrowLeft size={16} aria-hidden />
                  Program schedule
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--quiet ln-lesson__outline"
                  aria-expanded={showRail}
                  onClick={railDrawer ? () => setOutlineOpen(true) : toggleLessonExpanded}
                >
                  <ListTree size={16} aria-hidden />
                  {showRail && !railDrawer ? 'Hide course content' : 'Course content'}
                </button>
              </div>

              <div className="ln-lesson__grid">
                <div className="ln-lesson__main">
                  <BM100LessonView
                    program={LEP_UI}
                    activeState={activeState}
                    userId={user.uid}
                    threshold={WATCH_THRESHOLD}
                    successBanner={successBanner}
                    nextLessonTitle={nextLessonState?.task?.title}
                    showPrevCta={Boolean(prevFromCurrent)}
                    showNextCta={Boolean(
                      nextFromCurrent && (activeState.isComplete || activeState.task.optional)
                    )}
                    onBack={closeLesson}
                    onWatchProgress={setWatchProgressForTask}
                    onWatchComplete={() => markWatchComplete(activeState.task.id)}
                    onSubmit={(fields) => submitTask(activeState.task.id, fields)}
                    onSaveTemplate={(taskId, data) => saveTemplate(taskId, data)}
                    onAddRecurringPost={(link) => addRecurringPost(activeState.task.id, link)}
                    onActionComplete={handleActionComplete}
                    onGoToPrevious={openTask}
                    onPrevious={goToPreviousTask}
                    onNext={goToNextTask}
                    lockedNext={lockedNext}
                    lessonContext={lessonContext ? { ...lessonContext, onBack: closeLesson } : null}
                    prevLessonTitle={prevLessonTitle}
                    assignmentGuidance
                    noTabs
                    playerControls={{
                      expanded: !showRail,
                      onToggleExpand: railDrawer
                        ? () => setOutlineOpen((o) => !o)
                        : toggleLessonExpanded,
                    }}
                  />
                </div>

                {showRail && (
                  <aside
                    className={`ln-rail${railDrawer ? ' is-drawer' : ''}`}
                    aria-label="Course content"
                  >
                    <div className="ln-rail__head">
                      <div>
                        <p className="ln-rail__title">Course content</p>
                        <p className="ln-rail__sub">
                          {lessonsDone} of {mergedTaskStates.length} lessons done
                        </p>
                      </div>
                      <button
                        type="button"
                        className="ln-icon-btn"
                        aria-label="Close course content"
                        onClick={railDrawer ? () => setOutlineOpen(false) : toggleLessonExpanded}
                      >
                        <X size={18} aria-hidden />
                      </button>
                    </div>
                    <div className="ln-rail__list">
                    <LepJourney
                      compact
                      sectionProgress={sectionProgress}
                      profile={profile}
                      taskStates={mergedTaskStates}
                      expandedSectionId={expandedSectionId ?? activeState.task.phase}
                      currentSectionId={currentSectionId}
                      onToggleSection={handleToggleSection}
                      activeTaskId={activeTaskId}
                      nextTaskId={nextTaskId}
                      onSelectLesson={openTask}
                    />
                    </div>
                  </aside>
                )}
                {railDrawer && outlineOpen && (
                  <button
                    type="button"
                    className="ln-rail-backdrop"
                    aria-label="Close course content"
                    onClick={() => setOutlineOpen(false)}
                  />
                )}
              </div>
            </div>
          ) : (
            <LepScheduleView
              profile={profile}
              sectionProgress={sectionProgress}
              currentSectionId={currentSectionId}
              expandedSectionId={expandedSectionId ?? currentSectionId}
              onToggleSection={handleToggleSection}
              taskStates={mergedTaskStates}
              nextTaskState={nextTaskState}
              nextTaskId={nextTaskId}
              onSelectLesson={openTask}
              onResume={handleResume}
              resumeLabel={resumeLabel}
              awaitingFullPayment={awaitingFullPayment}
              lessonsDone={lessonsDone}
              submissionCount={submissionCount}
              recordings={recordings}
              onOpenSearch={openSearch}
              firstTime={completedCount === 0}
            />
          )}
        </>
      )}

      <MBWToast message={lessonMode ? '' : toast} onClose={() => setToast('')} />
      <LessonSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        taskStates={mergedTaskStates}
        programLabel="LEP"
        getTaskLabel={lessonSearchLabel}
        onSelect={openTask}
      />
    </Frame>
  );
}
