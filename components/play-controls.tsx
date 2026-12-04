"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const PlayControlContext = createContext<HTMLElement | null>(null);

/** Renders buttons into the shell footer, under the play area. */
export function PlayControlSlot({ children }: { children: ReactNode }) {
  const target = useContext(PlayControlContext);
  if (!target) return null;
  return createPortal(children, target);
}
