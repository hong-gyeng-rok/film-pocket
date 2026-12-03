"use client";

import { useEffect, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { nowMs } from "@/lib/rng";
import { readBlob, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type Kind = "mak" | "yak" | "soju";
type Jar = { id: number; kind: Kind; start: number; duration: number };
type State = {
  money: number;
  rice: number;
  nuruk: number;
  jars: Jar[];
  nextId: number;
  mill: number;
  nurukMill: number;
  slots: number;
  heat: number;
  brand: number;
  clerk: boolean;
  last: number;
  note: string;
};

const RECIPES: Record<Kind, { name: string; rice: number; nuruk: number; time: number; price: number; blurb: string }> = {
  mak: { name: "막걸리", rice: 8, nuruk: 1, time: 18, price: 16, blurb: "빠르고 시원해요" },
  yak: { name: "약주", rice: 22, nuruk: 2, time: 55, price: 54, blurb: "단내가 은은해요" },
  soju: { name: "소주", rice: 48, nuruk: 4, time: 150, price: 180, blurb: "오래 익혀야 제맛이에요" },
};

function speedMul(heat: number) {
  return 0.84 ** heat;
}
function priceMul(brand: number) {
  return 1 + brand * 0.22;
}
function riceRate(mill: number) {
  return 0.34 * mill;
}
function nurukRate(level: number) {
  return 0.04 * level;
}

function fresh(): State {
  return {
    money: 0,
    rice: 26,
    nuruk: 4,
    jars: [],
    nextId: 1,
    mill: 1,
    nurukMill: 0,
    slots: 1,
    heat: 0,
    brand: 0,
    clerk: false,
    last: Date.now(),
    note: "",
  };
}

function settle(state: State, now = Date.now()) {
  let elapsed = Math.max(0, now - state.last);
  const capped = elapsed > 12 * 3600 * 1000;
  if (capped) elapsed = 12 * 3600 * 1000;
  const seconds = elapsed / 1000;
  const rice = state.rice + riceRate(state.mill) * seconds;
  const nuruk = state.nuruk + nurukRate(state.nurukMill) * seconds;
  let money = state.money;
  let jars = state.jars;
  let finished = 0;
  if (state.clerk) {
    const keep: Jar[] = [];
    for (const jar of jars) {
      if (jar.start + jar.duration <= now) {
        money += Math.round(RECIPES[jar.kind].price * priceMul(state.brand));
        finished += 1;
      } else keep.push(jar);
    }
    jars = keep;
  }
  const note =
    seconds > 20
      ? `자리를 비운 ${Math.max(1, Math.round(seconds / 60))}분 동안 쌀이 모였어요${finished ? `. 술이 ${finished}병 팔렸어요` : ""}${capped ? ". 12시간까지만 계산했어요" : ""}`
      : state.note;
  return { ...state, rice, nuruk, money, jars, last: now, note };
}

function moneyText(value: number) {
  return `${Math.floor(value).toLocaleString("ko-KR")}원`;
}

export function BreweryGame({ paused, onScore, onProgress }: GameProps) {
  const state = useSave().blobs.brewery as State | undefined;
  const [confirm, setConfirm] = useState(false);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);
  const pausedRef = useLatest(paused);

  useEffect(() => {
    const saved = readBlob<State>("brewery");
    const base = saved?.jars ? { ...fresh(), ...saved, jars: saved.jars } : fresh();
    writeBlob("brewery", settle(base));
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = readBlob<State>("brewery");
      if (!current?.jars) return;
      if (pausedRef.current) {
        writeBlob("brewery", { ...current, last: nowMs() });
        return;
      }
      const next = settle(current);
      if (Math.floor(next.money) !== Math.floor(current.money)) scoreRef.current(Math.floor(next.money));
      progressRef.current(`잔고 ${moneyText(next.money)}`);
      writeBlob("brewery", next);
    }, 400);
    return () => window.clearInterval(id);
  }, [pausedRef, progressRef, scoreRef]);

  if (!state) return <p className="grid h-full place-items-center text-dim">장부를 여는 중</p>;

  const ready = (jar: Jar) => state.last >= jar.start + jar.duration;
  const brew = (kind: Kind) => {
    const recipe = RECIPES[kind];
    if (state.jars.length >= state.slots || state.rice < recipe.rice || state.nuruk < recipe.nuruk) return;
    const next = {
      ...state,
      rice: state.rice - recipe.rice,
      nuruk: state.nuruk - recipe.nuruk,
      nextId: state.nextId + 1,
      jars: [...state.jars, { id: state.nextId, kind, start: nowMs(), duration: recipe.time * 1000 * speedMul(state.heat) }],
      note: "",
    };
    writeBlob("brewery", next);
    fx("tap");
  };
  const collect = (id: number) => {
    const jar = state.jars.find((item) => item.id === id);
    if (!jar || !ready(jar)) return;
    const gain = Math.round(RECIPES[jar.kind].price * priceMul(state.brand));
    const next = { ...state, money: state.money + gain, jars: state.jars.filter((item) => item.id !== id) };
    writeBlob("brewery", next);
    scoreRef.current(Math.floor(next.money));
    progressRef.current(`잔고 ${moneyText(next.money)}`);
    fx("score");
  };
  const buy = (key: "mill" | "nurukMill" | "slots" | "heat" | "brand" | "clerk") => {
    const cost =
      key === "mill" ? Math.floor(28 * 1.55 ** state.mill) :
      key === "nurukMill" ? Math.floor(40 * 1.7 ** state.nurukMill) :
      key === "slots" ? 45 * 2 ** (state.slots - 1) :
      key === "heat" ? Math.floor(70 * 1.65 ** state.heat) :
      key === "brand" ? Math.floor(55 * 1.6 ** state.brand) :
      260;
    if (state.money < cost) return;
    if (key === "slots" && state.slots >= 5) return;
    if (key === "clerk" && state.clerk) return;
    const next = { ...state, money: state.money - cost };
    if (key === "mill") next.mill += 1;
    if (key === "nurukMill") next.nurukMill += 1;
    if (key === "slots") next.slots += 1;
    if (key === "heat") next.heat += 1;
    if (key === "brand") next.brand += 1;
    if (key === "clerk") next.clerk = true;
    writeBlob("brewery", next);
    fx("score");
  };

  return (
    <div className="scroll-pad">
      {state.note ? (
        <button type="button" className="panel p-3 text-left text-sm" onClick={() => writeBlob("brewery", { ...state, note: "" })}>
          {state.note}
        </button>
      ) : null}
      <div className="panel p-4">
        <p className="text-xs font-bold text-ember">오늘의 양조장</p>
        <p className="mt-1 text-3xl font-black">{moneyText(state.money)}</p>
        <p className="mt-2 text-sm text-dim">
          쌀 {state.rice.toFixed(1)} · 누룩 {state.nuruk.toFixed(1)} · 독 {state.jars.length}/{state.slots}
        </p>
        <p className="mt-1 text-xs text-dim">쌀은 알아서 쌓여요. 자리를 비워도 최대 12시간은 익습니다.</p>
      </div>
      <div className="grid gap-2">
        {(Object.keys(RECIPES) as Kind[]).map((kind) => {
          const recipe = RECIPES[kind];
          const disabled = state.jars.length >= state.slots || state.rice < recipe.rice || state.nuruk < recipe.nuruk;
          return (
            <button key={kind} type="button" className="choice" disabled={disabled} onClick={() => brew(kind)}>
              <span>
                <span className="block">{recipe.name}</span>
                <span className="text-xs font-medium text-dim">
                  쌀 {recipe.rice} · 누룩 {recipe.nuruk} · {Math.round(recipe.time * speedMul(state.heat))}초 · {recipe.blurb}
                </span>
              </span>
              <span className="text-ember">{Math.round(recipe.price * priceMul(state.brand))}원</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-2">
        {state.jars.map((jar) => {
          const left = Math.max(0, jar.start + jar.duration - state.last);
          const done = left <= 0;
          return (
            <button key={jar.id} type="button" className="choice" onClick={() => collect(jar.id)} disabled={!done && !state.clerk}>
              <span>{RECIPES[jar.kind].name}</span>
              <span className="text-ember">{done ? "담기" : `${Math.ceil(left / 1000)}초`}</span>
            </button>
          );
        })}
        {!state.jars.length ? <p className="text-sm text-dim">빈 독이 숨을 고르고 있어요.</p> : null}
      </div>
      <div className="grid gap-2">
        <Upgrade label={`쌀씻기 ${state.mill}`} detail={`초당 쌀 ${riceRate(state.mill + 1).toFixed(2)}`} cost={Math.floor(28 * 1.55 ** state.mill)} money={state.money} onBuy={() => buy("mill")} />
        <Upgrade label={`누룩틀 ${state.nurukMill}`} detail="누룩이 천천히 늘어나요" cost={Math.floor(40 * 1.7 ** state.nurukMill)} money={state.money} onBuy={() => buy("nurukMill")} />
        <Upgrade label={`독 ${state.slots}/5`} detail="동시에 빚는 병" cost={state.slots >= 5 ? 0 : 45 * 2 ** (state.slots - 1)} money={state.money} onBuy={() => buy("slots")} disabled={state.slots >= 5} />
        <Upgrade label={`온돌 ${state.heat}`} detail="발효가 빨라져요" cost={Math.floor(70 * 1.65 ** state.heat)} money={state.money} onBuy={() => buy("heat")} />
        <Upgrade label={`상표 ${state.brand}`} detail="값이 올라요" cost={Math.floor(55 * 1.6 ** state.brand)} money={state.money} onBuy={() => buy("brand")} />
        <Upgrade label={state.clerk ? "점원 근무 중" : "점원 고용"} detail="익으면 알아서 팔아요" cost={state.clerk ? 0 : 260} money={state.money} onBuy={() => buy("clerk")} disabled={state.clerk} />
      </div>
      {confirm ? (
        <button
          type="button"
          className="film-btn"
          onClick={() => {
            const next = fresh();
            writeBlob("brewery", next);
            setConfirm(false);
          }}
        >
          정말 장부를 지울게요
        </button>
      ) : (
        <button type="button" className="film-btn ghost" onClick={() => setConfirm(true)}>
          양조장 초기화
        </button>
      )}
    </div>
  );
}

function Upgrade({
  label,
  detail,
  cost,
  money,
  onBuy,
  disabled,
}: {
  label: string;
  detail: string;
  cost: number;
  money: number;
  onBuy: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="choice" disabled={disabled || money < cost || cost <= 0} onClick={onBuy}>
      <span>
        <span className="block">{label}</span>
        <span className="text-xs font-medium text-dim">{detail}</span>
      </span>
      <span>{disabled ? "완료" : `${cost.toLocaleString("ko-KR")}원`}</span>
    </button>
  );
}
