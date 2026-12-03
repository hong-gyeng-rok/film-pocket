export type Choice = {
  label: string;
  to: string;
  set?: string;
  if?: string;
  unless?: string;
};

export type StoryNode = {
  id: string;
  text: string;
  choices?: Choice[];
  ending?: { id: string; title: string; tone: string };
};

export const STORY: StoryNode[] = [
  {
    id: "alley",
    text: "비 그친 골목은 네온이 꺼진 채로 반짝인다. 끝집 사진관만 암실 등이 빨갛다. 삼 주 전 사라진 이서의 마지막 문자. “현상하지 마. 근데 꼭 봐.”",
    choices: [
      { label: "사진관 문을 민다", to: "door" },
      { label: "편의점부터 들른다", to: "store" },
    ],
  },
  {
    id: "store",
    text: "알바가 봉지를 내민다. “이서가 어제 맡기고 뛰쳐나갔어요. 당신한테 주라던데요. 얼굴이 필름보다 하얘서, 저는 안 열었어요.”",
    choices: [
      { label: "봉지를 받는다", to: "door", set: "key" },
      { label: "받지 않고 사진관으로", to: "door" },
    ],
  },
  {
    id: "door",
    text: "종은 울리지 않는다. 아세트산 냄새. 카운터 노트에는 손님 이름이 없고, 시간만 적혀 있다. 전부 오늘 밤 11시.",
    choices: [
      { label: "노트를 읽어 내려간다", to: "note", set: "note" },
      { label: "바로 암실로 내려간다", to: "darkroom" },
      { label: "문을 닫고 골목으로", to: "end-leave" },
    ],
  },
  {
    id: "note",
    text: "이서의 글씨다. “찍히지 않은 사람을 찾는 손님들이 있어. 우리는 그 빈자리를 찍어 왔어. 네가 찍힌 장은 따로 빼 뒀어. 보지 마. 근데 네가 아니면 안 돼.”",
    choices: [
      { label: "암실로 내려간다", to: "darkroom" },
      { label: "노트를 덮고 나간다", to: "end-leave" },
    ],
  },
  {
    id: "darkroom",
    text: "건조대에 젖은 인화지가 두 장. 하나는 텅 빈 골목. 하나는 네가 서 있던 자리인데, 사람 대신 그림자만 길다. 3번 서랍이 빨갛게 젖어 있다.",
    choices: [
      { label: "열쇠로 3번 서랍을 연다", to: "drawer", if: "key" },
      { label: "서랍은 잠겨 있다", to: "locked", unless: "key" },
      { label: "젖은 사진을 들고 나간다", to: "end-wet" },
    ],
  },
  {
    id: "locked",
    text: "자물쇠는 작다. 힘으로는 열릴 것 같고, 열리면 안 될 것 같기도 하다. 위층에서는 물 떨어지는 소리만 난다.",
    choices: [
      { label: "편의점으로 돌아가 봉지를 찾는다", to: "store", unless: "key" },
      { label: "드라이버로 비튼다", to: "end-flash" },
      { label: "암실에 남아 등만 바라본다", to: "stay" },
    ],
  },
  {
    id: "drawer",
    text: "사진 속은 십 년 전 골목이다. 어린 너와 이서. 그런데 네 어깨에 오늘 밤의 젖은 자국이 있다. 뒷면. “옥상. 혼자 와. 손님은 사진을 따라와.”",
    choices: [
      { label: "옥상으로 올라간다", to: "roof" },
      { label: "사진을 확대기 아래에서 태운다", to: "end-ash" },
    ],
  },
  {
    id: "roof",
    text: "이서가 난간에 앉아 있다. 살아 있다. 지쳐 있다. “널 찍지 않았어. 네가 먼저 찍혔어. 그 장은 보면 그 밤으로 끌려가. 난 그래서 숨었어.”",
    choices: [
      { label: "같이 필름을 폐기하자고 한다", to: "end-together" },
      { label: "왜 문자 한 통이냐고 묻는다", to: "quarrel" },
      { label: "사진을 이서 손에 돌려준다", to: "end-return" },
    ],
  },
  {
    id: "quarrel",
    text: "“네가 암실에 오면 손님도 와. 그래서 늦었어.” 말이 끝나기 전에 계단이 운다. 한 단씩, 물기 없이.",
    choices: [
      { label: "이서의 손목을 잡고 뛴다", to: "end-run" },
      { label: "계단 쪽을 향해 선다", to: "end-guest" },
    ],
  },
  {
    id: "stay",
    text: "빨간 등 아래서 기다린다. 빈 인화지에 얼굴이 떠오른다. 눈이 먼저고, 입은 아직이다. 너는 그 입이 네 이름을 알기 전에 정해야 한다.",
    choices: [
      { label: "암실 등을 끈다", to: "end-blackout" },
      { label: "다 떠오를 때까지 본다", to: "end-watched" },
    ],
  },
  {
    id: "end-together",
    ending: { id: "together", title: "함께 폐기", tone: "따뜻한 엔딩" },
    text: "둘은 필름을 통째로 담그지 않고 가위로 잘게 썬다. 아침 골목은 평범하게 젖어 있다. 이서가 말한다. “오늘은 찍지 말자.” 너는 카메라를 주머니에 넣는다.",
  },
  {
    id: "end-leave",
    ending: { id: "leave", title: "문을 닫음", tone: "미련이 남는 엔딩" },
    text: "골목을 벗어나자 빨간 등이 꺼진다. 문자는 여전히 읽음으로 남아 있다. 다음 비 오는 밤, 너는 우산을 들고도 그 골목은 피한다.",
  },
  {
    id: "end-wet",
    ending: { id: "wet", title: "젖은 사진", tone: "이상한 엔딩" },
    text: "집에 말린 사진의 배경이 네 방으로 바뀌어 있다. 창밖에 골목이 있다. 이서의 문자가 하나 더 온다. “거기 있지 마.”",
  },
  {
    id: "end-flash",
    ending: { id: "flash", title: "강제 현상", tone: "나쁜 엔딩" },
    text: "서랍이 열리며 플래시가 터진다. 눈이 돌아온 자리에는 암실이 없고, 인화지 특유의 매끈한 흰빛만 있다. 누군가 너를 집게로 집어 건조대에 건다.",
  },
  {
    id: "end-ash",
    ending: { id: "ash", title: "재", tone: "쓴 엔딩" },
    text: "불은 작고, 냄새는 달다. 재 속에서 이서의 목소리가 한 줄 탄다. “그건 네 몫이었어.” 옥상 문은 이미 잠겨 있다.",
  },
  {
    id: "end-return",
    ending: { id: "return", title: "되돌려 줌", tone: "고요한 엔딩" },
    text: "이서가 사진을 받자 젖은 자국이 마른다. 다음날 문자함에는 그 밤의 문자가 없다. 편의점 알바만 너를 알아보고, 봉지 이야기는 하지 않는다.",
  },
  {
    id: "end-run",
    ending: { id: "run", title: "골목 밖", tone: "달아난 엔딩" },
    text: "둘이 뛰자 비가 다시 온다. 손님의 발소리는 골목 입구에서 멈춘다. 이서가 웃는다. “오늘은 현상하지 말자. 진짜로.”",
  },
  {
    id: "end-guest",
    ending: { id: "guest", title: "한 컷", tone: "위험한 엔딩" },
    text: "올라온 것은 얼굴이 없는 카메라다. 셔터가 너를 측광한다. 이서가 눈을 감는다. “한 컷만 주면 풀어 준대.” 너는 고개만 끄덕인다. 플래시.",
  },
  {
    id: "end-blackout",
    ending: { id: "blackout", title: "등 끔", tone: "중립 엔딩" },
    text: "등을 끄자 떠오르던 얼굴이 정착되지 못하고 흘러내린다. 아침의 사진관은 폐업 종이가 붙어 있다. 글씨는 이서 것이 아니다. 네 것이다.",
  },
  {
    id: "end-watched",
    ending: { id: "watched", title: "바라봄", tone: "삼켜진 엔딩" },
    text: "입이 완성되자 네가 인화지 안에 있다. 밖에서는 이서가 집게를 들고 멈칫한다. 너는 유리 같은 표면 너머로, 찍지 말라고 말없이 외친다.",
  },
];

export function findNode(id: string) {
  return STORY.find((node) => node.id === id) ?? STORY[0];
}
