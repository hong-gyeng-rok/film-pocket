"use client";

import { Component, useEffect, useState, type ReactNode } from "react";
import { PlayControlContext } from "@/components/play-controls";
import { GAME_COMPONENTS } from "@/components/game-registry";
import { MinesSetup, minesHaveBoard } from "@/games/mines";
import { ScoundrelColorToggle } from "@/games/scoundrel";
import { PixelIcon } from "@/components/pixel-icon";
import { UI } from "@/lib/glyphs";
import { SoundToggle } from "@/components/toggles";
import { getGame } from "@/lib/catalog";
import { unlockAudio } from "@/lib/feedback";
import { formatRecord, recordLabel, recordScore, resetStoredGame } from "@/lib/storage";
import { useSave } from "@/lib/use-save";

class GameBoundary extends Component<{ children: ReactNode; onRestart: () => void }, { error: boolean }> {
  state = { error: false };

  static getDerivedStateFromError() {
    return { error: true };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid h-full place-items-center px-6 text-center">
          <div>
            <p className="text-lg font-black">이 컷을 현상하지 못했어요</p>
            <button type="button" className="film-btn mt-4" onClick={this.props.onRestart}>
              다시
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function GameClient({ slug }: { slug: string }) {
  const meta = getGame(slug);
  const Comp = GAME_COMPONENTS[slug];
  const save = useSave();
  const [paused, setPaused] = useState(false);
  const [begun, setBegun] = useState(false);
  const [help, setHelp] = useState(false);
  const [session, setSession] = useState(0);
  const [controlsEl, setControlsEl] = useState<HTMLDivElement | null>(null);
  const best = meta ? formatRecord(slug, meta.track, save, true) : "";

  useEffect(() => {
    document.body.classList.add("playing");
    const stopGesture = (event: Event) => event.preventDefault();
    document.addEventListener("gesturestart", stopGesture);
    document.addEventListener("gesturechange", stopGesture);
    const stopMove = (event: TouchEvent) => {
      if (!meta?.scroll) event.preventDefault();
    };
    document.addEventListener("touchmove", stopMove, { passive: false });
    return () => {
      document.body.classList.remove("playing");
      document.removeEventListener("gesturestart", stopGesture);
      document.removeEventListener("gesturechange", stopGesture);
      document.removeEventListener("touchmove", stopMove);
    };
  }, [meta?.scroll, meta?.track, slug]);

  if (!meta || !Comp) return null;

  const restart = () => {
    if (meta.reset === "story" || meta.reset === "run") resetStoredGame(slug);
    setPaused(false);
    setHelp(false);
    setBegun(false);
    setSession((value) => value + 1);
  };

  return (
    <div className="play-root">
      <header className="play-bar">
        <div className="play-bar-row">
          {/* Document navigation lets the service worker serve a cached page offline. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="icon-btn" href="/" aria-label="홈으로">
            <PixelIcon rows={UI.back} scale={2} />
          </a>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-black">{meta.name}</h1>
            <p className="truncate text-[12px] font-bold text-ember">{best}</p>
          </div>
          <button type="button" className="icon-btn" aria-label="설명" onClick={() => { setHelp(true); setPaused(true); }}>
            ?
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={paused ? "계속" : "일시정지"}
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
          >
            <PixelIcon rows={paused ? UI.play : UI.pause} scale={2} />
          </button>
          <button type="button" className="icon-btn" aria-label="다시 시작" onClick={restart}>
            <PixelIcon rows={UI.restart} scale={2} />
          </button>
          <SoundToggle />
        </div>
        <p className="play-hint">{meta.hint}</p>
      </header>
      <PlayControlContext.Provider value={controlsEl}>
      <div className={meta.scroll ? "stage stage-scroll" : "stage"} data-game={slug}>
        <div className="play-slot">
        <GameBoundary key={session} onRestart={restart}>
          <Comp
            key={session}
            paused={paused || help || !begun}
            onScore={(score) => recordScore(slug, score, meta.track === "low" ? "low" : "high")}
            onProgress={(label) => recordLabel(slug, label)}
            onRestart={restart}
          />
        </GameBoundary>
        {!begun ? (
          <div className="result-scrim" data-testid="start-card">
            <div className={slug === "mines" && !minesHaveBoard(save.blobs.mines) ? "result-card setup" : "result-card"}>
              <h2 className="text-2xl font-black">{meta.name}</h2>
              <p className="mt-2 text-sm">{meta.hint}</p>
              {slug === "mines" && !minesHaveBoard(save.blobs.mines) ? (
                <MinesSetup
                  onBegin={() => {
                    unlockAudio();
                    setBegun(true);
                  }}
                />
              ) : (
                <>
                  {slug === "scoundrel" ? <ScoundrelColorToggle /> : null}
                  <button
                    type="button"
                    className="film-btn mt-5 w-full"
                    onClick={() => {
                      unlockAudio();
                      setBegun(true);
                    }}
                  >
                    시작
                  </button>
                </>
              )}
            </div>
          </div>
        ) : null}
        {begun && (paused || help) ? (
          <div className="result-scrim">
            <div className="result-card">
              <h2 className="text-2xl font-black">{help ? "설명" : "일시정지"}</h2>
              <p className="mt-2 text-sm text-dim">{meta.hint}</p>
              {slug === "scoundrel" ? <ScoundrelColorToggle /> : null}
              <button
                type="button"
                className="film-btn mt-5 w-full"
                onClick={() => {
                  unlockAudio();
                  setHelp(false);
                  setPaused(false);
                }}
              >
                계속
              </button>
            </div>
          </div>
        ) : null}
        </div>
        <div ref={setControlsEl} className="play-controls" data-controls />
      </div>
      </PlayControlContext.Provider>
    </div>
  );
}
