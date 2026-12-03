/** The 48 hwatu cards. Month 12 holds the rain bright and the swallow. */

export type HwatuKind = "bright" | "animal" | "ribbon" | "junk" | "double";
export type Ribbon = "hong" | "cheong" | "cho" | "plain";
export type Animal = "warbler" | "cuckoo" | "bridge" | "butterfly" | "boar" | "geese" | "sake" | "deer" | "swallow";
export type Bright = "crane" | "curtain" | "moon" | "phoenix" | "rain";

export type Hwatu = {
  id: number;
  month: number;
  kind: HwatuKind;
  ribbon?: Ribbon;
  animal?: Animal;
  bright?: Bright;
  slot: number;
};

const ROWS: Omit<Hwatu, "id">[] = [
  { month: 1, slot: 0, kind: "bright", bright: "crane" },
  { month: 1, slot: 1, kind: "ribbon", ribbon: "hong" },
  { month: 1, slot: 2, kind: "junk" },
  { month: 1, slot: 3, kind: "junk" },
  { month: 2, slot: 0, kind: "animal", animal: "warbler" },
  { month: 2, slot: 1, kind: "ribbon", ribbon: "hong" },
  { month: 2, slot: 2, kind: "junk" },
  { month: 2, slot: 3, kind: "junk" },
  { month: 3, slot: 0, kind: "bright", bright: "curtain" },
  { month: 3, slot: 1, kind: "ribbon", ribbon: "hong" },
  { month: 3, slot: 2, kind: "junk" },
  { month: 3, slot: 3, kind: "junk" },
  { month: 4, slot: 0, kind: "animal", animal: "cuckoo" },
  { month: 4, slot: 1, kind: "ribbon", ribbon: "cho" },
  { month: 4, slot: 2, kind: "junk" },
  { month: 4, slot: 3, kind: "junk" },
  { month: 5, slot: 0, kind: "animal", animal: "bridge" },
  { month: 5, slot: 1, kind: "ribbon", ribbon: "cho" },
  { month: 5, slot: 2, kind: "junk" },
  { month: 5, slot: 3, kind: "junk" },
  { month: 6, slot: 0, kind: "animal", animal: "butterfly" },
  { month: 6, slot: 1, kind: "ribbon", ribbon: "cheong" },
  { month: 6, slot: 2, kind: "junk" },
  { month: 6, slot: 3, kind: "junk" },
  { month: 7, slot: 0, kind: "animal", animal: "boar" },
  { month: 7, slot: 1, kind: "ribbon", ribbon: "cho" },
  { month: 7, slot: 2, kind: "junk" },
  { month: 7, slot: 3, kind: "junk" },
  { month: 8, slot: 0, kind: "bright", bright: "moon" },
  { month: 8, slot: 1, kind: "animal", animal: "geese" },
  { month: 8, slot: 2, kind: "junk" },
  { month: 8, slot: 3, kind: "junk" },
  { month: 9, slot: 0, kind: "animal", animal: "sake" },
  { month: 9, slot: 1, kind: "ribbon", ribbon: "cheong" },
  { month: 9, slot: 2, kind: "junk" },
  { month: 9, slot: 3, kind: "junk" },
  { month: 10, slot: 0, kind: "animal", animal: "deer" },
  { month: 10, slot: 1, kind: "ribbon", ribbon: "cheong" },
  { month: 10, slot: 2, kind: "junk" },
  { month: 10, slot: 3, kind: "junk" },
  { month: 11, slot: 0, kind: "bright", bright: "phoenix" },
  { month: 11, slot: 1, kind: "junk" },
  { month: 11, slot: 2, kind: "junk" },
  { month: 11, slot: 3, kind: "double" },
  { month: 12, slot: 0, kind: "bright", bright: "rain" },
  { month: 12, slot: 1, kind: "animal", animal: "swallow" },
  { month: 12, slot: 2, kind: "ribbon", ribbon: "plain" },
  { month: 12, slot: 3, kind: "double" },
];

export const HWATU: Hwatu[] = ROWS.map((card, id) => ({ ...card, id }));

export function hwatu(id: number) {
  return HWATU[id];
}

export function monthOf(id: number) {
  return HWATU[id].month;
}

const MONTH = [
  ["..1111..", ".122221.", "12222221", "12211221", ".111111.", "...11...", "...11...", "..1111.."],
  ["...11...", "..1221..", ".122221.", "12211221", ".122221.", "..1111..", ".11..11.", "11....11"],
  ["..1111..", ".122221.", "12.22.21", ".122221.", "..1221..", ".122221.", "12222221", ".111111."],
  ["11....11", ".11..11.", "..1111..", "..1221..", "..1221..", "..1221..", ".122221.", "..1111.."],
  ["11111111", "1......1", "1.2222.1", "1.2222.1", "1......1", "..1111..", "..1111..", "..1111.."],
  [".122221.", "12222221", "12211221", ".122221.", "..1111..", ".122221.", "12222221", ".111111."],
  ["..1111..", ".122221.", "12222221", "11222211", ".112211.", "..1221..", ".122221.", "11111111"],
  ["..1111..", ".1....1.", "1.2222.1", "1.2222.1", "1.2222.1", ".1....1.", "..1111..", "...11..."],
  ["..1111..", ".122221.", "..1221..", ".122221.", "12222221", "1.2222.1", ".122221.", "..1111.."],
  ["11.11.11", ".122221.", "..1221..", ".122221.", "122..221", ".122221.", "..11.11.", ".11...11"],
  [".111111.", "12222221", "12222221", ".122221.", "..1221..", "..1221..", ".122221.", "11111111"],
  ["1..11..1", ".1.11.1.", "..1111..", "...11...", "..1111..", ".1.11.1.", "1..11..1", "...11..."],
];

export function hwatuRows(id: number) {
  const card = HWATU[id];
  const rows = MONTH[card.month - 1].slice();
  if (card.kind === "bright") rows.push(card.bright === "rain" ? "1.1.1.1." : "11111111");
  else if (card.kind === "animal") rows.push(card.animal === "sake" ? "11222211" : "1..11..1");
  else if (card.kind === "ribbon") {
    rows.push(card.ribbon === "hong" ? "11111111" : card.ribbon === "cheong" ? "22222222" : card.ribbon === "cho" ? "33333333" : "1.1.1.1.");
  } else if (card.kind === "double") rows.push("111..111");
  else rows.push(card.slot === 3 ? "....11.." : "........");
  rows.push(card.slot % 2 === 0 ? "1......1" : ".1....1.");
  return rows;
}

export function hwatuLabel(id: number) {
  const card = HWATU[id];
  const kind =
    card.bright === "rain" ? "비광" :
    card.kind === "bright" ? "광" :
    card.animal === "sake" ? "국진" :
    card.kind === "animal" ? "열끗" :
    card.ribbon === "hong" ? "홍단" :
    card.ribbon === "cheong" ? "청단" :
    card.ribbon === "cho" ? "초단" :
    card.kind === "ribbon" ? "띠" :
    card.kind === "double" ? "쌍피" :
    "피";
  return `${card.month}월 ${kind}`;
}
