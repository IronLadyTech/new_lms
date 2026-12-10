/*
 * Time actually spent watching a lesson video.
 *
 * A lesson that asks for "at least 10 minutes" must not be satisfied by
 * dragging the scrubber to minute 10, or by playing at 2x for five minutes.
 * The counter adds only the playback that happened in real time: a jump
 * forward (seek) adds nothing, and faster playback counts at real-time rate.
 */

/**
 * Seconds she must watch: the lesson's minimum, or nearly all of a shorter
 * video (a 4-minute film cannot ask for 10).
 * @param {number} minSeconds
 * @param {number} [durationSec] - 0 or unknown until the player reports it
 * @param {number} [shortVideoShare] - share of a shorter video that counts as watched
 */
export function requiredWatchSeconds(minSeconds, durationSec = 0, shortVideoShare = 0.9) {
  if (!minSeconds || minSeconds <= 0) return 0;
  if (durationSec > 0 && durationSec * shortVideoShare < minSeconds) {
    return Math.max(1, Math.floor(durationSec * shortVideoShare));
  }
  return minSeconds;
}

/**
 * @param {number} [initialSeconds] - already counted (restored progress)
 */
export function createWatchCounter(initialSeconds = 0) {
  let total = Math.max(0, initialSeconds || 0);
  let last = null; // { pos, at }

  return {
    /**
     * Report the player position. Call on every time update.
     * @param {number} positionSec - current playback position
     * @param {number} nowMs - wall clock
     * @param {boolean} playing
     * @returns {number} total counted seconds
     */
    tick(positionSec, nowMs, playing) {
      if (!Number.isFinite(positionSec)) return total;
      if (playing && last) {
        const moved = positionSec - last.pos;
        const elapsed = (nowMs - last.at) / 1000;
        // Forward, and no further than playback could have gone: not a seek.
        if (moved > 0 && elapsed > 0 && moved <= elapsed * 2.5 + 1) {
          total += Math.min(moved, elapsed);
        }
      }
      last = playing ? { pos: positionSec, at: nowMs } : null;
      return total;
    },
    /** Raise the count to at least `seconds` (progress restored from the server). */
    restore(seconds) {
      if (seconds > total) total = seconds;
      return total;
    },
    get total() {
      return total;
    },
  };
}

/** "3 of 10 min" style label. */
export function formatWatchMinutes(watchedSec, requiredSec) {
  const req = Math.max(1, Math.round(requiredSec / 60));
  const done = Math.min(req, Math.floor(watchedSec / 60));
  return `${done} of ${req} min`;
}
