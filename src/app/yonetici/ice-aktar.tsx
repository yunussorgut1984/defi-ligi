/**
 * Toplu sıralama içe aktarma (7.2): Excel'den kopyalanan tablo yapıştırılır → önizleme (sunucuda, hiçbir şey yazmadan)
 * → onay → tek transaction'da uygulanır (supabase/migrations/20261210000100_import_ranking.sql).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Badge, Body, Button, Card, ErrorText, Screen, Title, theme, useConfirm } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import { parseRankingText, type ImportRow } from '@/lib/importRanking';
import { useLeague } from '@/lib/league';

interface PreviewRow {
  row: number;
  full_name: string;
  email: string | null;
  action: 'yeni' | 'eslesti' | 'aktiflesecek';
  current_name: string | null;
  old_rank: number | null;
  new_rank: number;
}
interface Preview {
  rows: PreviewRow[];
  created: number;
  matched: number;
  activated: number;
  kept: Array<{ full_name: string; old_rank: number; new_rank: number }>;
  open_challenges: number;
}

const ACTION: Record<PreviewRow['action'], { text: string; color: string }> = {
  eslesti: { text: 'Mevcut oyuncu', color: theme.primary },
  aktiflesecek: { text: 'Lige alınacak', color: theme.info },
  yeni: { text: 'Yeni oyuncu', color: theme.warning },
};

const COLUMN: Record<string, string> = { sira: 'Sıra', ad: 'Ad Soyad', eposta: 'E-posta', telefon: 'Telefon' };

export default function ImportRankingScreen() {
  const { reload } = useLeague();
  const { confirm, modal } = useConfirm();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function check() {
    setError(null);
    setPreview(null);
    setDone(null);
    const r = parseRankingText(text);
    setRows(r.rows);
    setColumns(r.columns);
    setProblems(r.errors);
    if (r.errors.length > 0) return;
    setBusy(true);
    try {
      setPreview((await call('admin_import_ranking', { p_rows: r.rows as unknown as never, p_dry_run: true })) as unknown as Preview);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!preview) return;
    const ok = await confirm(
      'Sıralamayı içe aktar',
      `${rows.length} oyuncu listedeki sıraya göre yerleştirilecek (${preview.created} yeni oyuncu açılacak).` +
        (preview.kept.length ? ` Listede olmayan ${preview.kept.length} oyuncu listenin altına eklenecek.` : '') +
        ' Sırası değişen oyunculara bildirim gider. İşlem kayıtlarından geri alınabilir. Devam edilsin mi?',
      'İçe aktar',
      true,
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = (await call('admin_import_ranking', { p_rows: rows as unknown as never, p_dry_run: false })) as unknown as {
        created: number;
        matched: number;
        activated: number;
        kept: number;
      };
      await reload();
      setPreview(null);
      setText('');
      setDone(
        `Sıralama güncellendi: ${res.matched} mevcut oyuncu yerleştirildi, ${res.activated} oyuncu lige alındı, ${res.created} yeni oyuncu eklendi` +
          (res.kept ? `, listede olmayan ${res.kept} oyuncu altta kaldı.` : '.'),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {modal}
      <Card>
        <Title>Excel'den sıralama yükle</Title>
        <Body>
          1. Excel'de sıralama tablonuzu başlık satırıyla birlikte seçip kopyalayın.{'\n'}2. Aşağıdaki kutuya yapıştırın ve "Kontrol et"e basın.{'\n'}3.
          Önizlemeyi kontrol edip "İçe aktar"a basın.
        </Body>
        <Body muted>
          Sütunlar: Sıra, Ad Soyad, E-posta, Telefon (Sıra, E-posta ve Telefon isteğe bağlı; Sıra yoksa satır sırası kullanılır). E-posta yazılırsa oyuncu
          uygulamaya bu adresle kaydolduğunda hesabı otomatik bağlanır. "Excel'e aktar"dan indirdiğiniz sıralama dosyası da yüklenebilir.
        </Body>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setPreview(null);
            setProblems([]);
            setDone(null);
          }}
          multiline
          placeholder={'Sıra\tAd Soyad\tE-posta\tTelefon\n1\tAli Veli\tali@ornek.com\t0555 111 22 33\n2\tAyşe Demir\t\t'}
          placeholderTextColor={theme.muted}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            minHeight: 180,
            maxHeight: 360,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 10,
            padding: 12,
            fontSize: 14,
            backgroundColor: '#fff',
            color: theme.text,
            textAlignVertical: 'top',
            fontFamily: 'monospace',
          }}
        />
        <Button title="Kontrol et" loading={busy && !preview} disabled={!text.trim() || busy} onPress={check} />
      </Card>

      {done && (
        <Card style={{ borderColor: theme.primary }}>
          <Body>✓ {done}</Body>
          <Button variant="secondary" title="Sıralamayı gör" onPress={() => router.push('/yonetici/oyuncular')} />
        </Card>
      )}

      <ErrorText message={error} />
      {problems.length > 0 && (
        <ErrorText message={`Listede düzeltilmesi gereken yerler var:\n• ${problems.slice(0, 10).join('\n• ')}${problems.length > 10 ? `\n… ve ${problems.length - 10} hata daha` : ''}`} />
      )}

      {preview && (
        <>
          <Card>
            <Title>Önizleme</Title>
            <Body muted>Okunan sütunlar: {columns.map((c) => COLUMN[c]).join(', ')}</Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Badge text={`${preview.matched} mevcut oyuncu`} color={theme.primary} />
              <Badge text={`${preview.activated} lige alınacak`} color={theme.info} />
              <Badge text={`${preview.created} yeni oyuncu`} color={theme.warning} />
              {preview.kept.length > 0 && <Badge text={`${preview.kept.length} listede yok → altta`} color={theme.muted} />}
            </View>
            {preview.created > 0 && (
              <Body muted>
                "Yeni oyuncu" satırları mevcut bir oyuncuyla eşleşmedi. Aslında ligde olan biriyse adını sistemdekiyle aynı yazın veya e-postasını ekleyin; yoksa
                aynı kişi iki kez görünür.
              </Body>
            )}
            {preview.open_challenges > 0 && (
              <Body>
                ⚠️ Şu an {preview.open_challenges} açık defi var. Sıralama değişince bu defiler sürer, ama oyuncuların sıra farkı 10'u aşabilir.
              </Body>
            )}
          </Card>

          {preview.rows.map((r) => (
            <Card key={r.row} style={{ paddingVertical: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ width: 34, fontSize: 18, fontWeight: '800', color: theme.primary, textAlign: 'center' }}>{r.new_rank}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontWeight: '600', color: theme.text }} numberOfLines={1}>
                    {r.full_name}
                  </Text>
                  {r.current_name && r.current_name !== r.full_name && <Body muted>Sistemdeki adı: {r.current_name}</Body>}
                  {r.email && <Body muted>{r.email}</Body>}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Badge text={ACTION[r.action].text} color={ACTION[r.action].color} />
                  {r.old_rank !== null && r.old_rank !== r.new_rank && <Text style={{ color: theme.muted, fontSize: 12 }}>şu an {r.old_rank}.</Text>}
                </View>
              </View>
            </Card>
          ))}

          {preview.kept.length > 0 && (
            <Card>
              <Title>Listede olmayanlar (altta kalacak)</Title>
              {preview.kept.map((k) => (
                <Body key={k.new_rank}>
                  {k.new_rank}. {k.full_name} <Text style={{ color: theme.muted }}>(şu an {k.old_rank}.)</Text>
                </Body>
              ))}
              <Body muted>Bu oyuncuları ligden çıkarmak isterseniz içe aktarmadan sonra oyuncu ekranından pasif yapabilirsiniz.</Body>
            </Card>
          )}

          <Button title={`İçe aktar (${rows.length} oyuncu)`} variant="danger" loading={busy} onPress={apply} />
        </>
      )}
    </Screen>
  );
}
