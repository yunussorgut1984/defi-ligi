-- Sıralama bütünlük tetikleyicisi transaction sonunda, işlemi yapan rolle çalışır.
-- Kayıt sırasında bu rol supabase_auth_admin'dir ve players tablosunu okuyamaz → kayıt başarısız oluyordu.
-- Fonksiyon yalnızca okuma yaptığı için tanımlayan (postgres) yetkisiyle çalıştırmak güvenlidir.
alter function private.check_ladder() security definer;
