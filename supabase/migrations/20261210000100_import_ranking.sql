-- Defi Ligi: toplu sıralama içe aktarma (7.2 "toplu sıralama içe aktar (CSV/Excel)").
--
-- p_rows: istenen sıraya göre dizilmiş [{ "full_name": "...", "email": "...", "phone": "..." }, ...]
--   (dosya/yapıştırılan metin istemcide okunur: src/lib/importRanking.ts)
-- Eşleştirme: önce e-posta (büyük/küçük harf duyarsız), e-posta yoksa ad soyad (tam eşleşme, tek kayıt).
--   Eşleşen oyuncu ligde değilse (onay bekliyor, pasif, reddedildi, yalnızca yönetici) aktif yapılır.
--   Eşleşmeyen satır için yeni oyuncu açılır; aynı e-postayla kaydolunca hesabı bu kayda bağlanır.
-- Sonuç sıralama: listedekiler 1..N dosyadaki sırayla; listede olmayan ve sıralamada olanlar
--   mevcut sıralarını koruyarak listenin altına eklenir (kimse ligden çıkarılmaz).
-- p_dry_run = true: hiçbir şey yazılmaz, yalnızca önizleme döner (aynı eşleştirme mantığıyla).
-- Tek transaction: herhangi bir satır hatalıysa hiçbir değişiklik uygulanmaz.

create function public.admin_import_ranking(p_rows jsonb, p_dry_run boolean default true, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  admin uuid := private.require_admin();
  n int;
  i int;
  r jsonb;
  v_name text;
  v_email text;
  v_phone text;
  v_id uuid;
  v_cnt int;
  p public.players;
  ids uuid[] := '{}';
  actions text[] := '{}';
  ord uuid[];
  kept uuid[];
  new_order uuid[];
  preview jsonb := '[]'::jsonb;
  before_order jsonb;
  created int := 0;
  matched int := 0;
  activated int := 0;
begin
  perform private.lock_ladder();

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    perform private.fail('empty', 'Liste boş.');
  end if;
  n := jsonb_array_length(p_rows);
  if n > 1000 then perform private.fail('too_many', 'En fazla 1000 satır içe aktarılabilir.'); end if;

  -- 1) Eşleştirme (yazma yok)
  for i in 1 .. n loop
    r := p_rows -> (i - 1);
    v_name := nullif(trim(r ->> 'full_name'), '');
    v_email := lower(nullif(trim(r ->> 'email'), ''));
    if v_name is null or length(v_name) < 2 then
      perform private.fail('bad_row', format('%s. satır: ad soyad eksik.', i));
    end if;
    if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      perform private.fail('bad_row', format('%s. satır (%s): e-posta adresi geçersiz.', i, v_name));
    end if;

    v_id := null;
    if v_email is not null then
      select c.player_id into v_id
      from public.player_contacts c join public.players pl on pl.id = c.player_id
      where lower(c.email) = v_email and pl.status <> 'silindi';
    end if;
    if v_id is null then
      -- Ad soyadla eşleştir; satırda e-posta varsa yalnızca e-postası kayıtlı olmayan oyuncularla
      select count(*), min(pl.id::text)::uuid into v_cnt, v_id
      from public.players pl left join public.player_contacts c on c.player_id = pl.id
      where lower(trim(pl.full_name)) = lower(v_name) and pl.status <> 'silindi'
        and (v_email is null or c.email is null);
      if v_cnt > 1 then
        perform private.fail('ambiguous_name',
          format('%s. satır: "%s" adında birden fazla oyuncu var. Bu satıra e-posta adresini ekleyin.', i, v_name));
      end if;
    end if;

    if v_id is not null and v_id = any (ids) then
      perform private.fail('duplicate', format('%s. satır: "%s" listede birden fazla kez geçiyor.', i, v_name));
    end if;

    if v_id is null then
      ids := array_append(ids, null::uuid);
      actions := array_append(actions, 'yeni');
    else
      select * into p from public.players where id = v_id;
      ids := array_append(ids, v_id);
      actions := array_append(actions, case when p.status in ('aktif', 'tatilde', 'kirmizi') then 'eslesti' else 'aktiflesecek' end);
    end if;

    preview := preview || jsonb_build_object(
      'row', i,
      'full_name', v_name,
      'email', v_email,
      'action', actions[i],
      'player_id', v_id,
      'current_name', case when v_id is null then null else p.full_name end,
      'old_rank', case when v_id is null then null else p.rank end,
      'new_rank', i);
  end loop;

  -- Aynı e-posta dosyada iki kez (ikisi de yeni oyuncu) olamaz
  select count(*) into v_cnt from (
    select lower(trim(x ->> 'email')) e from jsonb_array_elements(p_rows) x
    where nullif(trim(x ->> 'email'), '') is not null group by 1 having count(*) > 1) d;
  if v_cnt > 0 then perform private.fail('duplicate', 'Aynı e-posta adresi listede birden fazla kez geçiyor.'); end if;

  ord := private.ranking_order();
  select coalesce(array_agg(x order by o), '{}') into kept
  from unnest(ord) with ordinality u (x, o)
  where not (x = any (array_remove(ids, null)));

  if p_dry_run then
    return jsonb_build_object(
      'rows', preview,
      'created', (select count(*) from unnest(actions) a where a = 'yeni'),
      'matched', (select count(*) from unnest(actions) a where a = 'eslesti'),
      'activated', (select count(*) from unnest(actions) a where a = 'aktiflesecek'),
      'kept', (
        select coalesce(jsonb_agg(jsonb_build_object('player_id', k, 'full_name', pl.full_name, 'old_rank', pl.rank, 'new_rank', n + o) order by o), '[]')
        from unnest(kept) with ordinality u (k, o) join public.players pl on pl.id = k),
      'open_challenges', (select count(*) from public.open_challenge_locks) / 2);
  end if;

  -- 2) Yazma
  select coalesce(jsonb_agg(jsonb_build_object('id', x, 'rank', o) order by o), '[]') into before_order
  from unnest(ord) with ordinality u (x, o);

  new_order := '{}';
  for i in 1 .. n loop
    r := p_rows -> (i - 1);
    v_name := trim(r ->> 'full_name');
    v_email := nullif(trim(r ->> 'email'), '');
    v_phone := nullif(trim(r ->> 'phone'), '');
    v_id := ids[i];

    if v_id is null then
      insert into public.players (full_name, status, approved_by, approved_at)
      values (v_name, 'aktif', admin, private.now()) returning id into v_id;
      insert into public.player_contacts (player_id, email, phone) values (v_id, v_email, v_phone);
      created := created + 1;
    else
      if actions[i] = 'aktiflesecek' then
        update public.players
        set status = 'aktif', approved_by = coalesce(approved_by, admin), approved_at = coalesce(approved_at, private.now())
        where id = v_id;
        activated := activated + 1;
      else
        matched := matched + 1;
      end if;
      -- Eksik iletişim bilgisini tamamla (var olanın üzerine yazılmaz)
      insert into public.player_contacts (player_id, email, phone) values (v_id, v_email, v_phone)
      on conflict (player_id) do update
      set email = coalesce(public.player_contacts.email, excluded.email),
          phone = coalesce(public.player_contacts.phone, excluded.phone);
    end if;
    new_order := array_append(new_order, v_id);
  end loop;

  new_order := new_order || kept;
  perform private.set_ranking(new_order, 'yonetici_ice_aktar', null, admin);
  perform private.log_admin(admin, 'toplu_siralama', 'players', null, jsonb_build_object('order', before_order),
    jsonb_build_object('rows', n, 'created', created, 'matched', matched, 'activated', activated, 'kept', coalesce(array_length(kept, 1), 0)),
    p_note);

  return jsonb_build_object('created', created, 'matched', matched, 'activated', activated, 'kept', coalesce(array_length(kept, 1), 0));
end $$;

revoke all on function public.admin_import_ranking(jsonb, boolean, text) from public, anon;
grant execute on function public.admin_import_ranking(jsonb, boolean, text) to authenticated;
