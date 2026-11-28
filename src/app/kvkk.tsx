import { Body, Card, Screen } from '@/components/ui';
import { KVKK_TEXT, KVKK_VERSION } from '@/lib/kvkk';

export default function KvkkScreen() {
  return (
    <Screen>
      <Card>
        <Body>{KVKK_TEXT}</Body>
        <Body muted>Sürüm: {KVKK_VERSION}</Body>
      </Card>
    </Screen>
  );
}
