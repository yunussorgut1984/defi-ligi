-- Defi Ligi: zamanlanmış görev ve anlık güncelleme (yalnızca Supabase ortamı; yerel testlerde atlanır).

-- Her dakika: 10:00 cevap süreleri, 4 gün süreleri, tatil başlangıç/bitişleri, Pazar 23:59 kırmızı düşüşü.
-- Fonksiyon idempotenttir: iki kez çalışsa da aynı sonucu üretir.
create extension if not exists pg_cron;

select cron.schedule('defi-process-deadlines', '* * * * *', $$select private.process_deadlines()$$);

-- Sıralama ve teklif değişiklikleri uygulamaya anında yansısın.
alter publication supabase_realtime add table
  public.players, public.challenges, public.open_challenge_locks, public.absences;
