-- Bildirimler ve hatırlatmalar (CLAUDE.md 7.4).
-- Her bildirim önce `notifications` tablosuna yazılır (uygulama içi bildirim listesi);
-- telefona gönderim (push) ayrı bir zamanlanmış görevle yapılır (bkz. ..._push_cron.sql).

create table public.notifications (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  -- Aynı hatırlatmanın iki kez gönderilmemesi için (ör. 'cevap_hatirlatma:<defi id>')
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_sent_at timestamptz
);
create index notifications_player_idx on public.notifications (player_id, created_at desc);
create index notifications_unsent_idx on public.notifications (id) where push_sent_at is null;

-- Telefon bildirim anahtarları (Expo push token). Bir cihaz başka hesapla girerse anahtar o hesaba taşınır.
create table public.push_tokens (
  token text primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;
revoke all on public.notifications, public.push_tokens from anon, authenticated;
grant select on public.notifications to authenticated;
create policy "kendi bildirimleri" on public.notifications for select to authenticated
  using (player_id in (select id from public.players where user_id = (select auth.uid())));

-- ---------------------------------------------------------------- yardımcılar
create function private.notify(p_player uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}'::jsonb, p_dedupe text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (player_id, kind, title, body, data, dedupe_key)
  select p_player, p_kind, p_title, p_body, coalesce(p_data, '{}'::jsonb), p_dedupe
  where p_player is not null
    and exists (select 1 from public.players where id = p_player and status <> 'silindi')
  on conflict (dedupe_key) do nothing
$$;

create function private.notify_admins(p_kind text, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  select private.notify(id, p_kind, p_title, p_body, p_data) from public.players where role = 'admin'
$$;

create function private.pname(p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.players where id = p), 'Oyuncu')
$$;

create function private.prank(p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select rank::text || '.' from public.players where id = p), '-')
$$;

-- "2 Ara Çarşamba 23:59" biçimi (Türkiye saati)
create function private.fmt(ts timestamptz) returns text
language sql immutable set search_path = '' as $$
  select extract(day from ts at time zone 'Europe/Istanbul')::int || ' ' ||
    (array['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'])[extract(month from ts at time zone 'Europe/Istanbul')::int] || ' ' ||
    (array['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'])[extract(dow from ts at time zone 'Europe/Istanbul')::int + 1] || ' ' ||
    to_char(ts at time zone 'Europe/Istanbul', 'HH24:MI')
$$;

create function private.fmt_sets(s smallint[]) returns text
language sql immutable set search_path = '' as $$
  select string_agg(s[2 * i + 1] || '-' || s[2 * i + 2], ' ' order by i)
  from generate_series(0, coalesce(array_length(s, 1), 0) / 2 - 1) as i
$$;

-- ---------------------------------------------------------------- defi olayları
create function private.on_challenge_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c uuid := new.challenger_id;
  d uuid := new.defender_id;
  cn text := private.pname(new.challenger_id);
  dn text := private.pname(new.defender_id);
  dat jsonb := jsonb_build_object('screen', 'defilerim', 'challenge_id', new.id);
  other uuid;
  loser uuid;
begin
  if tg_op = 'INSERT' then
    if new.status = 'bekliyor' then
      perform private.notify(d, 'defi_geldi', 'Yeni defi 🎾',
        format('%s (%s) size defi gönderdi. %s tarihine kadar cevap verin; cevap vermezseniz hükmen mağlup sayılırsınız.',
               cn, private.prank(c), private.fmt(new.respond_by)), dat);
    elsif new.status = 'kabul' then
      perform private.notify(c, 'defi_olusturuldu', 'Yönetici defi oluşturdu',
        format('%s ile maçınız %s tarihine kadar oynanmalı.', dn, private.fmt(new.play_by)), dat);
      perform private.notify(d, 'defi_olusturuldu', 'Yönetici defi oluşturdu',
        format('%s ile maçınız %s tarihine kadar oynanmalı.', cn, private.fmt(new.play_by)), dat);
    end if;
    return new;
  end if;

  if new.status is not distinct from old.status then return new; end if;

  case new.status
    when 'kabul' then
      if old.status = 'bekliyor' then
        perform private.notify(c, 'defi_kabul', 'Definiz kabul edildi',
          format('%s definizi kabul etti. Maç en geç %s tarihine kadar oynanmalı.', dn, private.fmt(new.play_by)), dat);
      else
        perform private.notify(c, 'ek_sure', 'Maça ek süre verildi', format('Yeni son tarih: %s.', private.fmt(new.play_by)), dat);
        perform private.notify(d, 'ek_sure', 'Maça ek süre verildi', format('Yeni son tarih: %s.', private.fmt(new.play_by)), dat);
      end if;
    when 'skor_onay_bekliyor' then
      other := case when new.score_entered_by = c then d else c end;
      perform private.notify(other, 'skor_onay', 'Skoru onaylayın',
        format('%s skoru girdi: %s (önce %s). %s tarihine kadar onaylamaz veya itiraz etmezseniz otomatik onaylanır.',
               private.pname(new.score_entered_by), private.fmt_sets(new.sets), cn, private.fmt(new.confirm_by)), dat);
    when 'itirazli' then
      perform private.notify(new.score_entered_by, 'itiraz', 'Skorunuza itiraz edildi', 'Maç yönetici kararına gönderildi.', dat);
      perform private.notify_admins('yonetici_itiraz', 'İtirazlı maç',
        format('%s – %s maçının skoruna itiraz edildi.', cn, dn), jsonb_build_object('screen', 'yonetici_defi', 'challenge_id', new.id));
    when 'ceza_onay_bekliyor' then
      perform private.notify(c, 'sure_doldu', 'Maç süresi doldu', 'Maç süresinde oynanmadı. Yönetici kararı bekleniyor (ceza: sıra düşüşü).', dat);
      perform private.notify(d, 'sure_doldu', 'Maç süresi doldu', 'Maç süresinde oynanmadı. Yönetici kararı bekleniyor (ceza: sıra düşüşü).', dat);
      perform private.notify_admins('yonetici_ceza', 'Ceza onayı bekliyor',
        format('%s – %s maçı 4 gün içinde oynanmadı.', cn, dn), jsonb_build_object('screen', 'yonetici_defi', 'challenge_id', new.id));
    when 'iptal' then
      perform private.notify(c, 'defi_iptal', 'Defi iptal edildi', format('%s ile definiz iptal edildi; sıralama değişmedi.', dn), dat);
      perform private.notify(d, 'defi_iptal', 'Defi iptal edildi', format('%s ile definiz iptal edildi; sıralama değişmedi.', cn), dat);
    when 'tamamlandi' then
      if new.result_type = 'cifte_hukmen' then
        perform private.notify(c, 'ceza', '4 gün cezası uygulandı', format('Maç oynanmadığı için hükmen mağlup sayıldınız. Yeni sıranız: %s', private.prank(c)), dat);
        perform private.notify(d, 'ceza', '4 gün cezası uygulandı', format('Maç oynanmadığı için hükmen mağlup sayıldınız. Yeni sıranız: %s', private.prank(d)), dat);
      elsif new.result_type in ('hukmen_red', 'hukmen_cevapsiz') then
        perform private.notify(c, 'hukmen_galibiyet', 'Hükmen galibiyet 🏆',
          format('%s defiye %s; hükmen galip sayıldınız. Yeni sıranız: %s',
                 dn, case when new.result_type = 'hukmen_red' then 'reddetti' else 'süresinde cevap vermedi' end, private.prank(c)), dat);
        perform private.notify(d, 'hukmen_maglubiyet', 'Hükmen mağlubiyet',
          format('%s defiye %s; hükmen mağlup sayıldınız. Yeni sıranız: %s',
                 cn, case when new.result_type = 'hukmen_red' then 'reddettiğiniz için' else 'süresinde cevap vermediğiniz için' end, private.prank(d)), dat);
      else
        loser := case when new.winner_id = c then d else c end;
        perform private.notify(new.winner_id, 'galibiyet', 'Tebrikler, kazandınız! 🏆',
          format('%s karşısında %s. Sıranız: %s%s', private.pname(loser), coalesce(private.fmt_sets(new.sets), 'galip geldiniz'), private.prank(new.winner_id),
                 case when new.auto_confirmed then ' (skor otomatik onaylandı)' else '' end), dat);
        perform private.notify(loser, 'maglubiyet', 'Maç sonucu',
          format('%s maçı kazandı%s. Sıranız: %s%s', private.pname(new.winner_id), coalesce(' (' || private.fmt_sets(new.sets) || ')', ''), private.prank(loser),
                 case when new.auto_confirmed then ' (skor otomatik onaylandı)' else '' end), dat);
      end if;
    else
      null;
  end case;
  return new;
end $$;

create trigger challenges_notify
after insert or update of status, play_by on public.challenges
for each row execute function private.on_challenge_change();

-- ---------------------------------------------------------------- oyuncu olayları
create function private.on_player_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dat jsonb := jsonb_build_object('screen', 'profil');
  a public.absences;
begin
  if tg_op = 'INSERT' then
    if new.status = 'onay_bekliyor' then
      perform private.notify_admins('yonetici_basvuru', 'Yeni kayıt başvurusu', format('%s lige katılmak istiyor.', new.full_name),
        jsonb_build_object('screen', 'yonetici_basvurular'));
    end if;
    return new;
  end if;

  if new.status is not distinct from old.status then return new; end if;

  if old.status in ('onay_bekliyor', 'pasif', 'reddedildi') and new.status = 'aktif' then
    -- (Sıra bu anda henüz atanmamış olabilir; sıra numarası mesaja yazılmaz.)
    perform private.notify(new.id, 'onaylandi', 'Lige hoş geldiniz! 🎾', 'Hesabınız onaylandı, sıralamaya eklendiniz. Artık defi gönderebilirsiniz.', jsonb_build_object('screen', 'siralama'));
  elsif new.status = 'reddedildi' then
    perform private.notify(new.id, 'reddedildi', 'Başvurunuz onaylanmadı', 'Bilgi için lig yönetimiyle iletişime geçebilirsiniz.', dat);
  elsif new.status = 'pasif' then
    perform private.notify(new.id, 'pasif', 'Hesabınız pasif yapıldı', 'Lig yönetimi sizi geçici olarak ligden çıkardı.', dat);
  elsif new.status = 'tatilde' then
    select * into a from public.absences where player_id = new.id and kind = 'tatil' and started_at is not null and ended_at is null order by started_at desc limit 1;
    perform private.notify(new.id, 'tatil_basladi', 'Tatiliniz başladı 🌴', format('Tatiliniz %s tarihinde bitecek; sıranız korunuyor.', private.fmt(a.ends_at)), dat);
  elsif old.status = 'tatilde' and new.status = 'aktif' then
    perform private.notify(new.id, 'tatil_bitti', 'Tatiliniz bitti', 'Tekrar teklif alabilir ve gönderebilirsiniz.', dat);
  elsif new.status = 'kirmizi' then
    perform private.notify(new.id, 'kirmizi', 'Kırmızıya geçtiniz',
      format('Yeni sıranız: %s. Kırmızıda kaldığınız sürece her Pazar 23:59''da sıra kaybedersiniz.', new.rank), dat);
  elsif old.status = 'kirmizi' and new.status = 'aktif' then
    perform private.notify(new.id, 'kirmizi_cikis', 'Kırmızıdan çıktınız', format('%s. sıradan lige döndünüz.', new.rank), dat);
  end if;
  return new;
end $$;

create trigger players_notify
after insert or update of status on public.players
for each row execute function private.on_player_change();

-- Sıra değişiklikleri: yönetici işlemleri (etkilenen herkese, 7.3) ve kırmızı haftalık düşüşü.
-- Defi sonucu/ceza bildirimleri defi tetikleyicisinden gider; kayan oyunculara ayrıca bildirim gönderilmez.
create function private.on_rank_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.new_rank is null or new.old_rank is null then return new; end if;
  if new.reason like 'yonetici_%' and new.reason <> 'yonetici_onay' and new.reason <> 'yonetici_ekle' then
    perform private.notify(new.player_id, 'sira_degisti', 'Sıranız değişti',
      format('Yönetici işlemiyle sıranız %s. → %s. oldu.', new.old_rank, new.new_rank), jsonb_build_object('screen', 'siralama'));
  elsif new.reason = 'kirmizi_haftalik' and (select status from public.players where id = new.player_id) = 'kirmizi'
        and new.new_rank > new.old_rank then
    perform private.notify(new.player_id, 'kirmizi_dusus', 'Kırmızı: sıra düşüşü',
      format('Kırmızıda olduğunuz için sıranız %s. → %s. oldu.', new.old_rank, new.new_rank), jsonb_build_object('screen', 'profil'));
  end if;
  return new;
end $$;

create trigger rank_history_notify
after insert on public.rank_history
for each row execute function private.on_rank_history();

-- ---------------------------------------------------------------- hatırlatmalar (her dakika process_deadlines içinden)
create function private.enqueue_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := private.now();
  r record;
begin
  -- Cevap süresinin bitmesine 1 saat kala (ör. 09:00)
  for r in select * from public.challenges where status = 'bekliyor' and respond_by - interval '1 hour' <= t and respond_by > t loop
    perform private.notify(r.defender_id, 'hatirlatma_cevap', '⏰ Defiye cevap vermeyi unutmayın',
      format('%s defisine %s tarihine kadar cevap vermezseniz hükmen mağlup sayılırsınız.', private.pname(r.challenger_id), private.fmt(r.respond_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_cevap:' || r.id);
  end loop;

  -- Maçın son gününden bir önceki gün saat 09:00 (4 günlük sürede 3. gün sabahı)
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

  -- Skor onayının otomatik onaya dönmesine 1 saat kala
  for r in select * from public.challenges where status = 'skor_onay_bekliyor' and confirm_by - interval '1 hour' <= t and confirm_by > t loop
    perform private.notify(case when r.score_entered_by = r.challenger_id then r.defender_id else r.challenger_id end,
      'hatirlatma_onay', '⏰ Skor onayı',
      format('Girilen skor (%s) %s tarihinde otomatik onaylanacak. İtirazınız varsa şimdi bildirin.', private.fmt_sets(r.sets), private.fmt(r.confirm_by)),
      jsonb_build_object('screen', 'defilerim', 'challenge_id', r.id), 'hatirlatma_onay:' || r.id);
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
end $$;

-- ---------------------------------------------------------------- oyuncu API'si
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players := private.me();
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[.+\]$' then
    perform private.fail('bad_token', 'Geçersiz bildirim anahtarı.');
  end if;
  insert into public.push_tokens (token, player_id, platform, updated_at) values (p_token, me.id, p_platform, now())
  on conflict (token) do update set player_id = excluded.player_id, platform = excluded.platform, updated_at = now();
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and player_id = (private.me()).id
$$;

create function public.mark_notifications_read() returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where player_id = (private.me()).id and read_at is null
$$;

-- Hesap silinince bildirim anahtarları da silinir.
create or replace function private.anonymize_player(p_player uuid, p_actor uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.cancel_open_challenges(p_player, 'Oyuncu silindi');
  update public.absences set cancelled_at = private.now() where player_id = p_player and started_at is null and cancelled_at is null;
  perform private.set_ranking(array_remove(private.ranking_order(), p_player), 'silindi', null, p_actor);
  update public.players
  set status = 'silindi', role = 'player', is_founder = false, full_name = 'Silinmiş oyuncu',
      user_id = null, vacation_delayed = false, waiting_until = null
  where id = p_player;
  delete from public.player_contacts where player_id = p_player;
  delete from public.push_tokens where player_id = p_player;
  delete from public.notifications where player_id = p_player;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;
revoke all on function public.register_push_token(text, text), public.unregister_push_token(text), public.mark_notifications_read() from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text), public.mark_notifications_read() to authenticated;
