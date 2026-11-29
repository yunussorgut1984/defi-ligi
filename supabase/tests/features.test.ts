/** Maç planlama, duyurular ve sezon arşivi testleri. 2 Aralık 2026 Çarşamba. */
import { beforeEach, describe, expect, it } from 'vitest';
import { actAs, createDb, rpc, seedLadder, setNow, type Db, type Ladder } from './db';

let db: Db;
let L: Ladder;
const P = (r: number) => L.players[r];
async function as(rank: number, sql: string, params: unknown[] = []) {
  await actAs(db, P(rank).userId);
  return rpc<string>(db, sql, params);
}
const kinds = async (id: string) =>
  (await db.query<{ kind: string }>(`select kind from public.notifications where player_id = $1 order by id`, [id])).rows.map((r) => r.kind);
const tick = () => db.query(`select private.process_deadlines()`);

beforeEach(async () => {
  db = await createDb();
  await setNow(db, '2026-12-02 12:00');
  L = await seedLadder(db, 10);
  await db.query(`delete from public.notifications`);
}, 60000);

describe('maç planlama', () => {
  async function accepted() {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, true)`, [id]); // son gün 5 Ara Cumartesi
    return id;
  }

  it('öneri → karşı öneri → onay; rakibe bildirim gider', async () => {
    const id = await accepted();
    await as(8, `select public.propose_match_time($1, '2026-12-04 18:00+03', 'Kort 2')`, [id]);
    expect(await kinds(P(5).playerId)).toContain('mac_onerisi');
    await expect(as(8, `select public.accept_match_time($1)`, [id])).rejects.toThrow('own_proposal');
    await as(5, `select public.propose_match_time($1, '2026-12-05 10:00+03', 'Kort 1')`, [id]);
    await as(8, `select public.accept_match_time($1)`, [id]);
    const s = await db.query<{ status: string; court: string }>(`select status, court from public.match_schedules where challenge_id = $1`, [id]);
    expect(s.rows[0]).toEqual({ status: 'onaylandi', court: 'Kort 1' });
    expect(await kinds(P(5).playerId)).toContain('mac_planlandi');
  });

  it('oynama süresinden sonraya ve geçmişe plan yapılamaz', async () => {
    const id = await accepted();
    await expect(as(8, `select public.propose_match_time($1, '2026-12-06 10:00+03')`, [id])).rejects.toThrow('after_deadline');
    await expect(as(8, `select public.propose_match_time($1, '2026-12-01 10:00+03')`, [id])).rejects.toThrow('past_time');
    await expect(as(3, `select public.propose_match_time($1, '2026-12-04 10:00+03')`, [id])).rejects.toThrow('not_found');
  });

  it('planlanan maçtan 2 saat önce iki oyuncuya bir kez hatırlatır', async () => {
    const id = await accepted();
    await as(8, `select public.propose_match_time($1, '2026-12-03 19:00+03')`, [id]);
    await as(5, `select public.accept_match_time($1)`, [id]);
    await setNow(db, '2026-12-03 16:59');
    await tick();
    expect(await kinds(P(8).playerId)).not.toContain('hatirlatma_planli');
    await setNow(db, '2026-12-03 17:00');
    await tick();
    await tick();
    expect((await kinds(P(8).playerId)).filter((k) => k === 'hatirlatma_planli')).toHaveLength(1);
    expect((await kinds(P(5).playerId)).filter((k) => k === 'hatirlatma_planli')).toHaveLength(1);
  });
});

describe('duyurular', () => {
  it('yönetici duyurusu ligdeki herkese bildirim olarak gider; oyuncu duyuru yapamaz', async () => {
    await actAs(db, L.admin.userId);
    const n = await rpc<number>(db, `select public.admin_announce('Bayram arası', 'Lig 3 gün duraklatıldı.')`);
    expect(n).toBe(11); // 10 oyuncu + yalnız yönetici hesabı
    expect(await kinds(P(3).playerId)).toEqual(['duyuru']);
    await expect(as(3, `select public.admin_announce('x', 'y')`)).rejects.toThrow('not_admin');
  });
});

describe('sezon arşivi', () => {
  it('sezon bitince sıralama ve galibiyet/mağlubiyet otomatik arşivlenir; sıralama devam eder', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, false)`, [id]); // 8 → 5. sıra
    await setNow(db, '2027-06-30 23:00');
    await tick();
    expect((await db.query(`select * from public.season_archives`)).rows).toHaveLength(0);
    await setNow(db, '2027-07-01 00:01');
    await tick();
    await tick();
    const rows = await db.query<{ rank: number; full_name: string; wins: number; losses: number }>(
      `select rank, full_name, wins, losses from public.season_rankings where season_start_year = 2026 order by rank`,
    );
    expect(rows.rows).toHaveLength(10);
    expect(rows.rows[4]).toEqual({ rank: 5, full_name: 'Oyuncu 8', wins: 1, losses: 0 });
    expect(rows.rows[5]).toEqual({ rank: 6, full_name: 'Oyuncu 5', wins: 0, losses: 1 });
    const live = await db.query<{ rank: number }>(`select rank from public.players where id = $1`, [P(8).playerId]);
    expect(live.rows[0].rank).toBe(5);
  });
});
