import { useState } from 'react';
import { Body, Button, Card, ErrorText, Screen, Title } from '@/components/ui';
import { shareCsv, toCsv } from '@/lib/exportCsv';
import { formatDateTime, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import { toIstanbul } from '@/rules';

const STATUS: Record<string, string> = {
  aktif: 'Aktif', tatilde: 'Tatilde', kirmizi: 'Kırmızı', pasif: 'Pasif', onay_bekliyor: 'Onay bekliyor',
  reddedildi: 'Reddedildi', yonetici: 'Yönetici', silindi: 'Silindi',
};
const RESULT: Record<string, string> = {
  normal: 'Normal', hukmen_red: 'Hükmen (red)', hukmen_cevapsiz: 'Hükmen (cevapsız)', cifte_hukmen: 'Çifte hükmen', yonetici: 'Yönetici kararı',
};

function stamp() {
  const p = toIstanbul(new Date());
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export default function ExportScreen() {
  const { players, ladder, byId } = useLeague();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(`Dosya oluşturulamadı: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  const exportLadder = () =>
    run('ladder', async () => {
      const csv = toCsv(
        ['Sıra', 'Ad Soyad', 'Durum'],
        ladder.map((p) => [p.rank, p.full_name, STATUS[p.status] ?? p.status]),
      );
      await shareCsv(`siralama-${stamp()}.csv`, csv);
    });

  const exportPlayers = () =>
    run('players', async () => {
      const { data: contacts, error: e } = await supabase.from('player_contacts').select('*');
      if (e) throw e;
      const byPlayer = new Map((contacts ?? []).map((c) => [c.player_id, c]));
      const rows = players
        .filter((p) => p.status !== 'silindi')
        .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
        .map((p) => [p.rank, p.full_name, byPlayer.get(p.id)?.email, byPlayer.get(p.id)?.phone, STATUS[p.status] ?? p.status, p.role === 'admin' ? 'Evet' : '']);
      await shareCsv(`oyuncular-${stamp()}.csv`, toCsv(['Sıra', 'Ad Soyad', 'E-posta', 'Telefon', 'Durum', 'Yönetici'], rows));
    });

  const exportMatches = () =>
    run('matches', async () => {
      const { data, error: e } = await supabase
        .from('challenges')
        .select('*')
        .eq('status', 'tamamlandi')
        .order('resolved_at', { ascending: false });
      if (e) throw e;
      const rows = (data ?? []).map((c) => [
        formatDateTime(c.resolved_at),
        byId.get(c.challenger_id)?.full_name,
        byId.get(c.defender_id)?.full_name,
        formatSets(c.sets),
        byId.get(c.winner_id ?? '')?.full_name ?? '',
        RESULT[c.result_type ?? ''] ?? '',
        c.season_start_year ? `${c.season_start_year}-${c.season_start_year + 1}` : '',
      ]);
      await shareCsv(`maclar-${stamp()}.csv`, toCsv(['Tarih', 'Teklif yapan', 'Savunan', 'Skor', 'Kazanan', 'Sonuç tipi', 'Sezon'], rows));
    });

  return (
    <Screen>
      <Card>
        <Title>Excel'e aktar</Title>
        <Body muted>Dosyalar Excel'de doğrudan açılır (CSV). Telefonda paylaşım penceresinden e-posta, WhatsApp veya Dosyalar'a kaydedebilirsiniz.</Body>
      </Card>
      <ErrorText message={error} />
      <Button title="Sıralama" loading={busy === 'ladder'} disabled={!!busy} onPress={exportLadder} />
      <Button title="Oyuncu listesi (iletişim bilgileriyle)" loading={busy === 'players'} disabled={!!busy} onPress={exportPlayers} />
      <Button title="Maç geçmişi" loading={busy === 'matches'} disabled={!!busy} onPress={exportMatches} />
      <Body muted>Oyuncu listesi kişisel veri içerir; yalnızca lig yönetimi amacıyla paylaşın (KVKK).</Body>
    </Screen>
  );
}
