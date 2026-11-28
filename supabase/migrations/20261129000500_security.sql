-- Defi Ligi: erişim kuralları (RLS) ve yetkiler.
-- İlke: istemci tablolara doğrudan YAZAMAZ; tüm değişiklikler kuralları uygulayan RPC fonksiyonlarıyla yapılır.
-- Okuma: giriş yapmış herkes sıralamayı ve maçları görür; kişisel iletişim bilgileri korunur.

alter table public.league_settings enable row level security;
alter table public.players enable row level security;
alter table public.player_contacts enable row level security;
alter table public.consents enable row level security;
alter table public.challenges enable row level security;
alter table public.open_challenge_locks enable row level security;
alter table public.absences enable row level security;
alter table public.rank_history enable row level security;
alter table public.admin_log enable row level security;

-- Anonim (giriş yapmamış) erişim yok; giriş yapmış kullanıcı yalnızca okur.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.league_settings, public.players, public.player_contacts, public.consents,
  public.challenges, public.open_challenge_locks, public.absences, public.rank_history, public.admin_log
  to authenticated;

create policy "giriş yapan okur" on public.league_settings for select to authenticated using (true);
create policy "giriş yapan okur" on public.players for select to authenticated using (true);
create policy "giriş yapan okur" on public.challenges for select to authenticated using (true);
create policy "giriş yapan okur" on public.open_challenge_locks for select to authenticated using (true);
create policy "giriş yapan okur" on public.absences for select to authenticated using (true);
create policy "giriş yapan okur" on public.rank_history for select to authenticated using (true);

-- İletişim ve KVKK onayı: yalnızca kendisi ve yönetici. (Rakip telefonu: opponent_contact() fonksiyonu.)
create policy "kendisi veya yönetici" on public.player_contacts for select to authenticated
  using (player_id in (select id from public.players where user_id = (select auth.uid())) or (select private.is_admin()));
create policy "kendisi veya yönetici" on public.consents for select to authenticated
  using (player_id in (select id from public.players where user_id = (select auth.uid())) or (select private.is_admin()));

create policy "yalnızca yönetici" on public.admin_log for select to authenticated using ((select private.is_admin()));

-- private şeması API'ye kapalı; RLS politikalarındaki is_admin() çağrısı için yalnızca bu fonksiyona izin.
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;

-- RPC'ler: yalnızca giriş yapmış kullanıcılar çağırabilir (yönetici kontrolü fonksiyon içinde).
revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
