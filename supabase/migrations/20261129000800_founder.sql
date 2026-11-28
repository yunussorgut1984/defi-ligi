-- Kurucu yönetici: diğer yöneticiler her şeyi yapabilir; yalnızca kurucunun yöneticiliğini kaldıramaz ve hesabını silemez.
-- Kurucu bir kez SQL ile atanır: update public.players set is_founder = true, role = 'admin' where ...;

alter table public.players add column is_founder boolean not null default false;
create unique index players_single_founder on public.players (is_founder) where is_founder;
alter table public.players add constraint founder_is_admin check (not is_founder or role = 'admin');

create or replace function public.admin_set_role(p_player uuid, p_role public.player_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
begin
  select * into p from public.players where id = p_player;
  if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p.is_founder and p_role <> 'admin' then
    perform private.fail('founder_protected', 'Kurucu yöneticinin yetkisi kaldırılamaz.');
  end if;
  if p.role = 'admin' and p_role <> 'admin' and (select count(*) from public.players where role = 'admin') = 1 then
    perform private.fail('last_admin', 'Son yöneticinin yetkisi kaldırılamaz.');
  end if;
  update public.players set role = p_role where id = p_player;
  perform private.log_admin(admin, 'rol_degistir', 'players', p_player::text,
    jsonb_build_object('role', p.role), jsonb_build_object('role', p_role), null);
end $$;

create or replace function public.admin_delete_player(p_player uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  p public.players;
begin
  perform private.lock_ladder();
  select * into p from public.players where id = p_player;
  if not found then perform private.fail('not_found', 'Oyuncu bulunamadı.'); end if;
  if p.is_founder then perform private.fail('founder_protected', 'Kurucu yöneticinin hesabı silinemez.'); end if;
  perform private.anonymize_player(p_player, admin);
  perform private.log_admin(admin, 'oyuncu_sil', 'players', p_player::text, to_jsonb(p), null, p_note);
end $$;

-- Kurucu kendi hesabını silerse kurucu işareti de kalkar.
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
end $$;

revoke all on function private.anonymize_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_set_role(uuid, public.player_role), public.admin_delete_player(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, public.player_role), public.admin_delete_player(uuid, text) to authenticated;
