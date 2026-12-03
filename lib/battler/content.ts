import type { CardDef, CharacterId, Effect, EnemyDef, Intent } from "@/lib/battler/types";

const e = (partial: Effect[]): Effect[] => partial;

function card(def: CardDef): CardDef {
  return def;
}

export const CARDS: CardDef[] = [
  card({ id: "strike", name: "타격", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "피해 6", textUp: "피해 9", effects: e([{ op: "damage", n: 6 }]), up: e([{ op: "damage", n: 9 }]) }),
  card({ id: "heavy", name: "강타", type: "attack", rarity: "common", cost: 2, costUp: 2, target: "enemy", text: "피해 13", textUp: "피해 17", effects: e([{ op: "damage", n: 13 }]), up: e([{ op: "damage", n: 17 }]) }),
  card({ id: "flurry", name: "연타", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "피해 4를 두 번", textUp: "피해 6을 두 번", effects: e([{ op: "hits", n: 2, d: 4 }]), up: e([{ op: "hits", n: 2, d: 6 }]) }),
  card({ id: "slice", name: "베기", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "피해 8. 카드 1장", textUp: "피해 10. 카드 1장", effects: e([{ op: "damage", n: 8 }, { op: "draw", n: 1 }]), up: e([{ op: "damage", n: 10 }, { op: "draw", n: 1 }]) }),
  card({ id: "needle", name: "독침", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "피해 4. 독 3", textUp: "피해 6. 독 4", effects: e([{ op: "damage", n: 4 }, { op: "poison", n: 3 }]), up: e([{ op: "damage", n: 6 }, { op: "poison", n: 4 }]) }),
  card({ id: "triple", name: "삼연격", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", text: "피해 3을 세 번", textUp: "피해 4를 세 번", effects: e([{ op: "hits", n: 3, d: 3 }]), up: e([{ op: "hits", n: 3, d: 4 }]) }),
  card({ id: "bite", name: "흡혈", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", text: "피해 8. 체력 3", textUp: "피해 10. 체력 4", effects: e([{ op: "damage", n: 8 }, { op: "heal", n: 3 }]), up: e([{ op: "damage", n: 10 }, { op: "heal", n: 4 }]) }),
  card({ id: "rush", name: "돌진", type: "attack", rarity: "common", cost: 1, costUp: 0, target: "enemy", text: "피해 9", textUp: "피해 9. 비용 0", effects: e([{ op: "damage", n: 9 }]), up: e([{ op: "damage", n: 9 }]) }),
  card({ id: "exposeHit", name: "약점찌르기", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "피해 6. 취약 2", textUp: "피해 8. 취약 2", effects: e([{ op: "damage", n: 6 }, { op: "vuln", n: 2 }]), up: e([{ op: "damage", n: 8 }, { op: "vuln", n: 2 }]) }),
  card({ id: "finish", name: "마무리", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", text: "피해 7. 체력이 절반 이하면 10 추가", textUp: "피해 9. 체력이 절반 이하면 12 추가", effects: e([{ op: "damage", n: 7 }, { op: "execute", n: 10 }]), up: e([{ op: "damage", n: 9 }, { op: "execute", n: 12 }]) }),
  card({ id: "sweep", name: "휩쓸기", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "all", text: "모두에게 피해 6", textUp: "모두에게 피해 9", effects: e([{ op: "damage", n: 6 }]), up: e([{ op: "damage", n: 9 }]) }),
  card({ id: "jab", name: "잽", type: "attack", rarity: "common", cost: 0, costUp: 0, target: "enemy", text: "피해 3. 카드 1장", textUp: "피해 5. 카드 1장", effects: e([{ op: "damage", n: 3 }, { op: "draw", n: 1 }]), up: e([{ op: "damage", n: 5 }, { op: "draw", n: 1 }]) }),
  card({ id: "crush", name: "내려찍기", type: "attack", rarity: "rare", cost: 2, costUp: 2, target: "enemy", text: "피해 18. 힘 1", textUp: "피해 22. 힘 2", effects: e([{ op: "damage", n: 18 }, { op: "strength", n: 1 }]), up: e([{ op: "damage", n: 22 }, { op: "strength", n: 2 }]) }),
  card({ id: "venomStrike", name: "독칼", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", text: "피해 7. 독 2", textUp: "피해 9. 독 3", effects: e([{ op: "damage", n: 7 }, { op: "poison", n: 2 }]), up: e([{ op: "damage", n: 9 }, { op: "poison", n: 3 }]) }),
  card({ id: "guardBreak", name: "가드브레이크", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", text: "피해 5. 취약 1. 약화 1", textUp: "피해 8. 취약 2. 약화 1", effects: e([{ op: "damage", n: 5 }, { op: "vuln", n: 1 }, { op: "weak", n: 1 }]), up: e([{ op: "damage", n: 8 }, { op: "vuln", n: 2 }, { op: "weak", n: 1 }]) }),
  card({ id: "quick", name: "속공", type: "attack", rarity: "common", cost: 0, costUp: 0, target: "enemy", text: "피해 4", textUp: "피해 7", effects: e([{ op: "damage", n: 4 }]), up: e([{ op: "damage", n: 7 }]) }),
  card({ id: "guard", name: "수비", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "방어 5", textUp: "방어 8", effects: e([{ op: "block", n: 5 }]), up: e([{ op: "block", n: 8 }]) }),
  card({ id: "wall", name: "철벽", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "방어 8", textUp: "방어 11", effects: e([{ op: "block", n: 8 }]), up: e([{ op: "block", n: 11 }]) }),
  card({ id: "focus", name: "집중", type: "skill", rarity: "uncommon", cost: 1, costUp: 1, target: "self", text: "힘 2", textUp: "힘 3", effects: e([{ op: "strength", n: 2 }]), up: e([{ op: "strength", n: 3 }]) }),
  card({ id: "breath", name: "호흡", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "체력 5", textUp: "체력 8", effects: e([{ op: "heal", n: 5 }]), up: e([{ op: "heal", n: 8 }]) }),
  card({ id: "weaken", name: "약화", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "enemy", text: "약화 2. 방어 4", textUp: "약화 3. 방어 6", effects: e([{ op: "weak", n: 2 }, { op: "block", n: 4 }]), up: e([{ op: "weak", n: 3 }, { op: "block", n: 6 }]) }),
  card({ id: "prep", name: "준비", type: "skill", rarity: "common", cost: 1, costUp: 0, target: "self", text: "카드 2장", textUp: "카드 2장. 비용 0", effects: e([{ op: "draw", n: 2 }]), up: e([{ op: "draw", n: 2 }]) }),
  card({ id: "footwork", name: "발놀림", type: "skill", rarity: "uncommon", cost: 1, costUp: 1, target: "self", text: "민첩 2", textUp: "민첩 3", effects: e([{ op: "dex", n: 2 }]), up: e([{ op: "dex", n: 3 }]) }),
  card({ id: "poisonCloud", name: "독안개", type: "skill", rarity: "uncommon", cost: 1, costUp: 1, target: "all", text: "모두에게 독 4", textUp: "모두에게 독 6", effects: e([{ op: "poison", n: 4 }]), up: e([{ op: "poison", n: 6 }]) }),
  card({ id: "shrug", name: "어깨으쓱", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "방어 6. 카드 1장", textUp: "방어 9. 카드 1장", effects: e([{ op: "block", n: 6 }, { op: "draw", n: 1 }]), up: e([{ op: "block", n: 9 }, { op: "draw", n: 1 }]) }),
  card({ id: "adrenaline", name: "각성", type: "skill", rarity: "rare", cost: 0, costUp: 0, target: "self", text: "에너지 1. 카드 2장", textUp: "에너지 2. 카드 2장", effects: e([{ op: "energy", n: 1 }, { op: "draw", n: 2 }]), up: e([{ op: "energy", n: 2 }, { op: "draw", n: 2 }]) }),
  card({ id: "flex", name: "힘주기", type: "skill", rarity: "common", cost: 0, costUp: 0, target: "self", text: "힘 2", textUp: "힘 4", effects: e([{ op: "strength", n: 2 }]), up: e([{ op: "strength", n: 4 }]) }),
  card({ id: "bandage", name: "붕대", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "체력 4. 방어 4", textUp: "체력 6. 방어 6", effects: e([{ op: "heal", n: 4 }, { op: "block", n: 4 }]), up: e([{ op: "heal", n: 6 }, { op: "block", n: 6 }]) }),
  card({ id: "ritual", name: "의식", type: "power", rarity: "uncommon", cost: 1, costUp: 1, target: "self", text: "턴 시작마다 힘 1", textUp: "턴 시작마다 힘 2", effects: e([{ op: "powerStr", n: 1 }]), up: e([{ op: "powerStr", n: 2 }]) }),
  card({ id: "thorns", name: "가시", type: "power", rarity: "uncommon", cost: 1, costUp: 1, target: "self", text: "공격받으면 3 피해", textUp: "공격받으면 5 피해", effects: e([{ op: "thorns", n: 3 }]), up: e([{ op: "thorns", n: 5 }]) }),
  card({ id: "envenom", name: "독바름", type: "power", rarity: "rare", cost: 1, costUp: 1, target: "self", text: "공격이 독 2", textUp: "공격이 독 3", effects: e([{ op: "powerPoison", n: 2 }]), up: e([{ op: "powerPoison", n: 3 }]) }),
  card({ id: "berserk", name: "폭주", type: "power", rarity: "rare", cost: 0, costUp: 0, target: "self", text: "에너지 +1. 턴마다 체력 2", textUp: "에너지 +1. 턴마다 체력 1", effects: e([{ op: "powerEnergy", n: 1 }, { op: "powerHarm", n: 2 }]), up: e([{ op: "powerEnergy", n: 1 }, { op: "powerHarm", n: 1 }]) }),
  card({ id: "ink", name: "인화", type: "power", rarity: "uncommon", cost: 1, costUp: 1, target: "self", text: "매 턴 카드 +1", textUp: "매 턴 카드 +2", effects: e([{ op: "powerDraw", n: 1 }]), up: e([{ op: "powerDraw", n: 2 }]) }),
  card({ id: "metal", name: "철갑", type: "power", rarity: "rare", cost: 2, costUp: 2, target: "self", text: "민첩 3. 방어 5", textUp: "민첩 4. 방어 8", effects: e([{ op: "dex", n: 3 }, { op: "block", n: 5 }]), up: e([{ op: "dex", n: 4 }, { op: "block", n: 8 }]) }),
  card({ id: "meter", name: "노출계", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", character: "photo", text: "노출 2. 카드 1장", textUp: "노출 3. 카드 1장", effects: e([{ op: "expose", n: 2 }, { op: "draw", n: 1 }]), up: e([{ op: "expose", n: 3 }, { op: "draw", n: 1 }]) }),
  card({ id: "flash", name: "플래시", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", character: "photo", text: "피해 7. 노출 1. 취약 1", textUp: "피해 10. 노출 1. 취약 2", effects: e([{ op: "damage", n: 7 }, { op: "expose", n: 1 }, { op: "vuln", n: 1 }]), up: e([{ op: "damage", n: 10 }, { op: "expose", n: 1 }, { op: "vuln", n: 2 }]) }),
  card({ id: "macro", name: "접사", type: "attack", rarity: "rare", cost: 1, costUp: 1, target: "enemy", character: "photo", text: "피해 6. 노출이 2 이상이면 카드 2장", textUp: "피해 8. 노출이 2 이상이면 카드 2장", effects: e([{ op: "damage", n: 6 }, { op: "draw", n: 0 }]), up: e([{ op: "damage", n: 8 }, { op: "draw", n: 0 }]) }),
  card({ id: "darkroom", name: "암실", type: "power", rarity: "rare", cost: 1, costUp: 1, target: "self", character: "photo", text: "턴 시작마다 노출 1", textUp: "턴 시작마다 노출 2", effects: e([{ op: "expose", n: 0 }, { op: "powerDraw", n: 0 }]), up: e([{ op: "expose", n: 0 }, { op: "powerDraw", n: 0 }]) }),
  card({ id: "mash", name: "밑술", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", character: "brew", text: "발효 3. 방어 4", textUp: "발효 4. 방어 6", effects: e([{ op: "ferment", n: 3 }, { op: "block", n: 4 }]), up: e([{ op: "ferment", n: 4 }, { op: "block", n: 6 }]) }),
  card({ id: "warmJar", name: "온독", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", character: "brew", text: "발효 2. 카드 1장", textUp: "발효 3. 카드 1장", effects: e([{ op: "ferment", n: 2 }, { op: "draw", n: 1 }]), up: e([{ op: "ferment", n: 3 }, { op: "draw", n: 1 }]) }),
  card({ id: "distill", name: "증류", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", character: "brew", text: "발효만큼 피해. 발효 1", textUp: "발효+4 피해. 발효 1", effects: e([{ op: "ferment", n: 1 }]), up: e([{ op: "ferment", n: 1 }]) }),
  card({ id: "yeast", name: "효모", type: "power", rarity: "rare", cost: 1, costUp: 1, target: "self", character: "brew", text: "턴 시작마다 발효 1", textUp: "턴 시작마다 발효 2", effects: e([{ op: "ferment", n: 0 }]), up: e([{ op: "ferment", n: 0 }]) }),
  card({ id: "scratch", name: "할퀴기", type: "attack", rarity: "common", cost: 1, costUp: 1, target: "enemy", character: "cat", text: "피해 5", textUp: "피해 8", effects: e([{ op: "damage", n: 5 }]), up: e([{ op: "damage", n: 8 }]) }),
  card({ id: "curl", name: "웅크리기", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", character: "cat", text: "방어 4. 카드 1장", textUp: "방어 7. 카드 1장", effects: e([{ op: "block", n: 4 }, { op: "draw", n: 1 }]), up: e([{ op: "block", n: 7 }, { op: "draw", n: 1 }]) }),
  card({ id: "pounce", name: "덮치기", type: "attack", rarity: "uncommon", cost: 1, costUp: 1, target: "enemy", character: "cat", text: "피해 9. 약화 1", textUp: "피해 12. 약화 2", effects: e([{ op: "damage", n: 9 }, { op: "weak", n: 1 }]), up: e([{ op: "damage", n: 12 }, { op: "weak", n: 2 }]) }),
  card({ id: "nine", name: "구명", type: "skill", rarity: "rare", cost: 1, costUp: 1, target: "self", character: "cat", text: "체력 6. 카드 2장", textUp: "체력 8. 카드 3장", effects: e([{ op: "heal", n: 6 }, { op: "draw", n: 2 }]), up: e([{ op: "heal", n: 8 }, { op: "draw", n: 3 }]) }),
  card({ id: "wound", name: "상처", type: "skill", rarity: "common", cost: 1, costUp: 1, target: "self", text: "소진. 아무 일도 없다", textUp: "소진", exhaust: true, effects: e([]), up: e([]) }),
];

export const CARD_MAP = Object.fromEntries(CARDS.map((item) => [item.id, item]));

export function cardById(id: string) {
  return CARD_MAP[id] ?? CARDS[0];
}

const atk = (n: number, hits = 1): Intent => ({ attack: n, hits });

export const ENEMIES: EnemyDef[] = [
  { id: "cat", name: "골목 고양이", hp: 32, act: 1, kind: "normal", pattern: [atk(7), atk(6), { block: 6 }] },
  { id: "pigeon", name: "비둘기", hp: 22, act: 1, kind: "normal", pattern: [atk(4, 2), { attack: 5, weak: 1 }] },
  { id: "thug", name: "불량배", hp: 46, act: 1, kind: "normal", pattern: [atk(9), atk(12), { attack: 8, weak: 1 }] },
  { id: "drunk", name: "취객", hp: 40, act: 1, kind: "normal", pattern: [atk(10), { block: 8 }, { attack: 6, poison: 2 }] },
  { id: "dog", name: "들개", hp: 36, act: 1, kind: "normal", pattern: [atk(8), atk(8), atk(15)] },
  { id: "collector", name: "수금원", hp: 64, act: 1, kind: "elite", pattern: [atk(13), { block: 12 }, { attack: 11, vuln: 1 }] },
  { id: "watch", name: "암실 경비", hp: 72, act: 1, kind: "elite", pattern: [atk(10), { strength: 2 }, atk(16)] },
  { id: "developer", name: "붉은 현상가", hp: 128, act: 1, kind: "boss", pattern: [atk(11), atk(8, 2), { block: 12 }], phase2: [{ attack: 8, poison: 3 }, atk(18), { block: 14, strength: 1 }] },
  { id: "neon", name: "네온 깡패", hp: 58, act: 2, kind: "normal", pattern: [atk(12), { attack: 9, vuln: 1 }, atk(14)] },
  { id: "jar", name: "술독 괴물", hp: 74, act: 2, kind: "normal", pattern: [{ block: 14 }, atk(16), atk(11)] },
  { id: "ghost", name: "필름 귀신", hp: 48, act: 2, kind: "normal", pattern: [{ attack: 7, poison: 3 }, atk(9), { poison: 5 }] },
  { id: "thug2", name: "골목 형님", hp: 66, act: 2, kind: "normal", pattern: [atk(14), { attack: 10, weak: 2 }, atk(12, 2)] },
  { id: "hoarder", name: "수집광", hp: 96, act: 2, kind: "elite", pattern: [atk(16), { block: 16 }, { attack: 13, strength: 2 }] },
  { id: "sentry", name: "옥상 파수", hp: 88, act: 2, kind: "elite", pattern: [atk(15), atk(9, 2), { attack: 18, vuln: 2 }] },
  { id: "guest", name: "골목의 손님", hp: 190, act: 2, kind: "boss", pattern: [atk(14), atk(10, 2), { block: 16 }], phase2: [atk(20), { attack: 12, poison: 4, weak: 1 }, { strength: 3, block: 10 }] },
];

export const ENEMY_MAP = Object.fromEntries(ENEMIES.map((enemy) => [enemy.id, enemy]));

export const RELICS: { id: string; name: string; text: string }[] = [
  { id: "filter", name: "붉은 필터", text: "전투 시작 시 힘 1" },
  { id: "battery", name: "예비 배터리", text: "에너지 최대 +1" },
  { id: "strap", name: "가죽 스트랩", text: "최대 체력 +10" },
  { id: "tongs", name: "인화 집게", text: "첫 턴에 카드 1장 추가" },
  { id: "nuruk", name: "누룩 주머니", text: "전투 시작 시 방어 6. 양조사는 발효 2" },
  { id: "map", name: "골목 지도", text: "전투 골드 +25%" },
  { id: "bell", name: "방울", text: "매 전투 첫 공격 피해 +4" },
  { id: "cup", name: "약주 잔", text: "전투 후 체력 3" },
  { id: "shutter", name: "셔터막", text: "전투 시작 시 방어 6" },
  { id: "venom", name: "독병", text: "공격이 독 1" },
  { id: "canister", name: "빈 필름통", text: "물약 칸 +1" },
  { id: "key", name: "옥상 열쇠", text: "정예 처치 시 골드 +20" },
  { id: "neon", name: "네온 조각", text: "취약을 걸면 1 추가" },
  { id: "wallet", name: "동전 지갑", text: "상점 가격 15% 할인" },
  { id: "bun", name: "호빵", text: "휴식 회복 +8" },
  { id: "ghost", name: "유령 필름", text: "전투당 한 번, 쓰러질 때 체력 1" },
];

export const POTIONS: { id: string; name: string; text: string }[] = [
  { id: "heal", name: "응급 포션", text: "체력 14" },
  { id: "block", name: "막 포션", text: "방어 14" },
  { id: "strength", name: "힘 포션", text: "이번 전투 힘 2" },
  { id: "poison", name: "독 포션", text: "독 6" },
  { id: "fire", name: "폭발 포션", text: "피해 16" },
  { id: "weak", name: "약화 포션", text: "약화 3" },
  { id: "energy", name: "각성 포션", text: "에너지 2" },
  { id: "draw", name: "뽑기 포션", text: "카드 3장" },
];

export const EVENTS: { id: string; title: string; text: string; a: string; b: string }[] = [
  { id: "alley", title: "좁은 골목", text: "지름길은 어둡고, 큰길은 사람 손이 많다.", a: "지름길. 체력 6, 골드 30", b: "큰길. 체력 8 회복" },
  { id: "film", title: "떨어진 필름", text: "아직 젖은 필름이 발에 감긴다.", a: "줍는다. 카드 하나", b: "밟고 간다. 골드 20" },
  { id: "jar", title: "열린 술독", text: "향이 달다. 마시면 몸이 풀리고 머리가 무겁다.", a: "한 잔. 체력 10, 상처 한 장", b: "뚜껑을 닫는다. 방어 유물 없음, 골드 15" },
  { id: "cat", title: "처마 위 고양이", text: "생선을 원하는 눈이 반짝인다.", a: "골드 25를 준다. 체력 12", b: "그냥 지나간다" },
  { id: "neon", title: "깜빡이는 간판", text: "네온이 세 번 깜빡이면 골목이 잠깐 다른 밤이 된다.", a: "바라본다. 무작위 카드 강화", b: "눈을 가린다. 최대 체력 4" },
  { id: "debt", title: "외상 장부", text: "당신의 이름이 적혀 있다. 잉크가 마르지 않았다.", a: "값을 치른다. 골드 40, 힘의 기억", b: "장부를 찢는다. 체력 8, 골드 25" },
  { id: "shrine", title: "골목 제단", text: "막걸리 한 사발이 올려져 있다.", a: "올린다. 물약 하나", b: "마신다. 체력 9" },
  { id: "camera", title: "주인 없는 카메라", text: "셔터가 반쯤 눌려 있다.", a: "찍는다. 희귀 카드", b: "필름을 뺀다. 골드 35" },
];

export const KEYWORDS: { name: string; text: string }[] = [
  { name: "피해", text: "적의 방어를 깎고 남은 만큼 체력을 줄입니다. 힘이 더해지고, 약화면 25% 줄어듭니다." },
  { name: "방어", text: "이번 적 턴의 공격을 막습니다. 내 턴이 시작되면 사라집니다. 민첩만큼 더 얻습니다." },
  { name: "힘", text: "공격 피해가 이 수치만큼 늘어납니다." },
  { name: "민첩", text: "방어를 얻을 때마다 이 수치만큼 더 얻습니다." },
  { name: "취약", text: "받는 공격 피해가 50% 늘어납니다. 턴이 끝나면 1 줄어듭니다." },
  { name: "약화", text: "주는 공격 피해가 25% 줄어듭니다. 턴이 끝나면 1 줄어듭니다." },
  { name: "독", text: "턴이 시작될 때 방어를 무시하고 피해를 받은 뒤 1 줄어듭니다." },
  { name: "가시", text: "공격으로 피해를 주면 공격한 쪽도 이 수치만큼 피해를 받습니다." },
  { name: "노출", text: "현상사 전용. 3이 되면 다음 공격 피해가 8 늘어나고 노출을 3 소모합니다." },
  { name: "발효", text: "양조사 전용. 내 턴이 시작될 때 맨 앞 적에게 발효만큼 피해를 주고 1 줄어듭니다." },
  { name: "소진", text: "사용한 카드가 버린 더미가 아니라 이번 전투에서 사라집니다." },
  { name: "승천", text: "이긴 횟수만큼 어려워집니다. 적의 체력과 공격, 시작 골드, 휴식이 달라집니다." },
];

export const CHARACTERS: {
  id: CharacterId;
  name: string;
  blurb: string;
  mechanic: string;
  max: number;
  deck: string[];
}[] = [
  {
    id: "photo",
    name: "현상사",
    blurb: "노출을 모아 한 방을 키웁니다.",
    mechanic: "공격 카드는 노출 1. 노출 3이면 그 공격이 8 더 셉니다.",
    max: 72,
    deck: ["strike", "strike", "strike", "strike", "guard", "guard", "guard", "guard", "meter", "slice"],
  },
  {
    id: "brew",
    name: "양조사",
    blurb: "발효가 익으면 독 없이 데미지가 됩니다.",
    mechanic: "턴이 시작될 때 발효만큼 피해를 주고 발효가 1 줄어듭니다.",
    max: 80,
    deck: ["strike", "strike", "strike", "guard", "guard", "guard", "guard", "guard", "mash", "warmJar"],
  },
  {
    id: "cat",
    name: "골목냥",
    blurb: "첫 공격마다 카드를 한 장 더 봅니다.",
    mechanic: "매 턴 첫 공격 후 카드 1장을 뽑습니다. 체력은 낮습니다.",
    max: 64,
    deck: ["scratch", "scratch", "scratch", "scratch", "scratch", "curl", "curl", "curl", "curl", "pounce"],
  },
];

export function cardsFor(character: CharacterId) {
  return CARDS.filter((item) => item.id !== "wound" && (!item.character || item.character === character));
}

export function enemiesFor(act: 1 | 2, kind: EnemyDef["kind"]) {
  return ENEMIES.filter((enemy) => enemy.kind === kind && (enemy.act === act || enemy.act === "both"));
}

export const NODE_LABEL: Record<string, string> = {
  battle: "전투",
  elite: "정예",
  rest: "휴식",
  shop: "상점",
  event: "사건",
  treasure: "보물",
  boss: "우두머리",
};
