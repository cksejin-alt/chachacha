// 차수별 가게 종류. price = 1인 보통 금액(원, 대략), dur = 보통 머무는 시간(분)
// kw = 카카오 지도에서 찾을 검색어
window.CCC_TYPES = {
  // 1차 식사
  samgyup:  { g: "food",  label: "삼겹살",     emoji: "🥓", kw: "삼겹살",   price: 22000, dur: 120 },
  galbi:    { g: "food",  label: "갈비",       emoji: "🍖", kw: "갈비",     price: 35000, dur: 120 },
  hanwoo:   { g: "food",  label: "한우",       emoji: "🥩", kw: "한우",     price: 70000, dur: 120 },
  hoe:      { g: "food",  label: "회·해산물",  emoji: "🐟", kw: "횟집",     price: 40000, dur: 120 },
  jokbal:   { g: "food",  label: "족발·보쌈",  emoji: "🍲", kw: "족발",     price: 20000, dur: 100 },
  hansik:   { g: "food",  label: "한정식",     emoji: "🍱", kw: "한정식",   price: 40000, dur: 110 },
  chinese:  { g: "food",  label: "중식",       emoji: "🥟", kw: "중식당",   price: 30000, dur: 100 },
  japanese: { g: "food",  label: "일식",       emoji: "🍣", kw: "일식",     price: 45000, dur: 100 },
  western:  { g: "food",  label: "양식",       emoji: "🍝", kw: "파스타",   price: 30000, dur: 100 },
  chicken:  { g: "food",  label: "치킨",       emoji: "🍗", kw: "치킨",     price: 18000, dur: 90  },
  gopchang: { g: "food",  label: "곱창·막창",  emoji: "🔥", kw: "곱창",     price: 28000, dur: 110 },
  // 2차 술·카페
  pocha:    { g: "drink", label: "포차",       emoji: "🏮", kw: "포차",     price: 18000, dur: 90 },
  izakaya:  { g: "drink", label: "이자카야",   emoji: "🍶", kw: "이자카야", price: 25000, dur: 90 },
  hof:      { g: "drink", label: "호프",       emoji: "🍺", kw: "호프",     price: 15000, dur: 90 },
  makgeolli:{ g: "drink", label: "막걸리·전",  emoji: "🥢", kw: "막걸리",   price: 18000, dur: 90 },
  wine:     { g: "drink", label: "와인바",     emoji: "🍷", kw: "와인바",   price: 35000, dur: 90 },
  cocktail: { g: "drink", label: "칵테일바",   emoji: "🍸", kw: "칵테일바", price: 30000, dur: 80 },
  cafe:     { g: "drink", label: "카페·디저트",emoji: "☕", kw: "카페",     price: 8000,  dur: 60 },
  // 3차 놀거리
  karaoke:  { g: "play",  label: "노래방",     emoji: "🎤", kw: "노래방",       price: 10000, dur: 90 },
  bowling:  { g: "play",  label: "볼링장",     emoji: "🎳", kw: "볼링장",       price: 12000, dur: 70 },
  shooting: { g: "play",  label: "실내사격장", emoji: "🎯", kw: "실내사격장",   price: 20000, dur: 50 },
  arcade:   { g: "play",  label: "오락실",     emoji: "🕹️", kw: "오락실",       price: 10000, dur: 50 },
  billiard: { g: "play",  label: "당구장",     emoji: "🎱", kw: "당구장",       price: 8000,  dur: 70 },
  golf:     { g: "play",  label: "스크린골프", emoji: "⛳", kw: "스크린골프",   price: 30000, dur: 120 },
  darts:    { g: "play",  label: "다트",       emoji: "🎯", kw: "다트",         price: 10000, dur: 60 },
  board:    { g: "play",  label: "보드게임카페",emoji: "🎲", kw: "보드게임카페", price: 8000,  dur: 90 },
  escape:   { g: "play",  label: "방탈출",     emoji: "🔐", kw: "방탈출",       price: 22000, dur: 70 },
  play:     { g: "play",  label: "놀거리",     emoji: "🎯", kw: "놀거리",       price: 12000, dur: 70 } // 새 종류는 맨 뒤에만 (공유 링크가 순서를 씀)
};

window.CCC_GROUPS = {
  food:  { label: "식사", hint: "1차에 좋아요" },
  drink: { label: "술·카페", hint: "2차에 좋아요" },
  play:  { label: "놀거리", hint: "3차에 좋아요" }
};

// 일반 모드 분위기 → 코스
window.CCC_MOODS = [
  { id: "meat",  emoji: "🔥", label: "고기에 소주",   desc: "삼겹살 → 포차 → 노래방",          stops: ["samgyup", "pocha", "karaoke"] },
  { id: "classy",emoji: "🍷", label: "깔끔한 자리",   desc: "한정식 → 와인바",                  stops: ["hansik", "wine"] },
  { id: "light", emoji: "🍺", label: "가볍게 한잔",   desc: "치킨 → 호프",                      stops: ["chicken", "hof"] },
  { id: "fun",   emoji: "🎯", label: "놀고 먹기",     desc: "볼링 → 곱창 → 이자카야",           stops: ["bowling", "gopchang", "izakaya"] },
  { id: "all",   emoji: "🚀", label: "끝까지 달리기", desc: "갈비 → 이자카야 → 노래방 → 오락실", stops: ["galbi", "izakaya", "karaoke", "arcade"] }
];
