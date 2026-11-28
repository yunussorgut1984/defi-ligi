/** Ortak arayüz parçaları. Tüm ekranlar bu bileşenleri ve `theme` renklerini kullanır. */
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const theme = {
  bg: '#F4F6F2',
  card: '#FFFFFF',
  text: '#16211B',
  muted: '#5E6B63',
  border: '#DDE3DC',
  primary: '#1F6F43', // kort yeşili
  primaryText: '#FFFFFF',
  accent: '#C9E265', // tenis topu
  danger: '#B3261E',
  warning: '#9A6700',
  red: '#C62828',
  info: '#1D4E89',
  radius: 14,
};

export function Screen({ children, scroll = true, padded = true }: { children: ReactNode; scroll?: boolean; padded?: boolean }) {
  const content = <View style={[padded && styles.padded, { gap: 12 }]}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>{content}</ScrollView> : content}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted, center }: { children: ReactNode; muted?: boolean; center?: boolean }) {
  return <Text style={[styles.body, muted && { color: theme.muted }, center && { textAlign: 'center' }]}>{children}</Text>;
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  small,
}: {
  title: string;
  onPress: () => void | Promise<void>;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>}
    </Pressable>
  );
}

const buttonVariants: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: theme.primary, fg: theme.primaryText, border: theme.primary },
  secondary: { bg: theme.card, fg: theme.primary, border: theme.primary },
  danger: { bg: theme.danger, fg: '#fff', border: theme.danger },
  ghost: { bg: 'transparent', fg: theme.primary, border: 'transparent' },
};

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={theme.muted} style={styles.input} {...props} />
    </View>
  );
}

export function Badge({ text, color = theme.muted }: { text: string; color?: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{text}</Text>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox} accessibilityRole="alert">
      <Text style={{ color: theme.danger }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <ActivityIndicator color={theme.primary} size="large" />
    </View>
  );
}

/**
 * Onay penceresi (uygulama içi; tarayıcı/sistem diyaloğu kullanılmaz).
 * Geri dönüşü zor işlemler (red, kırmızı, hesap silme) için zorunlu.
 */
export function useConfirm() {
  const [state, setState] = useState<{
    title: string;
    message: string;
    confirmText: string;
    danger?: boolean;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const confirm = (title: string, message: string, confirmText = 'Onayla', danger = false) =>
    new Promise<boolean>((resolve) => setState({ title, message, confirmText, danger, resolve }));

  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };

  const modal = (
    <Modal visible={state !== null} transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{state?.title}</Text>
          <Text style={styles.body}>{state?.message}</Text>
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
            <Button small variant="ghost" title="Vazgeç" onPress={() => close(false)} />
            <Button small variant={state?.danger ? 'danger' : 'primary'} title={state?.confirmText ?? 'Onayla'} onPress={() => close(true)} />
          </View>
        </View>
      </View>
    </Modal>
  );

  return { confirm, modal };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  padded: { padding: 16 },
  card: { backgroundColor: theme.card, borderRadius: theme.radius, padding: 16, gap: 10, borderWidth: 1, borderColor: theme.border },
  title: { fontSize: 20, fontWeight: '700', color: theme.text },
  body: { fontSize: 15, lineHeight: 21, color: theme.text },
  label: { fontSize: 14, fontWeight: '600', color: theme.text },
  input: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    color: theme.text,
  },
  button: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  buttonSmall: { paddingVertical: 9, paddingHorizontal: 14 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  errorBox: { backgroundColor: '#FDECEA', borderRadius: 10, padding: 12 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: theme.card, borderRadius: theme.radius, padding: 20, gap: 14, width: '100%', maxWidth: 420 },
});
