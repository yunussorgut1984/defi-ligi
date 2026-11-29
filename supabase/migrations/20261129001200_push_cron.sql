-- Telefona bildirim gönderimi (yalnızca Supabase ortamı; yerel testlerde atlanır).
-- Her dakika: gönderilmemiş bildirimleri Expo Push servisine iletir (pg_net ile, sunucudan).
-- Gönderim "en iyi çaba"dır: bildirim uygulama içi listede her durumda görünür.

create extension if not exists pg_net;

create function private.flush_push() returns void
language plpgsql security definer set search_path = '' as $$
declare
  batch jsonb;
  ids bigint[];
begin
  loop
    select array_agg(id) into ids from (
      select id from public.notifications
      where push_sent_at is null
      order by id
      limit 50
      for update skip locked
    ) x;
    exit when ids is null;

    -- 1 günden eski gönderilmemiş bildirimler (ör. sistem kesintisi sonrası) artık telefona gönderilmez.
    select jsonb_agg(jsonb_build_object(
             'to', t.token, 'title', n.title, 'body', n.body,
             'data', n.data || jsonb_build_object('notification_id', n.id),
             'sound', 'default', 'channelId', 'default', 'priority', 'high'))
    into batch
    from public.notifications n
    join public.push_tokens t on t.player_id = n.player_id
    where n.id = any (ids) and n.created_at > now() - interval '1 day';

    update public.notifications set push_sent_at = now() where id = any (ids);

    if batch is not null then
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := batch,
        headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
      );
    end if;
  end loop;
end $$;

revoke all on function private.flush_push() from public, anon, authenticated;

select cron.schedule('defi-flush-push', '* * * * *', $$select private.flush_push()$$);

-- Bildirim listesi uygulamada anında güncellensin.
alter publication supabase_realtime add table public.notifications;
