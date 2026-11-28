import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { ChallengeCard } from '@/components/ChallengeCard';
import { Badge, Body, Card, Screen, Title, theme } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import type { Challenge } from '@/lib/types';

const RESULT_LABEL: Record<string, string> = {
  normal: '',
  hukmen_red: 'hükmen (red)',
  hukmen_cevapsiz: 'hükmen (cevapsız)',
  cifte_hukmen: 'çifte hükmen',
  yonetici: 'yönetici kararı',
};

export default function MyChallengesScreen() {
  const { me } = useAuth();
  const { openChallenges, byId } = useLeague();
  const [history, setHistory] = useState<Challenge[]>([]);

  const open = openChallenges.find((c) => c.challenger_id === me?.id || c.defender_id === me?.id);

  const loadHistory = useCallback(async () => {
    if (!me) return;
    const { data } = await supabase
      .from('challenges')
      .select('*')
      .or(`challenger_id.eq.${me.id},defender_id.eq.${me.id}`)
      .in('status', ['tamamlandi', 'iptal'])
      .order('resolved_at', { ascending: false })
      .limit(30);
    setHistory(data ?? []);
  }, [me]);

  // Açık defi değiştikçe (ör. sonuçlandı) geçmişi tazele
  useEffect(() => {
    loadHistory();
  }, [loadHistory, open?.id, open?.status]);

  if (!me) return null;

  return (
    <Screen>
      {open ? (
        <ChallengeCard challenge={open} me={me} />
      ) : (
        <Card>
          <Title>Açık definiz yok</Title>
          <Body muted>Sıralama sekmesinden, sizden en fazla 10 sıra yukarıdaki uygun bir oyuncuya defi gönderebilirsiniz.</Body>
        </Card>
      )}

      <Title>Geçmiş</Title>
      {history.length === 0 && <Body muted>Henüz tamamlanmış definiz yok.</Body>}
      {history.map((c) => {
        const opp = byId.get(c.challenger_id === me.id ? c.defender_id : c.challenger_id);
        const won = c.winner_id === me.id;
        const label = c.status === 'iptal' ? 'İptal' : c.result_type === 'cifte_hukmen' ? 'Çifte hükmen' : won ? 'Galibiyet' : 'Mağlubiyet';
        const color = c.status === 'iptal' ? theme.muted : won ? theme.primary : theme.danger;
        return (
          <Card key={c.id} style={{ paddingVertical: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge text={label} color={color} />
              <Body muted>{formatDate(c.resolved_at)}</Body>
            </View>
            <Body>
              {c.challenger_id === me.id ? 'Siz → ' : ''}
              {opp?.full_name}
              {c.challenger_id !== me.id ? ' → Siz' : ''}
              {c.sets ? `   ${formatSets(c.sets)}` : ''} {RESULT_LABEL[c.result_type ?? ''] ? `(${RESULT_LABEL[c.result_type ?? '']})` : ''}
            </Body>
          </Card>
        );
      })}
    </Screen>
  );
}
