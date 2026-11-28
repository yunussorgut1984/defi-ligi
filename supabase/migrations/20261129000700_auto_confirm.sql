-- Kural 4 eki: skor girildikten sonra ertesi gün 10:00'a kadar onaylanmaz/itiraz edilmezse otomatik onaylanır.

alter table public.challenges
  add column confirm_by timestamptz,
  add column auto_confirmed boolean not null default false;

create or replace function public.submit_score(p_challenge uuid, p_sets int[]) returns void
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
      confirm_by = private.response_deadline(t),
      winner_id = case when challenger_won then c.challenger_id else c.defender_id end
  where id = c.id;
end $$;

create or replace function private.process_deadlines() returns void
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

  -- 4: girilen skor ertesi gün 10:00'a kadar onaylanmadı/itiraz edilmedi → otomatik onay
  for r in select id, winner_id = challenger_id as challenger_won from public.challenges
           where status = 'skor_onay_bekliyor' and confirm_by < t order by score_entered_at loop
    update public.challenges set auto_confirmed = true where id = r.id;
    perform private.resolve_challenge(r.id, r.challenger_won, 'normal', null);
  end loop;

  -- 6.5: 4 gün doldu, skor girilmedi → yönetici ceza onayı bekler (sıralama henüz değişmez)
  update public.challenges set status = 'ceza_onay_bekliyor' where status = 'kabul' and play_by < t;

  perform private.process_vacation_ends();
  perform private.process_vacation_starts();
  perform private.process_weekly_red_drop();
end $$;

revoke all on function private.process_deadlines() from public, anon, authenticated;
revoke all on function public.submit_score(uuid, int[]) from public, anon;
grant execute on function public.submit_score(uuid, int[]) to authenticated;
