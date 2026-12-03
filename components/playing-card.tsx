"use client";

import { PixelIcon } from "@/components/pixel-icon";
import type { Card } from "@/lib/poker/engine";

const SUITS = [
  ["...11...", "..1111..", ".111111.", "11111111", "11111111", ".111111.", "..1111..", "...11..."],
  ["...11...", "..1..1..", ".1....1.", "1......1", "1......1", ".1....1.", "..1..1..", "...11..."],
  ["...22...", "..2222..", ".222222.", "..2222..", "..2222..", ".222222.", "..2222..", "...22..."],
  ["..1..1..", ".11..11.", "11111111", ".111111.", "..1111..", "...11...", "..1..1..", ".11..11."],
];

const RANKS = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "JK"];

export function PlayingCard({
  card,
  hidden = false,
  dim = false,
}: {
  card?: (Card & { joker?: boolean }) | null;
  hidden?: boolean;
  dim?: boolean;
}) {
  if (hidden || !card) return <span className={`pk-card back${dim ? " dim" : ""}`} />;
  const red = !card.joker && (card.s === 1 || card.s === 2);
  const label = card.joker ? "JK" : RANKS[card.r] ?? "?";
  return (
    <span className={`pk-card${dim ? " dim" : ""}`}>
      <b style={{ color: red ? "var(--dmg-mid)" : "var(--dmg-ink)" }}>{label}</b>
      {card.joker ? <b>★</b> : <PixelIcon rows={SUITS[card.s] ?? SUITS[0]} scale={2} />}
    </span>
  );
}
