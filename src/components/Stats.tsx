/** İstatistik gösterim parçaları: form (G/M), istatistik kutuları, rozetler. */
import { Text, View } from 'react-native';
import { theme } from '@/components/ui';
import { BADGES, type FormResult } from '@/lib/stats';

/** Son maçlar: yeşil G / kırmızı M kutucukları, en yeni solda. */
export function FormChips({ form }: { form: FormResult[] }) {
  if (form.length === 0) return <Text style={{ color: theme.muted }}>Henüz maç yok</Text>;
  return (
    <View
      style={{ flexDirection: 'row', gap: 6 }}
      accessible
      accessibilityLabel={`Son ${form.length} maç: ${form.map((r) => (r === 'G' ? 'galibiyet' : 'mağlubiyet')).join(', ')}`}
    >
      {form.map((r, i) => (
        <View
          key={i}
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: r === 'G' ? theme.primary : theme.danger,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800' }}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

/** Küçük sayı kutusu: büyük değer + alt etiket. */
export function StatBox({ value, label }: { value: string | number; label: string }) {
  return (
    <View
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        borderWidth: 1,
        borderColor: theme.border,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        gap: 2,
      }}
    >
      <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>{value}</Text>
      <Text style={{ fontSize: 12, color: theme.muted, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

/** Rozetler: kazanılanlar renkli, diğerleri soluk (hedef olarak). */
export function BadgeGrid({ earned, showLocked }: { earned: Set<string>; showLocked: boolean }) {
  const list = showLocked ? BADGES : BADGES.filter((b) => earned.has(b.id));
  if (list.length === 0) return <Text style={{ color: theme.muted }}>Henüz rozet yok.</Text>;
  return (
    <View style={{ gap: 8 }}>
      {list.map((b) => {
        const has = earned.has(b.id);
        return (
          <View
            key={b.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: has ? 1 : 0.4 }}
            accessible
            accessibilityLabel={`${b.title}${has ? '' : ' (henüz kazanılmadı)'}: ${b.description}`}
          >
            <Text style={{ fontSize: 24, width: 32, textAlign: 'center' }}>{has ? b.emoji : '🔒'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>{b.title}</Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>{b.description}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
