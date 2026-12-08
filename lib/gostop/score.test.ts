import assert from "node:assert/strict";
import test from "node:test";
import { HWATU } from "./cards";
import {
  advanceGo,
  bombGo,
  continueGo,
  createGo,
  flipDeck,
  freeFlipGo,
  humanGo,
  playHand,
  resolveCapture,
} from "./engine";
import { captureFacts, payment, scoreCaptures, stopOutlook, winThreshold } from "./score";

function ids(month: number) {
  return HWATU.filter((card) => card.month === month).map((card) => card.id);
}

function byAnimal(name: string) {
  const card = HWATU.find((item) => item.animal === name);
  if (!card) throw new Error(name);
  return card.id;
}

function byBright(name: string) {
  const card = HWATU.find((item) => item.bright === name);
  if (!card) throw new Error(name);
  return card.id;
}

test("brights, godori, ribbons, pi, and the rain bright", () => {
  const three = scoreCaptures([
    HWATU[byBright("crane")],
    HWATU[byBright("curtain")],
    HWATU[byBright("moon")],
  ]);
  assert.equal(three.bright, 3);
  const rain = scoreCaptures([
    HWATU[byBright("crane")],
    HWATU[byBright("curtain")],
    HWATU[byBright("rain")],
  ]);
  assert.equal(rain.bright, 2);
  const five = scoreCaptures(HWATU.filter((card) => card.kind === "bright"));
  assert.equal(five.bright, 15);
  const godori = scoreCaptures([
    HWATU[byAnimal("warbler")],
    HWATU[byAnimal("cuckoo")],
    HWATU[byAnimal("geese")],
  ]);
  assert.equal(godori.godori, true);
  assert.equal(godori.animal, 5);
  const ribbons = scoreCaptures(HWATU.filter((card) => card.ribbon === "hong"));
  assert.equal(ribbons.hong, true);
  assert.equal(ribbons.ribbon, 3);
  const pi = scoreCaptures(HWATU.filter((card) => card.kind === "junk").slice(0, 8), 2);
  assert.equal(pi.piCount, 10);
  assert.equal(pi.pi, 1);
  assert.equal(winThreshold(2), 7);
  assert.equal(winThreshold(3), 3);
});

test("a stop outlook names the payout and a bak risk", () => {
  const mine = {
    name: "나",
    cards: HWATU.filter((card) => card.kind === "junk").slice(0, 10),
    bonusPi: 0,
    bonusPoints: 0,
    gos: 0,
    shakes: 0,
  };
  const rival = {
    name: "맞은편",
    cards: [HWATU[byBright("crane")], HWATU[byBright("curtain")], HWATU[byBright("moon")]],
    bonusPi: 0,
    bonusPoints: 0,
    gos: 0,
    shakes: 0,
  };
  const facts = captureFacts(rival.cards);
  assert.equal(facts.brightIds.length, 3);
  assert.equal(facts.godoriHave, 0);
  const outlook = stopOutlook(mine, [rival], 3);
  assert.equal(outlook.myTotal, 1);
  assert.equal(outlook.payout, 2); // 피 1점 × 피박(2)
  assert.match(outlook.hint, /맞은편 3점/);
  assert.match(outlook.hint, /광박/);
});

test("standard go additive/multipliers and bak penalties stack", () => {
  // 1고: +1점 (×1)
  const oneGo = payment({
    base: 7,
    winnerGos: 1,
    winnerShakes: 0,
    winnerPiPoints: 0,
    winnerBrightPoints: 3,
    winnerAnimals: 2,
    loserPi: 10,
    loserBrights: 1,
    loserGos: 0,
    players: 2,
  });
  assert.equal(oneGo.total, 8);
  assert.equal(oneGo.goMult, 1);

  // 2고: +2점 (×1)
  const twoGo = payment({
    base: 7,
    winnerGos: 2,
    winnerShakes: 0,
    winnerPiPoints: 0,
    winnerBrightPoints: 3,
    winnerAnimals: 2,
    loserPi: 10,
    loserBrights: 1,
    loserGos: 0,
    players: 2,
  });
  assert.equal(twoGo.total, 9);

  // 3고: +3점 × 2배, 흔들기 ×2, 피박(맞고 7장 이하) ×2, 광박 ×2, 멍따(열끗 7장 이상) ×2, 고박 ×2, 나가리(1회) ×2
  const stacked = payment({
    base: 7,
    winnerGos: 3,
    winnerShakes: 1,
    winnerPiPoints: 1,
    winnerBrightPoints: 3,
    winnerAnimals: 7,
    loserPi: 7,
    loserBrights: 0,
    loserGos: 1,
    players: 2,
    nagari: 1,
  });
  assert.equal(stacked.piBak, true);
  assert.equal(stacked.brightBak, true);
  assert.equal(stacked.animalBak, true);
  assert.equal(stacked.goBak, 2);
  assert.equal(stacked.goMult, 2);
  assert.equal(stacked.nagariMult, 2);
  assert.equal(stacked.total, (7 + 3) * 2 * 2 * 2 * 2 * 2 * 2 * 2);

  // 3인 고스톱에서는 피 6장이면 피박 아님 (5장 이하가 피박)
  const threePlayerSafe = payment({
    base: 3,
    winnerGos: 0,
    winnerShakes: 0,
    winnerPiPoints: 1,
    winnerBrightPoints: 0,
    winnerAnimals: 0,
    loserPi: 6,
    loserBrights: 0,
    loserGos: 0,
    players: 3,
  });
  assert.equal(threePlayerSafe.piBak, false);
  assert.equal(threePlayerSafe.total, 3);
});

test("jjok, ppuk, ttadak, sweep, and draw matching 2 floor cards picks only one", () => {
  const m1 = ids(1);
  const m2 = ids(2);
  const m3 = ids(3);
  const jjok = resolveCapture([], m1[2], m1[3], null);
  assert.ok(jjok.events.includes("jjok"));
  assert.equal(jjok.captured.length, 2);

  const ppuk = resolveCapture([m1[0]], m1[1], m1[2], null);
  assert.ok(ppuk.events.includes("ppuk"));
  assert.equal(ppuk.captured.length, 0);
  assert.equal(ppuk.field.length, 3);

  const ttadak = resolveCapture([m1[0], m1[1]], m1[2], m1[3], m1[0]);
  assert.ok(ttadak.events.includes("ttadak"));
  assert.equal(ttadak.captured.length, 4);

  const sweep = resolveCapture([m1[0], m1[1], m1[2]], m1[3], null, null);
  assert.ok(sweep.events.includes("sweep"));
  assert.ok(sweep.events.includes("clear"));

  // 바닥에 2월이 2장 깔려있을 때, 3월 패를 냈다가 덱에서 2월이 뒤집히면 2장 중 1장만 먹고 1장은 남는다
  const pickDraw = resolveCapture([m2[0], m2[1]], m3[0], m2[2], null, m2[1]);
  assert.deepEqual(pickDraw.captured, [m2[1], m2[2]]);
  assert.ok(pickDraw.field.includes(m2[0]));
  assert.ok(pickDraw.field.includes(m3[0]));
  assert.ok(!pickDraw.field.includes(m2[1]));
});

test("2-step turn exposes deck flip, choose-draw prompt, real pi stealing, bomb free-flips, and nagari", () => {
  const m1 = ids(1);
  const m2 = ids(2);
  const m3 = ids(3);
  const m4 = ids(4);
  const m5 = ids(5);

  // 1) 덱에서 뒤집은 패가 바닥 2장과 맞으면 choose-draw 단계로 진입
  const base = createGo(2, 42);
  base.seats[0].hand = [m3[0], m4[0]];
  base.seats[1].hand = [m5[0], m5[1]];
  base.field = [m2[0], m2[1]];
  base.deck = [m4[1], m2[2]]; // pop -> m2[2] first

  const afterHand = playHand(base, 0);
  assert.equal(afterHand.phase, "flip");
  assert.equal(afterHand.lastPlayed, m3[0]);
  assert.equal(afterHand.deck.length, 2);

  const afterFlip = flipDeck(afterHand);
  assert.equal(afterFlip.phase, "choose-draw");
  assert.deepEqual(afterFlip.choice, [m2[0], m2[1]]);

  const chosen = humanGo(afterFlip, 0, m2[0]);
  assert.equal(chosen.phase, "resolve");
  assert.ok(chosen.seats[0].captured.includes(m2[0]));
  assert.ok(chosen.seats[0].captured.includes(m2[2]));
  assert.ok(chosen.field.includes(m2[1])); // 선택 안 한 1장은 바닥에 유지

  // 2) 쪽 발생 시 상대방의 실제 피 카드를 빼앗아옴
  const stealState = createGo(2, 7);
  stealState.seats[0].hand = [m1[0], m4[0]];
  stealState.seats[1].hand = [m5[0], m5[1]];
  stealState.seats[1].captured = [m3[2], m3[3]]; // 상대 피 2장
  stealState.field = [m2[0]];
  stealState.deck = [m4[1], m1[1]]; // pop -> m1[1] -> 쪽!

  const s1 = playHand(stealState, 0);
  const s2 = flipDeck(s1);
  assert.equal(s2.phase, "resolve");
  assert.equal(s2.turnAction?.stolenPi, 1);
  assert.equal(s2.seats[1].captured.length, 1);
  assert.ok(s2.seats[0].captured.includes(m3[2]));

  // 3) 폭탄 사용 시 빈 턴(freeFlips) +2, 그리고 freeFlipGo로 손패 없이 덱 뒤집기 가능
  const bombState = createGo(2, 9);
  bombState.seats[0].hand = [m1[0], m1[1], m1[2], m4[0]];
  bombState.seats[1].hand = [m5[0]];
  bombState.seats[1].captured = [m3[2]];
  bombState.field = [m1[3], m2[0]];
  bombState.deck = [m4[2], m4[3], m2[1]];

  const b1 = bombGo(bombState, 1);
  assert.equal(b1.phase, "flip");
  assert.equal(b1.seats[0].freeFlips, 2);
  assert.equal(b1.seats[0].shakes, 1);
  const b2 = flipDeck(b1);
  assert.equal(b2.phase, "resolve");
  assert.ok(b2.seats[0].captured.includes(m3[2])); // 폭탄으로 상대 피 1장 뺏음

  b2.turn = 0;
  b2.phase = "play";
  b2.turnAction = null;
  const handBeforeFree = b2.seats[0].hand.length;
  const b3 = freeFlipGo(b2);
  assert.equal(b3.seats[0].hand.length, handBeforeFree); // 손패 소비 없음
  assert.equal(b3.seats[0].freeFlips, 1);
  assert.equal(b3.phase, "resolve");

  // 4) 아무도 기준 점수 못 넘기고 패가 끝나면 나가리 + 다음 판 ×2 유지
  const nagariState = createGo(2, 11);
  nagariState.seats[0].hand = [m1[2]];
  nagariState.seats[1].hand = [];
  nagariState.field = [m2[2]];
  nagariState.deck = [m3[2]];
  const n1 = playHand(nagariState, 0);
  const n2 = flipDeck(n1);
  const n3 = advanceGo(n2);
  assert.equal(n3.phase, "over");
  assert.equal(n3.endedByNagari, true);
  assert.equal(n3.nagari, 1);

  const nextRound = continueGo(n3, 12);
  assert.equal(nextRound.nagari, 1);

  // 5) 상대가 스톱으로 승리했을 때 settlement에 패배 판정·상대 점수 내역·박·내 정산 손실이 명확히 기록됨
  const aiWin = createGo(2, 21);
  aiWin.turn = 1;
  aiWin.phase = "resolve";
  aiWin.seats[0].captured = [m1[2], m1[3]]; // 나: 피 2장 (피박 + 광박)
  aiWin.seats[1].captured = [
    HWATU[byBright("crane")].id,
    HWATU[byBright("curtain")].id,
    HWATU[byBright("moon")].id,
    HWATU[byAnimal("warbler")].id,
    HWATU[byAnimal("cuckoo")].id,
    HWATU[byAnimal("geese")].id,
  ]; // 맞은편: 3광(3점) + 고도리(5점) = 8점 (>= 7점)
  aiWin.deck = [m5[0], m5[1]];
  aiWin.log = ["맞은편: 8월 광 + 덱 3월 피 → 2장 먹음"];
  const settled = advanceGo(aiWin);
  assert.equal(settled.phase, "over");
  assert.equal(settled.settlement?.kind, "loss");
  assert.equal(settled.settlement?.winnerName, "맞은편");
  assert.equal(settled.settlement?.reason, "스톱");
  assert.equal(settled.settlement?.baseScore, 8);
  assert.ok(settled.settlement?.myDelta && settled.settlement.myDelta < 0);
  assert.ok(settled.settlement?.scoreBreakdown.some((line) => line.includes("광 3점")));
  assert.ok(settled.settlement?.scoreBreakdown.some((line) => line.includes("고도리")));
  const myRow = settled.settlement?.rows.find((row) => row.seatId === 0);
  assert.ok(myRow?.baks.includes("광박"));
});
