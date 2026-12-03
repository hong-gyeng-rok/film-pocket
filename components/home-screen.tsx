"use client";

import { useSyncExternalStore } from "react";
import { PixelIcon } from "@/components/pixel-icon";
import { CATEGORIES, gamesIn } from "@/lib/catalog";
import { applyTheme, getThemeId, subscribeTheme, THEMES, type ThemeId } from "@/lib/dmg";
import { GAME_ICONS } from "@/lib/glyphs";
import { formatRecord } from "@/lib/storage";
import { HapticToggle, SoundToggle } from "@/components/toggles";
import { InstallButton } from "@/components/install-button";
import { useSave } from "@/lib/use-save";

export function HomeScreen() {
  const save = useSave();
  const theme = useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);

  return (
    <main className="home-scroll">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="brand-kicker">
            <span className="rec-dot" aria-hidden />
            REC
          </p>
          <h1 className="mt-2 text-[40px] leading-none font-black tracking-tight">필름포켓</h1>
          <p className="mt-3 max-w-sm text-sm leading-6 text-dim">
            세로 화면, 한 엄지. 받아 두면 비행기 모드에서도 그대로 열려요.
          </p>
        </div>
        <div className="flex gap-2">
          <SoundToggle />
          <HapticToggle />
        </div>
      </header>
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="화면 색">
        {(Object.keys(THEMES) as ThemeId[]).map((id) => (
          <button
            key={id}
            type="button"
            className={theme === id ? "film-btn" : "film-btn ghost"}
            aria-pressed={theme === id}
            onClick={() => applyTheme(id, localStorage)}
          >
            {THEMES[id].name}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-7">
        {CATEGORIES.map((category) => (
          <section key={category.id} aria-labelledby={`cat-${category.id}`}>
            <h2 id={`cat-${category.id}`} className="mb-2.5 flex items-center gap-2 text-sm font-black text-ember">
              <span className="inline-block h-2 w-2 bg-accent" aria-hidden />
              {category.name}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {gamesIn(category.id).map((game) => (
                <a key={game.slug} href={`/games/${game.slug}`} className="film-card">
                  <span className="sprocket" aria-hidden />
                  <span className="frame-face">
                    <PixelIcon rows={GAME_ICONS[game.slug]} scale={3} />
                    <span>
                      <span className="block truncate text-[15px] font-extrabold">{game.name}</span>
                      <span className="mt-1 block truncate text-[12px] font-bold text-ember">
                        {formatRecord(game.slug, game.track, save, true)}
                      </span>
                    </span>
                  </span>
                  <span className="sprocket" aria-hidden />
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
      <InstallButton />
    </main>
  );
}
