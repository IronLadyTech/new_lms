import { CheckCircle2, SkipForward } from 'lucide-react';
import WatchGatedVideo from '../WatchGatedVideo';

/**
 * Stitch screen 1 — session player + how it connects to the core story task.
 */
export default function CoreStorySessionConnect({
  taskId,
  videoUrl,
  title,
  watchPercent,
  threshold,
  captionsUrl = '',
  onWatchProgress,
  onWatchComplete,
  onContinueWatched,
  onContinueSkipped,
}) {
  const hasVideo = Boolean(String(videoUrl || '').trim());

  return (
    <div className="core-story-connect core-story-connect--bridge">
      <header className="core-story-connect__head core-story-connect__head--sticky">
        <p className="core-story-connect__head-row">
          <span className="core-story-connect__head-text">
            <span className="core-story-connect__kicker">Session 1 · Prep 1</span>
            <span className="core-story-connect__title">Session &amp; Task</span>
          </span>
          <button type="button" className="core-story-connect__skip-head" onClick={onContinueSkipped}>
            Skip Video
          </button>
        </p>
      </header>

      {hasVideo ? (
        <div className="core-story-connect__player core-story-connect__player--immersive">
          <WatchGatedVideo
            taskId={taskId}
            videoUrl={videoUrl}
            title={title || 'Session 1 recording'}
            watchPercent={watchPercent}
            threshold={threshold}
            captionsUrl={captionsUrl}
            onProgress={onWatchProgress}
            onComplete={onWatchComplete}
          />
        </div>
      ) : (
        <div className="core-story-connect__player core-story-connect__player--empty">
          <p>Your batch session recording will appear here when it is ready.</p>
          <p className="muted">You can start your core stories below without waiting.</p>
        </div>
      )}

      <section className="core-story-connect__steps">
        <div className="core-story-connect__steps-head">
          <span className="core-story-connect__steps-label">How This Session Connects</span>
          <span className="core-story-connect__steps-badge">2 Steps</span>
        </div>
        <div className="core-story-connect__step">
          <span className="core-story-connect__step-num" aria-hidden="true">
            1
          </span>
          <div>
            <p className="core-story-connect__step-title">Watch Session 1 Recording (Optional)</p>
            <p className="muted core-story-connect__step-desc">
              Learn the 7-part boardroom arc—or skip straight to the task if you already know it.
            </p>
          </div>
        </div>
        <div className="core-story-connect__step">
          <span className="core-story-connect__step-num core-story-connect__step-num--accent" aria-hidden="true">
            2
          </span>
          <div>
            <p className="core-story-connect__step-title">Complete Core story Practice Session</p>
            <p className="muted core-story-connect__step-desc">
              Write your 3 core stories (Story 1, Story 2, Story 3) and submit for Prep 1.
            </p>
          </div>
        </div>
      </section>

      <section className="core-story-connect__task-preview">
        <div>
          <span className="core-story-connect__task-kicker">Connected Task · Form · Prep 1</span>
          <p className="core-story-connect__task-name">Core story Practice Session</p>
          <span className="muted">3 stories · ~10 min</span>
        </div>
      </section>

      <footer className="core-story-connect__footer">
        <button type="button" className="btn btn-primary btn-lg core-story-connect__cta" onClick={onContinueWatched}>
          <CheckCircle2 size={18} aria-hidden="true" />
          Done Watching · Complete Task
        </button>
        <button
          type="button"
          className="btn btn-outline btn-lg core-story-connect__cta"
          onClick={onContinueSkipped}
        >
          <SkipForward size={18} aria-hidden="true" />
          Skip Video &amp; Go to Task
        </button>
      </footer>
    </div>
  );
}