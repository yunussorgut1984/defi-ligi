/** Bildirim ve hatırlatma testleri. 2 Aralık 2026 Çarşamba, sezon içi. */
import { beforeEach, describe, expect, it } from 'vitest';
import { actAs, createDb, rpc, seedLadder, setNow, signUp, type Db, type Ladder } from './db';

let db: Db;
let L: Ladder;
const P = (r: number) => L.players[r];

async function inbox(playerId: string) {
  const r = await db.query<{ kind: string; title: string; body: string }>(
    `select kind, title, body from public.notifications where player_id = $1 order by id`,
    [playerId],
  );
  return r.rows;
}
const kinds = async (playerId: string) => (await inbox(playerId)).map((n) => n.kind);
async function as(rank: number, sql: string, params: unknown[] = []) {
  await actAs(db, P(rank).userId);
  return rpc<string>(db, sql, params);
}
const tick = () => db.query(`select private.process_deadlines()`);

beforeEach(async () => {
  db = await createDb();
  await setNow(db, '2026-12-02 12:00');
  L = await seedLadder(db, 12);
  await db.query(`delete from public.notifications`);
}, 60000);

describe('defi bildirimleri', () => {
  it('teklif → kabul → skor → onay akışında doğru kişilere bildirim gider', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    expect(await kinds(P(5).playerId)).toEqual(['defi_geldi']);
    expect((await inbox(P(5).playerId))[0].body).toContain('3 Ara Perşembe 10:00');

    await as(5, `select public.respond_challenge($1, true)`, [id]);
    expect(await kinds(P(8).playerId)).toEqual(['defi_kabul']);

    await as(8, `select public.submit_score($1, $2)`, [id, [6, 4, 6, 3]]);
    const n = await inbox(P(5).playerId);
    expect(n.at(-1)?.kind).toBe('skor_onay');
    expect(n.at(-1)?.body).toContain('6-4 6-3');

    await as(5, `select public.confirm_score($1, true)`, [id]);
    expect((await kinds(P(8).playerId)).at(-1)).toBe('galibiyet');
    expect((await inbox(P(8).playerId)).at(-1)?.body).toContain('Sıranız: 5.');
    expect((await kinds(P(5).playerId)).at(-1)).toBe('maglubiyet');
    // Kayan oyunculara (6., 7.) bildirim gitmez
    expect(await kinds(P(6).playerId)).toEqual([]);
  });

  it('red ve cevapsızlıkta hükmen bildirimleri', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, false)`, [id]);
    expect((await kinds(P(8).playerId)).at(-1)).toBe('hukmen_galibiyet');
    expect((await kinds(P(5).playerId)).at(-1)).toBe('hukmen_maglubiyet');
  });

  it('itiraz ve ceza yöneticilere bildirilir', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, true)`, [id]);
    await as(8, `select public.submit_score($1, $2)`, [id, [6, 4, 6, 3]]);
    await as(5, `select public.confirm_score($1, false)`, [id]);
    expect(await kinds(L.admin.playerId)).toContain('yonetici_itiraz');

    const id2 = await as(10, `select public.send_challenge($1)`, [P(9).playerId]);
    await as(9, `select public.respond_challenge($1, true)`, [id2]);
    await setNow(db, '2026-12-06 00:01');
    await tick();
    expect(await kinds(L.admin.playerId)).toContain('yonetici_ceza');
    expect(await kinds(P(9).playerId)).toContain('sure_doldu');
  });

  it('yeni kayıt başvurusu yöneticilere, onay oyuncuya bildirilir', async () => {
    const n = await signUp(db, 'yeni@test.local', 'Yeni Oyuncu');
    expect(await kinds(L.admin.playerId)).toContain('yonetici_basvuru');
    await actAs(db, L.admin.userId);
    await rpc(db, `select public.admin_approve_player($1)`, [n.playerId]);
    expect(await kinds(n.playerId)).toEqual(['onaylandi']);
  });
});

describe('hatırlatmalar', () => {
  it('cevap süresine 1 saat kala bir kez hatırlatır', async () => {
    await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await setNow(db, '2026-12-03 08:59');
    await tick();
    expect(await kinds(P(5).playerId)).not.toContain('hatirlatma_cevap');
    await setNow(db, '2026-12-03 09:00');
    await tick();
    await tick();
    expect((await kinds(P(5).playerId)).filter((k) => k === 'hatirlatma_cevap')).toHaveLength(1);
  });

  it('maçın son gününden önceki gün 09:00 iki oyuncuya hatırlatır', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, true)`, [id]); // son gün: 5 Ara Cumartesi
    await setNow(db, '2026-12-04 08:59');
    await tick();
    expect(await kinds(P(8).playerId)).not.toContain('hatirlatma_mac');
    await setNow(db, '2026-12-04 09:00');
    await tick();
    await tick();
    expect((await kinds(P(8).playerId)).filter((k) => k === 'hatirlatma_mac')).toHaveLength(1);
    expect((await kinds(P(5).playerId)).filter((k) => k === 'hatirlatma_mac')).toHaveLength(1);
  });

  it('skor otomatik onaydan 1 saat önce hatırlatılır', async () => {
    const id = await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await as(5, `select public.respond_challenge($1, true)`, [id]);
    await as(8, `select public.submit_score($1, $2)`, [id, [6, 4, 6, 3]]);
    await setNow(db, '2026-12-03 09:30');
    await tick();
    expect(await kinds(P(5).playerId)).toContain('hatirlatma_onay');
    await setNow(db, '2026-12-03 10:01');
    await tick();
    expect((await inbox(P(8).playerId)).at(-1)?.body).toContain('otomatik onaylandı');
  });
});

describe('tatil, kırmızı ve yönetici bildirimleri', () => {
  it('tatil başlangıcı/bitişi ve kırmızı haftalık düşüşü bildirilir', async () => {
    await as(4, `select public.schedule_vacation('2026-12-02')`);
    expect(await kinds(P(4).playerId)).toEqual(['tatil_basladi']);
    await setNow(db, '2026-12-07 00:01');
    await tick();
    expect((await kinds(P(4).playerId)).at(-1)).toBe('tatil_bitti');

    await as(1, `select public.enter_red()`); // 1 → 11. sıra (12 kişilik lig)
    await setNow(db, '2026-12-13 23:59');
    await tick(); // 11 → 12
    expect(await kinds(P(1).playerId)).toEqual(['kirmizi', 'kirmizi_dusus']);
    await setNow(db, '2026-12-20 23:59');
    await tick(); // zaten son sırada: düşüş ve bildirim yok
    expect(await kinds(P(1).playerId)).toEqual(['kirmizi', 'kirmizi_dusus']);
  });

  it('yönetici sıra taşıyınca etkilenen herkes bildirim alır', async () => {
    await actAs(db, L.admin.userId);
    await rpc(db, `select public.admin_move_player($1, 2)`, [P(5).playerId]);
    for (const r of [5, 2, 3, 4]) expect(await kinds(P(r).playerId)).toEqual(['sira_degisti']);
    expect(await kinds(P(1).playerId)).toEqual([]);
  });
});

describe('güvenlik', () => {
  it('oyuncu yalnızca kendi bildirimlerini görür ve okundu işaretler', async () => {
    await as(8, `select public.send_challenge($1)`, [P(5).playerId]);
    await actAs(db, P(5).userId);
    await db.query(`set role authenticated`);
    try {
      const mine = await db.query(`select * from public.notifications`);
      expect(mine.rows).toHaveLength(1);
      await db.query(`select public.mark_notifications_read()`);
      await expect(db.query(`update public.notifications set title = 'x'`)).rejects.toThrow();
    } finally {
      await db.query(`reset role`);
    }
    const unread = await db.query<{ n: number }>(`select count(*)::int n from public.notifications where read_at is null`);
    expect(unread.rows[0].n).toBe(0);
  });

  it('push anahtarı kaydı: geçersiz biçim reddedilir, cihaz başka hesaba taşınır', async () => {
    await expect(as(3, `select public.register_push_token('abc', 'ios')`)).rejects.toThrow('bad_token');
    await as(3, `select public.register_push_token('ExponentPushToken[xyz]', 'ios')`);
    await as(4, `select public.register_push_token('ExponentPushToken[xyz]', 'ios')`);
    const r = await db.query<{ player_id: string }>(`select player_id from public.push_tokens`);
    expect(r.rows).toEqual([{ player_id: P(4).playerId }]);
  });
});
