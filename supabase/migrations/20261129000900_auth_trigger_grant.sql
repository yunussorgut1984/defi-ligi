-- Supabase Auth, auth.users'a supabase_auth_admin rolüyle yazar; kayıt tetikleyicisi (private.handle_new_user)
-- private şemasında olduğu için bu rolün şemaya ve fonksiyona erişimi gerekir. (Yerel PGlite testlerinde bu rol yok.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema private to supabase_auth_admin;
    grant execute on function private.handle_new_user() to supabase_auth_admin;
  end if;
end $$;
