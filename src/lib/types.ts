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
