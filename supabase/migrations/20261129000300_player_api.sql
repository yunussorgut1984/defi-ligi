-- Defi Ligi: oyuncu işlemleri (mobil uygulamanın çağırdığı RPC'ler).
-- Her fonksiyon sıralama kilidini alır; kurallar src/rules/challenge.ts ve absence.ts ile aynıdır.

-- ---------------------------------------------------------------- kayıt (7.0)
-- Supabase Auth'a yeni kullanıcı eklenince oyuncu kaydı açılır (onay_bekliyor).
-- Yönetici aynı e-postayla oyuncuyu önceden eklediyse hesap o kayda bağlanır.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_player uuid;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  select c.player_id into v_player
  from public.player_contacts c join public.players p on p.id = c.player_id
  where p.user_id is null and new.email is not null and lower(c.email) = lower(new.email);

  if v_player is not null then
    update public.players set user_id = new.id where id = v_player;
  else
    insert into public.players (user_id, full_name, status)
    values (new.id, coalesce(nullif(trim(meta ->> 'full_name'), ''), split_part(coalesce(new.email, 'Oyuncu'), '@', 1)), 'onay_bekliyor')
    returning id into v_player;
    insert into public.player_contacts (player_id, email, phone)
    values (v_player, new.email, nullif(trim(meta ->> 'phone'), ''));
  end if;

  if meta ? 'kvkk_version' then
    insert into public.consents (player_id, text_version) values (v_player, meta ->> 'kvkk_version');
  end if;
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- teklif gönder (2, 6.4, 6.6, 6.7, 6.8)
create function public.send_challenge(p_defender uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  s public.league_settings;
  me public.players;
  d public.players;
  v_id uuid;
begin
  perform private.lock_ladder();
  me := private.me();
  s := private.settings();

  if s.league_paused or not private.challenge_window_open(t) then
    perform private.fail('window_closed', 'Şu an teklif yapılamaz (sezon arası, sezonun son günleri veya lig duraklatıldı).');
  end if;
  select * into d from public.players where id = p_defender;
  if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if me.id = d.id then perform private.fail('self', 'Kendinize teklif yapamazsınız.'); end if;
  if me.status <> 'aktif' or me.rank is null then
    perform private.fail('challenger_inactive', 'Teklif yapabilmek için aktif oyuncu olmalısınız.');
  end if;
  if private.has_lock(me.id) then perform private.fail('challenger_busy', 'Zaten açık bir teklifiniz var.'); end if;
  if me.vacation_delayed then perform private.fail('challenger_vacation', 'Tatiliniz başlamak üzere; yeni teklif gönderemezsiniz.'); end if;
  if me.waiting_until is not null and t < me.waiting_until then
    perform private.fail('challenger_waiting', 'Maç sonrası bekleme süresindesiniz; ertesi gün 10:00''a kadar teklif gönderemezsiniz.');
  end if;
  if d.status <> 'aktif' or d.rank is null then
    perform private.fail('defender_unavailable', 'Bu oyuncu şu an teklif alamaz (tatilde, kırmızıda veya pasif).');
  end if;
  if private.has_lock(d.id) then perform private.fail('defender_busy', 'Bu oyuncunun açık bir teklifi var.'); end if;
  if d.vacation_delayed then perform private.fail('defender_vacation', 'Bu oyuncu tatile çıkmak üzere.'); end if;
  if me.rank - d.rank < 1 then perform private.fail('not_above', 'Yalnızca sizden yukarıdaki oyunculara teklif yapabilirsiniz.'); end if;
  if me.rank - d.rank > s.challenge_range then
    perform private.fail('too_far', format('En fazla %s sıra yukarıya teklif yapabilirsiniz.', s.challenge_range));
  end if;

  insert into public.challenges (season_start_year, challenger_id, defender_id, status, sent_at, respond_by, defender_must_accept)
  values (private.season_start_year(t), me.id, d.id, 'bekliyor', t, private.response_deadline(t),
          d.waiting_until is not null and t < d.waiting_until)
  returning id into v_id;
  insert into public.open_challenge_locks (player_id, challenge_id) values (me.id, v_id), (d.id, v_id);
  return v_id;
end $$;

-- ---------------------------------------------------------------- teklife cevap (6.1, 6.2, 6.6)
create function public.respond_challenge(p_challenge uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  me public.players;
  c public.challenges;
begin
  perform private.lock_ladder();
  me := private.me();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.defender_id <> me.id then perform private.fail('not_found', 'Teklif bulunamadı.'); end if;
  if c.status <> 'bekliyor' then perform private.fail('not_pending', 'Bu teklif artık cevap beklemiyor.'); end if;
  if t > c.respond_by then
    -- Süre dolmuş ama zamanlayıcı henüz işlememiş: kural gereği hükmen mağlubiyet uygulanır.
    perform private.resolve_challenge(c.id, true, 'hukmen_cevapsiz', null);
    return;
  end if;

  if p_accept then
    update public.challenges set status = 'kabul', accepted_at = t, play_by = private.play_deadline(t) where id = c.id;
  else
    if c.defender_must_accept then
      perform private.fail('must_accept', 'Maç sonrası bekleme süresinde gelen teklif reddedilemez.');
    end if;
    perform private.resolve_challenge(c.id, true, 'hukmen_red', me.id);
  end if;
end $$;

-- ---------------------------------------------------------------- skor gir (3, 4, 6.5)
-- p_sets: [teklif yapan, savunan] çiftleri, ör. {6,4,3,6,7,5}
create function public.submit_score(p_challenge uuid, p_sets int[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  me public.players;
  c public.challenges;
  challenger_won boolean;
begin
  perform private.lock_ladder();
  me := private.me();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or me.id not in (c.challenger_id, c.defender_id) then perform private.fail('not_found', 'Maç bulunamadı.'); end if;
  if c.status <> 'kabul' then perform private.fail('not_accepted', 'Bu maç için şu an skor girilemez.'); end if;
  if t > c.play_by then perform private.fail('play_deadline_passed', 'Maçın oynanma süresi doldu; skor girilemez.'); end if;

  challenger_won := private.validate_sets(p_sets);
  update public.challenges
  set status = 'skor_onay_bekliyor', sets = p_sets::smallint[], score_entered_by = me.id, score_entered_at = t,
      winner_id = case when challenger_won then c.challenger_id else c.defender_id end
  where id = c.id;
end $$;

-- Rakip onaylar (süre dolduktan sonra da geçerli) veya itiraz eder.
create function public.confirm_score(p_challenge uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.players;
  c public.challenges;
begin
  perform private.lock_ladder();
  me := private.me();
  select * into c from public.challenges where id = p_challenge for update;
  if not found or me.id not in (c.challenger_id, c.defender_id) then perform private.fail('not_found', 'Maç bulunamadı.'); end if;
  if c.status <> 'skor_onay_bekliyor' then perform private.fail('not_pending', 'Bu maçta onay bekleyen skor yok.'); end if;
  if c.score_entered_by = me.id then perform private.fail('own_score', 'Kendi girdiğiniz skoru rakibiniz onaylamalı.'); end if;

  if p_accept then
    perform private.resolve_challenge(c.id, c.winner_id = c.challenger_id, 'normal', me.id);
  else
    update public.challenges set status = 'itirazli' where id = c.id;
  end if;
end $$;

-- ---------------------------------------------------------------- tatil (6.7) — onay gerekmez
create function public.schedule_vacation(p_start date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  s public.league_settings;
  me public.players;
  y int;
  used int;
  v_id uuid;
begin
  perform private.lock_ladder();
  me := private.me();
  s := private.settings();
  if me.status <> 'aktif' then perform private.fail('not_active', 'Tatil yalnızca aktif oyuncular için planlanabilir.'); end if;
  if exists (select 1 from public.absences where player_id = me.id and kind = 'tatil' and started_at is null and cancelled_at is null) then
    perform private.fail('already_planned', 'Zaten planlanmış bir tatiliniz var.');
  end if;
  y := private.season_start_year(t);
  if y is null then perform private.fail('off_season', 'Tatil yalnızca içinde bulunulan sezon için planlanabilir.'); end if;
  select count(*) into used from public.absences
  where player_id = me.id and kind = 'tatil' and season_start_year = y and cancelled_at is null;
  if used >= s.vacations_per_season then
    perform private.fail('no_rights', format('Bu sezonki %s tatil hakkınızın tamamını kullandınız.', s.vacations_per_season));
  end if;
  if p_start < private.ist_day(t) then perform private.fail('past_date', 'Tatil başlangıcı geçmiş bir gün olamaz.'); end if;
  if p_start > private.season_last_day(y) then
    perform private.fail('off_season', 'Tatil yalnızca içinde bulunulan sezon için planlanabilir.');
  end if;

  insert into public.absences (player_id, season_start_year, kind, planned_start, created_by)
  values (me.id, y, 'tatil', p_start, me.id) returning id into v_id;
  perform private.process_vacation_starts(me.id);
  return v_id;
end $$;

-- Başlamamış (veya ertelenmiş) tatili iptal eder; hak geri gelir.
create function public.cancel_vacation() returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  perform private.lock_ladder();
  me := private.me();
  update public.absences set cancelled_at = private.now()
  where player_id = me.id and kind = 'tatil' and started_at is null and cancelled_at is null;
  if not found then perform private.fail('no_planned', 'Planlanmış tatiliniz yok.'); end if;
  update public.players set vacation_delayed = false where id = me.id;
end $$;

-- ---------------------------------------------------------------- kırmızı (6.7) — onay gerekmez
create function public.enter_red() returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  perform private.lock_ladder();
  me := private.me();
  if not private.in_season(private.now()) then perform private.fail('off_season', 'Sezon arasında kırmızıya geçilemez.'); end if;
  if me.status not in ('aktif', 'tatilde') then
    perform private.fail('not_active', 'Kırmızıya yalnızca aktif veya tatildeki oyuncular geçebilir.');
  end if;
  if private.has_lock(me.id) then
    perform private.fail('open_challenge', 'Açık teklifiniz veya maçınız sonuçlanmadan kırmızıya geçemezsiniz.');
  end if;
  perform private.enter_red(me.id, me.id);
end $$;

create function public.exit_red() returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  perform private.lock_ladder();
  me := private.me();
  if me.status <> 'kirmizi' then perform private.fail('not_red', 'Kırmızıda değilsiniz.'); end if;
  perform private.exit_red(me.id);
end $$;

-- ---------------------------------------------------------------- iletişim (7.4)
-- Rakibin telefonu yalnızca aralarında açık teklif/maç varken görünür.
create function public.opponent_contact(p_challenge uuid) returns table (full_name text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.players := private.me();
  c public.challenges;
  other uuid;
begin
  select * into c from public.challenges where id = p_challenge;
  if not found or me.id not in (c.challenger_id, c.defender_id) or c.status in ('tamamlandi', 'iptal') then
    perform private.fail('not_found', 'Açık maç bulunamadı.');
  end if;
  other := case when me.id = c.challenger_id then c.defender_id else c.challenger_id end;
  return query select p.full_name, pc.phone from public.players p left join public.player_contacts pc on pc.player_id = p.id where p.id = other;
end $$;

-- ---------------------------------------------------------------- hesap silme (9)
create function private.anonymize_player(p_player uuid, p_actor uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.cancel_open_challenges(p_player, 'Oyuncu silindi');
  update public.absences set cancelled_at = private.now() where player_id = p_player and started_at is null and cancelled_at is null;
  perform private.set_ranking(array_remove(private.ranking_order(), p_player), 'silindi', null, p_actor);
  update public.players
  set status = 'silindi', role = 'player', full_name = 'Silinmiş oyuncu', user_id = null, vacation_delayed = false, waiting_until = null
  where id = p_player;
  delete from public.player_contacts where player_id = p_player;
end $$;

-- Oyuncu kaydını anonimleştirir. Auth kullanıcısının silinmesi Edge Function tarafından yapılır.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  perform private.lock_ladder();
  me := private.me();
  perform private.anonymize_player(me.id, me.id);
end $$;
