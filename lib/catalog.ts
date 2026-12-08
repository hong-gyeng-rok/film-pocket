import type { CategoryId, GameMeta } from "@/lib/types";

export const CATEGORIES: { id: CategoryId; name: string }[] = [
  { id: "arcade", name: "아케이드" },
  { id: "puzzle", name: "퍼즐" },
  { id: "story", name: "이야기" },
  { id: "cards", name: "카드" },
  { id: "tycoon", name: "타이쿤" },
  { id: "collect", name: "수집" },
  { id: "mission", name: "미션" },
];

export const GAMES: GameMeta[] = [
  { slug: "flappy", name: "탭플라이", emoji: "🎞️", category: "arcade", track: "high", scroll: false, reset: "round", hint: "탭해서 셔터를 띄우세요" },
  { slug: "stack", name: "쌓기", emoji: "🧱", category: "arcade", track: "high", scroll: false, reset: "round", hint: "막대가 겹칠 때 탭" },
  { slug: "2048", name: "2048", emoji: "🔢", category: "arcade", track: "high", scroll: false, reset: "round", hint: "밀어서 같은 수를 합치세요" },
  { slug: "runner", name: "세 갈래", emoji: "🏃", category: "arcade", track: "high", scroll: false, reset: "round", hint: "좌우로 피하고, 위로 점프" },
  { slug: "snake", name: "뱀", emoji: "🐍", category: "arcade", track: "high", scroll: false, reset: "round", hint: "스와이프해서 방향을 바꾸세요" },
  { slug: "breakout", name: "벽돌깨기", emoji: "🏓", category: "arcade", track: "high", scroll: false, reset: "round", hint: "패들을 드래그하세요" },
  { slug: "ballz", name: "구슬탄", emoji: "🟠", category: "arcade", track: "high", scroll: false, reset: "round", hint: "끌어 조준하고 손을 떼면 발사" },
  { slug: "catch", name: "과일받기", emoji: "🍑", category: "arcade", track: "high", scroll: false, reset: "round", hint: "바구니를 드래그해 받으세요" },
  { slug: "merge", name: "과일합체", emoji: "🍉", category: "arcade", track: "high", scroll: false, reset: "round", hint: "끌어 조준하고 손을 떼면 재료가 떨어져요" },
  { slug: "blocks", name: "블록팡", emoji: "🧩", category: "arcade", track: "high", scroll: false, reset: "round", hint: "조각을 끌어 놓고 줄과 칸을 지우세요" },
  { slug: "mines", name: "지뢰찾기", emoji: "💣", category: "arcade", track: "low", scroll: false, reset: "round", hint: "탭하면 열고, 길게 누르면 깃발" },
  { slug: "survivor", name: "서바이버", emoji: "💠", category: "arcade", track: "high", scroll: false, reset: "round", hint: "왼쪽 스틱으로 이동. 무기는 자동. 오른쪽은 대시와 기술." },
  { slug: "twinstick", name: "트윈스틱 던전", emoji: "🔫", category: "arcade", track: "high", scroll: false, reset: "round", hint: "왼쪽은 이동, 오른쪽 스틱은 조준 사격. 구르기로 피하세요." },
  { slug: "quest", name: "탑다운 액션 RPG", emoji: "🗡️", category: "arcade", track: "high", scroll: false, reset: "keep", hint: "왼쪽 이동, 오른쪽 검·구르기·폭탄. 열쇠와 금이 간 벽을 기억하세요." },
  { slug: "word", name: "단어", emoji: "🔤", category: "puzzle", track: "label", scroll: true, reset: "keep", hint: "다섯 글자 영단어를 여섯 번 안에 맞히세요" },
  { slug: "sudoku", name: "스도쿠", emoji: "🔢", category: "puzzle", track: "label", scroll: true, reset: "keep", hint: "가로·세로·3×3 칸에 1~9를 채우세요" },
  { slug: "nonogram", name: "노노그램", emoji: "🖼️", category: "puzzle", track: "label", scroll: true, reset: "keep", hint: "숫자 힌트를 보고 칸을 칠해 그림을 완성하세요" },
  { slug: "story", name: "붉은 암실", emoji: "📸", category: "story", track: "label", scroll: true, reset: "story", hint: "골목 끝 사진관의 밤" },
  { slug: "d20-dungeon", name: "D20 던전", emoji: "🎲", category: "story", track: "high", scroll: true, reset: "run", hint: "D&D 5e 6대 능력치·숙련·유리/불리·휴식·죽음내성으로 끝없는 던전에 도전하세요" },
  { slug: "battler", name: "카드원정", emoji: "🃏", category: "cards", track: "high", scroll: true, reset: "run", hint: "6개 직업, 보존·소멸·연쇄 콤보로 두 막을 넘는 덱빌딩 원정" },
  { slug: "poker", name: "포커", emoji: "♠️", category: "cards", track: "high", scroll: true, reset: "run", hint: "노리밋 홀덤, 폰 안의 상대와" },
  { slug: "blackjack", name: "블랙잭", emoji: "🂡", category: "cards", track: "high", scroll: true, reset: "run", hint: "히트, 스탠드, 더블, 스플릿. 딜러는 소프트 17에 멈춤" },
  { slug: "gostop", name: "고스톱", emoji: "🎴", category: "cards", track: "high", scroll: true, reset: "run", hint: "맞고 또는 세 명. 광, 띠, 열끗, 피로 점수를 내요" },
  { slug: "scoundrel", name: "카드 던전", emoji: "🂠", category: "cards", track: "high", scroll: true, reset: "round", hint: "검은 카드는 괴물, 다이아는 무기, 하트는 물약. 방 4장 중 3장. 무기는 더 약한 괴물만 이어서." },
  { slug: "mahjong", name: "마작", emoji: "🀄", category: "cards", track: "high", scroll: true, reset: "run", hint: "네 자리 리치, 빈자리는 AI" },
  { slug: "brewery", name: "양조장", emoji: "🍶", category: "tycoon", track: "label", scroll: true, reset: "keep", hint: "막걸리, 약주, 소주를 빚으세요" },
  { slug: "collect", name: "도감", emoji: "🎁", category: "collect", track: "label", scroll: true, reset: "keep", hint: "캡슐과 골목 고양이 셔터" },
  { slug: "bingo", name: "사진빙고", emoji: "🖼️", category: "mission", track: "label", scroll: true, reset: "keep", hint: "오늘의 장면을 카메라로 채우세요" },
];

const bySlug = new Map(GAMES.map((game) => [game.slug, game]));

export function getGame(slug: string) {
  return bySlug.get(slug);
}

export function gamesIn(category: CategoryId) {
  return GAMES.filter((game) => game.category === category);
}
