export default function WatchOnly({ task, submission }) {
  if (submission?.status === 'completed' || submission?.watchCompleted) {
    return (
      <div className="mbw-submission mbw-submission--saved">
        <p className="success-text">You've watched this video.</p>
      </div>
    );
  }
  return (
    <div className="mbw-submission">
      <p className="muted">
        {task?.minWatchSeconds
          ? `Watch at least ${Math.round(task.minWatchSeconds / 60)} minutes of the video above (or most of it, if it is shorter). The next lesson opens on its own.`
          : 'Watch the video above to the end to mark it as watched.'}
      </p>
    </div>
  );
}
