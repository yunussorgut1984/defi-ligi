/** Toplu sıralama içe aktarma (admin_import_ranking). */
import { beforeEach, describe, expect, it } from 'vitest';
import { actAs, createDb, rankOf, rpc, seedLadder, setNow, signUp, statusOf, type Db, type Ladder } from './db';

let db: Db;
let L: Ladder;
const P = (r: number) => L.players[r];

type Row = { full_name: string; email?: string; phone?: string };
async function importRows(rows: Row[], dryRun: boolean) {
  await actAs(db, L.admin.userId);
  return rpc<Record<string, unknown>>(db, `select public.admin_import_ranking($1::jsonb, $2)`, [JSON.stringify(rows), dryRun]);
}
const ladder = async () =>
  (await db.query<{ full_name: string }>(`select full_name from public.players where rank is not null order by rank`)).rows.map((r) => r.full_name);

beforeEach(async () => {
  db = await createDb();
  await setNow(db, '2026-12-02 12:00');
  L = await seedLadder(db, 5); // Oyuncu 1..5, e-posta p1..p5@test.local
}, 60000);

describe('toplu sıralama içe aktarma', () => {
  it('önizleme hiçbir şey değiştirmez ve eşleştirmeyi gösterir', async () => {
    const before = await ladder();
    const prev = await importRows(
      [
        { full_name: 'Yeni Oyuncu', email: 'yeni@test.local', phone: '555' },
        { full_name: 'Oyuncu 3', email: 'P3@TEST.LOCAL' },
        { full_name: 'Oyuncu 1' },
      ],
      true,
    );
    expect(prev).toMatchObject({ created: 1, matched: 2, activated: 0 });
    const rows = prev.rows as Array<{ action: string; new_rank: number; old_rank: number | null }>;
    expect(rows.map((r) => [r.action, r.old_rank, r.new_rank])).toEqual([
      ['yeni', null, 1],
      ['eslesti', 3, 2],
      ['eslesti', 1, 3],
    ]);
    const kept = prev.kept as Array<{ full_name: string; new_rank: number }>;
    expect(kept.map((k) => [k.full_name, k.new_rank])).toEqual([
      ['Oyuncu 2', 4],
      ['Oyuncu 4', 5],
      ['Oyuncu 5', 6],
    ]);
    expect(await ladder()).toEqual(before);
    expect((await db.query(`select 1 from public.players where full_name = 'Yeni Oyuncu'`)).rows).toHaveLength(0);
  });

  it('uygulanınca liste sırası 1..N, listede olmayanlar altta mevcut sırasıyla; kayıt ve geçmiş yazılır', async () => {
    const res = await importRows(
      [
        { full_name: 'Yeni Oyuncu', email: 'yeni@test.local', phone: '555 111' },
        { full_name: 'Oyuncu 3', email: 'p3@test.local' },
        { full_name: 'Oyuncu 1' },
      ],
      false,
    );
    expect(res).toEqual({ created: 1, matched: 2, activated: 0, kept: 3 });
    expect(await ladder()).toEqual(['Yeni Oyuncu', 'Oyuncu 3', 'Oyuncu 1', 'Oyuncu 2', 'Oyuncu 4', 'Oyuncu 5']);
    const c = await db.query<{ email: string; phone: string }>(
      `select c.email, c.phone from public.player_contacts c join public.players p on p.id = c.player_id where p.full_name = 'Yeni Oyuncu'`,
    );
    expect(c.rows[0]).toEqual({ email: 'yeni@test.local', phone: '555 111' });
    const log = await db.query(`select 1 from public.admin_log where action = 'toplu_siralama'`);
    expect(log.rows).toHaveLength(1);
    const h = await db.query<{ old_rank: number; new_rank: number }>(
      `select old_rank, new_rank from public.rank_history where player_id = $1 and reason = 'yonetici_ice_aktar'`,
      [P(3).playerId],
    );
    expect(h.rows).toEqual([{ old_rank: 3, new_rank: 2 }]);
    // Sırası değişen oyuncuya bildirim gider
    const n = await db.query(`select 1 from public.notifications where player_id = $1 and kind = 'sira_degisti'`, [P(3).playerId]);
    expect(n.rows).toHaveLength(1);
  });

  it('yeni oyuncu aynı e-postayla kaydolunca hesabı bu kayda bağlanır', async () => {
    await importRows([{ full_name: 'Yeni Oyuncu', email: 'yeni@test.local' }], false);
    const u = await signUp(db, 'Yeni@Test.local', 'Yeni Oyuncu');
    expect(await rankOf(db, u.playerId)).toBe(1);
    expect(await statusOf(db, u.playerId)).toBe('aktif');
  });

  it('onay bekleyen oyuncu listede varsa aktif olur ve sıraya girer', async () => {
    const w = await signUp(db, 'bekleyen@test.local', 'Bekleyen Oyuncu');
    expect(await statusOf(db, w.playerId)).toBe('onay_bekliyor');
    const res = await importRows([{ full_name: 'Bekleyen Oyuncu', email: 'bekleyen@test.local' }], false);
    expect(res).toMatchObject({ activated: 1, created: 0 });
    expect(await statusOf(db, w.playerId)).toBe('aktif');
    expect(await rankOf(db, w.playerId)).toBe(1);
  });

  it('e-postası kayıtlı olmayan aynı adlı oyuncu e-postayla eşleşir ve e-postası tamamlanır', async () => {
    await actAs(db, L.admin.userId);
    const id = await rpc<string>(db, `select public.admin_add_player('Ali Veli')`);
    await importRows([{ full_name: 'Ali Veli', email: 'ali@test.local' }], false);
    expect(await rankOf(db, id)).toBe(1);
    const c = await db.query<{ email: string }>(`select email from public.player_contacts where player_id = $1`, [id]);
    expect(c.rows[0].email).toBe('ali@test.local');
  });

  it('hatalı listede hiçbir değişiklik yapılmaz', async () => {
    const before = await ladder();
    await expect(importRows([{ full_name: 'Oyuncu 1' }, { full_name: 'Oyuncu 1' }], false)).rejects.toThrow('duplicate');
    await expect(importRows([{ full_name: 'A', email: 'x@test.local' }], false)).rejects.toThrow('bad_row');
    await expect(importRows([{ full_name: 'Bir Kişi', email: 'gecersiz' }], false)).rejects.toThrow('bad_row');
    await expect(
      importRows([{ full_name: 'Yeni A', email: 'ayni@test.local' }, { full_name: 'Yeni B', email: 'AYNI@test.local' }], false),
    ).rejects.toThrow('duplicate');
    await expect(importRows([], false)).rejects.toThrow('empty');
    expect(await ladder()).toEqual(before);
  });

  it('aynı adda iki oyuncu varsa e-postasız satır reddedilir', async () => {
    await actAs(db, L.admin.userId);
    await rpc(db, `select public.admin_add_player('Oyuncu 2')`);
    await expect(importRows([{ full_name: 'oyuncu 2' }], true)).rejects.toThrow('ambiguous_name');
  });

  it('yalnızca yönetici yapabilir', async () => {
    await actAs(db, P(1).userId);
    await expect(rpc(db, `select public.admin_import_ranking('[{"full_name":"X Y"}]'::jsonb, true)`)).rejects.toThrow('not_admin');
  });
});
