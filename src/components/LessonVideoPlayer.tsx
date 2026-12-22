import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Play,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import {
  buildYouTubeThumbUrl,
  buildYouTubeWatchUrl,
  computeResumeTime,
  computeWatchPercent,
  describeEmbedError,
  formatTimestamp,
  getVideoProgressEntry,
  LessonVideoItem,
  mergeVideoProgressEntry,
  parseDurationLabel,
  saveVideoProgressEntry,
  shouldAutoMarkWatched,
  shouldPersistTimestamp,
  VideoPlayerStatus,
  VideoProgressEntry,
} from '../videoProgress';

// Minimal typings for the YouTube IFrame Player API
type YTPlayerInstance = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  cueVideoById: (args: { videoId: string; startSeconds?: number }) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
};

type YTNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onError?: (e: { data: number; target: YTPlayerInstance }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No browser window'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;
    const finish = (ok: boolean, val?: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (ok) resolve(val);
      else {
        ytApiPromise = null;
        reject(val);
      }
    };

    const timeout = setTimeout(() => finish(false, new Error('YouTube API timed out')), 10000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        /* ignore */
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        finish(true, window.YT);
      } else {
        finish(false, new Error('YouTube Player constructor unavailable'));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]',
    );
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => finish(false, new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(s);
    } else if (window.YT && typeof window.YT.Player === 'function') {
      finish(true, window.YT);
    }
  });

  return ytApiPromise;
}

function readMergedEntry(
  lessonId: string,
  video: LessonVideoItem,
  storeEntry?: Partial<VideoProgressEntry>,
): VideoProgressEntry {
  const local = getVideoProgressEntry(lessonId, video.id);
  const metaDuration = parseDurationLabel(video.duration);
  const storeUpdated = storeEntry?.updatedAt || 0;
  const localUpdated = local?.updatedAt || 0;
  const latest = storeUpdated > localUpdated && storeEntry ? storeEntry : local;
  const duration = Math.max(latest?.duration || 0, storeEntry?.duration || 0, metaDuration);
  const currentTime = latest?.currentTime || 0;
  const maxWatchedTime = Math.max(
    local?.maxWatchedTime || 0,
    storeEntry?.maxWatchedTime || 0,
    currentTime,
  );
  return {
    lessonId,
    videoId: video.id,
    currentTime,
    duration,
    maxWatchedTime,
    updatedAt: Math.max(localUpdated, storeUpdated),
    autoCompleted: Boolean(local?.autoCompleted || storeEntry?.autoCompleted),
  };
}

export function LessonVideoSection({
  lessonId,
  videos,
  watchedIds,
  videoTimes,
  onToggleWatched,
  onAutoWatched,
  onSaveProgress,
}: {
  lessonId: string;
  videos: LessonVideoItem[];
  watchedIds: string[];
  videoTimes?: Record<string, VideoProgressEntry>;
  onToggleWatched: (videoId: string) => void;
  onAutoWatched: (videoId: string) => void;
  onSaveProgress: (videoId: string, entry: VideoProgressEntry) => void;
}) {
  const [activeId, setActiveId] = useState<string>(() => {
    // Prefer the most recently watched unwatched video, otherwise first video
    const firstUnwatched = videos.find((v) => !watchedIds.includes(v.id));
    return (firstUnwatched || videos[0])?.id || '';
  });

  useEffect(() => {
    if (!videos.some((v) => v.id === activeId)) {
      setActiveId(videos[0]?.id || '');
    }
  }, [lessonId, videos, activeId]);

  const activeVideo = videos.find((v) => v.id === activeId) || videos[0];
  if (!activeVideo) return null;

  const watchedCount = videos.filter((v) => watchedIds.includes(v.id)).length;

  return (
    <section className="watch" aria-label="Video lessons">
      <div className="watch-head">
        <h2 className="panel-title">
          <PlayCircle size={15} aria-hidden="true" /> Video lesson{videos.length > 1 ? 's' : ''}
        </h2>
        {videos.length > 1 && (
          <span className="muted small num">
            {watchedCount} of {videos.length} watched
          </span>
        )}
      </div>

      <InlineYouTubePlayer
        key={`${lessonId}::${activeVideo.id}`}
        lessonId={lessonId}
        video={activeVideo}
        watched={watchedIds.includes(activeVideo.id)}
        storeEntry={videoTimes?.[activeVideo.id]}
        onToggleWatched={() => onToggleWatched(activeVideo.id)}
        onAutoWatched={() => onAutoWatched(activeVideo.id)}
        onSaveProgress={(entry) => onSaveProgress(activeVideo.id, entry)}
      />

      {videos.length > 1 && (
        <ul className="yt-queue" aria-label="Lesson video playlist">
          {videos.map((v, idx) => {
            const isCurrent = v.id === activeVideo.id;
            const isWatched = watchedIds.includes(v.id);
            const entry = readMergedEntry(lessonId, v, videoTimes?.[v.id]);
            const resumeSec = computeResumeTime(entry.currentTime, entry.duration);
            const pct = isWatched ? 100 : computeWatchPercent(entry.currentTime, entry.duration);
            return (
              <li key={v.id} className={`yt-queue-item ${isCurrent ? 'active' : ''} ${isWatched ? 'seen' : ''}`}>
                <button
                  type="button"
                  className="yt-queue-btn"
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => setActiveId(v.id)}
                >
                  <span className="yt-queue-idx num">
                    {isWatched ? <Check size={12} aria-hidden="true" /> : idx + 1}
                  </span>
                  <span className="yt-queue-copy">
                    <span className="yt-queue-title">{v.title}</span>
                    <span className="yt-queue-meta muted small">
                      {[v.channel, v.duration].filter(Boolean).join(' · ')}
                      {resumeSec > 0 && !isWatched ? ` · Resume ${formatTimestamp(resumeSec)}` : ''}
                      {isWatched ? ' · Watched' : ''}
                    </span>
                  </span>
                  {pct > 0 && (
                    <span className="yt-queue-pct num muted small">{pct}%</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function InlineYouTubePlayer({
  lessonId,
  video,
  watched,
  storeEntry,
  onToggleWatched,
  onAutoWatched,
  onSaveProgress,
}: {
  lessonId: string;
  video: LessonVideoItem;
  watched: boolean;
  storeEntry?: VideoProgressEntry;
  onToggleWatched: () => void;
  onAutoWatched: () => void;
  onSaveProgress: (entry: VideoProgressEntry) => void;
}) {
  const initialEntry = useMemo(
    () => readMergedEntry(lessonId, video, storeEntry),
    [lessonId, video.id],
  );
  const initialResume = computeResumeTime(initialEntry.currentTime, initialEntry.duration);

  const [status, setStatus] = useState<VideoPlayerStatus>('idle');
  const [currentTime, setCurrentTime] = useState<number>(initialEntry.currentTime);
  const [duration, setDuration] = useState<number>(initialEntry.duration);
  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);
  const [apiFailed, setApiFailed] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [autoMarkedBadge, setAutoMarkedBadge] = useState<boolean>(false);

  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const entryRef = useRef<VideoProgressEntry>(initialEntry);
  const lastSavedSecRef = useRef<number>(initialEntry.currentTime);
  const watchedRef = useRef<boolean>(watched);
  const manuallyUncheckedRef = useRef<boolean>(false);
  const autoTriggeredRef = useRef<boolean>(watched || Boolean(initialEntry.autoCompleted));
  const onAutoWatchedRef = useRef(onAutoWatched);
  const onSaveProgressRef = useRef(onSaveProgress);

  watchedRef.current = watched;
  onAutoWatchedRef.current = onAutoWatched;
  onSaveProgressRef.current = onSaveProgress;

  const persistCurrent = useCallback(
    (timeSec: number, durSec?: number, force = false) => {
      const effectiveDur =
        durSec && Number.isFinite(durSec) && durSec > 0
          ? durSec
          : entryRef.current.duration || parseDurationLabel(video.duration);

      const safeTime = Number.isFinite(timeSec) && timeSec >= 0 ? timeSec : 0;
      setCurrentTime(Math.floor(safeTime));
      if (effectiveDur > 0) setDuration(Math.floor(effectiveDur));

      if (!shouldPersistTimestamp(lastSavedSecRef.current, safeTime, force)) {
        return;
      }

      const next = mergeVideoProgressEntry(entryRef.current, {
        lessonId,
        videoId: video.id,
        currentTime: safeTime,
        duration: effectiveDur,
      });
      entryRef.current = next;
      lastSavedSecRef.current = next.currentTime;
      saveVideoProgressEntry(next);
      onSaveProgressRef.current(next);

      if (
        !autoTriggeredRef.current &&
        !manuallyUncheckedRef.current &&
        !watchedRef.current &&
        shouldAutoMarkWatched(next.maxWatchedTime, next.duration)
      ) {
        autoTriggeredRef.current = true;
        setAutoMarkedBadge(true);
        onAutoWatchedRef.current();
      }
    },
    [lessonId, video.id, video.duration],
  );

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const flushFromPlayer = useCallback(
    (force = true) => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const t = p.getCurrentTime?.();
        const d = p.getDuration?.();
        if (Number.isFinite(t) && t > 0) {
          persistCurrent(t, d, force);
        }
      } catch {
        /* player may already be torn down */
      }
    },
    [persistCurrent],
  );

  // Mount YouTube IFrame Player API in paused/cued state (never autoplays)
  useEffect(() => {
    let cancelled = false;
    setEmbedErrorCode(null);
    setApiFailed(false);
    setStatus('idle');

    const startSeconds = computeResumeTime(entryRef.current.currentTime, entryRef.current.duration);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        // Clear mount host cleanly before creating player iframe
        hostRef.current.innerHTML = '';
        const mountEl = document.createElement('div');
        hostRef.current.appendChild(mountEl);

        const playerVars: Record<string, string | number> = {
          autoplay: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        };
        if (startSeconds > 0) {
          playerVars.start = startSeconds;
        }

        const player = new YT.Player(mountEl, {
          videoId: video.id,
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              playerRef.current = ev.target;
              const d = ev.target.getDuration?.() || parseDurationLabel(video.duration);
              if (d > 0) {
                setDuration(Math.floor(d));
                entryRef.current = { ...entryRef.current, duration: Math.floor(d) };
              }
              setStatus(startSeconds > 0 ? 'paused' : 'ready');
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const st = ev.data;
              if (st === YT.PlayerState.PLAYING) {
                setStatus('playing');
                stopPolling();
                // Sample playback immediately and every 2.5 seconds
                pollRef.current = setInterval(() => {
                  try {
                    const t = ev.target.getCurrentTime?.();
                    const d = ev.target.getDuration?.();
                    if (Number.isFinite(t)) persistCurrent(t, d, false);
                  } catch {
                    /* ignore */
                  }
                }, 2500);
              } else if (st === YT.PlayerState.PAUSED) {
                stopPolling();
                setStatus('paused');
                try {
                  const t = ev.target.getCurrentTime?.();
                  const d = ev.target.getDuration?.();
                  if (Number.isFinite(t)) persistCurrent(t, d, true);
                } catch {
                  /* ignore */
                }
              } else if (st === YT.PlayerState.ENDED) {
                stopPolling();
                setStatus('ended');
                try {
                  const d = ev.target.getDuration?.() || entryRef.current.duration || parseDurationLabel(video.duration);
                  persistCurrent(d, d, true);
                } catch {
                  /* ignore */
                }
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              stopPolling();
              setEmbedErrorCode(ev.data);
              setStatus('error');
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        setApiFailed(true);
        setStatus('error');
      });

    const onVisibility = () => {
      if (document.hidden) flushFromPlayer(true);
    };
    const onUnload = () => flushFromPlayer(true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onUnload);

    return () => {
      cancelled = true;
      stopPolling();
      flushFromPlayer(true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onUnload);
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
  }, [lessonId, video.id, video.duration, retryNonce, persistCurrent, stopPolling, flushFromPlayer]);

  const effectiveDuration = duration || parseDurationLabel(video.duration);
  const resumeAt = computeResumeTime(currentTime, effectiveDuration);
  const progressPct = watched
    ? 100
    : computeWatchPercent(currentTime, effectiveDuration);
  const watchUrl = buildYouTubeWatchUrl(video.id, video.list, resumeAt);
  const isError = status === 'error';

  const handleResumePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    try {
      if (resumeAt > 0) p.seekTo(resumeAt, true);
      p.playVideo();
    } catch {
      /* ignore */
    }
  };

  const handleManualToggle = () => {
    if (watched) {
      manuallyUncheckedRef.current = true;
      setAutoMarkedBadge(false);
    } else {
      manuallyUncheckedRef.current = false;
    }
    onToggleWatched();
  };

  return (
    <div
      className={`yt-card ${watched ? 'is-watched' : ''} ${status === 'playing' ? 'is-playing' : ''}`}
      data-testid="lesson-video-player"
      data-video-id={video.id}
      data-video-state={status}
      data-video-progress={progressPct}
    >
      <div className="yt-stage">
        <div className="yt-frame">
          {!isError && (
            <>
              <div
                className="yt-poster-backdrop"
                style={{ backgroundImage: `url(${buildYouTubeThumbUrl(video.id)})` }}
                aria-hidden="true"
              />
              <div
                ref={hostRef}
                className="yt-iframe-host"
                aria-label={`Embedded video player: ${video.title}`}
              />
            </>
          )}

          {isError && (
            <div className="yt-fallback" role="status" data-testid="video-embed-fallback">
              <div
                className="yt-fallback-bg"
                style={{ backgroundImage: `url(${buildYouTubeThumbUrl(video.id)})` }}
                aria-hidden="true"
              />
              <div className="yt-fallback-panel">
                <AlertCircle size={20} className="yt-fallback-icon" aria-hidden="true" />
                <p className="yt-fallback-title">Inline playback unavailable</p>
                <p className="yt-fallback-desc">
                  {embedErrorCode !== null
                    ? describeEmbedError(embedErrorCode)
                    : apiFailed
                      ? 'Could not connect to the YouTube player right now. Check your network or watch directly on YouTube.'
                      : describeEmbedError(-1)}
                </p>
                <div className="row wrap yt-fallback-actions">
                  <a
                    className="btn primary sm"
                    href={watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    Watch on YouTube{resumeAt > 0 ? ` (${formatTimestamp(resumeAt)})` : ''}
                  </a>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => setRetryNonce((n) => n + 1)}
                  >
                    <RotateCcw size={13} aria-hidden="true" /> Retry inline player
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Slim bottom watch-progress bar */}
          <div
            className="yt-progress-track"
            role="progressbar"
            aria-label="Video watch progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
          >
            <div className="yt-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Clean metadata + resume cue + watched toggle + discreet YouTube fallback */}
      <div className="yt-bar">
        <div className="yt-info">
          <div className="yt-title-row">
            <h3 className="yt-title">{video.title}</h3>
          </div>
          <div className="yt-meta muted small">
            {video.channel && <span>{video.channel}</span>}
            {video.duration && <span className="num">{video.duration}</span>}
            {effectiveDuration > 0 && currentTime > 0 && status === 'playing' && (
              <span className="yt-live-time num">
                {formatTimestamp(currentTime)} / {formatTimestamp(effectiveDuration)}
              </span>
            )}
            {status !== 'playing' && resumeAt > 0 && !watched && (
              <button
                type="button"
                className="yt-resume-cue"
                onClick={handleResumePlay}
                disabled={isError}
                data-testid="video-resume-cue"
              >
                <Play size={11} aria-hidden="true" />
                <span>Resume from {formatTimestamp(resumeAt)}</span>
                {effectiveDuration > 0 && (
                  <span className="yt-resume-pct num"> · {progressPct}%</span>
                )}
              </button>
            )}
            {watched && (
              <span className="yt-watched-note" data-testid="video-watched-badge">
                <CheckCircle2 size={12} aria-hidden="true" />
                {autoMarkedBadge ? 'Auto-marked watched (≥90%)' : 'Completed'}
              </span>
            )}
          </div>
        </div>

        <div className="yt-controls">
          <label className="check small yt-watched-toggle">
            <input
              type="checkbox"
              checked={watched}
              onChange={handleManualToggle}
            />
            <span>Watched</span>
          </label>
          <a
            className="icon-btn yt-external-link"
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open video on YouTube"
            aria-label={`Open ${video.title} on YouTube`}
          >
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
