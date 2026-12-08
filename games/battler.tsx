"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PixelIcon } from "@/components/pixel-icon";
import { useLatest } from "@/lib/use-latest";
import { ENEMY, INTENT, intentKind } from "@/lib/glyphs";
import {
  CHARACTERS,
  EVENTS,
  KEYWORDS,
  NODE_LABEL,
  POTIONS,
  RELICS,
  cardById,
} from "@/lib/battler/content";
import {
  buyCard,
  buyPotion,
  buyRelic,
  chooseEvent,
  createRun,
  drinkPotion,
  emptyMeta,
  endTurn,
  enterNode,
  incomingDamage,
  intentOf,
  leaveShop,
  nextRowPreview,
  playCard,
  reachable,
  removeCard,
  rerollShop,
  restHeal,
  restPurge,
  restTrain,
  restUpgrade,
  shopUpgrade,
  skipRewards,
  takeRewardCard,
  takeRewardPotion,
  takeRewardRelic,
  takeTreasure,
} from "@/lib/battler/engine";
import type { CharacterId, MetaState, RunState } from "@/lib/battler/types";
import { fx } from "@/lib/feedback";
import { nowMs } from "@/lib/rng";
import { updateSave, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type FloatText = { id: number; text: string; x: number; y: number };
type Pile = "deck" | "draw" | "discard" | "exhaust" | "words" | "relics" | null;

export function BattlerGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const raw = save.blobs.battler as RunState | undefined;
  const run = raw?.v === 2 ? raw : null;
  const meta = (save.blobs.battlerMeta as MetaState | undefined) ?? emptyMeta();
  const scoreRef = useLatest(onScore);
  const [hero, setHero] = useState<CharacterId>("photo");
  const [ascension, setAscension] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [pile, setPile] = useState<Pile>(null);
  const [restTab, setRestTab] = useState<"upgrade" | "purge">("upgrade");
  const [shake, setShake] = useState(false);
  const [floats, setFloats] = useState<FloatText[]>([]);
  const floatId = useRef(0);
  const drag = useRef<{ index: number; x: number; y: number; scrollTop: number } | null>(null);

  useEffect(() => {
    if (run && run.floor > 0) scoreRef.current(run.floor);
  }, [run, scoreRef]);

  useEffect(() => {
    if (!run || (run.phase !== "win" && run.phase !== "dead")) return;
    if (meta.lastSeed === run.seed) return;
    const next: MetaState = {
      ...meta,
      runs: meta.runs + 1,
      lastSeed: run.seed,
      bestFloor: Math.max(meta.bestFloor, run.floor),
      wins: meta.wins + (run.phase === "win" ? 1 : 0),
      cat: meta.cat || run.phase === "win",
      ascensionUnlocked: Math.min(5, meta.ascensionUnlocked + (run.phase === "win" ? 1 : 0)),
    };
    writeBlob("battlerMeta", next);
  }, [run, meta]);

  const commit = (next: RunState, impact = 0) => {
    if (paused) return;
    if (next.phase === "win" || (run?.phase === "combat" && next.phase === "reward")) {
      fx("win");
    } else if (next.phase === "dead") {
      fx("fail");
    } else if (impact > 0) {
      setShake(true);
      window.setTimeout(() => setShake(false), 160);
      floatId.current += 1;
      const id = floatId.current;
      setFloats((current) => [...current, { id, text: `-${impact}`, x: 70, y: 30 }]);
      window.setTimeout(() => setFloats((current) => current.filter((item) => item.id !== id)), 700);
      fx(impact > 10 ? "hit" : "tap");
    } else {
      fx("tap");
    }
    writeBlob("battler", next);
    setSelected(null);
  };

  if (!run) {
    return (
      <div className="scroll-pad">
        <p className="text-xs font-bold tracking-[0.16em] text-accent">카드원정</p>
        <h2 className="text-2xl font-black">누구로 내려갈까요</h2>
        <p className="text-sm text-dim">두 막, 갈림길, 보존·소멸·연쇄 콤보, 상점과 유물. 중간에 나가도 이 판은 남습니다.</p>
        <div className="flex flex-col gap-2">
          {CHARACTERS.filter((item) => item.id !== "cat" || meta.cat).map((item) => (
            <button
              key={item.id}
              type="button"
              className="choice"
              style={hero === item.id ? { background: "var(--dmg-soft)", boxShadow: "inset 0 0 0 2px var(--dmg-ink)" } : undefined}
              onClick={() => setHero(item.id)}
            >
              <span>
                <span className="block">
                  {hero === item.id ? "▶ " : ""}{item.name} <span className="text-xs text-ember">HP {item.max}</span>
                </span>
                <span className="text-xs font-medium text-dim">{item.blurb} {item.mechanic}</span>
              </span>
            </button>
          ))}
        </div>
        {!meta.cat ? <p className="text-xs text-dim">한 번 깨면 6번째 직업 골목냥이 열립니다.</p> : null}
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: meta.ascensionUnlocked + 1 }, (_, level) => (
            <button key={level} type="button" className={ascension === level ? "film-btn" : "film-btn ghost"} onClick={() => setAscension(level)}>
              승천 {level}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="film-btn"
          onClick={() => commit(createRun(hero, Math.min(ascension, meta.ascensionUnlocked), (nowMs() ^ (meta.runs + 1) * 997) >>> 0))}
        >
          원정을 시작한다
        </button>
        <p className="text-xs text-dim">기록 {meta.wins}승 · 최고 {meta.bestFloor}층</p>
      </div>
    );
  }

  const heroDef = CHARACTERS.find((c) => c.id === run.character) ?? CHARACTERS[0];

  const play = (index: number, enemyIndex: number) => {
    const before = run.hp;
    const next = playCard(run, index, enemyIndex);
    const dealt = run.combat && next.combat ? run.combat.enemies[enemyIndex]?.hp - next.combat.enemies[enemyIndex]?.hp : 0;
    commit(next, Math.max(0, before - next.hp));
    if (dealt && dealt > 0) {
      fx("hit");
      floatId.current += 1;
      const id = floatId.current;
      setFloats((current) => [...current, { id, text: String(dealt), x: 30 + enemyIndex * 40, y: 18 }]);
      window.setTimeout(() => setFloats((current) => current.filter((item) => item.id !== id)), 700);
    }
  };

  return (
    <div className={`scroll-pad ${shake ? "translate-x-1" : ""}`} style={{ transition: "transform 80ms" }}>
      <style>{`@keyframes filmFloat{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-26px)}}`}</style>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-ember">{run.act}막 · {run.floor}층 ({heroDef.name})</p>
        <p className="text-sm font-bold">체력 {Math.max(0, run.hp)}/{run.max}</p>
        <p className="text-sm font-bold text-ember">{run.gold}원</p>
      </div>
      <div className="flex gap-1">
        {Array.from({ length: 16 }, (_, index) => (
          <span key={index} className={index < run.floor ? "gb-pip on" : "gb-pip"} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {run.relics.length > 0 ? (
          <button type="button" className="film-btn ghost min-h-[34px] px-2 text-xs" onClick={() => setPile("relics")}>
            유물 {run.relics.length} ({run.relics.map((id) => RELICS.find((item) => item.id === id)?.name).join("·")})
          </button>
        ) : null}
        {run.potions.map((id, index) => (
          <button key={`${id}-${index}`} type="button" className="film-btn ghost min-h-[34px] px-2 text-xs" disabled={!id || paused} onClick={() => commit(drinkPotion(run, index, 0), 0)}>
            {id ? POTIONS.find((item) => item.id === id)?.name : "빈 병"}
          </button>
        ))}
      </div>
      {run.note ? <p className="text-sm font-bold">{run.note}</p> : null}

      {run.phase === "map" ? <MapView run={run} paused={paused} onEnter={(id) => commit(enterNode(run, id))} /> : null}
      {run.phase === "combat" && run.combat ? (
        <CombatView
          run={run}
          paused={paused}
          selected={selected}
          drag={drag}
          onSelect={setSelected}
          onPlay={play}
          onEnd={() => {
            const before = run.hp;
            const next = endTurn(run);
            commit(next, Math.max(0, before - next.hp));
          }}
        />
      ) : null}
      {run.phase === "reward" ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-black">전리품</h2>
          {run.rewardCards.map((id) => {
            const def = cardById(id);
            return (
              <button key={id} type="button" className="choice" onClick={() => commit(takeRewardCard(run, id))}>
                <span>
                  <span className="block">{def.name} <span className="text-xs text-ember">({def.cost}코)</span></span>
                  <span className="text-xs text-dim">{def.text}</span>
                </span>
              </button>
            );
          })}
          {run.rewardRelic ? (
            <button type="button" className="choice" onClick={() => commit(takeRewardRelic(run))}>
              <span>유물 {RELICS.find((item) => item.id === run.rewardRelic)?.name}</span>
              <span className="text-xs text-dim">{RELICS.find((item) => item.id === run.rewardRelic)?.text}</span>
            </button>
          ) : null}
          {run.rewardPotion ? (
            <button type="button" className="choice" onClick={() => commit(takeRewardPotion(run))}>
              <span>물약 {POTIONS.find((item) => item.id === run.rewardPotion)?.name}</span>
              <span className="text-xs text-dim">{POTIONS.find((item) => item.id === run.rewardPotion)?.text}</span>
            </button>
          ) : null}
          <button type="button" className="film-btn ghost" onClick={() => commit(skipRewards(run))}>그냥 지나간다</button>
        </section>
      ) : null}
      {run.phase === "rest" ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-black">휴식</h2>
          <button type="button" className="choice" onClick={() => commit(restHeal(run))}>
            <span>체력을 회복한다</span>
            <span className="text-xs text-dim">
              +{Math.round(run.max * (run.ascension >= 4 ? 0.22 : 0.32)) + (run.relics.includes("bun") ? 8 : 0) + (run.relics.includes("coupon") ? 4 : 0)} HP
            </span>
          </button>
          <button type="button" className="choice" onClick={() => commit(restTrain(run))}>
            <span>단련한다</span>
            <span className="text-xs text-dim">최대 체력 +5 · 현재 체력 +5</span>
          </button>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              className={restTab === "upgrade" ? "film-btn min-h-[38px] text-xs" : "film-btn ghost min-h-[38px] text-xs"}
              onClick={() => setRestTab("upgrade")}
            >
              카드 강화
            </button>
            <button
              type="button"
              className={restTab === "purge" ? "film-btn min-h-[38px] text-xs" : "film-btn ghost min-h-[38px] text-xs"}
              disabled={run.deck.length <= 5}
              onClick={() => setRestTab("purge")}
            >
              카드 정화 (무료 제거)
            </button>
          </div>
          {restTab === "upgrade" ? (
            run.deck.filter((card) => !card.up && card.id !== "wound").map((card) => (
              <button key={card.uid} type="button" className="choice" onClick={() => commit(restUpgrade(run, card.uid))}>
                <span>{cardById(card.id).name} 강화</span>
                <span className="text-xs text-dim">{cardById(card.id).textUp}</span>
              </button>
            ))
          ) : (
            run.deck.map((card) => (
              <button key={card.uid} type="button" className="choice" disabled={run.deck.length <= 5} onClick={() => commit(restPurge(run, card.uid))}>
                <span>{cardById(card.id).name}{card.up ? "+" : ""} 제거</span>
                <span className="text-xs text-dim">{card.up ? cardById(card.id).textUp : cardById(card.id).text}</span>
              </button>
            ))
          )}
        </section>
      ) : null}
      {run.phase === "shop" && run.shop ? (
        <ShopView
          run={run}
          onBuyCard={(index) => commit(buyCard(run, index))}
          onBuyRelic={(index) => commit(buyRelic(run, index))}
          onBuyPotion={(index) => commit(buyPotion(run, index))}
          onRemove={(uid) => commit(removeCard(run, uid))}
          onUpgrade={(uid) => commit(shopUpgrade(run, uid))}
          onReroll={() => commit(rerollShop(run))}
          onLeave={() => commit(leaveShop(run))}
        />
      ) : null}
      {run.phase === "event" && run.eventId ? (
        <EventView id={run.eventId} onChoose={(choice) => commit(chooseEvent(run, choice))} />
      ) : null}
      {run.phase === "treasure" ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-black">보물</h2>
          <p>먼지 앉은 상자입니다.</p>
          <button type="button" className="film-btn" onClick={() => commit(takeTreasure(run))}>연다</button>
        </section>
      ) : null}
      {run.phase === "win" || run.phase === "dead" ? (
        <section className="panel gb-pop p-4">
          <h2 className="text-2xl font-black">{run.phase === "win" ? "원정 클리어" : "쓰러졌어요"}</h2>
          <p className="mt-2 text-sm text-dim">{heroDef.name} · {run.floor}층 · 전투 {run.stats.fights} · 정예 {run.stats.elites}</p>
          <p className="text-sm text-dim">준 피해 {run.stats.damage} · 회복 {run.stats.healed} · 낸 카드 {run.stats.cardsPlayed}</p>
          <button type="button" className="film-btn mt-4" onClick={() => updateSave((data) => { delete data.blobs.battler; })}>새 원정</button>
        </section>
      ) : null}

      <div className="grid grid-cols-5 gap-1">
        <button type="button" className="film-btn ghost min-h-[38px] px-1 text-[11px]" onClick={() => setPile("deck")}>덱 {run.deck.length}</button>
        <button type="button" className="film-btn ghost min-h-[38px] px-1 text-[11px]" onClick={() => setPile("draw")}>뽑을 {run.combat?.draw.length ?? 0}</button>
        <button type="button" className="film-btn ghost min-h-[38px] px-1 text-[11px]" onClick={() => setPile("discard")}>버린 {run.combat?.discard.length ?? 0}</button>
        <button type="button" className="film-btn ghost min-h-[38px] px-1 text-[11px]" onClick={() => setPile("exhaust")}>소진 {run.combat?.exhaust.length ?? 0}</button>
        <button type="button" className="film-btn ghost min-h-[38px] px-1 text-[11px]" onClick={() => setPile("words")}>용어</button>
      </div>
      {pile ? <PileSheet run={run} pile={pile} onClose={() => setPile(null)} /> : null}
      {floats.map((item) => (
        <span key={item.id} className="pointer-events-none absolute font-black text-ember" style={{ left: `${item.x}%`, top: `${item.y}%`, animation: "filmFloat 0.7s ease-out forwards" }}>{item.text}</span>
      ))}
    </div>
  );
}

function MapView({ run, paused, onEnter }: { run: RunState; paused: boolean; onEnter: (id: string) => void }) {
  const open = reachable(run);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-black">{run.position ? "다음 갈림길" : "입구"}</h2>
      {open.map((node) => {
        const preview = nextRowPreview(run, node);
        const previewText = preview.length > 0
          ? `다음 → ${[...new Set(preview.map((n) => NODE_LABEL[n.type]))].join(" / ")}`
          : "막 끝";
        return (
          <button key={node.id} type="button" className="choice" disabled={paused} onClick={() => onEnter(node.id)}>
            <span>
              <span className="block">{NODE_LABEL[node.type]}</span>
              <span className="text-[11px] font-medium text-dim">{previewText}</span>
            </span>
            <span className="shrink-0 text-xs text-dim">{node.row + 1}층</span>
          </button>
        );
      })}
    </section>
  );
}

function CombatView({
  run,
  paused,
  selected,
  drag,
  onSelect,
  onPlay,
  onEnd,
}: {
  run: RunState;
  paused: boolean;
  selected: number | null;
  drag: MutableRefObject<{ index: number; x: number; y: number; scrollTop: number } | null>;
  onSelect: (index: number | null) => void;
  onPlay: (index: number, enemyIndex: number) => void;
  onEnd: () => void;
}) {
  const combat = run.combat;
  if (!combat) return null;
  const incoming = incomingDamage(run);
  const netDanger = Math.max(0, incoming - combat.player.block);
  const tryPlay = (index: number, enemyIndex: number) => {
    const card = combat.hand[index];
    if (!card) return;
    const def = cardById(card.id);
    if (def.target === "self") onPlay(index, 0);
    else onPlay(index, enemyIndex);
  };
  return (
    <section className="flex flex-col gap-3">
      <div className="flex gap-2">
        {combat.enemies.map((enemy, index) => (
          <button
            key={`${enemy.defId}-${index}`}
            type="button"
            data-enemy={index}
            className="panel min-h-24 flex-1 p-3 text-left"
            style={
              enemy.hp <= 0
                ? { opacity: 0.35 }
                : selected != null
                  ? { boxShadow: "inset 0 0 0 3px var(--dmg-ink)" }
                  : undefined
            }
            onClick={() => { if (selected != null && enemy.hp > 0) tryPlay(selected, index); }}
          >
            <PixelIcon rows={ENEMY[enemy.defId] ?? ENEMY.guest} scale={3} />
            <p className="mt-2 font-black">{(enemy.phased ? "2단계 " : "") + (ENEMY_NAME[enemy.defId] ?? enemy.defId)}</p>
            <div className="gb-bar mt-2"><span style={{ width: `${Math.max(0, enemy.hp) / enemy.max * 100}%` }} /></div>
            <p className="text-sm">체력 {Math.max(0, enemy.hp)}/{enemy.max} · 방어 {enemy.block}</p>
            <p className="mt-1 flex items-center gap-2 text-sm text-ember">
              <PixelIcon rows={INTENT[intentKind(intentOf(enemy, run.ascension))]} scale={2} />
              <span>{intentOf(enemy, run.ascension)}</span>
            </p>
            <p className="text-xs text-dim">{statusLine(enemy)}</p>
          </button>
        ))}
      </div>
      <div className="panel flex flex-col gap-1 p-2.5 text-xs font-bold">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>
            에너지 {combat.energy}/{combat.energyMax}{" "}
            <span aria-hidden>
              {"●".repeat(Math.min(combat.energy, 8))}
              {"○".repeat(Math.max(0, combat.energyMax - combat.energy))}
            </span>
          </span>
          <span>
            {incoming > 0
              ? netDanger === 0
                ? `예고 ${incoming} · 완벽 방어`
                : `예고 ${incoming} · 부족 ${netDanger}`
              : "예고 피해 없음"}
          </span>
        </div>
        <p className="text-dim">
          방어 {combat.player.block} · 힘 {combat.player.strength} · 민첩 {combat.player.dex}
          {combat.player.thorns ? ` · 가시 ${combat.player.thorns}` : ""}
          {combat.exposure ? ` · 노출 ${combat.exposure}` : ""}
          {combat.ferment ? ` · 발효 ${combat.ferment}` : ""}
          {(combat.cardsThisTurn ?? 0) > 0 ? ` · 연쇄 ${combat.cardsThisTurn}` : ""}
          {(combat.nextEnergy ?? 0) > 0 ? ` · 다음턴 에너지 +${combat.nextEnergy}` : ""}
          {(combat.nextAtkBonus ?? 0) > 0 ? ` · 다음공격 +${combat.nextAtkBonus}` : ""}
          {(combat.blockPerTurn ?? 0) > 0 ? ` · 매턴방어 +${combat.blockPerTurn}` : ""}
          {combat.amuletReady ? " · 부적 대기" : ""}
          {combat.player.poison ? ` · 독 ${combat.player.poison}` : ""}
          {combat.player.weak ? ` · 약화 ${combat.player.weak}` : ""}
          {combat.player.vuln ? ` · 취약 ${combat.player.vuln}` : ""}
        </p>
      </div>
      {selected != null && combat.enemies.filter((enemy) => enemy.hp > 0).length > 1 ? (
        <p className="text-sm font-black">고른 카드를 쓸 적을 누르세요</p>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        {combat.hand.map((card, index) => {
          const def = cardById(card.id);
          const cost = card.up ? def.costUp : def.cost;
          const alive = combat.enemies.filter((enemy) => enemy.hp > 0).length;
          const release = (event: { clientX: number; clientY: number; currentTarget: HTMLButtonElement }) => {
            const info = drag.current;
            drag.current = null;
            if (!info || info.index !== index) return;
            const scroller = event.currentTarget.closest(".scroll-pad");
            if (Math.abs((scroller?.scrollTop ?? 0) - info.scrollTop) > 4) return;
            const dx = event.clientX - info.x;
            const dy = event.clientY - info.y;
            const travel = Math.hypot(dx, dy);
            const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-enemy]");
            if (hit && travel > 24) {
              tryPlay(index, Number(hit.getAttribute("data-enemy")));
              return;
            }
            if (Math.abs(dy) > 14 || travel > 28) return;
            if (def.target === "self" || alive <= 1) tryPlay(index, 0);
            else onSelect(selected === index ? null : index);
          };
          return (
            <button
              key={card.uid}
              type="button"
              disabled={paused || combat.energy < cost}
              aria-pressed={selected === index}
              className={`gb-card min-w-0 p-2 text-left disabled:opacity-40 ${card.up ? "on" : ""} ${selected === index ? "is-picked" : ""}`}
              onPointerDown={(event) => {
                const scroller = event.currentTarget.closest(".scroll-pad");
                drag.current = { index, x: event.clientX, y: event.clientY, scrollTop: scroller?.scrollTop ?? 0 };
              }}
              onPointerUp={(event) => release(event)}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              <span className="flex items-center justify-between gap-1 text-xs font-bold text-ember">
                <span className="flex items-center gap-1">
                  <PixelIcon rows={def.type === "attack" ? INTENT.attack : def.type === "skill" ? INTENT.block : INTENT.buff} scale={2} />
                  {cost} · {def.type === "attack" ? "공격" : def.type === "skill" ? "스킬" : "파워"}
                </span>
              </span>
              <span className="mt-1 block font-black leading-tight">{def.name}{card.up ? "+" : ""}</span>
              {def.retain || def.exhaust ? (
                <span className="mt-0.5 block text-[10px] font-black text-ember">
                  {[def.retain ? "보존" : "", def.exhaust ? "소진" : ""].filter(Boolean).join("·")}
                </span>
              ) : null}
              <span className="mt-1.5 block text-[11px] leading-4 text-dim">{card.up ? def.textUp : def.text}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-dim">{combat.log.slice(0, 3).join(" · ")}</p>
      <PlayControlSlot>
        <button type="button" className="film-btn w-full" disabled={paused} onClick={onEnd}>턴 종료</button>
      </PlayControlSlot>
    </section>
  );
}

const ENEMY_NAME = Object.fromEntries(
  ["cat", "골목 고양이", "pigeon", "비둘기", "thug", "불량배", "drunk", "취객", "dog", "들개", "collector", "수금원", "watch", "암실 경비", "developer", "붉은 현상가", "neon", "네온 깡패", "jar", "술독 괴물", "ghost", "필름 귀신", "thug2", "골목 형님", "hoarder", "수집광", "sentry", "옥상 파수", "guest", "골목의 손님"].reduce<string[][]>((pairs, value, index, list) => {
    if (index % 2 === 0) pairs.push([value, list[index + 1]]);
    return pairs;
  }, []),
);

function statusLine(enemy: { weak: number; vuln: number; poison: number; strength: number }) {
  return [
    enemy.strength ? `힘 ${enemy.strength}` : "",
    enemy.weak ? `약화 ${enemy.weak}` : "",
    enemy.vuln ? `취약 ${enemy.vuln}` : "",
    enemy.poison ? `독 ${enemy.poison}` : "",
  ].filter(Boolean).join(" · ");
}

function ShopView({
  run,
  onBuyCard,
  onBuyRelic,
  onBuyPotion,
  onRemove,
  onUpgrade,
  onReroll,
  onLeave,
}: {
  run: RunState;
  onBuyCard: (index: number) => void;
  onBuyRelic: (index: number) => void;
  onBuyPotion: (index: number) => void;
  onRemove: (uid: number) => void;
  onUpgrade: (uid: number) => void;
  onReroll: () => void;
  onLeave: () => void;
}) {
  const [deckMode, setDeckMode] = useState<"remove" | "upgrade">("remove");
  const shop = run.shop;
  if (!shop) return null;
  const upgradePrice = shop.upgradePrice ?? 60;
  const rerollPrice = shop.rerollPrice ?? 35;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-black">상점 · {run.gold}원</h2>
        <button
          type="button"
          className="film-btn ghost min-h-[36px] px-2.5 text-xs"
          disabled={shop.rerolled || run.gold < rerollPrice}
          onClick={onReroll}
        >
          {shop.rerolled ? "새로고침 완료" : `새로고침 ${rerollPrice}원`}
        </button>
      </div>
      {shop.cards.map((offer, index) => (
        <button key={`${offer.id}-${index}`} type="button" className="choice" disabled={run.gold < offer.price} onClick={() => onBuyCard(index)}>
          <span>
            <span className="block">{cardById(offer.id).name}</span>
            <span className="text-xs text-dim">{cardById(offer.id).text}</span>
          </span>
          <span className="shrink-0">{offer.price}원</span>
        </button>
      ))}
      {shop.relics.map((offer, index) => {
        const relic = RELICS.find((item) => item.id === offer.id);
        return (
          <button key={offer.id} type="button" className="choice" disabled={run.gold < offer.price} onClick={() => onBuyRelic(index)}>
            <span>
              <span className="block">유물 · {relic?.name}</span>
              <span className="text-xs text-dim">{relic?.text}</span>
            </span>
            <span className="shrink-0">{offer.price}원</span>
          </button>
        );
      })}
      {shop.potions.map((offer, index) => {
        const potion = POTIONS.find((item) => item.id === offer.id);
        return (
          <button key={`${offer.id}-p-${index}`} type="button" className="choice" disabled={run.gold < offer.price} onClick={() => onBuyPotion(index)}>
            <span>
              <span className="block">물약 · {potion?.name}</span>
              <span className="text-xs text-dim">{potion?.text}</span>
            </span>
            <span className="shrink-0">{offer.price}원</span>
          </button>
        );
      })}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          className={deckMode === "remove" ? "film-btn min-h-[38px] text-xs" : "film-btn ghost min-h-[38px] text-xs"}
          onClick={() => setDeckMode("remove")}
        >
          카드 제거 ({shop.removePrice}원)
        </button>
        <button
          type="button"
          className={deckMode === "upgrade" ? "film-btn min-h-[38px] text-xs" : "film-btn ghost min-h-[38px] text-xs"}
          onClick={() => setDeckMode("upgrade")}
        >
          카드 강화 ({upgradePrice}원)
        </button>
      </div>
      {deckMode === "remove" ? (
        run.deck.map((card) => (
          <button key={card.uid} type="button" className="choice" disabled={run.gold < shop.removePrice || run.deck.length <= 5} onClick={() => onRemove(card.uid)}>
            <span>{cardById(card.id).name}{card.up ? "+" : ""} 빼기</span>
          </button>
        ))
      ) : (
        run.deck.filter((card) => !card.up && card.id !== "wound").map((card) => (
          <button key={card.uid} type="button" className="choice" disabled={run.gold < upgradePrice} onClick={() => onUpgrade(card.uid)}>
            <span>{cardById(card.id).name} 강화</span>
            <span className="text-xs text-dim">{cardById(card.id).textUp}</span>
          </button>
        ))
      )}
      <button type="button" className="film-btn" onClick={onLeave}>나간다</button>
    </section>
  );
}

function EventView({ id, onChoose }: { id: string; onChoose: (choice: 0 | 1 | 2) => void }) {
  const event = EVENTS.find((item) => item.id === id) ?? EVENTS[0];
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-black">{event.title}</h2>
      <p>{event.text}</p>
      <button type="button" className="choice" onClick={() => onChoose(0)}>{event.a}</button>
      <button type="button" className="choice" onClick={() => onChoose(1)}>{event.b}</button>
      <button type="button" className="choice" onClick={() => onChoose(2)}>{event.c}</button>
    </section>
  );
}

function PileSheet({ run, pile, onClose }: { run: RunState; pile: Exclude<Pile, null>; onClose: () => void }) {
  const cards =
    pile === "deck"
      ? run.deck
      : pile === "draw"
        ? run.combat?.draw ?? []
        : pile === "discard"
          ? run.combat?.discard ?? []
          : pile === "exhaust"
            ? run.combat?.exhaust ?? []
            : [];
  const title =
    pile === "words"
      ? "용어"
      : pile === "relics"
        ? "보유 유물"
        : pile === "deck"
          ? "덱"
          : pile === "draw"
            ? "뽑을 더미"
            : pile === "exhaust"
              ? "소진 더미"
              : "버린 더미";
  return (
    <div className="gb-sheet absolute inset-0 z-[4] overflow-auto p-4">
      <div className="panel p-4">
        <h2 className="text-xl font-black">{title}</h2>
        {pile === "words" ? KEYWORDS.map((item) => (
          <p key={item.name} className="mt-2 text-sm"><span className="font-black text-ember">{item.name}.</span> {item.text}</p>
        )) : pile === "relics" ? run.relics.map((id) => {
          const relic = RELICS.find((item) => item.id === id);
          return relic ? (
            <p key={id} className="mt-2 text-sm"><span className="font-black text-ember">{relic.name}.</span> {relic.text}</p>
          ) : null;
        }) : cards.length === 0 ? (
          <p className="mt-2 text-sm text-dim">비어 있습니다.</p>
        ) : cards.map((card) => (
          <p key={card.uid} className="mt-2 text-sm"><span className="font-bold">{cardById(card.id).name}{card.up ? " +" : ""}</span> · {card.up ? cardById(card.id).textUp : cardById(card.id).text}</p>
        ))}
        <button type="button" className="film-btn mt-4 w-full" onClick={onClose}>닫기</button>
      </div>
    </div>
  );
}
