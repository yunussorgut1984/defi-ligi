/** İşlem kayıtları (admin_log) ve sıra değişiklikleri; bir sıra değişikliğinden öncesine geri alma (7.2). */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Card, ErrorText, Screen, Title, theme, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import type { RankHistory } from '@/lib/types';
import { RANK_REASON } from '@/lib/labels';
import { useAdminAction } from '@/lib/useAdminAction';

type AdminLog = Database['public']['Tables']['admin_log']['Row'];

const ACTION: Record<string, string> = {
  oyuncu_onayla: 'Oyuncu onayladı',
  oyuncu_reddet: 'Başvuru reddetti',
  oyuncu_ekle: 'Oyuncu ekledi',
  oyuncu_duzenle: 'Oyuncu düzenledi',
  oyuncu_pasif: 'Pasif yaptı',
  oyuncu_sil: 'Oyuncu sildi',
  sira_tasi: 'Sıra taşıdı',
  sira_takas: 'Yer değiştirdi',
  sira_geri_al: 'Sıralamayı geri aldı',
  rol_degistir: 'Yetki değiştirdi',
  kirmizi_al: 'Kırmızıya aldı',
  kirmizi_cikar: 'Kırmızıdan çıkardı',
  teklif_olustur: 'Defi oluşturdu',
  teklif_iptal: 'Defi iptal etti',
  sonuc_belirle: 'Sonuç belirledi',
  ceza_onayla: 'Ceza onayladı',
  ceza_reddet: 'Cezayı reddetti',
  sure_degistir: 'Süre değiştirdi',
  ayar_degistir: 'Ayar değiştirdi',
};

/**
 * Aynı işlemde (aynı transaction → aynı zaman damgası, sebep ve defi) oluşan sıra kayıtlarını tek kartta toplar.
 * "Ana" kayıtlar: 1'den fazla sıra değişenler veya sıralamaya girip çıkanlar; diğerleri birer sıra kayanlardır.
 */
function groupOperations(rows: RankHistory[]) {
  const groups: Array<{ key: string; firstId: number; createdAt: string; reason: string; main: RankHistory[]; shifted: number }> = [];
  for (const h of rows) {
    const key = `${h.created_at}|${h.reason}|${h.challenge_id ?? ''}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, firstId: h.id, createdAt: h.created_at, reason: h.reason, main: [], shifted: 0 };
      groups.push(g);
    }
    g.firstId = Math.min(g.firstId, h.id);
    const isShift = h.old_rank !== null && h.new_rank !== null && Math.abs(h.old_rank - h.new_rank) === 1;
    if (isShift && h.reason !== 'defi_galibiyet') g.shifted++;
    else g.main.push(h);
  }
  return groups;
}

export default function LogsScreen() {
  const { byId } = useLeague();
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [tab, setTab] = useState<'log' | 'rank'>('log');
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [ranks, setRanks] = useState<RankHistory[]>([]);

  const load = useCallback(async () => {
    const [l, r] = await Promise.all([
      supabase.from('admin_log').select('*').order('id', { ascending: false }).limit(100),
      supabase.from('rank_history').select('*').order('id', { ascending: false }).limit(150),
    ]);
    setLogs(l.data ?? []);
    setRanks(r.data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load, done]);

  const name = (id: string | null) => (id ? byId.get(id)?.full_name ?? '?' : 'Sistem');

  return (
    <Screen>
      {modal}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button small variant={tab === 'log' ? 'primary' : 'secondary'} title="Yönetici işlemleri" onPress={() => setTab('log')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button small variant={tab === 'rank' ? 'primary' : 'secondary'} title="Sıra değişiklikleri" onPress={() => setTab('rank')} />
        </View>
      </View>
      <ErrorText message={error} />
      {done && <Body>✓ {done}</Body>}

      {tab === 'log' &&
        logs.map((l) => (
          <Card key={l.id} style={{ paddingVertical: 10 }}>
            <Body>
              {formatDateTime(l.created_at)} · {name(l.admin_id)}: {ACTION[l.action] ?? l.action}
              {l.target_table === 'players' && l.target_id ? ` → ${name(l.target_id)}` : ''}
            </Body>
            {l.note ? <Body muted>{l.note}</Body> : null}
          </Card>
        ))}

      {tab === 'rank' && (
        <>
          <Body muted>
            "Öncesine dön" seçilen değişiklik ve ondan sonraki tüm sıra değişikliklerini geri alır; sıralama o andan önceki haline döner (o tarihten sonra
            eklenen oyuncular sona yerleşir).
          </Body>
          {groupOperations(ranks).map((g) => (
            <Card key={g.firstId} style={{ paddingVertical: 10 }}>
              <Body>
                {formatDateTime(g.createdAt)} · {RANK_REASON[g.reason] ?? g.reason}
              </Body>
              {g.main.map((h) => (
                <Body key={h.id}>
                  {name(h.player_id)}: {h.old_rank ?? '–'} → {h.new_rank ?? '–'}
                </Body>
              ))}
              {g.shifted > 0 && <Body muted>+ {g.shifted} oyuncu birer sıra kaydı</Body>}
              <Button
                small
                variant="ghost"
                title="Bu işlemden öncesine dön"
                disabled={busy}
                onPress={async () => {
                  if (
                    await confirm(
                      'Sıralamayı geri al',
                      `${formatDateTime(g.createdAt)} tarihli bu işlem ve sonrasındaki tüm sıra değişiklikleri geri alınacak. Emin misiniz?`,
                      'Geri al',
                      true,
                    )
                  )
                    run(() => call('admin_restore_ranking', { p_history_id: g.firstId }), 'Sıralama geri alındı.');
                }}
              />
            </Card>
          ))}
        </>
      )}
      <View style={{ height: 1, backgroundColor: theme.border }} />
    </Screen>
  );
}
