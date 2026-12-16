import { useEffect, useRef, useState, useCallback } from 'react';
import { Maximize, Play, Video } from 'lucide-react';
import { createWatchCounter, formatWatchMinutes, requiredWatchSeconds } from '../../utils/watchTime';

const YT_ORIGIN = 'https://www.youtube-nocookie.com';

function isYouTube(url) {
  return /youtube\.com|youtu\.be/i.test(url || '');
}

export function isHls(url) {
  return /\.m3u8(\?|$)/i.test(url || '');
}

export function youtubeVideoId(url) {
  /*
   * A manifest is never a YouTube video, and this pattern matches `v=` anywhere
   * in a string — so an HLS URL carrying any `v=` query parameter (a signed
   * CloudFront link, say) would otherwise be read as a YouTube id and handed to
   * the wrong player. Checking HLS first closes that off.
   */
  if (!url || isHls(url)) return null;
  const match = url.match(/(?:youtu\.be\/|v=|embed\/|\/live\/)([\w-]+)/);
  return match ? match[1] : null;
}

function youtubeEmbed(url, { autoplay = false } = {}) {
  const id = youtubeVideoId(url);
  if (!id) return url;

  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
  });

  if (autoplay) params.set('autoplay', '1');
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }

  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

function youtubeThumbnail(id) {
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/*
 * Keeps the file inside the LMS as far as the browser allows.
 *
 * `nodownload` removes the download item from the native menu,
 * `noremoteplayback` stops it being cast to another device,
 * `disablePictureInPicture` stops it being popped into a floating window
 * outside the page, and the context-menu handler removes "Save video as...".
 *
 * This is deterrence, not protection: the file is still fetched over the
 * network and anyone who opens devtools can read its URL. Real protection needs
 * short-lived signed URLs from Storage, which is a backend change.
 */
const GUARD_PROPS = {
  controlsList: 'nodownload noremoteplayback',
  disablePictureInPicture: true,
  onContextMenu: (e) => e.preventDefault(),
};

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/**
 * The controls under a player: playback speed, and fullscreen/rotate.
 *
 * One row, not two, and one speed control rather than five buttons. Five pills
 * plus a labelled button took more vertical space on a phone than the "I
 * finished watching" action they sat above, and read as heavier than the video
 * itself.
 *
 * Speed is a native <select> on purpose: on a phone it opens the OS picker,
 * which is bigger, familiar and accessible for free — a custom menu here would
 * be more code for a worse result.
 *
 * @param {object} props
 * @param {(rate: number) => void} props.onSpeed
 * @param {() => void} props.onFullscreen
 */
function PlayerControls({ onSpeed, onFullscreen }) {
  const [speed, setSpeed] = useState(1);

  const change = (e) => {
    const rate = Number(e.target.value);
    setSpeed(rate);
    onSpeed(rate);
  };

  return (
    <div className="mbw-video__controls">
      <label className="mbw-video__speed">
        <span className="sr-only">Playback speed</span>
        <select value={speed} onChange={change}>
          {SPEEDS.map((rate) => (
            <option key={rate} value={rate}>
              {rate}&times;
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="mbw-video__fs"
        onClick={onFullscreen}
        aria-label="Play fullscreen"
        title="Fullscreen"
      >
        <Maximize size={16} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Fullscreen, then landscape where the browser allows it.
 *
 * Orientation can only be locked while fullscreen, and iOS Safari does not
 * implement the lock at all — so fullscreen is requested first and the lock
 * attempted after, with its rejection swallowed. On a device that refuses, the
 * learner still gets fullscreen and can turn the phone themselves.
 */
async function goFullscreen(el) {
  if (!el) return;
  try {
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitEnterFullscreen) el.webkitEnterFullscreen();
    }
    await window.screen?.orientation?.lock?.('landscape');
  } catch {
    /* Locking is best-effort; fullscreen alone is a usable outcome. */
  }
}

/** Controls for a hosted video, driving the element through its ref. */
function VideoExtras({ videoRef }) {
  return (
    <PlayerControls
      onSpeed={(rate) => {
        const v = videoRef.current;
        if (v) v.playbackRate = rate;
      }}
      onFullscreen={() => goFullscreen(videoRef.current)}
    />
  );
}

/**
 * Controls for the YouTube embed.
 *
 * The embed already sets `enablejsapi=1`, so it accepts commands by postMessage
 * and there is no need to pull in YouTube's IFrame API script for one control.
 * Messages are addressed to the nocookie origin the iframe is served from
 * rather than "*".
 */
function YouTubeExtras({ frameRef }) {
  return (
    <PlayerControls
      onSpeed={(rate) => {
        const win = frameRef.current?.contentWindow;
        if (!win) return;
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [rate] }),
          'https://www.youtube-nocookie.com'
        );
      }}
      onFullscreen={() => goFullscreen(frameRef.current)}
    />
  );
}

function NativeVideoPlayer({
  videoUrl,
  videoRef,
  onTimeUpdate,
  onEnded,
  captionsUrl,
  captionsLabel,
}) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video || isHls(videoUrl)) return undefined;

    video.src = videoUrl;
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [videoRef, videoUrl]);

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      playsInline
      crossOrigin={captionsUrl ? 'anonymous' : undefined}
      onTimeUpdate={onTimeUpdate}
      onEnded={onEnded}
      {...GUARD_PROPS}
    >
      {captionsUrl ? (
        <track
          kind="captions"
          srcLang="en"
          label={captionsLabel || 'English'}
          src={captionsUrl}
          default
        />
      ) : null}
    </video>
  );
}

function HlsVideoPlayer({ videoUrl, videoRef, onTimeUpdate, onEnded, captionsUrl, captionsLabel }) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    let hls;
    let cancelled = false;

    // Safari plays HLS natively — only browsers that need the polyfill pay to download it.
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = videoUrl;
    } else {
      import('hls.js')
        .then(({ default: Hls }) => {
          if (cancelled || !videoRef.current) return;
          if (!Hls.isSupported()) {
            video.src = videoUrl;
            return;
          }
          hls = new Hls();
          hls.loadSource(videoUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            video.play().catch(() => {});
          });
        })
        .catch(() => {
          if (!cancelled) video.src = videoUrl;
        });
    }

    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [videoRef, videoUrl]);

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      playsInline
      crossOrigin={captionsUrl ? 'anonymous' : undefined}
      onTimeUpdate={onTimeUpdate}
      onEnded={onEnded}
      {...GUARD_PROPS}
    >
      {captionsUrl ? (
        <track
          kind="captions"
          srcLang="en"
          label={captionsLabel || 'English'}
          src={captionsUrl}
          default
        />
      ) : null}
    </video>
  );
}

export default function WatchGatedVideo({
  taskId,
  videoUrl,
  title,
  watchPercent = 0,
  onProgress,
  onComplete,
  threshold = 0.9,
  captionsUrl = '',
  captionsLabel = 'English',
  minWatchSeconds = 0,
  complete = false,
}) {
  if (minWatchSeconds > 0 && videoUrl) {
    return (
      <MinWatchVideo
        taskId={taskId}
        videoUrl={videoUrl}
        title={title}
        watchPercent={watchPercent}
        onProgress={onProgress}
        onComplete={onComplete}
        minWatchSeconds={minWatchSeconds}
        complete={complete}
        captionsUrl={captionsUrl}
        captionsLabel={captionsLabel}
      />
    );
  }
  return (
    <PercentGatedVideo
      taskId={taskId}
      videoUrl={videoUrl}
      title={title}
      watchPercent={watchPercent}
      onProgress={onProgress}
      onComplete={onComplete}
      threshold={threshold}
      captionsUrl={captionsUrl}
      captionsLabel={captionsLabel}
    />
  );
}

/*
 * "Watch at least N minutes" (LEP watch lessons). Counts only real playing
 * time (utils/watchTime): skipping ahead or 2x playback does not get her there
 * sooner. Progress is reported as a share of the required time, so the task
 * engine saves it and a return visit carries on where she stopped.
 */
function MinWatchVideo({
  taskId,
  videoUrl,
  title,
  watchPercent,
  onProgress,
  onComplete,
  minWatchSeconds,
  complete,
  captionsUrl,
  captionsLabel,
}) {
  const videoRef = useRef(null);
  const frameRef = useRef(null);
  const counterRef = useRef(null);
  if (!counterRef.current) counterRef.current = createWatchCounter(0);
  const lastEmit = useRef(0);
  const completedRef = useRef(complete || watchPercent >= 1);
  const [durationSec, setDurationSec] = useState(0);
  const [watchedSec, setWatchedSec] = useState(0);
  const [started, setStarted] = useState(false);
  const [tracking, setTracking] = useState(true);

  const required = requiredWatchSeconds(minWatchSeconds, durationSec);
  // Already done (watched before, or ticked under the old checklist) reads as watched.
  const done = complete || watchPercent >= 1 || watchedSec >= required;

  // A different lesson in the same player starts from nothing (then restores below).
  useEffect(() => {
    counterRef.current = createWatchCounter(0);
    completedRef.current = complete || watchPercent >= 1;
    setStarted(false);
    setDurationSec(0);
    setWatchedSec(0);
    setTracking(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, videoUrl]);

  // Saved progress is a share of the requirement; turn it back into seconds.
  useEffect(() => {
    const restored = Math.min(1, watchPercent || 0) * required;
    setWatchedSec(counterRef.current.restore(restored));
  }, [watchPercent, required, taskId]);

  const record = useCallback(
    (positionSec, playing, duration) => {
      if (duration > 0) setDurationSec((d) => (d === duration ? d : duration));
      const need = requiredWatchSeconds(minWatchSeconds, duration || durationSec);
      const total = counterRef.current.tick(positionSec, Date.now(), playing);
      setWatchedSec(total);
      if (completedRef.current) return;
      if (total >= need) {
        completedRef.current = true;
        onProgress?.(1);
        onComplete?.();
        return;
      }
      const now = Date.now();
      if (now - lastEmit.current >= 5000) {
        lastEmit.current = now;
        onProgress?.(Math.min(0.99, total / need));
      }
    },
    [minWatchSeconds, durationSec, onProgress, onComplete]
  );

  const recordRef = useRef(record);
  recordRef.current = record;

  const youtube = isYouTube(videoUrl);

  /*
   * YouTube: the embed already has enablejsapi=1. Saying "listening" makes the
   * player post infoDelivery messages with currentTime / playerState, which is
   * all the counter needs; no IFrame API script.
   */
  useEffect(() => {
    if (!youtube || !started) return undefined;
    let heard = false;
    // playerState arrives only when it changes; currentTime arrives every ~250 ms.
    let playerState = null;
    const onMessage = (e) => {
      if (e.origin !== YT_ORIGIN || e.source !== frameRef.current?.contentWindow) return;
      let msg;
      try {
        msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!msg || (msg.event !== 'infoDelivery' && msg.event !== 'initialDelivery')) return;
      const info = msg.info || {};
      heard = true;
      if (typeof info.playerState === 'number') playerState = info.playerState;
      if (typeof info.currentTime === 'number') {
        // 1 = playing; unknown counts as playing, since time only moves while it plays.
        const playing = playerState === null || playerState === 1;
        recordRef.current(info.currentTime, playing, Number(info.duration) || 0);
      } else if (Number(info.duration) > 0) {
        setDurationSec(Number(info.duration));
      }
    };
    window.addEventListener('message', onMessage);
    const hello = window.setInterval(() => {
      if (heard) return;
      frameRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: taskId, channel: 'widget' }),
        YT_ORIGIN
      );
    }, 500);
    // If the player never answers, say so instead of leaving a silent bar.
    const giveUp = window.setTimeout(() => {
      if (!heard) setTracking(false);
    }, 20000);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(hello);
      window.clearTimeout(giveUp);
    };
  }, [youtube, started, taskId]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    record(v.currentTime, !v.paused && !v.ended, v.duration || 0);
  };

  const share = required > 0 ? Math.min(1, watchedSec / required) : 0;
  const status = done ? 'Watched' : `${formatWatchMinutes(watchedSec, required)} watched`;
  const ytId = youtube ? youtubeVideoId(videoUrl) : null;
  const thumb = youtubeThumbnail(ytId);
  const VideoPlayer = isHls(videoUrl) ? HlsVideoPlayer : NativeVideoPlayer;
  const requiredMin = Math.max(1, Math.round(required / 60));

  return (
    <div className={`mbw-video ${youtube ? 'mbw-video--embed' : 'mbw-video--hosted'} lesson-video`}>
      <header className="lesson-video__head">
        <Video size={18} aria-hidden />
        <h3 className="lesson-video__title">{title}</h3>
        <span className="lesson-video__pct">{status}</span>
      </header>
      <div className="mbw-video__frame lesson-video__frame">
        {!started ? (
          <button
            type="button"
            className={`mbw-video__poster${youtube ? ' mbw-video__poster--youtube' : ''}`}
            onClick={() => setStarted(true)}
            aria-label={`Play ${title}`}
          >
            {thumb && <img src={thumb} alt="" className="mbw-video__poster-thumb" aria-hidden="true" />}
            <span className="mbw-video__poster-icon" aria-hidden="true">
              <Play size={28} fill="currentColor" strokeWidth={0} />
            </span>
            <span className="mbw-video__poster-label">{youtube ? 'Tap to play video' : title}</span>
          </button>
        ) : youtube ? (
          <iframe
            ref={frameRef}
            title={title}
            src={youtubeEmbed(videoUrl, { autoplay: true })}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="accelerometer; autoplay; encrypted-media; gyroscope; fullscreen"
            allowFullScreen
            loading="eager"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <VideoPlayer
            videoUrl={videoUrl}
            videoRef={videoRef}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleTimeUpdate}
            captionsUrl={captionsUrl}
            captionsLabel={captionsLabel}
          />
        )}
      </div>
      {started ? youtube ? <YouTubeExtras frameRef={frameRef} /> : <VideoExtras videoRef={videoRef} /> : null}
      <p className="muted mbw-video__hint">
        {done
          ? 'Done. The next lesson is open; watch again any time.'
          : `Watch at least ${requiredMin} minute${requiredMin === 1 ? '' : 's'} to open the next lesson. Skipping ahead does not count; your time is saved as you watch.`}
      </p>
      {!tracking && !done ? (
        <p className="mbw-video__hint" role="status">
          Your watch time is not being recorded in this browser. Try reloading the page, or contact
          support if this keeps happening.
        </p>
      ) : null}
      <div className="mbw-video__progress">
        <div className="mbw-video__track">
          <div className="mbw-video__bar" style={{ width: `${done ? 100 : share * 100}%` }} />
        </div>
        <span className="muted">{status}</span>
      </div>
    </div>
  );
}

function PercentGatedVideo({
  taskId,
  videoUrl,
  title,
  watchPercent = 0,
  onProgress,
  onComplete,
  threshold = 0.9,
  captionsUrl = '',
  captionsLabel = 'English',
}) {
  const videoRef = useRef(null);
  const frameRef = useRef(null);
  const lastProgressEmit = useRef(0);
  const [started, setStarted] = useState(() => watchPercent >= threshold);
  const [youtubeStarted, setYoutubeStarted] = useState(false);

  useEffect(() => {
    if (watchPercent >= threshold) setStarted(true);
  }, [watchPercent, threshold]);

  useEffect(() => {
    setYoutubeStarted(false);
  }, [videoUrl, taskId]);

  const emitProgress = useCallback(
    (pct) => {
      const now = Date.now();
      if (now - lastProgressEmit.current < 1000 && pct < threshold) return;
      lastProgressEmit.current = now;
      onProgress?.(pct);
      if (pct >= threshold) onComplete?.();
    },
    [onProgress, onComplete, threshold]
  );

  if (!videoUrl) {
    return (
      <div className="mbw-video mbw-video--empty">
        <p>Your instructor hasn&apos;t added a video for this task yet.</p>
        <p className="muted mbw-video__empty-hint">
          Contact support if you need access before continuing.
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm mbw-video__skip"
          onClick={() => onComplete?.()}
        >
          Continue without video
        </button>
      </div>
    );
  }

  if (isYouTube(videoUrl)) {
    const ytId = youtubeVideoId(videoUrl);
    const thumb = youtubeThumbnail(ytId);
    const youtubeComplete = watchPercent >= threshold;

    return (
      <div className="mbw-video mbw-video--embed lesson-video">
        <header className="lesson-video__head">
          <Video size={18} aria-hidden />
          <h3 className="lesson-video__title">{title}</h3>
          <span className="lesson-video__pct">
            {youtubeComplete ? 'Complete' : 'Confirm when finished'}
          </span>
        </header>
        <div className="mbw-video__frame lesson-video__frame">
          {!youtubeStarted ? (
            <button
              type="button"
              className="mbw-video__poster mbw-video__poster--youtube"
              onClick={() => setYoutubeStarted(true)}
              aria-label={`Play ${title}`}
            >
              {thumb && (
                <img src={thumb} alt="" className="mbw-video__poster-thumb" aria-hidden="true" />
              )}
              <span className="mbw-video__poster-icon" aria-hidden="true">
                <Play size={28} fill="currentColor" strokeWidth={0} />
              </span>
              <span className="mbw-video__poster-label">Tap to play video</span>
            </button>
          ) : (
            <iframe
              ref={frameRef}
              title={title}
              src={youtubeEmbed(videoUrl, { autoplay: true })}
              /*
               * Keeps the video inside the LMS. Without `allow-popups` and
               * `allow-top-navigation`, YouTube's title, logo and "Watch on
               * YouTube" links cannot open youtube.com or leave this page;
               * share, copy-link and picture-in-picture are not granted either.
               */
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="accelerometer; autoplay; encrypted-media; gyroscope; fullscreen"
              allowFullScreen
              loading="eager"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>
        <p className="muted mbw-video__hint">
          YouTube cannot track watch time automatically. When you have finished watching, tap
          &ldquo;I finished watching&rdquo; below to unlock submission.
        </p>
        <YouTubeExtras frameRef={frameRef} />
        {/*
         * "Open in YouTube" used to sit here. It handed the learner the video's
         * public URL and took them out of the LMS to watch it — the opposite of
         * keeping this content inside the product.
         */}
        <div className="mbw-video__embed-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={youtubeComplete}
            onClick={() => {
              onProgress?.(1);
              onComplete?.();
            }}
          >
            {youtubeComplete ? 'Video watched' : 'I finished watching'}
          </button>
        </div>
      </div>
    );
  }

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v?.duration) return;
    emitProgress(v.currentTime / v.duration);
  };

  /* Two sources in use: unlisted YouTube, and HLS served from CloudFront. The
     manifest path also covers any other .m3u8 host. */
  const playbackUrl = videoUrl;
  const VideoPlayer = isHls(playbackUrl) ? HlsVideoPlayer : NativeVideoPlayer;
  const pct = Math.min(100, Math.round(watchPercent * 100));

  return (
    <div className="mbw-video mbw-video--hosted lesson-video">
      <header className="lesson-video__head">
        <Video size={18} aria-hidden />
        <h3 className="lesson-video__title">{title}</h3>
        <span className="lesson-video__pct">{pct}% watched</span>
      </header>
      <div className="mbw-video__frame lesson-video__frame">
        {!started ? (
          <button type="button" className="mbw-video__poster" onClick={() => setStarted(true)}>
            <span className="mbw-video__poster-icon" aria-hidden="true">
              <Play size={28} fill="currentColor" strokeWidth={0} />
            </span>
            <span className="mbw-video__poster-label">{title}</span>
          </button>
        ) : (
          <VideoPlayer
            videoUrl={playbackUrl}
            videoRef={videoRef}
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => emitProgress(1)}
            captionsUrl={captionsUrl}
            captionsLabel={captionsLabel}
          />
        )}
      </div>
      {started ? <VideoExtras videoRef={videoRef} /> : null}
      <p className="muted mbw-video__hint">
        Watch the full video to unlock submission. Progress is tracked automatically and saved as
        you watch.
        {captionsUrl
          ? ' Captions are available via the player controls.'
          : ' Captions are not available for this video yet.'}
      </p>
      <div className="mbw-video__progress">
        <div className="mbw-video__track">
          <div
            className="mbw-video__bar"
            style={{ width: `${Math.min(100, watchPercent * 100)}%` }}
          />
        </div>
        <span className="muted">{Math.round(watchPercent * 100)}% watched</span>
      </div>
    </div>
  );
}
