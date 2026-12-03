"use client";

import { useState } from "react";

export function RulesSheet({ title, lines }: { title: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="panel p-3">
      <button type="button" className="film-btn ghost w-full" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "규칙 닫기" : title}
      </button>
      {open ? (
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
