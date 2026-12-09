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
      <p className="muted">Watch the video above to the end to mark it as watched.</p>
    </div>
  );
}
