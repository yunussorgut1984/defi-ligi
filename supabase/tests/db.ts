/// <reference types="node" />
/**
 * Veritabanı testleri için yardımcılar: migration'ları gömülü Postgres'te (PGlite) çalıştırır.
 * Supabase'e özgü parçalar (auth şeması, roller) burada taklit edilir; pg_cron/realtime migration'ı atlanır.
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = join(__dirname, '..', 'migrations');

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  -- Supabase Auth kayıtları bu rolle yazar (süper kullanıcı değildir).
  create role supabase_auth_admin nologin;
  grant usage on schema auth to supabase_auth_admin;
  grant all on auth.users to supabase_auth_admin;
`;

export type Db = PGlite;

export async function createDb(): Promise<Db> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && !f.includes('cron')).sort();
  for (const f of files) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));
    } catch (e) {
      throw new Error(`Migration hatası (${f}): ${(e as Error).message}`);
    }
  }
  return db;
}

/** Testte "şu an"ı sabitler (private.now()). ISO, İstanbul saatiyle: '2026-12-02 12:00'. */
export async function setNow(db: Db, istanbul: string) {
  await db.query(`select set_config('app.now', $1, false)`, [`${istanbul}+03`]);
}

/** Sonraki çağrılar bu kullanıcı adına yapılır. aal2 = iki aşamalı giriş yapılmış. */
export async function actAs(db: Db, userId: string | null, aal: 'aal1' | 'aal2' = 'aal2') {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    userId ? JSON.stringify({ sub: userId, aal }) : '',
  ]);
}

/** auth.users'a kullanıcı ekler (kayıt) → tetikleyici oyuncu kaydını açar. Döner: { userId, playerId }. */
export async function signUp(db: Db, email: string, fullName: string, phone?: string) {
  const u = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ full_name: fullName, phone, kvkk_version: 'v1' })],
  );
  const userId = u.rows[0].id;
  const p = await db.query<{ id: string }>(`select id from public.players where user_id = $1`, [userId]);
  return { userId, playerId: p.rows[0].id };
}

/** İlk yöneticiyi oluşturur (canlıda bu adım SQL ile bir kez yapılır). */
export async function createAdmin(db: Db) {
  const a = await signUp(db, 'yonetici@test.local', 'Yönetici');
  await db.query(`update public.players set role = 'admin', status = 'yonetici' where id = $1`, [a.playerId]);
  return a;
}

export interface Ladder {
  admin: { userId: string; playerId: string };
  /** players[r] = r. sıradaki oyuncu (1 tabanlı; players[0] kullanılmaz) */
  players: Array<{ userId: string; playerId: string }>;
}

/** n oyunculu lig kurar: herkes kayıt olur, yönetici sırayla onaylar. */
export async function seedLadder(db: Db, n: number): Promise<Ladder> {
  const admin = await createAdmin(db);
  const players: Ladder['players'] = [{ userId: '', playerId: '' }];
  for (let i = 1; i <= n; i++) players.push(await signUp(db, `p${i}@test.local`, `Oyuncu ${i}`, `555000${i}`));
  await actAs(db, admin.userId);
  for (let i = 1; i <= n; i++) await db.query(`select public.admin_approve_player($1)`, [players[i].playerId]);
  await actAs(db, null);
  return { admin, players };
}

export async function rankOf(db: Db, playerId: string): Promise<number | null> {
  const r = await db.query<{ rank: number | null }>(`select rank from public.players where id = $1`, [playerId]);
  return r.rows[0].rank;
}

export async function statusOf(db: Db, playerId: string): Promise<string> {
  const r = await db.query<{ status: string }>(`select status::text from public.players where id = $1`, [playerId]);
  return r.rows[0].status;
}

export async function challengeRow(db: Db, id: string) {
  const r = await db.query<Record<string, unknown>>(`select *, status::text as status, result_type::text as result_type from public.challenges where id = $1`, [id]);
  return r.rows[0];
}

/** RPC çağırır; hata olursa hint kodunu fırlatır (ör. 'too_far'). */
export async function rpc<T = unknown>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  try {
    const r = await db.query<Record<string, unknown>>(sql, params);
    const row = r.rows[0];
    return (row ? Object.values(row)[0] : undefined) as T;
  } catch (e) {
    const err = e as { hint?: string; message: string };
    throw new Error(err.hint ?? err.message);
  }
}
