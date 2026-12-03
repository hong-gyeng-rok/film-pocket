"use client";

import { useSyncExternalStore } from "react";
import { getThemeId, shadeColor, subscribeTheme } from "@/lib/dmg";

export function PixelIcon({ rows, scale = 3 }: { rows: readonly string[]; scale?: number }) {
  useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
  const height = rows.length;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const shadows: string[] = [];
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const color = shadeColor(row[x]);
      if (!color) continue;
      shadows.push(`${x}px ${y}px 0 ${color}`);
    }
  }
  return (
    <span className="pixel-icon" style={{ width: width * scale, height: height * scale }} aria-hidden>
      <i style={{ boxShadow: shadows.join(","), transform: `scale(${scale})` }} />
    </span>
  );
}
