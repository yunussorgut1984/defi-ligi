-- Maç planlama (7.4), duyurular (7.5) ve sezon arşivi (7.5 / 6.8).

-- ================================================================ maç planlama
-- Kabul edilen maç için tek aktif plan: biri tarih-saat-kort önerir, diğeri onaylar; karşı öneri planın üzerine yazar.
create table public.match_schedules (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  proposed_by uuid not null references public.players (id),
  starts_at timestamptz not null,
  court text,
  status text not null default 'onerildi' check (status in ('onerildi', 'onaylandi')),
  updated_at timestamptz not null default now()
);
alter table public.match_schedules enable row level security;
revoke all on public.match_schedules from anon, authenticated;
grant select on public.match_schedules to authenticated;
create policy "giriş yapan okur" on public.match_schedules for select to authenticated using (true);

create function public.propose_match_time(p_challenge uuid, p_starts_at timestamptz, p_court text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.players := private.me();
  c public.challenges;
  other uuid;
begin
  select * into c from public.challenges where id = p_challenge;
  if not found or me.id not in (c.challenger_id, c.defender_id) then perform private.fail('not_found', 'Maç bulunamadı.'); end if;
  if c.status <> 'kabul' then perform private.fail('not_accepted', 'Yalnızca kabul edilmiş ve henüz oynanmamış maç planlanabilir.'); end if;
  if p_starts_at < private.now() then perform private.fail('past_time', 'Geçmiş bir zaman seçilemez.'); end if;
  if p_starts_at > c.play_by then
    perform private.fail('after_deadline', format('Maç en geç %s tarihine kadar oynanmalı.', private.fmt(c.play_by)));
  end if;
  insert into public.match_schedules (challenge_id, proposed_by, starts_at, court, status, updated_at)
  values (c.id, me.id, p_starts_at, nullif(trim(p_court), ''), 'onerildi', now())
  on conflict (challenge_id) do update
  set proposed_by = excluded.proposed_by, starts_at = excluded.starts_at, court = excluded.court, status = 'onerildi', updated_at = now();
  other := case when me.id = c.challenger_id then c.defender_id else c.challenger_id end;
  perform private.notify(other, 'mac_onerisi', 'Maç zamanı önerisi 📅',
    format('%s maç için %s%s önerdi. Onaylayın veya başka bir zaman önerin.', me.full_name, private.fmt(p_starts_at),
           coalesce(', ' || nullif(trim(p_court), ''), '')),
    jsonb_build_object('screen', 'defilerim', 'challenge_id', c.id));
end $$;

create function public.accept_match_time(p_challenge uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.players := private.me();
  c public.challenges;
  s public.match_schedules;
begin
  select * into c from public.challenges where id = p_challenge;
  if not found or me.id not in (c.challenger_id, c.defender_id) then perform private.fail('not_found', 'Maç bulunamadı.'); end if;
  select * into s from public.match_schedules where challenge_id = c.id for update;
  if not found or s.status <> 'onerildi' then perform private.fail('no_proposal', 'Onay bekleyen bir maç zamanı önerisi yok.'); end if;
  if s.proposed_by = me.id then perform private.fail('own_proposal', 'Kendi önerinizi rakibiniz onaylamalı.'); end if;
  update public.match_schedules set status = 'onaylandi', updated_at = now() where challenge_id = c.id;
  perform private.notify(s.proposed_by, 'mac_planlandi', 'Maç planlandı ✅',
    format('%s önerinizi onayladı: %s%s.', me.full_name, private.fmt(s.starts_at), coalesce(', ' || s.court, '')),
    jsonb_build_object('screen', 'defilerim', 'challenge_id', c.id));
end $$;

-- ================================================================ duyurular
create table public.announcements (
  id bigint generated always as identity primary key,
  admin_id uuid references public.players (id),
  title text not null check (length(trim(title)) > 0),
  body text not null check (length(trim(body)) > 0),
  recipients int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
create policy "giriş yapan okur" on public.announcements for select to authenticated using (true);

-- Ligdeki herkese (aktif, tatilde, kırmızı ve yalnız yönetici hesapları) bildirim olarak gider.
create function public.admin_announce(p_title text, p_body text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  v_id bigint;
  n int;
begin
  insert into public.announcements (admin_id, title, body) values (admin, trim(p_title), trim(p_body)) returning id into v_id;
  insert into public.notifications (player_id, kind, title, body, data, dedupe_key)
  select p.id, 'duyuru', '📢 ' || trim(p_title), trim(p_body), jsonb_build_object('announcement_id', v_id), 'duyuru:' || v_id || ':' || p.id
  from public.players p
  where p.status in ('aktif', 'tatilde', 'kirmizi', 'yonetici');
  get diagnostics n = row_count;
  update public.announcements set recipients = n where id = v_id;
  perform private.log_admin(admin, 'duyuru', 'announcements', v_id::text, null, jsonb_build_object('title', p_title), null);
  return n;
end $$;

-- ================================================================ sezon arşivi
create table public.season_archives (
  season_start_year int primary key,
  archived_at timestamptz not null default now(),
  archived_by uuid references public.players (id)
);
create table public.season_rankings (
  season_start_year int not null references public.season_archives (season_start_year) on delete cascade,
  rank int not null,
  player_id uuid references public.players (id) on delete set null,
  full_name text not null,
  status text not null,
  wins int not null default 0,
  losses int not null default 0,
  primary key (season_start_year, rank)
);
alter table public.season_archives enable row level security;
alter table public.season_rankings enable row level security;
revoke all on public.season_archives, public.season_rankings from anon, authenticated;
grant select on public.season_archives, public.season_rankings to authenticated;
create policy "giriş yapan okur" on public.season_archives for select to authenticated using (true);
create policy "giriş yapan okur" on public.season_rankings for select to authenticated using (true);

-- Sıralamanın o anki halini sezon arşivine yazar (yeniden çalıştırılırsa günceller).
create function private.archive_season(p_year int, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.season_archives (season_start_year, archived_by) values (p_year, p_actor)
  on conflict (season_start_year) do update set archived_at = now(), archived_by = excluded.archived_by;
  delete from public.season_rankings where season_start_year = p_year;
  insert into public.season_rankings (season_start_year, rank, player_id, full_name, status, wins, losses)
  select p_year, p.rank, p.id, p.full_name, p.status::text,
    (select count(*) from public.challenges c where c.season_start_year = p_year and c.status = 'tamamlandi' and c.winner_id = p.id),
    (select count(*) from public.challenges c where c.season_start_year = p_year and c.status = 'tamamlandi'
       and p.id in (c.challenger_id, c.defender_id) and c.winner_id is distinct from p.id)
  from public.players p where p.rank is not null;
end $$;

create function public.admin_archive_season(p_year int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  y int := coalesce(p_year, private.season_start_year(private.now()), extract(year from private.ist_day(private.now()))::int - 1);
begin
  perform private.archive_season(y, admin);
  perform private.log_admin(admin, 'sezon_arsivle', 'season_archives', y::text, null, null, null);
end $$;

-- Sezon bittikten sonraki ilk çalışmada biten sezonu otomatik arşivler (sıralama Kasım'da kaldığı yerden devam eder).
create function private.auto_archive_season() returns void
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  y int;
begin
  if private.in_season(t) then return; end if;
  -- Sezon arası (Temmuz–Ekim): biten sezon geçen yılın Kasım'ında başlamıştı.
  y := extract(year from private.ist_day(t))::int - 1;
  if exists (select 1 from public.season_archives where season_start_year = y) then return; end if;
  perform private.archive_season(y, null);
end $$;

-- ================================================================ hatırlatma ve zamanlayıcı güncellemesi
create or replace function private.enqueue_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  for r in select * from public.challenges where status = 'bekliyor' and respond_by - interval '1 hour' <= t and respond_by > t loop
    perform private.notify(r.defender_id, 'hatirlatma_cevap', '⏰ Defiye cevap vermeyi unutmayın',
      format('%s defisine %s tarihine kadar cevap vermezseniz hükmen mağlup sayılırsınız.', private.pname(r.challenger_id), private.fmt(r.respond_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_cevap:' || r.id);
  end loop;

  for r in select * from public.challenges
           where status = 'kabul' and play_by > t
             and t >= private.ist_at(private.ist_day(play_by) - 1, time '09:00') loop
    perform private.notify(r.challenger_id, 'hatirlatma_mac', '⏰ Maçınız için son gün yaklaşıyor',
      format('%s ile maçınızı %s tarihine kadar oynayıp skoru girmelisiniz.', private.pname(r.defender_id), private.fmt(r.play_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_mac:' || r.id || ':' || r.play_by);
    perform private.notify(r.defender_id, 'hatirlatma_mac', '⏰ Maçınız için son gün yaklaşıyor',
      format('%s ile maçınızı %s tarihine kadar oynayıp skoru girmelisiniz.', private.pname(r.challenger_id), private.fmt(r.play_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_mac_d:' || r.id || ':' || r.play_by);
  end loop;

  for r in select * from public.challenges where status = 'skor_onay_bekliyor' and confirm_by - interval '1 hour' <= t and confirm_by > t loop
    perform private.notify(case when r.score_entered_by = r.challenger_id then r.defender_id else r.challenger_id end,
      'hatirlatma_onay', '⏰ Skor onayı',
      format('Girilen skor (%s) %s tarihinde otomatik onaylanacak. İtirazınız varsa şimdi bildirin.', private.fmt_sets(r.sets), private.fmt(r.confirm_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_onay:' || r.id);
  end loop;

  -- 7.4: planlanan maçtan 2 saat önce
  for r in select s.*, c.challenger_id, c.defender_id from public.match_schedules s join public.challenges c on c.id = s.challenge_id
           where s.status = 'onaylandi' and c.status = 'kabul' and s.starts_at - interval '2 hours' <= t and s.starts_at > t loop
    perform private.notify(r.challenger_id, 'hatirlatma_planli', '🎾 Maçınız yaklaşıyor',
      format('%s ile maçınız %s%s.', private.pname(r.defender_id), private.fmt(r.starts_at), coalesce(', ' || r.court, '')),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.challenge_id), 'hatirlatma_planli:' || r.challenge_id || ':' || r.starts_at);
    perform private.notify(r.defender_id, 'hatirlatma_planli', '🎾 Maçınız yaklaşıyor',
      format('%s ile maçınız %s%s.', private.pname(r.challenger_id), private.fmt(r.starts_at), coalesce(', ' || r.court, '')),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.challenge_id), 'hatirlatma_planli_d:' || r.challenge_id || ':' || r.starts_at);
  end loop;
end $$;

create or replace function private.process_deadlines() returns void
language plpgsql set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  perform private.lock_ladder();

  for r in select id from public.challenges where status = 'bekliyor' and respond_by < t order by sent_at loop
    perform private.resolve_challenge(r.id, true, 'hukmen_cevapsiz', null);
  end loop;

  for r in select id, winner_id = challenger_id as challenger_won from public.challenges
           where status = 'skor_onay_bekliyor' and confirm_by < t order by score_entered_at loop
    update public.challenges set auto_confirmed = true where id = r.id;
    perform private.resolve_challenge(r.id, r.challenger_won, 'normal', null);
  end loop;

  update public.challenges set status = 'ceza_onay_bekliyor' where status = 'kabul' and play_by < t;

  perform private.process_vacation_ends();
  perform private.process_vacation_starts();
  perform private.process_weekly_red_drop();
  perform private.enqueue_reminders();
  perform private.auto_archive_season();
end $$;

-- ================================================================ yetkiler
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;
revoke all on function public.propose_match_time(uuid, timestamptz, text), public.accept_match_time(uuid),
  public.admin_announce(text, text), public.admin_archive_season(int) from public, anon;
grant execute on function public.propose_match_time(uuid, timestamptz, text), public.accept_match_time(uuid),
  public.admin_announce(text, text), public.admin_archive_season(int) to authenticated;
