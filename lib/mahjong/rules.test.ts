import assert from "node:assert/strict";
import test from "node:test";
import { canWin, doraKind, scoreHand, shanten, tileName, waits, type WinIn } from "./rules";

const base = (over: Partial<WinIn> & Pick<WinIn, "concealed" | "win">): WinIn => ({
  melds: [],
  tsumo: false,
  riichi: false,
  ippatsu: false,
  rinshan: false,
  haitei: false,
  chankan: false,
  seat: 1,
  round: 0,
  dora: [],
  ura: [],
  dealer: false,
  ...over,
});

test("dora order and tile names", () => {
  assert.equal(doraKind(0), 1);
  assert.equal(doraKind(8), 0);
  assert.equal(doraKind(30), 27);
  assert.equal(doraKind(33), 31);
  assert.equal(tileName(0), "1만");
  assert.equal(tileName(31), "백");
});

test("shanten, tenpai waits, and a non-winning hand", () => {
  const tenpai = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 22, 22];
  assert.equal(shanten(tenpai), 0);
  assert.deepEqual(waits(tenpai), [9, 12]);
  assert.equal(shanten([...tenpai, 12]), -1);
  assert.equal(canWin(base({ concealed: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 22], win: 22 })), false);
});

const pinfu = [0, 1, 2, 3, 4, 5, 10, 11, 12, 23, 24, 19, 19, 25];

test("pinfu ron is 1 han 30 fu and 1000", () => {
  const score = scoreHand(base({ concealed: pinfu, win: 25 }));
  assert.ok(score);
  assert.equal(score.yaku.map((hit) => hit.id).join(","), "pinfu");
  assert.equal(score.han, 1);
  assert.equal(score.fu, 30);
  assert.equal(score.ron, 1000);
});

test("pinfu tsumo pays 700 and 400", () => {
  const score = scoreHand(base({ concealed: pinfu, win: 25, tsumo: true }));
  assert.ok(score);
  assert.equal(score.han, 2);
  assert.equal(score.fu, 20);
  assert.equal(score.dealerPays, 700);
  assert.equal(score.otherPays, 400);
  assert.equal(score.total, 1500);
});

test("chiitoitsu, tanyao, yakuhai, and open pinfu rejected", () => {
  const pairs = [1, 1, 3, 3, 5, 5, 7, 7, 10, 10, 12, 12, 14, 14];
  const chiitoi = scoreHand(base({ concealed: pairs, win: 14 }));
  assert.equal(chiitoi?.yaku.some((hit) => hit.id === "chiitoi"), true);
  assert.equal(chiitoi?.yaku.some((hit) => hit.id === "tanyao"), true);
  assert.equal(chiitoi?.fu, 25);
  assert.equal(chiitoi?.ron, 3200);
  const yakuhai = scoreHand(base({
    concealed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 12],
    win: 12,
    melds: [{ type: "pon", kinds: [31, 31, 31], from: 1 }],
  }));
  assert.equal(yakuhai?.yaku.some((hit) => hit.id === "dragon-31"), true);
  assert.equal(yakuhai?.yaku.some((hit) => hit.id === "pinfu"), false);
});

test("iipeikou, sanshoku, ittsu, toitoi, honitsu, chinitsu", () => {
  const iipei = scoreHand(base({ concealed: [0, 1, 2, 0, 1, 2, 6, 7, 8, 10, 11, 12, 22, 22], win: 12 }));
  assert.equal(iipei?.yaku.some((hit) => hit.id === "iipeikou"), true);
  const sanshoku = scoreHand(base({ concealed: [0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 31, 31], win: 31 }));
  assert.equal(sanshoku?.yaku.some((hit) => hit.id.startsWith("sanshoku")), true);
  const ittsu = scoreHand(base({ concealed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 31, 31], win: 8 }));
  assert.equal(ittsu?.yaku.some((hit) => hit.id.startsWith("ittsu")), true);
  const toitoi = scoreHand(base({
    concealed: [0, 0, 0, 22, 22],
    win: 22,
    tsumo: true,
    melds: [
      { type: "pon", kinds: [8, 8, 8], from: 1 },
      { type: "pon", kinds: [9, 9, 9], from: 2 },
      { type: "pon", kinds: [17, 17, 17], from: 3 },
    ],
  }));
  assert.equal(toitoi?.yaku.some((hit) => hit.id === "toitoi"), true);
  const honitsu = scoreHand(base({ concealed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 27, 27], win: 27 }));
  assert.equal(honitsu?.yaku.some((hit) => hit.id === "honitsu"), true);
  assert.equal(honitsu?.yaku.some((hit) => hit.id === "chinitsu"), false);
  const chinitsu = scoreHand(base({ concealed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 8, 8], win: 8 }));
  assert.equal(chinitsu?.yaku.some((hit) => hit.id === "chinitsu"), true);
});

test("chanta, junchan, shousangen, honroutou", () => {
  const chanta = scoreHand(base({
    concealed: [0, 1, 2, 6, 7, 8, 9, 9, 9, 27, 27],
    win: 27,
    tsumo: true,
    melds: [{ type: "pon", kinds: [31, 31, 31], from: 2 }],
  }));
  assert.equal(chanta?.yaku.some((hit) => hit.id === "chanta"), true);
  const junchan = scoreHand(base({ concealed: [0, 0, 0, 0, 1, 2, 6, 7, 8, 17, 17, 17, 18, 18], win: 18, tsumo: true }));
  assert.equal(junchan?.yaku.some((hit) => hit.id === "junchan"), true);
  const small = scoreHand(base({
    concealed: [0, 1, 2, 3, 4, 5, 33, 33],
    win: 33,
    melds: [
      { type: "pon", kinds: [31, 31, 31], from: 1 },
      { type: "pon", kinds: [32, 32, 32], from: 2 },
    ],
  }));
  assert.equal(small?.yaku.some((hit) => hit.id === "shousangen"), true);
  const honor = scoreHand(base({
    concealed: [0, 0, 0, 8, 8, 8, 9, 9, 9, 31, 31],
    win: 31,
    tsumo: true,
    melds: [{ type: "pon", kinds: [27, 27, 27], from: 1 }],
  }));
  assert.equal(honor?.yaku.some((hit) => hit.id === "honroutou"), true);
  assert.equal(honor?.yaku.some((hit) => hit.id === "suuankou"), false);
});

test("kokushi, thirteen-sided kokushi, and suuankou", () => {
  const terminals = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const single = [8, 9, 17, 18, 26, 27, 27, 28, 29, 30, 31, 32, 33, 0];
  const kokushi = scoreHand(base({ concealed: single, win: 0 }));
  assert.equal(kokushi?.yakuman, 1);
  assert.equal(kokushi?.ron, 32000);
  const thirteen = scoreHand(base({ concealed: [...terminals, 8], win: 8, dealer: true }));
  assert.equal(thirteen?.yakuman, 2);
  assert.equal(thirteen?.ron, 96000);
  const dragons = scoreHand(base({ concealed: [0, 0, 0, 8, 8, 8, 9, 9, 9, 17, 17, 17, 22, 22], win: 22, tsumo: true }));
  assert.equal(dragons?.yaku.some((hit) => hit.id === "suuankou"), true);
  assert.equal(dragons?.yakuman, 1);
  const ronTriplet = scoreHand(base({ concealed: [0, 0, 0, 8, 8, 8, 9, 9, 9, 17, 17, 22, 22, 17], win: 17 }));
  assert.equal(ronTriplet?.yaku.some((hit) => hit.id === "suuankou"), false);
  assert.equal(ronTriplet?.yaku.some((hit) => hit.id === "toitoi"), true);
});

test("scoring edges: dora, mangan threshold, haneman, and dealer", () => {
  const plain = scoreHand(base({ concealed: pinfu, win: 25 }));
  const dotted = scoreHand(base({ concealed: pinfu, win: 25, dora: [25] }));
  assert.equal(dotted?.han, (plain?.han ?? 0) + 1);
  assert.equal(dotted?.ron, 2000);
  const chin = [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 8, 8];
  const child = scoreHand(base({ concealed: chin, win: 8 }));
  const dealer = scoreHand(base({ concealed: chin, win: 8, dealer: true }));
  assert.ok((child?.han ?? 0) >= 6);
  assert.ok((child?.ron ?? 0) >= 12000);
  assert.ok((dealer?.ron ?? 0) > (child?.ron ?? 0));
  const fourHan = scoreHand(base({
    concealed: [1, 1, 1, 22, 22],
    win: 22,
    tsumo: true,
    melds: [
      { type: "pon", kinds: [3, 3, 3], from: 1 },
      { type: "pon", kinds: [5, 5, 5], from: 2 },
      { type: "pon", kinds: [14, 14, 14], from: 3 },
    ],
  }));
  assert.equal(fourHan?.yaku.some((hit) => hit.id === "toitoi"), true);
  assert.equal(fourHan?.yaku.some((hit) => hit.id === "tanyao"), true);
  assert.ok((fourHan?.ron ?? 0) < 8000);
});
