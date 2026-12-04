"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  avoidRoom,
  createRun,
  isMonster,
  isPotion,
  isWeapon,
  playCard,
  scoreRun,
  weaponAllows,
  type RunState,
} from "@/lib/scoundrel/engine";
import { SCOUNDREL_LOOK, scoundrelColorOn } from "@/lib/scoundrel/prefs";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import type { Card } from "@/lib/poker/engine";

const RULES = [
  "44장. 빨간 에이스와 빨간 그림 카드는 빼요.",
  "스페이드·클럽은 몬스터(J11 Q12 K13 A14). 맨손이면 숫자만큼, 무기면 차이만큼 체력이 줄어요.",
  "다이아는 무기. 그 무기로 쓰러뜨린 몬스터보다 더 약한 몬스터만 이어서 벨 수 있어요.",
  "하트는 포션. 한 방에서 하나만 마시고, 최대 체력은 20.",
  "방 4장 중 3장을 처리하면 남은 1장에 새 패가 붙어요. 방을 피하는 것은 연속으로 두 번 못 해요.",
];

const SUIT = ["♠", "♥", "♦", "♣"];
const FACE = ["", "", "", "", "", "", "", "", "", "", "", "J", "Q", "K", "A"];

type Role = "monster" | "weapon" | "potion";

export function ScoundrelColorToggle() {
  const save = useSave();
  const color = scoundrelColorOn(save.blobs[SCOUNDREL_LOOK]);
  return (
    <button
      type="button"
      className="film-btn ghost mt-4 w-full"
      aria-pressed={color}
      onClick={() => writeBlob(SCOUNDREL_LOOK, { color: !color })}
    >
      색 강조 {color ? "켜짐" : "꺼짐"}
    </button>
  );
}

export function ScoundrelGame({ paused, onScore }: GameProps) {
  const scoreRef = useLatest(onScore);
  const save = useSave();
  const color = scoundrelColorOn(save.blobs[SCOUNDREL_LOOK]);
  const [store] = useState(createRunStore);
  const run = useSyncExternalStore(store.subscribe, store.getClient, store.getServer);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    if (run && run.phase !== "play") scoreRef.current(scoreRun(run));
  }, [run, scoreRef]);

  if (!run) return <div className={color ? "scoundrel scoundrel-color" : "scoundrel"} data-color={color ? "1" : "0"} />;

  const card = picked == null ? null : run.room[picked] ?? null;
  const avoid = avoidState(run);
  const cleared = Math.max(0, 44 - run.deck.length - run.room.length);

  return (
    <div className={color ? "scoundrel scoundrel-color" : "scoundrel"} data-color={color ? "1" : "0"}>
      <div className="scoundrel-hud">
        <span data-testid="scoundrel-hp">HP {run.hp}/20</span>
        <span>덱 {run.deck.length} · {cleared}/44</span>
        <span>{run.deck.length ? `처리 ${run.played}/3` : `남은 ${run.room.length}`}</span>
      </div>
      <div className="panel h-3 overflow-hidden"><span className="block h-full bg-accent" style={{ width: `${(run.hp / 20) * 100}%` }} /></div>
      <WeaponStrip weapon={run.weapon} lastKill={run.lastKill} color={color} />
      <p className="text-sm font-bold">{run.message}</p>
      <div className="scoundrel-room" data-play>
        {run.room.map((item, index) => (
          <RoleCard
            key={`${item.s}-${item.r}-${index}`}
            card={item}
            color={color}
            pressed={picked === index}
            disabled={paused || run.phase !== "play"}
            onClick={() => {
              setPicked(picked === index ? null : index);
              fx("tap");
            }}
          />
        ))}
      </div>
      <PlayControlSlot>
        {card && run.phase === "play" ? (
          <ActionPanel
            card={card}
            run={run}
            paused={paused}
            onWeapon={() => act(picked as number, "weapon")}
            onBare={() => act(picked as number, "bare")}
            onAuto={() => act(picked as number, "auto")}
            onCancel={() => {
              setPicked(null);
              fx("tap");
            }}
          />
        ) : null}
        <button
          type="button"
          className="film-btn ghost scoundrel-avoid"
          data-ready={avoid.ready ? "1" : "0"}
          disabled={paused || !avoid.ready}
          aria-label={avoid.label}
          onClick={() => {
            setPicked(null);
            store.set(avoidRoom(run));
            fx("tap");
          }}
        >
          <span>{avoid.title}</span>
          <span className="text-xs">{avoid.detail}</span>
        </button>
        {run.phase !== "play" ? (
          <button
            type="button"
            className="film-btn"
            onClick={() => {
              setPicked(null);
              store.set(createRun((Math.random() * 1e9) >>> 0));
              fx("tap");
            }}
          >
            새 던전 · 점수 {scoreRun(run)}
          </button>
        ) : null}
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function act(index: number, mode: "auto" | "weapon" | "bare") {
    if (!run) return;
    const chosen = run.room[index];
    setPicked(null);
    const next = playCard(run, index, mode);
    store.set(next);
    if (next.phase === "clear") fx("win");
    else if (next.phase === "dead") fx("fail");
    else if (chosen && isMonster(chosen)) fx(next.hp < run.hp ? "hit" : "score");
    else if (chosen && isPotion(chosen) && next.hp > run.hp) fx("score");
    else fx("tap");
  }
}

function createRunStore() {
  let run: RunState | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getClient() {
      if (!run) run = createRun((Math.random() * 1e9) >>> 0);
      return run;
    },
    getServer() {
      return null;
    },
    set(next: RunState) {
      run = next;
      listeners.forEach((listener) => listener());
    },
  };
}

function WeaponStrip({ weapon, lastKill, color }: { weapon: Card | null; lastKill: number | null; color: boolean }) {
  const limit = !weapon ? "무기 없음 · 맨손이면 숫자 전부" : lastKill == null ? "사슬 없음 · 어떤 몬스터든" : `마지막 몬스터 ${lastKill} · ${lastKill - 1} 이하만`;
  return (
    <div className="scoundrel-weapon" data-testid="scoundrel-weapon">
      {weapon ? <RoleCard card={weapon} color={color} compact /> : <EmptyWeapon />}
      <p className="min-w-0 text-sm font-black">{limit}</p>
    </div>
  );
}

function EmptyWeapon() {
  return (
    <span className="scoundrel-card weapon compact" data-role="weapon" data-pattern="double" data-accent="off" aria-hidden>
      <b className="scoundrel-value">–</b>
      <RoleIcon role="weapon" />
      <span className="scoundrel-role">무기</span>
    </span>
  );
}

function RoleCard({
  card,
  color,
  compact = false,
  pressed = false,
  disabled = false,
  onClick,
}: {
  card: Card;
  color: boolean;
  compact?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const role = roleOf(card);
  const value = card.r;
  const face = FACE[card.r] ?? "";
  const accent = color ? (role === "monster" ? "red" : role === "weapon" ? "steel" : "green") : "off";
  const pattern = role === "monster" ? "dark" : role === "weapon" ? "double" : "dotted";
  const className = `scoundrel-card ${role}${compact ? " compact" : ""}${pressed ? " picked" : ""}`;
  const body = (
    <>
      <span className="scoundrel-top">
        <b className="scoundrel-value">{value}</b>
        <span className="scoundrel-suit">{face ? `${face} ` : ""}{SUIT[card.s]}</span>
      </span>
      <RoleIcon role={role} />
      <span className="scoundrel-role">{ROLE_LABEL[role]}</span>
    </>
  );
  if (!onClick) {
    return <span className={className} data-role={role} data-pattern={pattern} data-accent={accent} aria-hidden>{body}</span>;
  }
  return (
    <button
      type="button"
      className={className}
      data-role={role}
      data-pattern={pattern}
      data-accent={accent}
      aria-pressed={pressed}
      aria-label={`${ROLE_LABEL[role]} ${value}`}
      disabled={disabled}
      onClick={onClick}
    >
      {body}
    </button>
  );
}

function ActionPanel({
  card,
  run,
  paused,
  onWeapon,
  onBare,
  onAuto,
  onCancel,
}: {
  card: Card;
  run: RunState;
  paused: boolean;
  onWeapon: () => void;
  onBare: () => void;
  onAuto: () => void;
  onCancel: () => void;
}) {
  if (isMonster(card)) {
    const allowed = weaponAllows(run, card.r);
    const weaponDamage = run.weapon ? Math.max(0, card.r - run.weapon.r) : 0;
    const hpAfterWeapon = run.hp - weaponDamage;
    const hpAfterBare = run.hp - card.r;
    const weaponText = !run.weapon
      ? "무기 없음"
      : allowed
        ? `피해 ${weaponDamage} (${hpAfterWeapon <= 0 ? "사망" : `HP ${hpAfterWeapon}`})`
        : `불가 · ${run.lastKill} 미만만`;
    return (
      <div className="scoundrel-action" data-testid="scoundrel-action">
        <p className="text-sm font-black">몬스터 {card.r}. 고르기 전에는 체력이 안 줄어요.</p>
        <button type="button" className="film-btn" disabled={paused || !allowed} onClick={onWeapon}>
          <span>이 무기로</span><span>{weaponText}</span>
        </button>
        <button type="button" className="film-btn ghost" disabled={paused} onClick={onBare}>
          <span>맨손</span><span>피해 {card.r} ({hpAfterBare <= 0 ? "사망" : `HP ${hpAfterBare}`})</span>
        </button>
        <button type="button" className="film-btn ghost" onClick={onCancel}>돌아가기</button>
      </div>
    );
  }
  const potion = isPotion(card);
  const label = isWeapon(card) ? "장착하기" : run.potionUsed ? "버리기" : "마시기";
  const healedTo = Math.min(20, run.hp + card.r);
  const gain = healedTo - run.hp;
  const detail = isWeapon(card)
    ? "사슬이 초기화됩니다"
    : run.potionUsed
      ? "이번 방은 이미 마셨습니다"
      : `체력 +${gain} (HP ${healedTo}/20)`;
  return (
    <div className="scoundrel-action" data-testid="scoundrel-action">
      <p className="text-sm font-black">{potion ? "포션" : "무기"} {card.r}</p>
      <button type="button" className="film-btn" disabled={paused} onClick={onAuto}>
        <span>{label}</span><span>{detail}</span>
      </button>
      <button type="button" className="film-btn ghost" onClick={onCancel}>돌아가기</button>
    </div>
  );
}

function avoidState(run: RunState) {
  if (run.phase !== "play") return { ready: false, title: "피하기 불가", detail: "던전이 끝났어요", label: "피하기 불가. 던전이 끝났어요" };
  if (run.played > 0) return { ready: false, title: "피하기 불가", detail: "카드를 낸 뒤에는 못 피해요", label: "피하기 불가. 카드를 낸 뒤에는 못 피해요" };
  if (!run.canAvoid) return { ready: false, title: "피하기 불가", detail: "바로 앞 방을 피해서, 이번 방은 연속으로 못 피해요", label: "피하기 불가. 연속으로 못 피해요" };
  return { ready: true, title: "이 방 피하기", detail: "4장을 덱 맨 아래로 보냅니다", label: "이 방 피하기. 4장을 덱 맨 아래로 보냅니다" };
}

function roleOf(card: Card): Role {
  if (isWeapon(card)) return "weapon";
  if (isPotion(card)) return "potion";
  return "monster";
}

const ROLE_LABEL: Record<Role, string> = { monster: "몬스터", weapon: "무기", potion: "포션" };

function RoleIcon({ role }: { role: Role }) {
  if (role === "weapon") {
    return (
      <svg className="scoundrel-icon" viewBox="0 0 32 32" aria-hidden>
        <path fill="currentColor" d="M14 2h4l2 4v12h-8V6l2-4z" />
        <path fill="currentColor" d="M6 16h20v4H6z" />
        <path fill="currentColor" d="M14 20h4v9h-4z" />
      </svg>
    );
  }
  if (role === "potion") {
    return (
      <svg className="scoundrel-icon" viewBox="0 0 32 32" aria-hidden>
        <path fill="currentColor" d="M12 2h8v3h2v3l4 6v9a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7v-9l4-6V5h2V2z" />
        <path fill="currentColor" d="M11 18h10v3H11z" opacity="0.45" />
      </svg>
    );
  }
  return (
    <svg className="scoundrel-icon" viewBox="0 0 32 32" aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d="M16 3a9 9 0 0 0-6.2 15.4C11 19.2 12 20 12 21v5h8v-5c0-1 1-1.8 2.2-2.6A9 9 0 0 0 16 3zm-4 9h3v3h-3zm6 0h3v3h-3zM12 27h8v2h-8z" />
    </svg>
  );
}
