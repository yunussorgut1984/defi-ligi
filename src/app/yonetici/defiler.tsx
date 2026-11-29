import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Badge, Body, Button, Card, Screen, Title, theme } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useLeague } from '@/lib/league';
import type { ChallengeStatus } from '@/lib/types';

export const CHALLENGE_STATUS: Record<ChallengeStatus, { text: string; color: string }> = {
  bekliyor: { text: 'Cevap bekliyor', color: theme.warning },
  kabul: { text: 'Kabul edildi', color: theme.primary },
  skor_onay_bekliyor: { text: 'Skor onayı bekliyor', color: theme.info },
  itirazli: { text: 'İtirazlı', color: theme.danger },
  ceza_onay_bekliyor: { text: 'Ceza onayı bekliyor', color: theme.danger },
  tamamlandi: { text: 'Tamamlandı', color: theme.muted },
  iptal: { text: 'İptal', color: theme.muted },
};

// Önce yönetici kararı bekleyenler
const ORDER: ChallengeStatus[] = ['itirazli', 'ceza_onay_bekliyor', 'bekliyor', 'kabul', 'skor_onay_bekliyor'];

export default function AdminChallengesScreen() {
  const { openChallenges, byId } = useLeague();
  const list = [...openChallenges].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  return (
    <Screen>
      <Button variant="secondary" title="+ Defi oluştur" onPress={() => router.push('/yonetici/yeni-defi')} />
      <Title>Açık defiler ({list.length})</Title>
      {list.length === 0 && <Body muted>Açık defi yok.</Body>}
      {list.map((c) => {
        const s = CHALLENGE_STATUS[c.status];
        const ch = byId.get(c.challenger_id);
        const de = byId.get(c.defender_id);
        const deadline = c.status === 'bekliyor' ? c.respond_by : c.status === 'kabul' ? c.play_by : c.status === 'skor_onay_bekliyor' ? c.confirm_by : null;
        return (
          <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/yonetici/defi/[id]', params: { id: c.id } })}>
            <Card>
              <Badge text={s.text} color={s.color} />
              <Body>
                {ch?.rank}. {ch?.full_name} → {de?.rank}. {de?.full_name}
              </Body>
              {deadline && <Body muted>Süre: {formatDateTime(deadline)}</Body>}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
