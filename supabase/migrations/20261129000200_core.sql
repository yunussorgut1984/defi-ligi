-- Defi Ligi: iç yardımcı fonksiyonlar (private şeması, API'ye açık değil).
-- Bu fonksiyonlar src/rules/*.ts ile aynı mantığı uygular; ikisi birlikte değiştirilmelidir.

-- ---------------------------------------------------------------- genel
-- Testlerde zamanı sabitlemek için `app.now` ayarı okunur; canlıda boştur ve now() kullanılır.
create function private.now() returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now())
$$;

create function private.settings() returns public.league_settings
language sql stable set search_path = '' as $$
  select * from public.league_settings where id = 1
$$;

-- Hata: mesaj Türkçe (kullanıcıya gösterilir), hint alanında makine okunur kod.
create function private.fail(p_code text, p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_message, hint = p_code;
end $$;

-- Sıralamayı değiştiren tüm işlemler bu kilidi alır → işlemler sırayla çalışır, yarış durumu olmaz.
create function private.lock_ladder() returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(424242)
$$;

-- ---------------------------------------------------------------- Türkiye saati (Europe/Istanbul)
create function private.ist_day(ts timestamptz) returns date
language sql immutable set search_path = '' as $$
  select (ts at time zone 'Europe/Istanbul')::date
$$;

create function private.ist_at(d date, t time) returns timestamptz
language sql immutable set search_path = '' as $$
  select (d + t) at time zone 'Europe/Istanbul'
$$;

-- 6.1: ertesi gün saat 10:00
create function private.response_deadline(ts timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select private.ist_at(private.ist_day(ts) + 1, make_time((private.settings()).response_hour, 0, 0))
$$;

-- 6.6: maç sonrası bekleme bitişi (ertesi gün 10:00)
create function private.waiting_end(ts timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select private.response_deadline(ts)
$$;

-- 6.5: kabul günü dahil N gün → son gün 23:59:59.999
create function private.play_deadline(ts timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select private.ist_at(private.ist_day(ts) + (private.settings()).play_days - 1, time '23:59:59.999')
$$;

-- 6.7: tatil başlangıç günü + 4 gün → 23:59:59.999
create function private.vacation_end(ts timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select private.ist_at(private.ist_day(ts) + (private.settings()).vacation_days - 1, time '23:59:59.999')
$$;

-- 6.8: sezonun başladığı yıl; sezon arasıysa null
create function private.season_start_year(ts timestamptz) returns int
language plpgsql stable set search_path = '' as $$
declare
  s public.league_settings := private.settings();
  d date := private.ist_day(ts);
  m int := extract(month from d);
  y int := extract(year from d);
begin
  if m >= s.season_start_month then return y;
  elsif m <= s.season_end_month then return y - 1;
  else return null;
  end if;
end $$;

create function private.season_last_day(p_start_year int) returns date
language sql stable set search_path = '' as $$
  select (make_date(p_start_year + 1, (private.settings()).season_end_month, 1) + interval '1 month' - interval '1 day')::date
$$;

create function private.in_season(ts timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select private.season_start_year(ts) is not null
$$;

-- 6.8: sezon içinde ve son N gün yasağına girmemiş
create function private.challenge_window_open(ts timestamptz) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  y int := private.season_start_year(ts);
  s public.league_settings := private.settings();
begin
  if y is null then return false; end if;
  return ts < private.ist_at(private.season_last_day(y) - (s.end_of_season_blackout_days - 1), time '00:00');
end $$;

-- ---------------------------------------------------------------- oturum
create function private.me() returns public.players
language plpgsql stable security definer set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where user_id = auth.uid();
  if not found then perform private.fail('no_player', 'Oyuncu kaydınız bulunamadı.'); end if;
  return p;
end $$;

-- 7.5: yönetici + (ayar açıksa) iki aşamalı doğrulanmış oturum
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players where user_id = auth.uid() and role = 'admin')
     and (not (private.settings()).require_admin_mfa or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
$$;

create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not private.is_admin() then
    perform private.fail('not_admin', 'Bu işlem için yönetici yetkisi (ve iki aşamalı giriş) gerekir.');
  end if;
  select id into v_id from public.players where user_id = auth.uid();
  return v_id;
end $$;

create function private.has_lock(p_player uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.open_challenge_locks where player_id = p_player)
$$;

create function private.log_admin(p_admin uuid, p_action text, p_table text, p_target text, p_before jsonb, p_after jsonb, p_note text)
returns void language sql set search_path = '' as $$
  insert into public.admin_log (admin_id, action, target_table, target_id, before, after, note)
  values (p_admin, p_action, p_table, p_target, p_before, p_after, p_note)
$$;

-- ---------------------------------------------------------------- sıralama (src/rules/ranking.ts ile aynı)
create function private.ranking_order() returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(id order by rank), '{}') from public.players where rank is not null
$$;

create function private.arr_insert(arr uuid[], pos int, val uuid) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(arr[1:pos - 1], '{}') || val || coalesce(arr[pos:], '{}')
$$;

-- Oyuncuyu new_rank sırasına taşır, aradakiler kayar.
create function private.move_in_order(arr uuid[], p_id uuid, p_new_rank int) returns uuid[]
language plpgsql immutable set search_path = '' as $$
declare
  n int := coalesce(array_length(arr, 1), 0);
begin
  if not p_id = any (arr) then perform private.fail('not_ranked', 'Oyuncu sıralamada değil.'); end if;
  return private.arr_insert(array_remove(arr, p_id), least(greatest(p_new_rank, 1), n), p_id);
end $$;

-- 6.5 / 6.7 düşürme: çıkar, hedef = eski + düşüş (sonu aşarsa son), hedefi küçükten yerleştir.
create function private.drop_in_order(arr uuid[], p_ids uuid[], p_places int[]) returns uuid[]
language plpgsql immutable set search_path = '' as $$
declare
  result uuid[];
  r record;
begin
  select coalesce(array_agg(x order by ord), '{}') into result
  from unnest(arr) with ordinality as u (x, ord)
  where not x = any (p_ids);

  for r in
    select d.id, array_position(arr, d.id) as old_pos, array_position(arr, d.id) + d.places as target
    from unnest(p_ids, p_places) as d (id, places)
    order by 3, 2
  loop
    if r.old_pos is null then perform private.fail('not_ranked', 'Oyuncu sıralamada değil.'); end if;
    result := private.arr_insert(result, least(r.target, coalesce(array_length(result, 1), 0) + 1), r.id);
  end loop;
  return result;
end $$;

-- Yeni sıralamayı yazar; yalnızca değişen sıraları günceller ve rank_history'ye kaydeder.
create function private.set_ranking(new_order uuid[], p_reason text, p_challenge uuid, p_actor uuid) returns void
language plpgsql set search_path = '' as $$
declare
  i int;
  v_old int;
  r record;
begin
  for r in
    select id, rank from public.players where rank is not null and not (id = any (new_order))
  loop
    update public.players set rank = null where id = r.id;
    insert into public.rank_history (player_id, old_rank, new_rank, reason, challenge_id, actor_id)
    values (r.id, r.rank, null, p_reason, p_challenge, p_actor);
  end loop;

  for i in 1 .. coalesce(array_length(new_order, 1), 0) loop
    select rank into v_old from public.players where id = new_order[i];
    if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
    if v_old is distinct from i then
      update public.players set rank = i where id = new_order[i];
      insert into public.rank_history (player_id, old_rank, new_rank, reason, challenge_id, actor_id)
      values (new_order[i], v_old, i, p_reason, p_challenge, p_actor);
    end if;
  end loop;
end $$;

-- Sıralama bütünlüğü (1..N kesintisiz, sıralı durumdaki herkesin sırası var) — transaction sonunda kontrol.
create function private.check_ladder() returns trigger
language plpgsql set search_path = '' as $$
declare
  n int;
  mx int;
  bad int;
begin
  select count(rank), coalesce(max(rank), 0) into n, mx from public.players;
  if n <> mx then
    raise exception 'Sıralama bütünlüğü bozuldu: % oyuncu, en büyük sıra %', n, mx;
  end if;
  select count(*) into bad from public.players
  where (rank is not null) <> (status in ('aktif', 'tatilde', 'kirmizi'));
  if bad > 0 then
    raise exception 'Sıralama/durum tutarsızlığı: % oyuncu', bad;
  end if;
  return null;
end $$;

create constraint trigger players_ladder_check
after insert or update or delete on public.players
deferrable initially deferred
for each row execute function private.check_ladder();

-- ---------------------------------------------------------------- skor (src/rules/score.ts ile aynı)
create function private.valid_set(a int, b int) returns boolean
language sql immutable set search_path = '' as $$
  select a >= 0 and b >= 0 and (
    (greatest(a, b) = 6 and least(a, b) <= 4) or
    (greatest(a, b) = 7 and least(a, b) in (5, 6))
  )
$$;

-- Döner: true = teklif yapan kazandı. Geçersizse hata.
create function private.validate_sets(p_sets int[]) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  n int := coalesce(array_length(p_sets, 1), 0);
  cw int := 0;
  dw int := 0;
  i int;
begin
  if n not in (4, 6) then perform private.fail('bad_score', 'Maç 2 veya 3 setten oluşmalı.'); end if;
  for i in 0 .. n / 2 - 1 loop
    if cw = 2 or dw = 2 then perform private.fail('bad_score', 'Maç 2-0 bittiyse 3. set girilemez.'); end if;
    if p_sets[2 * i + 1] is null or p_sets[2 * i + 2] is null
       or not private.valid_set(p_sets[2 * i + 1], p_sets[2 * i + 2]) then
      perform private.fail('bad_score', format('%s. set skoru geçersiz.', i + 1));
    end if;
    if p_sets[2 * i + 1] > p_sets[2 * i + 2] then cw := cw + 1; else dw := dw + 1; end if;
  end loop;
  if cw < 2 and dw < 2 then perform private.fail('bad_score', 'Set 1-1 ise 3. set skoru girilmeli.'); end if;
  return cw = 2;
end $$;

-- ---------------------------------------------------------------- tatil
create function private.start_vacation(p_absence uuid) returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  a public.absences;
begin
  update public.absences set started_at = t, ends_at = private.vacation_end(t)
  where id = p_absence returning * into a;
  update public.players set status = 'tatilde', vacation_delayed = false where id = a.player_id;
end $$;

-- 6.7: tatil günü geldiyse başlat; açık maç varsa ertele (vacation_delayed).
create function private.process_vacation_starts(p_player uuid default null) returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  for r in
    select a.id, a.player_id, p.status
    from public.absences a join public.players p on p.id = a.player_id
    where a.kind = 'tatil' and a.started_at is null and a.cancelled_at is null
      and a.planned_start <= private.ist_day(t)
      and (p_player is null or a.player_id = p_player)
  loop
    if r.status <> 'aktif' then
      update public.absences set cancelled_at = t where id = r.id;
      update public.players set vacation_delayed = false where id = r.player_id;
    elsif private.has_lock(r.player_id) then
      update public.players set vacation_delayed = true where id = r.player_id and not vacation_delayed;
    else
      perform private.start_vacation(r.id);
    end if;
  end loop;
end $$;

create function private.process_vacation_ends() returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  for r in
    select id, player_id, ends_at from public.absences
    where kind = 'tatil' and started_at is not null and ended_at is null and ends_at < t
  loop
    update public.absences set ended_at = r.ends_at where id = r.id;
    update public.players set status = 'aktif' where id = r.player_id and status = 'tatilde';
  end loop;
end $$;

-- ---------------------------------------------------------------- teklif sonuçlandırma
-- Kural 5 + 6.6: sıralamayı uygula, kilitleri kaldır, iki oyuncuya bekleme süresi ver, ertelenmiş tatilleri başlat.
create function private.resolve_challenge(p_challenge uuid, p_challenger_won boolean, p_type public.result_type, p_actor uuid)
returns void language plpgsql set search_path = '' as $$
declare
  c public.challenges;
  t timestamptz := private.now();
  cr int;
  dr int;
begin
  select * into c from public.challenges where id = p_challenge for update;
  if not found then perform private.fail('not_found', 'Teklif bulunamadı.'); end if;
  if c.status in ('tamamlandi', 'iptal') then perform private.fail('already_resolved', 'Bu teklif zaten sonuçlandı.'); end if;

  select rank into cr from public.players where id = c.challenger_id;
  select rank into dr from public.players where id = c.defender_id;
  if p_challenger_won and cr is not null and dr is not null and cr > dr then
    perform private.set_ranking(private.move_in_order(private.ranking_order(), c.challenger_id, dr), 'defi_galibiyet', c.id, p_actor);
  end if;

  update public.challenges
  set status = 'tamamlandi',
      result_type = p_type,
      winner_id = case when p_challenger_won then c.challenger_id else c.defender_id end,
      resolved_at = t
  where id = c.id;

  perform private.finish_challenge(c.id);
end $$;

-- Kilitleri kaldırır, bekleme süresi verir, ertelenmiş tatilleri başlatır.
create function private.finish_challenge(p_challenge uuid) returns void
language plpgsql set search_path = '' as $$
declare
  c public.challenges;
  t timestamptz := private.now();
begin
  select * into c from public.challenges where id = p_challenge;
  delete from public.open_challenge_locks where challenge_id = c.id;
  if c.status = 'tamamlandi' then
    update public.players set waiting_until = private.waiting_end(t)
    where id in (c.challenger_id, c.defender_id);
  end if;
  perform private.process_vacation_starts(c.challenger_id);
  perform private.process_vacation_starts(c.defender_id);
end $$;

-- 6.5: yönetici onayıyla ikisi de hükmen mağlup ve 10 sıra düşer.
create function private.apply_no_show_penalty(p_challenge uuid, p_actor uuid) returns void
language plpgsql set search_path = '' as $$
declare
  c public.challenges;
  s public.league_settings := private.settings();
  ids uuid[];
begin
  select * into c from public.challenges where id = p_challenge for update;
  select array_agg(id) into ids from public.players
  where id in (c.challenger_id, c.defender_id) and rank is not null;
  if ids is not null then
    perform private.set_ranking(
      private.drop_in_order(private.ranking_order(), ids, array_fill(s.no_show_penalty, array[array_length(ids, 1)])),
      'ceza_4_gun', c.id, p_actor);
  end if;
  update public.challenges
  set status = 'tamamlandi', result_type = 'cifte_hukmen', winner_id = null, resolved_at = private.now()
  where id = c.id;
  perform private.finish_challenge(c.id);
end $$;

-- Oyuncunun açık teklifini sonuçsuz iptal eder (pasif/silme/yönetici iptali).
create function private.cancel_open_challenges(p_player uuid, p_note text) returns void
language plpgsql set search_path = '' as $$
declare v_challenge uuid;
begin
  select challenge_id into v_challenge from public.open_challenge_locks where player_id = p_player;
  if v_challenge is not null then
    update public.challenges set status = 'iptal', resolved_at = private.now(), admin_note = p_note where id = v_challenge;
    perform private.finish_challenge(v_challenge);
  end if;
end $$;

-- ---------------------------------------------------------------- kırmızı
create function private.enter_red(p_player uuid, p_actor uuid) returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  s public.league_settings := private.settings();
begin
  -- Tatildeyse tatil biter (hak kullanılmış sayılır); planlanmış tatil iptal edilir (hak geri gelir).
  update public.absences set ended_at = t
  where player_id = p_player and kind = 'tatil' and started_at is not null and ended_at is null;
  update public.absences set cancelled_at = t
  where player_id = p_player and kind = 'tatil' and started_at is null and cancelled_at is null;

  perform private.set_ranking(
    private.drop_in_order(private.ranking_order(), array[p_player], array[s.red_initial_drop]),
    'kirmizi_giris', null, p_actor);
  update public.players set status = 'kirmizi', vacation_delayed = false where id = p_player;
  insert into public.absences (player_id, season_start_year, kind, started_at, created_by)
  values (p_player, coalesce(private.season_start_year(t), extract(year from private.ist_day(t))::int), 'kirmizi', t, p_actor);
end $$;

create function private.exit_red(p_player uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.players set status = 'aktif' where id = p_player;
  update public.absences set ended_at = private.now()
  where player_id = p_player and kind = 'kirmizi' and ended_at is null;
end $$;

-- 6.7: her Pazar 23:59 kırmızıdakiler 2 sıra düşer (sezon arasında ve lig duraklatılmışken düşmez).
create function private.process_weekly_red_drop() returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  s public.league_settings := private.settings();
  d date := private.ist_day(t);
  sunday date := d - extract(dow from d)::int;
  drop_at timestamptz;
  ids uuid[];
begin
  drop_at := private.ist_at(sunday, time '23:59');
  if drop_at > t then
    sunday := sunday - 7;
    drop_at := private.ist_at(sunday, time '23:59');
  end if;

  insert into private.cron_runs (job, run_key) values ('red_weekly', sunday::text) on conflict do nothing;
  if not found then return; end if;
  if not private.in_season(drop_at) or s.league_paused then return; end if;

  select array_agg(p.id order by p.rank) into ids
  from public.players p
  where p.status = 'kirmizi' and p.rank is not null
    and exists (select 1 from public.absences a
                where a.player_id = p.id and a.kind = 'kirmizi' and a.ended_at is null and a.started_at <= drop_at);
  if ids is null then return; end if;

  perform private.set_ranking(
    private.drop_in_order(private.ranking_order(), ids, array_fill(s.red_weekly_drop, array[array_length(ids, 1)])),
    'kirmizi_haftalik', null, null);
end $$;

-- ---------------------------------------------------------------- zamanlanmış görev (her dakika)
create function private.process_deadlines() returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  perform private.lock_ladder();

  -- 6.1: cevap süresi doldu → cevap vermeyen (savunan) hükmen mağlup
  for r in select id from public.challenges where status = 'bekliyor' and respond_by < t order by sent_at loop
    perform private.resolve_challenge(r.id, true, 'hukmen_cevapsiz', null);
  end loop;

  -- 6.5: 4 gün doldu, skor girilmedi → yönetici ceza onayı bekler (sıralama henüz değişmez)
  update public.challenges set status = 'ceza_onay_bekliyor' where status = 'kabul' and play_by < t;

  perform private.process_vacation_ends();
  perform private.process_vacation_starts();
  perform private.process_weekly_red_drop();
end $$;
