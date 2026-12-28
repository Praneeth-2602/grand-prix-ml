'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { PlayIcon, PauseIcon } from '@heroicons/react/24/solid';
import type { PlaybackController } from '@/lib/replay/playback';

interface PlayheadProps {
  controller: PlaybackController;
  totalLaps?: number;
  onPlayToggle?: (playing: boolean) => void;
  onSpeedChange?: (speed: number) => void;
}

/**
 * Playhead: play/pause button, lap scrubber, and speed chips (1x/5x/10x/20x/60x).
 * Properly subscribes and unsubscribes to the controller's lap event.
 */
export function Playhead({ controller, totalLaps, onPlayToggle, onSpeedChange }: PlayheadProps) {
  const [lap, setLap] = useState(controller.currentLap);
  const [isPlaying, setIsPlaying] = useState(controller.isPlaying);
  const [speed, setSpeed] = useState(controller.speed);
  const maxLap = totalLaps ?? 50;

  useEffect(() => {
    setLap(controller.currentLap);
    setIsPlaying(controller.isPlaying);
    setSpeed(controller.speed);

    const handleLap = (nextLap: number) => {
      setLap(nextLap);
      setIsPlaying(controller.isPlaying);
    };
    controller.on('lap', handleLap);
    return () => controller.off('lap', handleLap);
  }, [controller]);

  const handlePlayPause = () => {
    if (controller.isPlaying) {
      controller.pause();
      setIsPlaying(false);
      onPlayToggle?.(false);
    } else {
      controller.play();
      setIsPlaying(true);
      onPlayToggle?.(true);
    }
  };

  const handleScrubChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10);
    if (!Number.isNaN(value)) {
      controller.seek(value);
      setLap(value);
    }
  };

  const handleSpeed = (nextSpeed: number) => {
    controller.setSpeed(nextSpeed);
    setSpeed(nextSpeed);
    onSpeedChange?.(nextSpeed);
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={handlePlayPause}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold border-0 transition-colors ${
            isPlaying
              ? 'bg-f1-red text-white hover:bg-[#c80500]'
              : 'bg-white text-[#0b0b0f] hover:bg-[#e5e5ea]'
          }`}
        >
          {isPlaying ? (
            <>
              <PauseIcon className="w-3.5 h-3.5" aria-hidden="true" />
              Pause
            </>
          ) : (
            <>
              <PlayIcon className="w-3.5 h-3.5" aria-hidden="true" />
              Play
            </>
          )}
        </button>

        <span className="font-mono text-xs font-semibold text-white tabular-nums min-w-[60px]">
          Lap {lap}<span className="text-f1-muted">/{maxLap}</span>
        </span>
      </div>

      <div className="flex items-center gap-2 flex-1 min-w-0">
        <label htmlFor="race-scrub" className="text-[11px] font-mono text-f1-muted shrink-0">
          Scrub:
        </label>
        <input
          id="race-scrub"
          type="range"
          min="1"
          max={maxLap}
          value={lap}
          onChange={handleScrubChange}
          className="flex-1 min-w-[100px] accent-f1-red cursor-pointer"
        />
      </div>

      <div className="flex items-center gap-1 shrink-0 flex-wrap">
        {[1, 5, 10, 20, 60].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => handleSpeed(s)}
            className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
              speed === s
                ? 'bg-white text-[#0b0b0f] border-white font-semibold'
                : 'bg-f1-surface text-f1-muted border-f1-border hover:text-white'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
