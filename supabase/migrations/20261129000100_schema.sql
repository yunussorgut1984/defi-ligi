-- Defi Ligi: tablolar ve kısıtlar.
-- Kurallar: CLAUDE.md. Tüm yazma işlemleri RPC fonksiyonları üzerinden yapılır (bkz. sonraki migration'lar).

create schema if not exists private;

-- ---------------------------------------------------------------- tipler
create type public.player_status as enum (
  'onay_bekliyor', -- kayıt oldu, yönetici onayı bekliyor (7.0)
  'aktif',
  'tatilde',       -- 6.7, sıra korunur
  'kirmizi',       -- 6.7, sıra kaybeder
  'pasif',         -- yönetici geçici olarak ligden çıkardı
  'reddedildi',    -- kayıt başvurusu reddedildi
  'yonetici',      -- yalnızca yönetici hesabı, ligde oynamıyor
  'silindi'        -- hesap silindi, kişisel veri anonimleştirildi (9)
);

create type public.player_role as enum ('player', 'admin');

create type public.challenge_status as enum (
  'bekliyor',            -- cevap bekleniyor (6.1)
  'kabul',               -- kabul edildi, 4 gün içinde oynanmalı (6.5)
  'skor_onay_bekliyor',  -- skor girildi, rakip onayı bekleniyor (4)
  'itirazli',            -- rakip itiraz etti, yönetici karar verecek (4)
  'ceza_onay_bekliyor',  -- 4 gün doldu, yönetici ceza onayı bekleniyor (6.5)
  'tamamlandi',
  'iptal'
);

create type public.result_type as enum (
  'normal',          -- oynandı, skor onaylandı
  'hukmen_red',      -- savunan reddetti (6.2)
  'hukmen_cevapsiz', -- savunan süresinde cevap vermedi (6.1)
  'cifte_hukmen',    -- 4 gün kuralı, ikisi de mağlup (6.5)
  'yonetici'         -- yönetici kararı
);

create type public.absence_kind as enum ('tatil', 'kirmizi');

-- ---------------------------------------------------------------- ayarlar
create table public.league_settings (
  id int primary key default 1 check (id = 1),
  challenge_range int not null default 10 check (challenge_range > 0),
  response_hour int not null default 10 check (response_hour between 0 and 23),
  play_days int not null default 4 check (play_days > 0),
  no_show_penalty int not null default 10 check (no_show_penalty >= 0),
  vacations_per_season int not null default 2 check (vacations_per_season >= 0),
  vacation_days int not null default 5 check (vacation_days > 0),
  red_initial_drop int not null default 10 check (red_initial_drop >= 0),
  red_weekly_drop int not null default 2 check (red_weekly_drop >= 0),
  season_start_month int not null default 11 check (season_start_month between 1 and 12),
  season_end_month int not null default 6 check (season_end_month between 1 and 12),
  end_of_season_blackout_days int not null default 4 check (end_of_season_blackout_days >= 0),
  league_paused boolean not null default false,
  require_admin_mfa boolean not null default true,
  rules_text text not null default '',
  updated_at timestamptz not null default now(),
  -- Sezon yılı aşan bir aralıktır (ör. Kasım–Haziran); hesaplar buna göre yazıldı.
  constraint season_spans_new_year check (season_start_month > season_end_month)
);
insert into public.league_settings default values;

-- ---------------------------------------------------------------- oyuncular
create table public.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  status public.player_status not null default 'onay_bekliyor',
  role public.player_role not null default 'player',
  rank int check (rank is null or rank > 0),
  -- 6.6: maç sonrası bekleme bitişi
  waiting_until timestamptz,
  -- 6.7: tatil günü geldi ama açık maç nedeniyle ertelendi
  vacation_delayed boolean not null default false,
  approved_by uuid references public.players (id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
-- Aynı sırada iki oyuncu olamaz. Deferrable: sıra kaydırma tek transaction içinde yapılabilsin.
alter table public.players
  add constraint players_rank_unique unique (rank) deferrable initially deferred;

-- Kişisel iletişim bilgileri ayrı tabloda: herkes sıralamayı görür, telefonu yalnızca rakip/yönetici (7.4).
create table public.player_contacts (
  player_id uuid primary key references public.players (id) on delete cascade,
  email text,
  phone text
);
create unique index player_contacts_email_unique on public.player_contacts (lower(email)) where email is not null;

-- 9: KVKK onayları
create table public.consents (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  text_version text not null,
  accepted_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- teklifler / maçlar
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  season_start_year int,
  challenger_id uuid not null references public.players (id),
  defender_id uuid not null references public.players (id),
  status public.challenge_status not null default 'bekliyor',
  sent_at timestamptz not null,
  respond_by timestamptz not null,
  -- 6.6: savunan bekleme süresindeyken geldi → reddedilemez
  defender_must_accept boolean not null default false,
  accepted_at timestamptz,
  play_by timestamptz,
  -- Set skorları [teklif yapan, savunan] çiftleri halinde düz dizi: {6,4,3,6,7,5}
  sets smallint[],
  score_entered_by uuid references public.players (id),
  score_entered_at timestamptz,
  winner_id uuid references public.players (id),
  result_type public.result_type,
  resolved_at timestamptz,
  created_by_admin uuid references public.players (id),
  admin_note text,
  created_at timestamptz not null default now(),
  check (challenger_id <> defender_id)
);
create index challenges_challenger_idx on public.challenges (challenger_id, sent_at desc);
create index challenges_defender_idx on public.challenges (defender_id, sent_at desc);
create index challenges_open_idx on public.challenges (status) where status not in ('tamamlandi', 'iptal');

-- 6.4: oyuncu başına tek açık teklif (gönderilen veya alınan). Birincil anahtar bunu veritabanı seviyesinde garanti eder;
-- aynı anda gelen ikinci teklif bu kısıta takılır → ilk gelen geçerlidir.
create table public.open_challenge_locks (
  player_id uuid primary key references public.players (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade
);

-- ---------------------------------------------------------------- tatil / kırmızı
create table public.absences (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  season_start_year int not null,
  kind public.absence_kind not null,
  planned_start date,           -- tatil: oyuncunun seçtiği gün
  started_at timestamptz,
  ends_at timestamptz,          -- tatil: başlangıç günü + 4 gün 23:59
  ended_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references public.players (id),
  created_at timestamptz not null default now(),
  check (kind = 'kirmizi' or planned_start is not null)
);
create index absences_player_idx on public.absences (player_id, season_start_year);

-- ---------------------------------------------------------------- kayıtlar
create table public.rank_history (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  old_rank int,
  new_rank int,
  reason text not null,
  challenge_id uuid references public.challenges (id),
  actor_id uuid references public.players (id),
  created_at timestamptz not null default now()
);
create index rank_history_player_idx on public.rank_history (player_id, created_at desc);

create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.players (id),
  action text not null,
  target_table text,
  target_id text,
  before jsonb,
  after jsonb,
  note text,
  created_at timestamptz not null default now()
);

-- Zamanlanmış işlerin tekrar çalışmasını önlemek için (idempotency), ör. haftalık kırmızı düşüşü.
create table private.cron_runs (
  job text not null,
  run_key text not null,
  ran_at timestamptz not null default now(),
  primary key (job, run_key)
);
