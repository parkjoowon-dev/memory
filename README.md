# 메모리 (memory.lvup.kr)

범용 암기 앱. 외울 것을 **앞면 ↔ 뒷면 카드 세트**로 만들고, 넘기기(알면 위·모르면 아래)·퀴즈·모의시험으로 외운다.
카드는 텍스트로 넣는다(한 줄에 한 장, `사과 - apple`). 단어장을 사진으로 찍으면 AI(Claude)가 **글자만 텍스트로 옮겨** 준다.
[parkjoowon-dev/memory](https://github.com/parkjoowon-dev/memory)의 한자 앱을 참고해 Next.js 하나로 새로 만들었다.

## 기능

| 화면 | 내용 |
|---|---|
| `/` | 내 세트(진도) · 공개 세트 |
| `/login` | Google 로그인 (보조: 이메일 로그인 링크) — Supabase Auth |
| `/new`, `/d/[id]/edit` | 세트 만들기·편집. 텍스트 칸에 붙여 넣거나, 사진(한 번에 5장)을 찍으면 글자가 텍스트로 들어온다 → 확인·수정 → 카드로 추가 → 저장 |
| `/d/[id]` | 세트 홈: 진도, 모드(넘기기·퀴즈·시험·오답), 오답 노트, 카드 목록, 공유 |
| `/d/[id]/swipe` | **넘기기**: 알면 위로, 모르면 아래로. 모르는 카드만 모아 복습 라운드를 다 알 때까지 반복. 탭 = 뒤집기, ↑/↓/스페이스 |
| `/d/[id]/quiz` | 4지선다 10문제 (앞→뒤 / 뒤→앞 / 섞어서), `?wrong=1` 은 오답만 |
| `/d/[id]/exam` | 문항 수·제한 시간·방향을 골라 보는 모의시험, 성적표, 지난 성적 그래프 |

- **발음 듣기(🔊)**: 기기 내장 음성(Web Speech API)으로 읽는다. 키·비용 없음, 모바일(iOS·안드로이드)에서 품질이 괜찮다.
  세트마다 앞면·뒷면 언어(자동/읽지 않음/한국어/영어…)를 고른다. 자동은 한글→한국어, 알파벳→영어, 가나→일본어, 한자만 있으면 읽지 않음.
  넘기기에는 "자동 읽기"(새 카드 앞면, 뒤집으면 뒷면)가 있다. 음성 엔진이 없는 브라우저에선 🔊 를 숨긴다.
- 세트는 로그인한 사용자만 만든다. **공개** 세트는 링크만 있으면 로그인 없이도 게임할 수 있다(기록은 로그인했을 때만 저장).
- AI는 **사진 → 텍스트(OCR)에만** 쓴다. 보이는 글을 줄마다 그대로 옮기고(표의 칸은 ` - `로 잇는다), 고치거나 채우지 않는다.
  텍스트를 카드로 나누는 것은 규칙(`src/lib/parse.ts`: 탭, ` - `, `:`, `=`, `→` 등, 또는 두 줄씩)이 한다.
- 사진 읽기는 사용자당 하루 `AI_DAILY_LIMIT`회(기본 20)로 제한한다. 실패하면 횟수를 돌려준다.
- 모델은 `claude-opus-5-5`(effort `low`), 구조화 출력(zod). 정책 거절 시 서버 쪽 폴백(`fallbacks: "default"`)이 켜져 있다.

## DB

Supabase Postgres에 `DATABASE_SCHEMA`(예: `memory_schema`) 스키마를 만들고 그 안에 테이블을 둔다.
앱이 처음 DB에 접속할 때 `create ... if not exists`로 자동 생성한다(`db/schema.sql`과 같다). 기존 한자 테이블은 건드리지 않는다.

| 테이블 | 내용 |
|---|---|
| `decks` | 세트 (owner_id = Supabase `auth.users.id`) |
| `cards` | 앞면·뒷면·메모·순서 |
| `card_progress` | 사용자별 카드 기록 (외움, 맞힘/틀림 횟수, 마지막 결과) |
| `results` | 시험·게임 점수 |
| `ai_usage` | 하루 AI 사용 횟수 |

앱 서버만 postgres 계정으로 접근한다. 테이블에는 RLS를 켜고 정책을 두지 않아 anon 키(REST)로는 읽을 수 없다.

## Supabase 설정

### Google 로그인 켜기

1. [Google Cloud Console](https://console.cloud.google.com/) → API 및 서비스
   - OAuth 동의 화면: 외부(External), 앱 이름 "메모리", 지원 이메일. 범위는 기본(email, profile, openid)만.
     테스트 상태에서는 등록한 테스트 사용자만 로그인되므로 **앱 게시(프로덕션)** 로 바꾼다.
   - 사용자 인증 정보 → OAuth 클라이언트 ID 만들기 → 웹 애플리케이션
     - 승인된 JavaScript 원본: `https://memory.lvup.kr` (개발용 `http://localhost:3000`)
     - 승인된 리디렉션 URI: `https://<project-ref>.supabase.co/auth/v1/callback` ← 앱 주소가 아니라 **Supabase** 주소
2. Supabase → Authentication → Sign In / Providers → Google 켜기 → 위 클라이언트 ID·보안 비밀 붙여 넣기 → 저장
3. Supabase → Authentication → URL Configuration
   - Site URL: `https://memory.lvup.kr`
   - Redirect URLs: `https://memory.lvup.kr/auth/callback`, 개발용 `http://localhost:3000/auth/callback`

로그인 흐름: 앱 → Google → Supabase(`/auth/v1/callback`) → 앱(`/auth/callback`, 세션 쿠키 발급).

### 이메일 로그인 (보조)

Email provider는 기본으로 켜져 있다. 기본 메일 발송은 시간당 몇 통으로 제한되므로 많이 쓰려면 Authentication → SMTP를 연결한다.

### 참고

무료 플랜은 오래 안 쓰면 프로젝트가 **일시 중지(pause)**된다. 중지되면 DB 접속이 `tenant/user ... not found`로 실패한다.

## 환경 변수

`.env.example` 참고. `NEXT_PUBLIC_*`는 **빌드할 때** 브라우저 코드에 들어가므로 바꾸면 다시 빌드해야 한다.

## 개발

```bash
npm install
cp .env.example .env.local   # 값 채우기
npm run dev
```

## 배포 (Vercel)

Vercel 프로젝트 `memory` (리전 `icn1` 서울 — Supabase 와 같은 지역).

- 환경 변수는 Vercel 프로젝트 설정에 넣는다(`.env.example` 의 항목). `NEXT_PUBLIC_*` 는 빌드할 때 들어가므로 바꾸면 다시 배포.
- GitHub 저장소(`parkjoowon-dev/memory`)가 Vercel 프로젝트에 연결돼 있어 `main` 에 push 하면 자동 배포된다. 수동으로는 `vercel deploy --prod`.
- 서버리스 주의점(코드에 반영됨)
  - 함수 요청 한도 4.5MB → 사진은 한 장씩 보낸다.
  - DB 연결은 함수 인스턴스당 1개. 함수가 얼었다 깨어나면 끊긴 소켓에서 쿼리가 멈추므로, 15초 넘게 안 쓴 연결은 새로 만든다(`src/lib/db.ts`).
  - 테이블은 최신 칼럼이 없을 때만 만든다(매 콜드스타트마다 DDL 로 테이블을 잠그지 않게).

### 도메인 (Cloudflare, lvup.kr)

Vercel 프로젝트 → Settings → Domains 에 `memory.lvup.kr` 추가 → Cloudflare DNS 에 Vercel 이 알려 주는 `CNAME memory → …vercel-dns…` 를
**DNS only(회색 구름)** 로 넣는다. 인증서는 Vercel 이 발급한다.
