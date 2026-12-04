"use client";

import type { ReactNode } from "react";
import type { TwinButton } from "@/lib/twin-controls";

export function ControlDeck({
  buttons,
  aim = false,
  onDeck,
  extra,
}: {
  buttons: TwinButton[];
  aim?: boolean;
  onDeck: (node: HTMLDivElement | null) => void;
  extra?: ReactNode;
}) {
  return (
    <div ref={onDeck} className="control-deck">
      <div className="stick-pad" data-stick aria-label="이동">
        <i className="stick-knob" data-knob="move" />
      </div>
      {aim ? (
        <div className="stick-pad" data-aim aria-label="조준">
          <i className="stick-knob" data-knob="aim" />
        </div>
      ) : null}
      <div className="control-actions">
        {buttons.map((button) => (
          <button key={button.id} type="button" className="pad-btn" data-btn={button.id}>
            {button.label}
          </button>
        ))}
        {extra}
      </div>
    </div>
  );
}
