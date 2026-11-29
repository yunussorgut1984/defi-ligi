-- Kullanıcı kararı: yöneticiler için iki aşamalı giriş zorunlu değil (küçük yerel kulüp; kullanım kolaylığı).
-- Ayar korunur; yönetici Lig Ayarları'ndan yeniden açabilir.
alter table public.league_settings alter column require_admin_mfa set default false;
update public.league_settings set require_admin_mfa = false where id = 1;
