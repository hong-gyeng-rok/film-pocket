"use client";

import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/pixel-icon";
import { useLatest } from "@/lib/use-latest";
import { CAT, UI, badge } from "@/lib/glyphs";
import { fx } from "@/lib/feedback";
import { localDateKey, nowMs } from "@/lib/rng";
import { readBlob, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type Rarity = "흔함" | "드묾" | "전설";
type Item = { id: string; name: string; emoji: string; rarity: Rarity; text: string };
type Pet = {
  hunger: number;
  joy: number;
  energy: number;
  sleeping: boolean;
  sleepStart: number;
  last: number;
  lastFeed: number;
  lastPlay: number;
  lastChore: number;
  coins: number;
  owned: string[];
  lastFree: string;
};

const ITEMS: Item[] = [
  { id: "sticker", name: "골목 스티커", emoji: "🎫", rarity: "흔함", text: "사진관 유리에 붙어 있던 것" },
  { id: "bun", name: "호빵", emoji: "🥟", rarity: "흔함", text: "김이 아직 조금 남았어요" },
  { id: "can", name: "빈 필름통", emoji: "🎞️", rarity: "흔함", text: "뚜껑만 빨간 통" },
  { id: "key", name: "녹슨 열쇠", emoji: "🗝️", rarity: "흔함", text: "어느 서랍인지는 몰라요" },
  { id: "cup", name: "종이컵", emoji: "☕", rarity: "흔함", text: "편의점 로고가 번졌어요" },
  { id: "umbrella", name: "비닐우산", emoji: "☔", rarity: "흔함", text: "살 하나가 접혀 있어요" },
  { id: "wallet", name: "동전 지갑", emoji: "👛", rarity: "흔함", text: "안에는 토큰 하나" },
  { id: "token", name: "버스 토큰", emoji: "🚌", rarity: "흔함", text: "노선은 지워졌어요" },
  { id: "candy", name: "껌종이", emoji: "🍬", rarity: "흔함", text: "달콤한 먼지" },
  { id: "pencil", name: "짧은 연필", emoji: "✏️", rarity: "흔함", text: "이서 글씨 연습용" },
  { id: "band", name: "고무줄", emoji: "🪢", rarity: "흔함", text: "필름을 묶던 것" },
  { id: "cap", name: "렌즈 캡", emoji: "🔘", rarity: "흔함", text: "짝이 없어요" },
  { id: "filter", name: "적목 필터", emoji: "🔴", rarity: "드묾", text: "눈이 덜 빨개져요" },
  { id: "glass", name: "약주 잔", emoji: "🍶", rarity: "드묾", text: "가장자리에 금이 갔어요" },
  { id: "map", name: "골목 지도", emoji: "🗺️", rarity: "드묾", text: "옥상으로 가는 길이 점선" },
  { id: "flash", name: "수동 플래시", emoji: "📸", rarity: "드묾", text: "한 번은 더 터져요" },
  { id: "strap", name: "가죽 스트랩", emoji: "👜", rarity: "드묾", text: "목이 덜 아파요" },
  { id: "neon", name: "주황 네온", emoji: "🧡", rarity: "드묾", text: "낮에도 켜져 있어요" },
  { id: "bell", name: "고양이 방울", emoji: "🔔", rarity: "드묾", text: "셔터가 싫어해요" },
  { id: "clip", name: "인화 집게", emoji: "📎", rarity: "드묾", text: "아직 젖은 자국" },
  { id: "lamp", name: "암실 등", emoji: "🏮", rarity: "전설", text: "켜면 골목이 조용해져요" },
  { id: "ghost", name: "유령 필름", emoji: "👻", rarity: "전설", text: "찍히지 않은 사람이 있어요" },
  { id: "roof", name: "옥상 열쇠", emoji: "🌙", rarity: "전설", text: "난간 쪽이 반짝여요" },
  { id: "shutter", name: "황금 셔터", emoji: "✨", rarity: "전설", text: "소리만 크고 빛은 따뜻해요" },
];

const WEIGHT: Record<Rarity, number> = { 흔함: 70, 드묾: 24, 전설: 6 };

function freshPet(): Pet {
  const now = Date.now();
  return {
    hunger: 70,
    joy: 70,
    energy: 70,
    sleeping: false,
    sleepStart: 0,
    last: now,
    lastFeed: 0,
    lastPlay: 0,
    lastChore: 0,
    coins: 30,
    owned: [],
    lastFree: "",
  };
}

function decay(pet: Pet, now = Date.now()): Pet {
  const hours = Math.min(48, Math.max(0, now - pet.last) / 3600000);
  let sleeping = pet.sleeping;
  if (sleeping && now - pet.sleepStart >= 20 * 60 * 1000) sleeping = false;
  const hunger = clampStat(pet.hunger - (sleeping ? 4 : 8) * hours);
  const joy = clampStat(pet.joy - (sleeping ? 2 : 6) * hours);
  const energy = clampStat(pet.energy + (sleeping ? 30 : -5) * hours);
  return { ...pet, hunger, joy, energy, sleeping, last: now };
}

function clampStat(value: number) {
  return Math.max(0, Math.min(100, value));
}

function faceRows(pet: Pet) {
  if (pet.sleeping) return CAT.sleep;
  const mood = (pet.hunger + pet.joy + pet.energy) / 3;
  if (mood < 30) return CAT.sad;
  if (mood < 55) return CAT.ok;
  return CAT.happy;
}

function drawItem() {
  const roll = Math.random() * 100;
  let cursor = 0;
  let rarity: Rarity = "흔함";
  for (const key of Object.keys(WEIGHT) as Rarity[]) {
    cursor += WEIGHT[key];
    if (roll <= cursor) {
      rarity = key;
      break;
    }
  }
  const pool = ITEMS.filter((item) => item.rarity === rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function CollectGame({ onScore, onProgress }: GameProps) {
  const pet = useSave().blobs.collect as Pet | undefined;
  const [reveal, setReveal] = useState<Item | null>(null);
  const [note, setNote] = useState("");
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  useEffect(() => {
    const saved = readBlob<Pet>("collect");
    const base = saved
      ? { ...freshPet(), ...saved, owned: saved.owned ?? [], sleepStart: saved.sleepStart ?? 0 }
      : freshPet();
    writeBlob("collect", decay(base));
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = readBlob<Pet>("collect");
      if (current) writeBlob("collect", decay(current));
    }, 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!pet) return;
    progressRef.current(`도감 ${pet.owned.length}/${ITEMS.length}`);
    scoreRef.current(pet.owned.length);
  }, [pet, progressRef, scoreRef]);

  if (!pet) return <p className="grid h-full place-items-center text-dim">주머니를 여는 중</p>;

  const update = (next: Pet, message?: string) => {
    writeBlob("collect", next);
    if (message) setNote(message);
  };

  const wait = (since: number, minutes: number) => {
    const left = minutes * 60 * 1000 - (nowMs() - since);
    return left > 0 ? Math.ceil(left / 60000) : 0;
  };

  const feed = () => {
    const left = wait(pet.lastFeed, 8);
    if (left) {
      setNote(`${left}분 뒤에 또 줄 수 있어요`);
      return;
    }
    update({ ...decay(pet), hunger: clampStat(pet.hunger + 45), joy: clampStat(pet.joy + 6), coins: pet.coins + 4, lastFeed: nowMs() }, "셔터가 필름 가장자리를 핥아요");
    fx("score");
  };
  const play = () => {
    const left = wait(pet.lastPlay, 8);
    if (pet.sleeping) return setNote("자는 중이에요");
    if (left) return setNote(`${left}분 뒤에 다시 놀 수 있어요`);
    if (pet.energy < 15) return setNote("힘이 없어요");
    update({
      ...decay(pet),
      joy: clampStat(pet.joy + 34),
      energy: clampStat(pet.energy - 18),
      hunger: clampStat(pet.hunger - 6),
      coins: pet.coins + 6,
      lastPlay: nowMs(),
    }, "실타래처럼 굴러다녀요");
    fx("tap");
  };
  const sleep = () => {
    if (pet.sleeping) {
      update({ ...decay(pet), sleeping: false }, "눈을 비벼요");
      return;
    }
    update({ ...decay(pet), sleeping: true, sleepStart: nowMs() }, "암실 등 아래에서 웅크려요");
  };
  const chore = () => {
    const left = wait(pet.lastChore, 1);
    if (left) return setNote("심부름은 1분에 한 번이에요");
    update({ ...decay(pet), coins: pet.coins + 8, lastChore: nowMs() }, "골목 심부름으로 코인을 받았어요");
    fx("tap");
  };
  const pull = (free: boolean) => {
    if (pet.sleeping) return setNote("셔터를 먼저 깨워요");
    if (!free && pet.coins < 40) return setNote("코인이 모자라요");
    const item = drawItem();
    const owned = pet.owned.includes(item.id);
    const refund = item.rarity === "전설" ? 50 : item.rarity === "드묾" ? 18 : 6;
    const next: Pet = {
      ...decay(pet),
      coins: pet.coins - (free ? 0 : 40) + (owned ? refund : 0),
      owned: owned ? pet.owned : [...pet.owned, item.id],
      lastFree: free ? localDateKey() : pet.lastFree,
    };
    update(next, owned ? "이미 있는 컷이라 코인으로 바꿨어요" : `${item.rarity} · ${item.name}`);
    setReveal(item);
    fx(item.rarity === "전설" ? "win" : "score");
  };

  const freeReady = pet.lastFree !== localDateKey();

  return (
    <div className="scroll-pad">
      <div className="panel p-4 text-center">
        <div className="flex justify-center"><PixelIcon rows={faceRows(pet)} scale={6} /></div>
        <h2 className="mt-2 text-2xl font-black">셔터</h2>
        <p className="text-sm text-dim">필름을 먹는 골목 고양이. 시간이 지나면 배고파지고, 자면 힘이 돌아와요.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-bold">
          <Stat label="배부름" value={pet.hunger} />
          <Stat label="기분" value={pet.joy} />
          <Stat label="힘" value={pet.energy} />
        </div>
        <p className="mt-3 text-ember">코인 {Math.floor(pet.coins)}</p>
      </div>
      {note ? <p className="text-center text-sm">{note}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="film-btn" onClick={feed}>밥 주기</button>
        <button type="button" className="film-btn" onClick={play}>놀아주기</button>
        <button type="button" className="film-btn ghost" onClick={sleep}>{pet.sleeping ? "깨우기" : "재우기"}</button>
        <button type="button" className="film-btn ghost" onClick={chore}>심부름</button>
      </div>
      <button type="button" className="film-btn" disabled={!freeReady && pet.coins < 40} onClick={() => pull(freeReady)}>
        {freeReady ? "오늘의 공짜 캡슐" : "캡슐 뽑기 · 40"}
      </button>
      {reveal ? (
        <div className="panel p-4 text-center">
          <div className="flex justify-center"><PixelIcon rows={badge(reveal.id)} scale={5} /></div>
          <p className="mt-2 font-black">{reveal.name}</p>
          <p className="text-sm text-dim">{reveal.text}</p>
        </div>
      ) : null}
      <h3 className="text-sm font-black text-ember">도감 {pet.owned.length}/{ITEMS.length}</h3>
      <div className="grid grid-cols-4 gap-2">
        {ITEMS.map((item) => {
          const owned = pet.owned.includes(item.id);
          return (
            <div key={item.id} className="panel grid aspect-square place-items-center p-1 text-center" title={owned ? item.text : "아직 잠김"}>
              <PixelIcon rows={owned ? badge(item.id) : UI.unknown} scale={2} />
              <span className="text-[10px] leading-3">{owned ? item.name : item.rarity}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 text-dim">{label}</div>
      <div className="h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-ember" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
