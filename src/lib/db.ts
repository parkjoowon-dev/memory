import "server-only";
import postgres from "postgres";
import { schemaSql } from "./schema";

const globalForDb = globalThis as unknown as { sql?: postgres.Sql; schemaReady?: Promise<void>; lastUsed?: number };

/**
 * 서버리스(Vercel)는 응답 뒤 함수를 얼려 두었다가 다음 요청에 깨운다. 그동안 DB 소켓은 끊겨 있는데
 * 클라이언트는 모른 채 쿼리를 보내고 영원히 기다린다(실제로 300초 타임아웃 발생).
 * 마지막 사용 뒤 이만큼 지났으면 연결을 새로 만든다.
 */
const STALE_MS = 15_000;

/**
 * DATABASE_URL 은 둘 중 하나:
 *  - 전체 주소: postgresql://user:pass@host:6543/postgres
 *  - 호스트만: host:6543  → DATABASE_USER / DATABASE_PASSWORD / DATABASE_NAME(기본 postgres) 를 함께 쓴다
 */
export function resolveDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.DATABASE_URL?.trim();
  if (!raw) throw new Error("DATABASE_URL 환경 변수가 없습니다.");
  if (/^postgres(ql)?:\/\//.test(raw)) return raw;
  const user = env.DATABASE_USER;
  const pass = env.DATABASE_PASSWORD;
  if (!user || !pass) {
    throw new Error("DATABASE_URL 에 계정이 없으면 DATABASE_USER / DATABASE_PASSWORD 가 필요합니다.");
  }
  const host = raw.replace(/\/.*$/, "");
  const name = env.DATABASE_NAME || "postgres";
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}/${name}`;
}

export const SCHEMA = process.env.DATABASE_SCHEMA || "memory";
if (!/^[a-z_][a-z0-9_]*$/.test(SCHEMA)) {
  throw new Error(`DATABASE_SCHEMA 값이 올바르지 않습니다(소문자·숫자·_): ${SCHEMA}`);
}

function createClient() {
  const url = resolveDatabaseUrl();
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, {
    // 서버리스는 인스턴스마다 연결이 생기므로 적게
    max: process.env.VERCEL ? 3 : 5,
    // Supabase 풀러(Supavisor, transaction 모드)는 한 연결에 쿼리를 겹쳐 보내면(파이프라이닝) 멈춘다.
    // 실측: 연결 1개 + 동시 쿼리 4개 → 첫 묶음부터 10초 넘게 응답 없음. 한 번에 하나씩만 보낸다.
    max_pipeline: 1,
    idle_timeout: process.env.VERCEL ? 10 : 20,
    connect_timeout: 10,
    // Supabase 풀러(pgbouncer, 6543 포트)는 prepared statement를 지원하지 않는다.
    prepare: false,
    ssl: local ? false : "require",
    onnotice: () => {},
  });
}

/** 최신 스키마(마지막에 추가한 칼럼)가 이미 있으면 DDL 을 건너뛴다 */
async function ensureSchema(sql: postgres.Sql) {
  const latest = (q: postgres.Sql | postgres.TransactionSql) => q<{ ok: boolean }[]>`
    select exists (
      select 1 from information_schema.columns
      where table_schema = ${SCHEMA} and table_name = 'card_progress' and column_name = 'due_date'
    ) as ok`;
  const [r] = await latest(sql);
  if (r?.ok) return;
  // 배포 직후 여러 인스턴스가 동시에 DDL 을 돌리면 서로 테이블 잠금을 기다리다 타임아웃 난다.
  // 트랜잭션 잠금으로 한 곳만 돌리고, 나머지는 기다린 뒤 다시 확인해서 건너뛴다.
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${"memory-schema:" + SCHEMA}))`;
    const [again] = await latest(tx);
    if (!again?.ok) await tx.unsafe(schemaSql(SCHEMA));
  });
}

/** 처음 쓸 때 테이블이 없으면 만든다 (create ... if not exists 라 여러 번 돌아도 안전) */
export async function db(): Promise<postgres.Sql> {
  const now = Date.now();
  if (globalForDb.sql && globalForDb.lastUsed && now - globalForDb.lastUsed > STALE_MS) {
    // 끊겼을 수 있는 연결은 기다리지 않고 버린다
    const old = globalForDb.sql;
    globalForDb.sql = undefined;
    // 다른 요청이 아직 쓰는 중일 수 있으니 바로 끊지 않고, 진행 중인 쿼리는 마치게 한 뒤 닫는다
    // (끊긴 소켓이면 10초 뒤 강제로 닫힌다)
    old.end({ timeout: 10 }).catch(() => {});
  }
  globalForDb.lastUsed = now;
  if (!globalForDb.sql) globalForDb.sql = createClient();
  const sql = globalForDb.sql;
  globalForDb.schemaReady ??= ensureSchema(sql).then(
    () => undefined,
    (e) => {
      globalForDb.schemaReady = undefined;
      throw e;
    },
  );
  await globalForDb.schemaReady;
  return sql;
}
