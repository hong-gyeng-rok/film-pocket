"use client";

import { PixelIcon } from "@/components/pixel-icon";
import { UI } from "@/lib/glyphs";
import { updateSave } from "@/lib/storage";
import { unlockAudio } from "@/lib/feedback";
import { useSave } from "@/lib/use-save";

export function SoundToggle() {
  const muted = useSave().muted;

  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={muted ? "소리 켜기" : "소리 끄기"}
      aria-pressed={!muted}
      onClick={() => {
        unlockAudio();
        updateSave((data) => {
          data.muted = !data.muted;
        });
      }}
    >
      <PixelIcon rows={muted ? UI.soundOff : UI.soundOn} scale={3} />
    </button>
  );
}

export function HapticToggle() {
  const on = useSave().haptics;

  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={on ? "진동 끄기" : "진동 켜기"}
      aria-pressed={on}
      onClick={() => {
        updateSave((data) => {
          data.haptics = !data.haptics;
        });
      }}
    >
      <PixelIcon rows={on ? UI.vibeOn : UI.vibeOff} scale={3} />
    </button>
  );
}
