import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { TrackItem } from '../types/content';
import { isSafeHttpUrl } from '../types/content';

interface AudioPlayerDockProps {
  track: TrackItem;
  signedStreamUrl: string;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onDownload: (track: TrackItem) => void;
  downloading?: boolean;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function AudioPlayerDock({
  track,
  signedStreamUrl,
  onClose,
  onNext,
  onPrev,
  onDownload,
  downloading = false,
}: AudioPlayerDockProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.src = signedStreamUrl;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [signedStreamUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  return (
    <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40 border-t border-[#2A223B] bg-[#0C0914]/95 backdrop-blur-md">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          setIsPlaying(false);
          if (onNext) onNext();
        }}
      />

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex items-center gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-64">
          <div className="w-10 h-10 rounded-lg bg-[#181324] border border-[#2A223B] overflow-hidden shrink-0 flex items-center justify-center font-mono text-xs text-[#807596] tabular-nums">
            {track.coverUrl && isSafeHttpUrl(track.coverUrl) ? (
              <img
                src={track.coverUrl}
                alt={track.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              String(track.trackNumber || 1).padStart(2, '0')
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F7F4FB] truncate">{track.title}</p>
            <p className="text-xs text-[#B8AECB] truncate">
              {track.releaseTitle || 'osohigh'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#B8AECB] hover:text-[#F7F4FB] transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-[#FF38B8] text-[#07060B] flex items-center justify-center hover:bg-[#FF57C4] transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#B8AECB] hover:text-[#F7F4FB] transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="hidden md:flex items-center gap-3 flex-1">
          <span className="font-mono text-xs text-[#807596] tabular-nums w-10 text-right">
            {formatSeconds(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Playback position"
            className="w-full accent-[#FF38B8] h-1 bg-[#2A223B] rounded-full cursor-pointer"
          />
          <span className="font-mono text-xs text-[#807596] tabular-nums w-10">
            {formatSeconds(duration)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDownload(track)}
            disabled={downloading}
            aria-label="Download private track"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#B8AECB] hover:text-[#F7F4FB] transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#B8AECB] hover:text-[#F7F4FB] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
