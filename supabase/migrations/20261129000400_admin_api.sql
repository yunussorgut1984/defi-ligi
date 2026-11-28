-- Defi Ligi: yönetici işlemleri (7.2 — sınırsız yetki).
-- Lig kuralları yöneticiyi engellemez; yalnızca veri bütünlüğü korunur (7.3). Her işlem admin_log'a yazılır.

-- ---------------------------------------------------------------- kayıt başvuruları
create function public.admin_approve_player(p_player uuid, p_rank int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
  ord uuid[];
begin
  perform private.lock_ladder();
  select * into p from public.players where id = p_player for update;
  if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p.status not in ('onay_bekliyor', 'reddedildi', 'pasif') then
    perform private.fail('bad_status', 'Bu oyuncu onay beklemiyor.');
  end if;
  ord := private.ranking_order();
  ord := private.arr_insert(ord, least(greatest(coalesce(p_rank, array_length(ord, 1) + 1, 1), 1), coalesce(array_length(ord, 1), 0) + 1), p.id);
  update public.players set status = 'aktif', approved_by = coalesce(approved_by, admin), approved_at = coalesce(approved_at, private.now()) where id = p.id;
  perform private.set_ranking(ord, 'yonetici_onay', null, admin);
  perform private.log_admin(admin, 'oyuncu_onayla', 'players', p.id::text, to_jsonb(p), null, format('sıra: %s', p_rank));
end $$;

create function public.admin_reject_player(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
begin
  select * into p from public.players where id = p_player for update;
  if not found or p.status <> 'onay_bekliyor' then perform private.fail('bad_status', 'Bu oyuncu onay beklemiyor.'); end if;
  update public.players set status = 'reddedildi' where id = p.id;
  perform private.log_admin(admin, 'oyuncu_reddet', 'players', p.id::text, to_jsonb(p), null, null);
end $$;

-- ---------------------------------------------------------------- oyuncu yönetimi
-- Oyuncuyu doğrudan ekler (hesabı yoksa). Aynı e-postayla kaydolduğunda hesap bu kayda bağlanır.
create function public.admin_add_player(p_full_name text, p_email text default null, p_phone text default null, p_rank int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  v_id uuid;
  ord uuid[];
begin
  perform private.lock_ladder();
  insert into public.players (full_name, status, approved_by, approved_at)
  values (trim(p_full_name), 'aktif', admin, private.now()) returning id into v_id;
  insert into public.player_contacts (player_id, email, phone) values (v_id, nullif(trim(p_email), ''), nullif(trim(p_phone), ''));
  ord := private.ranking_order();  -- yeni oyuncu henüz sırasız; dizide yok
  ord := private.arr_insert(ord, least(greatest(coalesce(p_rank, coalesce(array_length(ord, 1), 0) + 1), 1), coalesce(array_length(ord, 1), 0) + 1), v_id);
  perform private.set_ranking(ord, 'yonetici_ekle', null, admin);
  perform private.log_admin(admin, 'oyuncu_ekle', 'players', v_id::text, null,
    jsonb_build_object('full_name', p_full_name, 'email', p_email, 'phone', p_phone, 'rank', p_rank), null);
  return v_id;
end $$;

create function public.admin_update_player(p_player uuid, p_full_name text default null, p_email text default null, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  before jsonb;
begin
  select to_jsonb(p) || jsonb_build_object('email', c.email, 'phone', c.phone) into before
  from public.players p left join public.player_contacts c on c.player_id = p.id where p.id = p_player;
  if before is null then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p_full_name is not null then update public.players set full_name = trim(p_full_name) where id = p_player; end if;
  insert into public.player_contacts (player_id, email, phone) values (p_player, nullif(trim(p_email), ''), nullif(trim(p_phone), ''))
  on conflict (player_id) do update
  set email = case when p_email is null then public.player_contacts.email else nullif(trim(p_email), '') end,
      phone = case when p_phone is null then public.player_contacts.phone else nullif(trim(p_phone), '') end;
  perform private.log_admin(admin, 'oyuncu_duzenle', 'players', p_player::text, before,
    jsonb_build_object('full_name', p_full_name, 'email', p_email, 'phone', p_phone), null);
end $$;

-- Herhangi bir oyuncuyu istenen sıraya taşır; diğerleri kayar.
create function public.admin_move_player(p_player uuid, p_rank int, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  v_old int;
begin
  perform private.lock_ladder();
  select rank into v_old from public.players where id = p_player;
  perform private.set_ranking(private.move_in_order(private.ranking_order(), p_player, p_rank), 'yonetici_tasima', null, admin);
  perform private.log_admin(admin, 'sira_tasi', 'players', p_player::text,
    jsonb_build_object('rank', v_old), jsonb_build_object('rank', p_rank), p_note);
end $$;

-- İki oyuncunun yerini değiştirir.
create function public.admin_swap_players(p_a uuid, p_b uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  ord uuid[];
  ia int;
  ib int;
begin
  perform private.lock_ladder();
  ord := private.ranking_order();
  ia := array_position(ord, p_a);
  ib := array_position(ord, p_b);
  if ia is null or ib is null then perform private.fail('not_ranked', 'İki oyuncu da sıralamada olmalı.'); end if;
  ord[ia] := p_b;
  ord[ib] := p_a;
  perform private.set_ranking(ord, 'yonetici_takas', null, admin);
  perform private.log_admin(admin, 'sira_takas', 'players', p_a::text,
    jsonb_build_object('a', p_a, 'a_rank', ia, 'b', p_b, 'b_rank', ib), null, p_note);
end $$;

-- Ligden geçici çıkarma (pasif): açık teklif iptal, sıralamadan çıkar, alttakiler yukarı kayar.
create function public.admin_deactivate_player(p_player uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
begin
  perform private.lock_ladder();
  select * into p from public.players where id = p_player for update;
  if not found or p.status not in ('aktif', 'tatilde', 'kirmizi') then perform private.fail('bad_status', 'Oyuncu ligde değil.'); end if;
  perform private.cancel_open_challenges(p.id, coalesce(p_note, 'Oyuncu pasif yapıldı'));
  update public.absences set ended_at = private.now() where player_id = p.id and started_at is not null and ended_at is null;
  update public.absences set cancelled_at = private.now() where player_id = p.id and started_at is null and cancelled_at is null;
  perform private.set_ranking(array_remove(private.ranking_order(), p.id), 'pasif', null, admin);
  update public.players set status = 'pasif', vacation_delayed = false where id = p.id;
  perform private.log_admin(admin, 'oyuncu_pasif', 'players', p.id::text, to_jsonb(p), null, p_note);
end $$;

create function public.admin_delete_player(p_player uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  before jsonb;
begin
  perform private.lock_ladder();
  select to_jsonb(p) into before from public.players p where id = p_player;
  if before is null then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  perform private.anonymize_player(p_player, admin);
  perform private.log_admin(admin, 'oyuncu_sil', 'players', p_player::text, before, null, p_note);
end $$;

create function public.admin_set_role(p_player uuid, p_role public.player_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  v_old public.player_role;
begin
  select role into v_old from public.players where id = p_player;
  if v_old is null then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p_player = admin and p_role <> 'admin' and (select count(*) from public.players where role = 'admin') = 1 then
    perform private.fail('last_admin', 'Son yöneticinin yetkisi kaldırılamaz.');
  end if;
  update public.players set role = p_role where id = p_player;
  perform private.log_admin(admin, 'rol_degistir', 'players', p_player::text, jsonb_build_object('role', v_old), jsonb_build_object('role', p_role), null);
end $$;

-- Kırmızıya al / çıkar (kural kontrolü yok; açık teklif varsa önce iptal edilir).
create function public.admin_set_red(p_player uuid, p_red boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
begin
  perform private.lock_ladder();
  select * into p from public.players where id = p_player for update;
  if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p_red then
    if p.status not in ('aktif', 'tatilde') then perform private.fail('bad_status', 'Oyuncu aktif veya tatilde olmalı.'); end if;
    perform private.cancel_open_challenges(p.id, coalesce(p_note, 'Yönetici kırmızıya aldı'));
    perform private.enter_red(p.id, admin);
  else
    if p.status <> 'kirmizi' then perform private.fail('bad_status', 'Oyuncu kırmızıda değil.'); end if;
    perform private.exit_red(p.id);
  end if;
  perform private.log_admin(admin, case when p_red then 'kirmizi_al' else 'kirmizi_cikar' end, 'players', p.id::text, to_jsonb(p), null, p_note);
end $$;

-- ---------------------------------------------------------------- teklif / maç yönetimi
-- Kural kontrolü olmadan teklif oluşturur (yalnızca tek açık teklif kilidi korunur).
create function public.admin_create_challenge(p_challenger uuid, p_defender uuid, p_accepted boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  t timestamptz := private.now();
  v_id uuid;
begin
  perform private.lock_ladder();
  if private.has_lock(p_challenger) or private.has_lock(p_defender) then
    perform private.fail('busy', 'Oyunculardan birinin açık teklifi var; önce onu sonuçlandırın veya iptal edin.');
  end if;
  insert into public.challenges (season_start_year, challenger_id, defender_id, status, sent_at, respond_by, accepted_at, play_by, created_by_admin)
  values (private.season_start_year(t), p_challenger, p_defender,
          case when p_accepted then 'kabul'::public.challenge_status else 'bekliyor' end,
          t, private.response_deadline(t),
          case when p_accepted then t end, case when p_accepted then private.play_deadline(t) end, admin)
  returning id into v_id;
  insert into public.open_challenge_locks (player_id, challenge_id) values (p_challenger, v_id), (p_defender, v_id);
  perform private.log_admin(admin, 'teklif_olustur', 'challenges', v_id::text, null,
    jsonb_build_object('challenger', p_challenger, 'defender', p_defender, 'accepted', p_accepted), null);
  return v_id;
end $$;

create function public.admin_cancel_challenge(p_challenge uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  c public.challenges;
begin
  perform private.lock_ladder();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status in ('tamamlandi', 'iptal') then perform private.fail('not_open', 'Açık teklif bulunamadı.'); end if;
  update public.challenges set status = 'iptal', resolved_at = private.now(), admin_note = p_note where id = c.id;
  perform private.finish_challenge(c.id);
  perform private.log_admin(admin, 'teklif_iptal', 'challenges', c.id::text, to_jsonb(c), null, p_note);
end $$;

-- Açık herhangi bir teklif/maçı sonuçlandırır: skorla (p_sets) veya doğrudan kazananla (p_challenger_won).
-- İtirazları karara bağlamak için de kullanılır.
create function public.admin_set_result(p_challenge uuid, p_sets int[] default null, p_challenger_won boolean default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  c public.challenges;
  won boolean;
begin
  perform private.lock_ladder();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status in ('tamamlandi', 'iptal') then perform private.fail('not_open', 'Açık teklif bulunamadı.'); end if;
  if p_sets is not null then
    won := private.validate_sets(p_sets);
    update public.challenges set sets = p_sets::smallint[], score_entered_by = admin, score_entered_at = private.now() where id = c.id;
  elsif p_challenger_won is not null then
    won := p_challenger_won;
  else
    perform private.fail('missing', 'Skor veya kazanan belirtilmeli.');
  end if;
  update public.challenges set admin_note = p_note where id = c.id;
  perform private.resolve_challenge(c.id, won, case when p_sets is not null then 'normal'::public.result_type else 'yonetici' end, admin);
  perform private.log_admin(admin, 'sonuc_belirle', 'challenges', c.id::text, to_jsonb(c),
    jsonb_build_object('sets', p_sets, 'challenger_won', won), p_note);
end $$;

-- 6.5: 4 gün cezası. Onay → ikisi de hükmen mağlup, 10 sıra düşer. Red → ek süre (gün) veya iptal.
create function public.admin_penalty_decision(p_challenge uuid, p_approve boolean, p_extend_days int default 0, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  c public.challenges;
begin
  perform private.lock_ladder();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status <> 'ceza_onay_bekliyor' then perform private.fail('not_pending', 'Ceza onayı bekleyen maç bulunamadı.'); end if;
  if p_approve then
    perform private.apply_no_show_penalty(c.id, admin);
  elsif p_extend_days > 0 then
    update public.challenges
    set status = 'kabul',
        play_by = private.ist_at(private.ist_day(private.now()) + p_extend_days - 1, time '23:59:59.999'),
        admin_note = p_note
    where id = c.id;
  else
    update public.challenges set status = 'iptal', resolved_at = private.now(), admin_note = p_note where id = c.id;
    perform private.finish_challenge(c.id);
  end if;
  perform private.log_admin(admin, case when p_approve then 'ceza_onayla' else 'ceza_reddet' end, 'challenges', c.id::text,
    to_jsonb(c), jsonb_build_object('extend_days', p_extend_days), p_note);
end $$;

-- Teklif süresini değiştirir (cevap veya oynama süresi).
create function public.admin_set_deadline(p_challenge uuid, p_deadline timestamptz, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  c public.challenges;
begin
  perform private.lock_ladder();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status not in ('bekliyor', 'kabul') then perform private.fail('not_open', 'Süresi değiştirilebilir teklif bulunamadı.'); end if;
  if c.status = 'bekliyor' then
    update public.challenges set respond_by = p_deadline where id = c.id;
  else
    update public.challenges set play_by = p_deadline where id = c.id;
  end if;
  perform private.log_admin(admin, 'sure_degistir', 'challenges', c.id::text, to_jsonb(c), jsonb_build_object('deadline', p_deadline), p_note);
end $$;

-- ---------------------------------------------------------------- geri alma
-- Bir rank_history kaydından itibaren sonraki tüm sıra değişikliklerini geri alır:
-- sıralamayı o kayıttan hemen önceki haline döndürür.
create function public.admin_restore_ranking(p_history_id bigint, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  ord uuid[];
begin
  perform private.lock_ladder();
  if not exists (select 1 from public.rank_history where id = p_history_id) then
    perform private.fail('not_found', 'Kayıt bulunamadı.');
  end if;
  -- Her oyuncunun o kayıttan önceki sırası = o kayıttan itibaren ilk değişikliğinin old_rank'i; değişmemişse şimdiki sırası.
  with first_change as (
    select distinct on (player_id) player_id, old_rank
    from public.rank_history where id >= p_history_id
    order by player_id, id
  )
  -- Şu an ligde olan herkes yeni sıralamada yer alır; o tarihte ligde olmayanlar (sonradan eklenenler) sona eklenir.
  select coalesce(array_agg(p.id order by
           case when fc.player_id is null then p.rank else fc.old_rank end nulls last, p.rank), '{}')
  into ord
  from public.players p left join first_change fc on fc.player_id = p.id
  where p.status in ('aktif', 'tatilde', 'kirmizi');
  perform private.set_ranking(ord, 'yonetici_geri_al', null, admin);
  perform private.log_admin(admin, 'sira_geri_al', 'rank_history', p_history_id::text, null, null, p_note);
end $$;

-- ---------------------------------------------------------------- ayarlar
-- Örnek: select admin_update_settings('{"challenge_range": 8, "league_paused": true}');
create function public.admin_update_settings(p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  before public.league_settings := private.settings();
  merged public.league_settings;
begin
  merged := jsonb_populate_record(before, p_changes - 'id');
  update public.league_settings set
    challenge_range = merged.challenge_range, response_hour = merged.response_hour, play_days = merged.play_days,
    no_show_penalty = merged.no_show_penalty, vacations_per_season = merged.vacations_per_season,
    vacation_days = merged.vacation_days, red_initial_drop = merged.red_initial_drop, red_weekly_drop = merged.red_weekly_drop,
    season_start_month = merged.season_start_month, season_end_month = merged.season_end_month,
    end_of_season_blackout_days = merged.end_of_season_blackout_days, league_paused = merged.league_paused,
    require_admin_mfa = merged.require_admin_mfa, rules_text = merged.rules_text, updated_at = now()
  where id = 1;
  perform private.log_admin(admin, 'ayar_degistir', 'league_settings', '1', to_jsonb(before), p_changes, null);
end $$;
