-- (Yalnızca Supabase ortamı) Maç planı değişiklikleri uygulamaya anında yansısın.
alter publication supabase_realtime add table public.match_schedules;
