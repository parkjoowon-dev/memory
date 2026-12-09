export interface Card {
  id: string;
  front: string; // 문제 / 단어 / 용어
  back: string; // 답 / 뜻 / 설명
  note: string; // 예문·보충 (선택)
  position: number;
}

export interface CardInput {
  id?: string;
  front: string;
  back: string;
  note?: string;
}

export interface DeckMeta {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  frontLabel: string; // 예: 단어, 한자, 질문
  backLabel: string; // 예: 뜻, 훈음, 답
  frontLang: string; // 발음 듣기 언어: auto | none | ko-KR | en-US ...
  backLang: string;
  isPublic: boolean;
  categoryId: string | null;
  studyDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface DeckSummary extends DeckMeta {
  cardCount: number;
  knownCount: number; // 로그인 사용자 기준
}

export interface Progress {
  cardId: string;
  known: boolean;
  correctCount: number;
  wrongCount: number;
  lastCorrect: boolean | null;
  updatedAt: string;
}

export interface DeckDetail extends DeckMeta {
  cards: Card[];
  progress: Progress[]; // 로그인하지 않았으면 []
  isOwner: boolean;
  categoryPath: Category[]; // 주인에게만 (위 → 아래)
}

/** 오늘의 학습에 나오는 카드 한 장 */
export interface ReviewCard {
  id: string;
  front: string;
  back: string;
  note: string;
  deckId: string;
  deckTitle: string;
  frontLabel: string;
  backLabel: string;
  frontLang: string;
  backLang: string;
  box: number; // 0 = 새 카드
  isNew: boolean;
}

export interface TodayStats {
  due: number; // 오늘 복습할 카드 (새 카드 제외)
  newToday: number; // 오늘 나올 새 카드
  newIntroduced: number; // 오늘 이미 시작한 새 카드
  streak: number; // 연속 학습일
  todayReviews: number;
  todayCorrect: number;
}

export interface TodayResponse {
  cards: ReviewCard[];
  /** 4지선다 보기를 만들 같은 세트의 다른 카드들 */
  pools: Record<string, { id: string; front: string; back: string }[]>;
  stats: TodayStats;
}

export interface StatsResponse {
  days: { day: string; reviews: number; correct: number }[]; // 최근 30일
  streak: number;
  bestStreak: number;
  boxes: Record<string, number>; // "0".."5" → 장 수
  upcoming: { day: string; count: number }[]; // 앞으로 7일 복습 예정
  totalCards: number;
  totalReviews: number;
}

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
}

export interface DeckInput {
  title: string;
  description?: string;
  frontLabel?: string;
  frontLang?: string;
  backLang?: string;
  backLabel?: string;
  isPublic?: boolean;
  categoryId?: string | null;
  studyDate?: string;
  cards: CardInput[];
}

export interface ResultRecord {
  kind: "exam";
  score: number;
  total: number;
  correct: number;
  seconds: number;
  moves: number;
  createdAt: string;
}

export type ProgressEvent =
  | { cardId: string; type: "known"; value: boolean }
  | { cardId: string; type: "answer"; correct: boolean }
  | { cardId: string; type: "clear" };
