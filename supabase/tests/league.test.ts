/**
 * Veritabanı kural testleri — CLAUDE.md'deki her kural gerçek SQL fonksiyonlarıyla denenir.
 * Tarihler İstanbul saatiyle. 2 Aralık 2026 = Çarşamba (sezon içi).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  actAs,
  challengeRow,
  createDb,
  rankOf,
  rpc,
  seedLadder,
  setNow,
  signUp,
  statusOf,
  type Db,
  type Ladder,
} from './db';

let db: Db;
let L: Ladder;
const P = (r: number) => L.players[r];

async function challenge(fromRank: number, toRank: number) {
  await actAs(db, P(fromRank).userId);
  return rpc<string>(db, `select public.send_challenge($1)`, [P(toRank).playerId]);
}
async function respond(asRank: number, id: string, accept: boolean) {
  await actAs(db, P(asRank).userId);
  return rpc(db, `select public.respond_challenge($1, $2)`, [id, accept]);
}
async function score(asRank: number, id: string, sets: number[]) {
  await actAs(db, P(asRank).userId);
  return rpc(db, `select public.submit_score($1, $2)`, [id, sets]);
}
async function confirm(asRank: number, id: string, accept: boolean) {
  await actAs(db, P(asRank).userId);
  return rpc(db, `select public.confirm_score($1, $2)`, [id, accept]);
}
async function asAdmin(sql: string, params: unknown[] = []) {
  await actAs(db, L.admin.userId);
  return rpc(db, sql, params);
}
async function tick() {
  await db.query(`select private.process_deadlines()`);
}
/** Sıra numarasına göre ilk n oyuncunun orijinal numaraları (ör. [1,2,4,3]) */
async function ladderSnapshot(n: number) {
  const r = await db.query<{ full_name: string }>(`select full_name from public.players where rank <= $1 order by rank`, [n]);
  return r.rows.map((x) => Number(x.full_name.replace('Oyuncu ', '')));
}

beforeEach(async () => {
  db = await createDb();
  await setNow(db, '2026-12-02 12:00');
  L = await seedLadder(db, 30);
}, 60000);

describe('7.0 kayıt ve yönetici onayı', () => {
  // Not: PGlite, ertelenmiş tetikleyicinin (check_ladder) Supabase'deki yetki hatasını birebir üretmiyor.
  // Gerçek doğrulama: test ortamında `node scripts/seed-test.mjs` ile kullanıcı oluşturmak (migration 001000).
  it('Supabase Auth rolüyle kayıt çalışır (süper kullanıcı olmadan)', async () => {
    await db.query(`set role supabase_auth_admin`);
    try {
      await db.query(`insert into auth.users (email, raw_user_meta_data) values ('rol@test.local', '{"full_name":"Rol Testi"}')`);
    } finally {
      await db.query(`reset role`);
    }
    const r = await db.query<{ status: string }>(`select status::text from public.players where full_name = 'Rol Testi'`);
    expect(r.rows[0].status).toBe('onay_bekliyor');
  });

  it('kayıt olan onay bekler, sıralamada yoktur; onaylanınca son sıraya eklenir', async () => {
    const n = await signUp(db, 'yeni@test.local', 'Yeni Oyuncu');
    expect(await statusOf(db, n.playerId)).toBe('onay_bekliyor');
    expect(await rankOf(db, n.playerId)).toBeNull();
    await asAdmin(`select public.admin_approve_player($1)`, [n.playerId]);
    expect(await rankOf(db, n.playerId)).toBe(31);
  });

  it('yönetici onayda sıra seçebilir; alttakiler kayar', async () => {
    const n = await signUp(db, 'yeni@test.local', 'Yeni Oyuncu');
    await asAdmin(`select public.admin_approve_player($1, 5)`, [n.playerId]);
    expect(await rankOf(db, n.playerId)).toBe(5);
    expect(await rankOf(db, P(5).playerId)).toBe(6);
  });

  it('onay bekleyen teklif gönderemez; yönetici olmayan onaylayamaz', async () => {
    const n = await signUp(db, 'yeni@test.local', 'Yeni Oyuncu');
    await actAs(db, n.userId);
    await expect(rpc(db, `select public.send_challenge($1)`, [P(30).playerId])).rejects.toThrow('challenger_inactive');
    await actAs(db, P(1).userId);
    await expect(rpc(db, `select public.admin_approve_player($1)`, [n.playerId])).rejects.toThrow('not_admin');
  });

  it('iki aşamalı giriş varsayılan olarak zorunlu değil; ayar açılırsa zorunlu olur', async () => {
    const n = await signUp(db, 'yeni@test.local', 'Yeni Oyuncu');
    const m = await signUp(db, 'yeni2@test.local', 'Yeni Oyuncu 2');
    await actAs(db, L.admin.userId, 'aal1');
    await rpc(db, `select public.admin_approve_player($1)`, [n.playerId]);
    expect(await statusOf(db, n.playerId)).toBe('aktif');

    await rpc(db, `select public.admin_update_settings('{"require_admin_mfa": true}')`);
    await expect(rpc(db, `select public.admin_approve_player($1)`, [m.playerId])).rejects.toThrow('not_admin');
    await actAs(db, L.admin.userId, 'aal2');
    await rpc(db, `select public.admin_approve_player($1)`, [m.playerId]);
    expect(await statusOf(db, m.playerId)).toBe('aktif');
  });

  it('yöneticinin eklediği oyuncu aynı e-postayla kaydolunca hesabı o kayda bağlanır', async () => {
    const id = await asAdmin(`select public.admin_add_player('Ali Veli', 'ali@test.local', '5551112233', 3)`);
    expect(await rankOf(db, id as string)).toBe(3);
    const u = await signUp(db, 'ALI@test.local', 'Ali');
    expect(u.playerId).toBe(id);
    expect(await statusOf(db, u.playerId)).toBe('aktif');
  });
});

describe('Kural 2 + 5: teklif ve sıra değişimi', () => {
  it('45→38 örneği (burada 25→18): kazanan yerleşir, aradakiler kayar', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await score(25, id, [6, 4, 3, 6, 7, 5]);
    await confirm(18, id, true);
    expect(await rankOf(db, P(25).playerId)).toBe(18);
    for (let r = 18; r <= 24; r++) expect(await rankOf(db, P(r).playerId)).toBe(r + 1);
    expect(await rankOf(db, P(26).playerId)).toBe(26);
    expect((await challengeRow(db, id)).result_type).toBe('normal');
  });

  it('teklif yapan kaybederse sıralama değişmez', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await score(18, id, [3, 6, 4, 6]);
    await confirm(25, id, true);
    expect(await ladderSnapshot(30)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it('en fazla 10 sıra yukarı; aşağıya ve kendine olmaz', async () => {
    await expect(challenge(25, 14)).rejects.toThrow('too_far');
    await expect(challenge(25, 26)).rejects.toThrow('not_above');
    await expect(challenge(25, 25)).rejects.toThrow('self');
    await expect(challenge(25, 15)).resolves.toBeTruthy();
  });

  it('geçersiz skorlar reddedilir', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await expect(score(25, id, [6, 5, 6, 3])).rejects.toThrow('bad_score');
    await expect(score(25, id, [6, 3, 6, 3, 6, 1])).rejects.toThrow('bad_score');
    await expect(score(25, id, [6, 3, 3, 6])).rejects.toThrow('bad_score');
  });

  it('skor ertesi gün 10:00\'a kadar onaylanmazsa otomatik onaylanır', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await setNow(db, '2026-12-03 20:00');
    await score(25, id, [6, 4, 6, 4]);
    await setNow(db, '2026-12-04 09:59');
    await tick();
    expect((await challengeRow(db, id)).status).toBe('skor_onay_bekliyor');
    await setNow(db, '2026-12-04 10:01');
    await tick();
    const c = await challengeRow(db, id);
    expect(c.status).toBe('tamamlandi');
    expect(c.auto_confirmed).toBe(true);
    expect(await rankOf(db, P(25).playerId)).toBe(18);
  });

  it('itiraz edilen skor otomatik onaylanmaz', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await score(25, id, [6, 4, 6, 4]);
    await confirm(18, id, false);
    await setNow(db, '2026-12-05 12:00');
    await tick();
    expect((await challengeRow(db, id)).status).toBe('itirazli');
  });

  it('birden fazla yönetici atanabilir; yeni yönetici de sınırsız yetkilidir; son yönetici kaldırılamaz', async () => {
    await asAdmin(`select public.admin_set_role($1, 'admin')`, [P(1).playerId]);
    await actAs(db, P(1).userId);
    await rpc(db, `select public.admin_move_player($1, 1)`, [P(30).playerId]);
    expect(await rankOf(db, P(30).playerId)).toBe(1);
    await rpc(db, `select public.admin_set_role($1, 'player')`, [L.admin.playerId]);
    await expect(rpc(db, `select public.admin_set_role($1, 'player')`, [P(1).playerId])).rejects.toThrow('last_admin');
  });

  it('kurucu yöneticinin yetkisi kaldırılamaz ve hesabı silinemez; diğer işlemler serbest', async () => {
    await db.query(`update public.players set is_founder = true where id = $1`, [L.admin.playerId]);
    await asAdmin(`select public.admin_set_role($1, 'admin')`, [P(1).playerId]);
    await actAs(db, P(1).userId);
    await expect(rpc(db, `select public.admin_set_role($1, 'player')`, [L.admin.playerId])).rejects.toThrow('founder_protected');
    await expect(rpc(db, `select public.admin_delete_player($1)`, [L.admin.playerId])).rejects.toThrow('founder_protected');
    await rpc(db, `select public.admin_move_player($1, 1)`, [P(30).playerId]);
    expect(await rankOf(db, P(30).playerId)).toBe(1);
    // Kurucu başka yöneticinin yetkisini kaldırabilir
    await asAdmin(`select public.admin_set_role($1, 'player')`, [P(1).playerId]);
  });

  it('skoru giren onaylayamaz; itirazda yönetici karar verir', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, true);
    await score(25, id, [6, 4, 6, 4]);
    await expect(confirm(25, id, true)).rejects.toThrow('own_score');
    await confirm(18, id, false);
    expect((await challengeRow(db, id)).status).toBe('itirazli');
    await asAdmin(`select public.admin_set_result($1, $2)`, [id, [4, 6, 3, 6]]);
    expect(await rankOf(db, P(25).playerId)).toBe(25);
    expect((await challengeRow(db, id)).status).toBe('tamamlandi');
  });
});

describe('Kural 6.4: tek açık teklif, ilk gelen geçerli', () => {
  it('teklif almış oyuncuya kimse teklif yapamaz; açık teklifi olan gönderemez', async () => {
    await challenge(25, 18);
    await expect(challenge(24, 18)).rejects.toThrow('defender_busy');
    await expect(challenge(25, 17)).rejects.toThrow('challenger_busy');
    await expect(challenge(28, 25)).rejects.toThrow('defender_busy');
  });

  it('veritabanı kilidi: aynı oyuncuya iki teklif kaydı oluşamaz', async () => {
    await challenge(25, 18);
    await expect(
      db.query(`insert into public.open_challenge_locks (player_id, challenge_id) select $1, id from public.challenges limit 1`, [P(18).playerId]),
    ).rejects.toThrow();
  });
});

describe('Kural 6.1 + 6.2: cevap süresi ve red', () => {
  it('reddeden hükmen mağlup: teklif yapan yerine geçer', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, false);
    expect(await rankOf(db, P(25).playerId)).toBe(18);
    expect((await challengeRow(db, id)).result_type).toBe('hukmen_red');
  });

  it('ertesi gün 10:00\'a kadar cevap yoksa cevap vermeyen hükmen mağlup', async () => {
    const id = await challenge(25, 18);
    expect(new Date((await challengeRow(db, id)).respond_by as string).toISOString()).toBe('2026-12-03T07:00:00.000Z');
    await setNow(db, '2026-12-03 09:59');
    await tick();
    expect((await challengeRow(db, id)).status).toBe('bekliyor');
    await setNow(db, '2026-12-03 10:01');
    await tick();
    expect((await challengeRow(db, id)).result_type).toBe('hukmen_cevapsiz');
    expect(await rankOf(db, P(25).playerId)).toBe(18);
  });

  it('zamanlayıcıdan önce süresi geçmiş teklife cevap verilirse yine hükmen sayılır', async () => {
    const id = await challenge(25, 18);
    await setNow(db, '2026-12-03 10:05');
    await respond(18, id, true);
    expect((await challengeRow(db, id)).result_type).toBe('hukmen_cevapsiz');
  });
});

describe('Kural 6.5: 4 gün içinde oynanmalı', () => {
  it('süre içinde skor girilmezse ceza yönetici onayına düşer; onaylanınca ikisi de 10 sıra düşer', async () => {
    const id = await challenge(15, 10); // Çarşamba kabul → Cumartesi 23:59
    await respond(10, id, true);
    expect(new Date((await challengeRow(db, id)).play_by as string).toISOString()).toBe('2026-12-05T20:59:59.999Z');
    await setNow(db, '2026-12-06 00:01');
    await tick();
    expect((await challengeRow(db, id)).status).toBe('ceza_onay_bekliyor');
    expect(await rankOf(db, P(10).playerId)).toBe(10); // onaydan önce değişmez
    await asAdmin(`select public.admin_penalty_decision($1, true)`, [id]);
    expect(await rankOf(db, P(10).playerId)).toBe(20);
    expect(await rankOf(db, P(15).playerId)).toBe(25);
    expect((await challengeRow(db, id)).result_type).toBe('cifte_hukmen');
  });

  it('yönetici cezayı reddedip ek süre verebilir', async () => {
    const id = await challenge(15, 10);
    await respond(10, id, true);
    await setNow(db, '2026-12-06 00:01');
    await tick();
    await asAdmin(`select public.admin_penalty_decision($1, false, 2)`, [id]);
    expect((await challengeRow(db, id)).status).toBe('kabul');
    await score(15, id, [6, 0, 6, 0]);
    await confirm(10, id, true);
    expect(await rankOf(db, P(15).playerId)).toBe(10);
  });

  it('süre içinde girilen skor, onay süreden sonra gelse de geçerli', async () => {
    const id = await challenge(15, 10);
    await respond(10, id, true);
    await setNow(db, '2026-12-05 23:00');
    await score(15, id, [6, 2, 6, 2]);
    await setNow(db, '2026-12-06 09:00'); // 4 gün doldu, otomatik onay saati (10:00) gelmedi
    await tick();
    expect((await challengeRow(db, id)).status).toBe('skor_onay_bekliyor');
    await confirm(10, id, true);
    expect(await rankOf(db, P(15).playerId)).toBe(10);
  });

  it('süre dolduktan sonra skor girilemez', async () => {
    const id = await challenge(15, 10);
    await respond(10, id, true);
    await setNow(db, '2026-12-06 00:01');
    await expect(score(15, id, [6, 2, 6, 2])).rejects.toThrow('play_deadline_passed');
  });
});

describe('Kural 6.6: maç sonrası bekleme', () => {
  it('iki oyuncu da ertesi gün 10:00\'a kadar teklif gönderemez ama alabilir; gelen teklifi reddedemez', async () => {
    const id = await challenge(25, 18);
    await respond(18, id, false); // 25 → 18. sıra, 18 → 19. sıra; ikisi de beklemede
    await expect(challenge(25, 10)).rejects.toThrow('challenger_waiting'); // P(25) artık 18. sırada
    const c2 = await challenge(28, 25); // P(25)'e teklif yapılabilir (18. sırada; 28→18 = 10 fark)
    await expect(respond(25, c2, false)).rejects.toThrow('must_accept');
    await respond(25, c2, true);
    await setNow(db, '2026-12-03 10:00');
    await expect(challenge(18, 12)).resolves.toBeTruthy(); // P(18) 19. sırada, bekleme bitti
  });
});

describe('Kural 6.7: tatil', () => {
  async function vacation(asRank: number, day: string) {
    await actAs(db, P(asRank).userId);
    return rpc(db, `select public.schedule_vacation($1)`, [day]);
  }

  it('bugün başlayan tatil hemen başlar, sıra korunur, 5. gün 23:59 biter', async () => {
    await vacation(10, '2026-12-02');
    expect(await statusOf(db, P(10).playerId)).toBe('tatilde');
    expect(await rankOf(db, P(10).playerId)).toBe(10);
    await expect(challenge(15, 10)).rejects.toThrow('defender_unavailable');
    await setNow(db, '2026-12-06 23:59');
    await tick();
    expect(await statusOf(db, P(10).playerId)).toBe('tatilde');
    await setNow(db, '2026-12-07 00:00');
    await tick();
    expect(await statusOf(db, P(10).playerId)).toBe('aktif');
  });

  it('ileri tarihli tatil o gün başlar; o güne kadar oyuncu aktiftir', async () => {
    await vacation(10, '2026-12-15');
    expect(await statusOf(db, P(10).playerId)).toBe('aktif');
    await setNow(db, '2026-12-15 00:01');
    await tick();
    expect(await statusOf(db, P(10).playerId)).toBe('tatilde');
  });

  it('tatil günü açık maç varsa ertelenir; maç bitince başlar, erteleme sırasında teklif alınamaz', async () => {
    await vacation(10, '2026-12-03');
    const id = await challenge(15, 10);
    await respond(10, id, true);
    await setNow(db, '2026-12-03 00:01');
    await tick();
    expect(await statusOf(db, P(10).playerId)).toBe('aktif');
    const delayed = await db.query<{ vacation_delayed: boolean }>(`select vacation_delayed from public.players where id = $1`, [P(10).playerId]);
    expect(delayed.rows[0].vacation_delayed).toBe(true);
    await setNow(db, '2026-12-04 18:00');
    await score(10, id, [6, 1, 6, 1]);
    await confirm(15, id, true);
    expect(await statusOf(db, P(10).playerId)).toBe('tatilde');
    const a = await db.query<{ ends_at: string }>(`select ends_at from public.absences where player_id = $1`, [P(10).playerId]);
    expect(new Date(a.rows[0].ends_at).toISOString()).toBe('2026-12-08T20:59:59.999Z'); // 4 Ara + 4 gün = 8 Ara 23:59
  });

  it('sezonda 2 hak; iptal edilen hak geri gelir', async () => {
    await vacation(10, '2026-12-20');
    await actAs(db, P(10).userId);
    await rpc(db, `select public.cancel_vacation()`);
    await vacation(10, '2026-12-02');
    await setNow(db, '2026-12-10 12:00');
    await tick();
    await vacation(10, '2026-12-10');
    await setNow(db, '2026-12-20 12:00');
    await tick();
    await expect(vacation(10, '2026-12-25')).rejects.toThrow('no_rights');
  });

  it('geçmiş gün ve sezon sonrası planlanamaz', async () => {
    await expect(vacation(10, '2026-12-01')).rejects.toThrow('past_date');
    await expect(vacation(10, '2027-07-05')).rejects.toThrow('off_season');
  });
});

describe('Kural 6.7: kırmızı', () => {
  it('kırmızıya giren 10 sıra düşer, onay gerekmez; her Pazar 23:59 2 sıra daha düşer', async () => {
    await actAs(db, P(5).userId);
    await rpc(db, `select public.enter_red()`);
    expect(await rankOf(db, P(5).playerId)).toBe(15);
    expect(await statusOf(db, P(5).playerId)).toBe('kirmizi');
    await actAs(db, P(20).userId);
    await expect(rpc(db, `select public.send_challenge($1)`, [P(5).playerId])).rejects.toThrow('defender_unavailable');

    await setNow(db, '2026-12-06 23:58');
    await tick();
    expect(await rankOf(db, P(5).playerId)).toBe(15);
    await setNow(db, '2026-12-06 23:59');
    await tick();
    expect(await rankOf(db, P(5).playerId)).toBe(17);
    await tick(); // aynı hafta ikinci kez çalışmaz
    expect(await rankOf(db, P(5).playerId)).toBe(17);
    await setNow(db, '2026-12-13 23:59');
    await tick();
    expect(await rankOf(db, P(5).playerId)).toBe(19);

    await actAs(db, P(5).userId);
    await rpc(db, `select public.exit_red()`);
    expect(await statusOf(db, P(5).playerId)).toBe('aktif');
    expect(await rankOf(db, P(5).playerId)).toBe(19);
  });

  it('düşüş sıranın sonunda durur', async () => {
    await actAs(db, P(25).userId);
    await rpc(db, `select public.enter_red()`);
    expect(await rankOf(db, P(25).playerId)).toBe(30);
    await setNow(db, '2026-12-06 23:59');
    await tick();
    expect(await rankOf(db, P(25).playerId)).toBe(30);
  });

  it('açık teklifi varken kırmızıya geçemez', async () => {
    await challenge(25, 18);
    await actAs(db, P(18).userId);
    await expect(rpc(db, `select public.enter_red()`)).rejects.toThrow('open_challenge');
  });
});

describe('Kural 6.8: sezon', () => {
  it('son 4 gün teklif yapılamaz; sezon arasında da', async () => {
    await setNow(db, '2027-06-26 23:59');
    await expect(challenge(25, 18)).resolves.toBeTruthy();
    await setNow(db, '2027-06-27 00:00');
    await expect(challenge(20, 15)).rejects.toThrow('window_closed');
    await setNow(db, '2027-08-15 12:00');
    await expect(challenge(20, 15)).rejects.toThrow('window_closed');
  });

  it('sezon arasında kırmızıdaki oyuncu sıra kaybetmez', async () => {
    await setNow(db, '2027-06-20 12:00');
    await actAs(db, P(5).userId);
    await rpc(db, `select public.enter_red()`);
    expect(await rankOf(db, P(5).playerId)).toBe(15);
    await setNow(db, '2027-07-04 23:59'); // Pazar, sezon arası
    await tick();
    expect(await rankOf(db, P(5).playerId)).toBe(15);
    await setNow(db, '2027-11-07 23:59'); // yeni sezonun ilk Pazarı
    await tick();
    expect(await rankOf(db, P(5).playerId)).toBe(17);
  });
});

describe('Kural 7: yönetici sınırsız yetki ve bütünlük', () => {
  it('taşıma, takas, pasif, silme ve geri alma', async () => {
    await asAdmin(`select public.admin_move_player($1, 1)`, [P(30).playerId]);
    expect(await ladderSnapshot(3)).toEqual([30, 1, 2]);
    await asAdmin(`select public.admin_swap_players($1, $2)`, [P(30).playerId, P(2).playerId]);
    expect(await ladderSnapshot(3)).toEqual([2, 1, 30]);

    const h = await db.query<{ id: number }>(`select min(id) as id from public.rank_history where reason = 'yonetici_tasima'`);
    await asAdmin(`select public.admin_restore_ranking($1)`, [h.rows[0].id]);
    expect(await ladderSnapshot(30)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));

    await asAdmin(`select public.admin_deactivate_player($1)`, [P(2).playerId]);
    expect(await rankOf(db, P(2).playerId)).toBeNull();
    expect(await rankOf(db, P(3).playerId)).toBe(2);

    await asAdmin(`select public.admin_delete_player($1)`, [P(3).playerId]);
    const d = await db.query<{ full_name: string; status: string }>(`select full_name, status::text from public.players where id = $1`, [P(3).playerId]);
    expect(d.rows[0]).toEqual({ full_name: 'Silinmiş oyuncu', status: 'silindi' });
    expect(await rankOf(db, P(4).playerId)).toBe(2);
    const log = await db.query<{ n: number }>(`select count(*)::int as n from public.admin_log`);
    expect(log.rows[0].n).toBeGreaterThan(30);
  });

  it('kurallar yöneticiyi engellemez: 20 sıra uzağa teklif oluşturabilir', async () => {
    const id = await asAdmin(`select public.admin_create_challenge($1, $2, true)`, [P(30).playerId, P(1).playerId]);
    await asAdmin(`select public.admin_set_result($1, null, true)`, [id]);
    expect(await rankOf(db, P(30).playerId)).toBe(1);
  });

  it('açık teklifi olan oyuncu pasif yapılınca teklif iptal olur', async () => {
    const id = await challenge(25, 18);
    await asAdmin(`select public.admin_deactivate_player($1)`, [P(18).playerId]);
    expect((await challengeRow(db, id)).status).toBe('iptal');
    await expect(challenge(25, 17)).resolves.toBeTruthy();
  });

  it('veritabanı bozuk sıralamayı kabul etmez (boşluk / çift sıra)', async () => {
    await expect(db.query(`update public.players set rank = 99 where id = $1`, [P(5).playerId])).rejects.toThrow();
    await expect(db.query(`update public.players set rank = 1 where id = $1`, [P(5).playerId])).rejects.toThrow();
    expect(await rankOf(db, P(5).playerId)).toBe(5);
  });

  it('hesap silme: oyuncu kendi hesabını siler, alttakiler yukarı kayar', async () => {
    await actAs(db, P(10).userId);
    await rpc(db, `select public.delete_my_account()`);
    expect(await statusOf(db, P(10).playerId)).toBe('silindi');
    expect(await rankOf(db, P(11).playerId)).toBe(10);
  });
});

describe('Güvenlik (RLS)', () => {
  async function asRole<T>(userId: string, fn: () => Promise<T>) {
    await actAs(db, userId);
    await db.query(`set role authenticated`);
    try {
      return await fn();
    } finally {
      await db.query(`reset role`);
    }
  }

  it('oyuncu tablolara doğrudan yazamaz', async () => {
    await expect(asRole(P(30).userId, () => db.query(`update public.players set rank = 1 where id = $1`, [P(30).playerId]))).rejects.toThrow();
    await expect(asRole(P(30).userId, () => db.query(`delete from public.challenges`))).rejects.toThrow();
  });

  it('oyuncu başkalarının telefonunu göremez, kendisininkini görür; rakip telefonu yalnızca açık maçta', async () => {
    const rows = await asRole(P(30).userId, () => db.query<{ phone: string }>(`select phone from public.player_contacts`));
    expect(rows.rows).toEqual([{ phone: '55500030' }]);
    const id = await challenge(25, 18);
    const c = await asRole(P(25).userId, () => db.query<{ phone: string }>(`select phone from public.opponent_contact($1)`, [id]));
    expect(c.rows[0].phone).toBe('55500018');
    await expect(asRole(P(30).userId, () => db.query(`select * from public.opponent_contact($1)`, [id]))).rejects.toThrow();
  });

  it('oyuncu yönetici kaydını göremez, sıralamayı görür', async () => {
    const log = await asRole(P(30).userId, () => db.query(`select * from public.admin_log`));
    expect(log.rows).toHaveLength(0);
    const ladder = await asRole(P(30).userId, () => db.query(`select id from public.players where rank is not null`));
    expect(ladder.rows).toHaveLength(30);
  });

  it('private fonksiyonlar doğrudan çağrılamaz', async () => {
    await expect(asRole(P(30).userId, () => db.query(`select private.process_deadlines()`))).rejects.toThrow();
  });
});
