# Defi Ligi — Tenis Merdiven Ligi Uygulaması

## Proje Özeti
100 oyunculu bir tenis merdiven (ladder) ligini takip eden mobil uygulama (iOS + Android).
Oyuncular üst sıralardaki oyunculara meydan okur (teklif), maç yapar, skor girer ve sıralama otomatik güncellenir.

## Teknoloji
- Mobil: React Native + Expo (TypeScript)
- Backend / Veritabanı: Supabase (Postgres, Auth, Realtime, Edge Functions, pg_cron) — bölge: Avrupa (Frankfurt). **Tüm veri yalnızca Supabase'de tutulur.**
- **Google Tablolar veya başka harici veri kopyası KULLANILMAZ** (güvenlik ve arıza riskini azaltmak için kullanıcı kararı).
- Giriş: E-posta + şifre (Supabase Auth). Roller: `player`, `admin`
- Bildirim: Expo Push Notifications
- Arayüz dili: Türkçe

## Temel Lig Kuralları

### 1. Sıralama
- Ligde 100 oyuncu vardır; her oyuncunun benzersiz bir sırası (rank) vardır: 1 = en üst.
- Sıralamada boşluk veya aynı sırada iki oyuncu olamaz (1..N kesintisiz).

### 2. Teklif (Meydan Okuma)
- Oyuncu yalnızca kendinden **1 ila 10 sıra yukarıdaki** bir oyuncuya teklif yapabilir.
  - Örnek: 45. sıradaki oyuncu 35–44 arasındakilere teklif yapabilir.
- Kendine, alt sıradakine veya 10 sıradan daha uzaktaki birine teklif yapılamaz.
- Teklif durumları: `bekliyor` → `kabul` → `oynandı`, veya `bekliyor` → `red` / `süresi_doldu` (ikisi de hükmen mağlubiyet, bkz. 6.3).

### 3. Maç Formatı
- Maç en fazla 3 set; **2 seti kazanan maçı kazanır**.
- Geçerli set skorları: 6-0 … 6-4, 7-5, 7-6 (tie-break).
- 3. set yalnızca ilk iki set 1-1 ise oynanır; 2-0 biten maçta 3. set skoru girilemez.

### 4. Skor Girişi ve Onay
- Maçtaki oyunculardan biri skoru girer, **rakip onaylar**.
- Sıralama yalnızca onaydan sonra değişir.
- Rakip itiraz ederse maç `itirazlı` olur ve **yönetici** karar verir.
- **Otomatik onay:** skor girildikten sonra rakip **ertesi gün saat 10:00'a kadar** onaylamaz veya itiraz etmezse skor otomatik onaylanır ve sıralama işlenir (`auto_confirmed`).

### 5. Sıralama Güncellemesi
- **Alttaki (teklif yapan) kazanırsa:** üsttekinin sırasına yerleşir; aradaki oyuncular (üstteki dahil) birer sıra aşağı kayar.
  - Örnek: 45. sıradaki 38. sıradakini yenerse → 45 olan 38 olur; 38–44 arasındakiler 39–45 olur.
- **Alttaki kaybederse:** sıralama değişmez, herkes yerinde kalır.

### 6. Özel Lig Kuralları

#### 6.1 Cevap süresi
- Teklif alan oyuncu, teklifin gönderildiği günün **ertesi günü saat 10:00'a kadar** cevap vermelidir.
  - Örnek: Pazartesi 22:30'da gelen teklif → son cevap Salı 10:00. Pazartesi 08:00'de gelen teklif → yine Salı 10:00.
- Saat dilimi: **Türkiye saati (Europe/Istanbul)**. Süre hesabı sunucuda yapılır, telefon saatine güvenilmez.
- Süre dolduğunda cevap vermeyen oyuncu **hükmen mağlup** sayılır (bkz. 6.3).
- Süre kontrolü sunucuda zamanlanmış bir görevle (Supabase `pg_cron`) yapılır; kullanıcı uygulamayı açmasa da işler.

#### 6.2 Teklifin reddedilmesi
- Teklifi reddeden oyuncu **hükmen mağlup** sayılır (bkz. 6.3).

#### 6.3 Hükmen mağlubiyet sonucu
- Hükmen mağlubiyet, normal maç kaybıyla aynı sıralama etkisine sahiptir:
  - Teklif yapan (alttaki) kazanmış sayılır → üsttekinin sırasına geçer, aradakiler birer sıra aşağı kayar (Kural 5).
- Hükmen sonuçta set skoru girilmez; maç `hükmen` olarak işaretlenir. Rakip onayı gerekmez.
- Hükmen sonuç da `rank_history` tablosuna kaydedilir.

#### 6.4 Açık teklif sınırı
- Bir oyuncunun aynı anda **yalnızca bir adet açık teklifi** olabilir — **gönderilen veya alınan fark etmez**.
- "Açık teklif": durumu `bekliyor` veya `kabul` (maç henüz sonuçlanmamış) olan teklif.
- Açık teklifi olan oyuncu yeni teklif gönderemez.
- **Teklif almış (açık teklifi olan) oyuncuya kimse yeni teklif yapamaz.** Uygulamada bu oyuncu "teklif yapılabilir rakipler" listesinde pasif/kilitli gösterilir.
- Aynı anda iki teklif çakışırsa **ilk gelen teklif geçerlidir** (sunucu zaman damgası; DB'de oyuncu başına tek açık teklif kısıtıyla garanti edilir, ikinci istek reddedilir).

#### 6.5 Maçın oynanma süresi (4 gün)
- Kabul edilen defi maçı, **kabul edildiği gün dahil 4 gün içinde** oynanmalıdır.
  - Örnek: Pazartesi kabul edildi → en geç **Perşembe 23:59** (Türkiye saati) oynanmalı.
- Süre sonu hesabı: `kabul_tarihi (gün) + 3 gün, 23:59:59 Europe/Istanbul`.
- Süre içinde skor girilmezse **her iki oyuncu da hükmen mağlup** sayılır ve **ikisinin de sıralaması 10 sıra düşer**.
- Bu ceza **yönetici onayı olmadan uygulanmaz** ("Defi Komitesi" = uygulamada `admin` rolü):
  1. Süre dolunca sistem maçı `ceza_onay_bekliyor` durumuna alır ve yöneticiye bildirim gönderir. Sıralama henüz değişmez.
  2. Yönetici **onaylarsa** → iki oyuncu hükmen mağlup, ikisi de 10 sıra düşer.
  3. Yönetici **reddederse** (ör. haklı mazeret) → ceza uygulanmaz; yönetici maça ek süre verebilir veya teklifi iptal edebilir.
- Ceza onayı bekleyen maçın oyuncuları bu sürede teklif gönderemez ve alamaz (teklif hâlâ açık sayılır).
- 10 sıra düşme algoritması (tek transaction içinde):
  1. İki oyuncu sıralamadan çıkarılır; aradaki oyuncular boşluğu kapatmak için yukarı kayar.
  2. Her oyuncunun hedef sırası = eski sırası + 10 (liste sonunu aşarsa son sıra).
  3. Oyuncular hedef sırası küçük olandan başlayarak hedef sıralarına yerleştirilir; o sıradaki ve altındakiler birer aşağı kayar.
  - Örnek: 30. ve 35. sıradakiler maçı oynamadı → 40. ve 45. sıraya düşerler; 31–40 ve 36–45 arasındakiler buna göre yukarı kayar.
- **Skor süre içinde girildiyse maç geçerlidir**, rakibin onayı süre dolduktan sonra gelse bile. Bu maça ceza süreci başlatılmaz.

#### 6.6 Maç sonrası bekleme (teklif bekleme süresi)
- Defi maçı sonuçlanan **her iki oyuncu** (normal sonuç, hükmen galibiyet/mağlubiyet dahil — 6.1, 6.2, 6.5 hepsi), sonucun kesinleştiği günün **ertesi günü saat 10:00'a kadar** teklif bekler.
- Bu bekleme süresinde:
  - Oyuncu **yeni teklif gönderemez**.
  - Kendisine teklif gelirse **kabul etmek zorundadır** (uygulamada "Reddet" seçeneği gösterilmez).
  - **İlk gelen teklif geçerlidir**; sonrasında oyuncu açık teklifli olduğundan başka teklif alamaz (6.4).
- Bekleme süresi bitince teklif gelmemişse oyuncu yeni teklif gönderebilir.
- Sonucun kesinleştiği an: normal maçta rakibin onayı / yöneticinin itiraz kararı; hükmen sonuçlarda sistemin kararı işlediği an.

#### 6.7 Tatil ve Kırmızı Durumu (ligden geçici ayrılma)
İki ayrı durum vardır. Her ikisinde de oyuncuya **teklif yapılamaz** (listede kilitli görünür) ve oyuncu **teklif gönderemez**. Açık teklifi/maçı olan oyuncu, o sonuçlanmadan tatile veya kırmızıya geçemez.

**Tatil (sıra kaybı yok)**
- Her oyuncunun **lig yılı başına 2 tatil hakkı** vardır.
- **Lig yılı Kasım'da başlar, Haziran'da biter** (= sezon). Haklar her Kasım'da sezon başında yenilenir. Kullanılmayan hak devretmez.
- Tatil her zaman **tam 5 gün** olarak kullanılır (daha kısa/uzun seçilemez). Oyuncu yalnızca başlangıç gününü seçer; bitiş otomatik = başlangıç + 4 gün, 23:59 (Europe/Istanbul).
- Tatilde **sıra korunur**.
- **Yönetici onayı gerekmez:** oyuncu tatili uygulamadan kendisi girer (hakkı varsa).
- **Başlangıç tarihini oyuncu seçer:** bugün veya ileri bir tarih (sezon içinde). İleri tarihli tatil planlandığı an 1 hak kullanılmış sayılır; başlangıca kadar oyuncu `aktif` kalır. Oyuncu planlanmış tatili başlamadan iptal edebilir (hak geri gelir).
- **Tatil başlangıcında açık teklif/maç varsa tatil ertelenir:** maç sonuçlandığı an başlar; bitiş = gerçek başlangıç günü + 4 gün, 23:59 (yine 5 gün).
  - Erteleme sırasında oyuncu yeni teklif **alamaz ve gönderemez** (sonsuz erteleme olmaması için).
  - Başlangıç gününe kadar oyuncu normal şekilde teklif alıp gönderebilir.
- 5 gün bitince oyuncu otomatik `aktif` olur ve yeniden teklif alabilir.

**Kırmızı (sıra kaybıyla)**
- **Yönetici onayı gerekmez:** oyuncu kırmızıya **kendisi girer ve kendisi çıkar**; işlem anında geçerlidir (sıra kaybı zaten bedelidir). Yönetici de sınırsız yetkisiyle oyuncuyu kırmızıya alabilir/çıkarabilir.
- Kırmızıya alındığı an **10 sıra aşağı** düşer.
- Kırmızı kaldığı sürece **her hafta sonu 2 sıra daha** düşer: her **Pazar 23:59 (Europe/Istanbul)** otomatik işlem.
- Düşüş **sıranın sonuna gelene kadar** devam eder; son sıradaysa daha fazla düşmez.
- Düşürme algoritması 6.5 ile aynı mantıktır: oyuncu çıkarılır, aradakiler yukarı kayar, hedef sıraya yerleştirilir (liste sonunu aşarsa son sıra). Her düşüş `rank_history`'ye yazılır.
- Kırmızıdan çıkış: oyuncu istediği an çıkar; o anki sırasından `aktif` olarak devam eder.
- Kırmızıya girme/çıkma öncesi uygulama onay penceresi gösterir ("Kırmızıya geçerseniz 10 sıra düşeceksiniz…").
- ⚠️ Kullanıcı "10 sıra" değerinden tam emin değil — değer `league_settings`'te tutulur, yönetici değiştirebilir. Kırmızı başlangıç düşüşü (10), haftalık düşüş (2), tatil hakkı (2) ve tatil süresi (5 gün) ayarlanabilir değerlerdir.

#### 6.8 Sezon Arası (Temmuz – Ekim)
- Sezon **1 Kasım 00:00**'da başlar, **30 Haziran 23:59**'da (Europe/Istanbul) biter.
- Sezon arasında lig **tamamen durur**:
  - Teklif yapılamaz, kabul/red yapılamaz.
  - Kırmızıdaki oyuncular **sıra kaybetmez** (Pazar düşüşü çalışmaz).
  - Tatil hakkı kullanılamaz.
  - Hiçbir zamanlayıcı (10:00 cevap, 4 gün, Pazar düşüşü) işlem yapmaz.
- Oyuncular sezon arasında uygulamaya girip sıralamayı, geçmişi ve istatistikleri görüntüleyebilir.
- **1 Kasım'da sıralama kaldığı yerden devam eder**; tatil hakları yenilenir (her oyuncuya 2).
- Kırmızıdaki oyuncu sezon arasında kırmızıdan çıkabilir; çıkmazsa yeni sezonda kırmızı olarak devam eder ve Pazar düşüşleri yeniden başlar.
- **Sezonun son 4 günü teklif yapılamaz:** 27 Haziran 00:00'dan itibaren yeni teklif gönderilemez (değer `league_settings`'te: `sezon_sonu_teklif_yasağı_gün` = 4).
  - Bu sayede tüm süreler sezon içinde kapanır: en geç 26 Haziran'da yapılan teklifin cevap süresi 27 Haziran 10:00, o gün kabul edilen maçın oynama süresi 30 Haziran 23:59'da biter.
  - Son 4 günde mevcut teklifler cevaplanabilir, kabul edilmiş maçlar oynanıp skorları girilebilir/onaylanabilir.
- Sezon bitiminden sonra işlemeye devam edenler (sezon arası durdurmasından muaf):
  - 30 Haziran'a kadar girilmiş skorların rakip onayı ve itirazlarda yönetici kararı.
  - 4 gün kuralı (6.5) cezalarının yönetici onayı.
  - Devam eden tatil kendi bitiş tarihinde normal biter (sezon arası etkisi yok).
- Sezon tarihleri `league_settings`'te tutulur; yönetici değiştirebilir ve ligi elle de duraklatıp başlatabilir.

## 7. Paneller ve Yetkiler

### 7.0 Kayıt ve Yönetici Onayı
- Oyuncu uygulamayı indirip **e-posta + şifre** ile kendisi kaydolur (ad soyad, telefon isteğe bağlı).
- Kayıt sonrası e-posta doğrulaması yapılır; hesap durumu **`onay_bekliyor`** olur.
- Onay bekleyen kullanıcı giriş yapabilir ama yalnızca "Hesabınız yönetici onayı bekliyor" ekranını ve sıralama tablosunu (salt okunur) görür. Sıralamada yer almaz, teklif gönderemez/alamaz.
- Yöneticiye "Yeni kayıt başvurusu" bildirimi gider.
- Yönetici başvuruyu:
  - **Onaylar** → hesap `aktif` olur, oyuncu sıralamaya eklenir. Varsayılan sıra **son sıra**; yönetici onay sırasında istediği sırayı seçebilir (alttakiler birer kayar).
  - **Reddeder** → hesap `reddedildi` olur, oyuncuya bildirim gider; sıralamaya girmez.
- Hesap durumları: `onay_bekliyor` → `aktif` / `reddedildi`; ayrıca yönetici tarafından `pasif` (geçici olarak ligden çıkarılmış).

### 7.1 Oyuncu Paneli (`player` rolü)
- **Sıralama tablosu:** tüm oyuncular, sıraları; teklif yapılabilir rakipler (1–10 sıra yukarı, açık teklifi olmayan) vurgulu, diğerleri kilitli.
- **Teklif gönder:** uygun rakip seç → gönder (6.4 ve 6.6 kontrolleri).
- **Gelen / giden teklif:** kabul / reddet (bekleme süresindeyse reddet gizli), cevap için geri sayım (ertesi gün 10:00).
- **Kabul edilen maç:** 4 günlük oynama süresi geri sayımı, skor girişi, rakibin girdiği skoru onayla / itiraz et.
- **Profilim:** kendi sırası, sıra geçmişi grafiği, maç geçmişi, galibiyet/mağlubiyet istatistiği.
- **Bildirimler:** teklif geldi, cevap süresi yaklaşıyor, skor onay bekliyor, sıra değişti.
- Oyuncu yalnızca kendi teklif/maç kayıtlarında işlem yapabilir; başkasının verisini sadece görüntüler.

### 7.2 Yönetici Paneli (`admin` rolü) — SINIRSIZ YETKİ
Yönetici tüm kuralların üstündedir; hiçbir lig kuralı (10 sıra sınırı, tek açık teklif, süreler, bekleme) yöneticiyi engellemez.

- **Kayıt başvuruları:** onay bekleyen kayıtları listele, onayla (sırasını seçerek) veya reddet.
- **Oyuncu yönetimi:** oyuncuyu doğrudan kendisi ekle (kayıt beklemeden, davet e-postası gider), düzenle (ad, e-posta, telefon), sil, pasif/aktif yap, şifre sıfırlama bağlantısı gönder. Silinen/pasif yapılan oyuncunun açık teklifleri iptal edilir ve alttaki oyuncular boşluğu kapatmak için birer sıra yukarı kayar.
- **Sıralama yönetimi:** herhangi bir oyuncuyu istediği sıraya taşı (sürükle-bırak veya sıra numarası gir); iki oyuncunun yerini değiştir; toplu sıralama içe aktar (CSV/Excel).
  - **Toplu içe aktarma (uygulandı):** `yonetici/ice-aktar` — Excel'den kopyalanan tablo (veya CSV metni) yapıştırılır; `src/lib/importRanking.ts` okur, `admin_import_ranking(p_rows, p_dry_run)` önce önizler (yazmaz), onayla tek transaction'da uygular. Eşleştirme: e-posta, yoksa tam ad (birden fazla aynı ad → hata). Listedekiler 1..N, listede olmayan sıralı oyuncular mevcut sırasıyla altta kalır (kimse çıkarılmaz). Ligde olmayan eşleşen oyuncu aktif olur; eşleşmeyene yeni oyuncu açılır (aynı e-postayla kaydolunca bağlanır). `rank_history` nedeni `yonetici_ice_aktar`, `admin_log` eylemi `toplu_siralama`.
- **Teklif yönetimi:** her iki oyuncu adına teklif oluştur, kabul et, reddet, iptal et; süreleri uzat/kısalt.
- **Maç yönetimi:** skor gir, düzenle, sil; itirazları karara bağla; hükmen sonuç ver veya geri al.
- **Ceza yönetimi:** 6.5 kapsamındaki 10 sıra cezalarını onayla / reddet; elle ceza ver.
- **Geri alma:** herhangi bir sıra değişikliğini `rank_history` üzerinden geri al.
- **Rol yönetimi:** istenen sayıda kullanıcıyı yönetici yap / yöneticilikten çıkar. **Tüm yöneticiler eşit ve sınırsız yetkilidir.** İlk yönetici proje sahibinin hesabıdır ve **kurucu yöneticidir** (`is_founder`): diğer yöneticiler kurucunun yöneticiliğini kaldıramaz ve hesabını silemez; bunun dışında kurucuya da her işlemi (sıra taşıma, kırmızı vb.) yapabilirler. Proje sahibi ligde oyuncu olarak da oynar. Son kalan yöneticinin yetkisi kaldırılamaz. Yönetici aynı zamanda ligde oynayan bir oyuncu olabilir (durum `aktif`, sırası var) veya yalnızca yönetici olabilir (durum `yonetici`, sırası yok).
- **Lig ayarları:** cevap saati (10:00), 4 gün süresi, 10 sıra sınırı gibi değerleri değiştir; ligi duraklat / devam ettir.

### 7.3 Yönetici işlemlerinde korunan teknik kurallar
Sınırsız yetki, verinin bozulmasına izin vermek anlamına gelmez:
- Yönetici bir oyuncuyu taşıdığında sıralama **otomatik olarak 1..N kesintisiz** tutulur (diğerleri kayar); aynı sırada iki oyuncu oluşmaz.
- Her yönetici işlemi `admin_log` tablosuna kaydedilir (kim, ne yaptı, önceki/sonraki değer, tarih, isteğe bağlı açıklama).
- Sıralamayı etkileyen yönetici işlemleri `rank_history`'ye de yazılır ve etkilenen oyunculara bildirim gider.
- Silme gibi geri dönüşü zor işlemlerde uygulama onay penceresi gösterir.
- Yönetici yetkisi sunucuda (Supabase RLS + `admin` rol kontrolü) uygulanır; istemcideki gizli butonlara güvenilmez.

### 7.4 Ek Oyuncu Özellikleri
- **Tatil ve Kırmızı durumu:** kurallar için bkz. **6.7**. Oyuncu tatili veya kırmızıyı uygulamadan tek dokunuşla kendisi başlatır (onay gerekmez); kalan tatil hakkını ve kırmızıdaysa bir sonraki düşüş tarihini görür.
- **Rakiple iletişim:** Teklif/maç ekranında rakip için "Ara" ve "WhatsApp" butonları. Telefon numarası yalnızca aralarında açık teklif/maç olan oyunculara görünür.
- **Maç planlama:** Kabul edilen maç için oyunculardan biri tarih-saat-kort önerir, diğeri onaylar veya karşı öneri yapar; onaylanan maç telefon takvimine eklenebilir. Planlanan tarih 4 günlük süreyi (6.5) aşamaz.
- **Hatırlatma bildirimleri:**
  - Cevap bekleyen teklif: son gün 09:00'da "Cevap için 1 saat kaldı".
  - Kabul edilen maç: 3. gün sabahı "Maçı yarın 23:59'a kadar oynamalısınız".
  - Planlanan maçtan 2 saat önce hatırlatma.
- **Kurallar sayfası:** Lig kuralları uygulama içinde okunabilir; metni yönetici panelden düzenler.
- **İstatistik:** oyuncu profilinde galibiyet/mağlubiyet, galibiyet yüzdesi, en yüksek sıra, sıra geçmişi grafiği; iki oyuncu arası karşılaşma geçmişi (head-to-head).
- **Form ve rozetler (uygulandı):** oyuncu profilinde son 5 maç (G/M), set/oyun sayıları, seriler ve rozetler. "İlk 10" ve "Zirve" rozetleri yalnızca defi kazanarak ulaşılan sıradan verilir (yönetici yerleştirmesi sayılmaz). Hesaplar `src/lib/stats.ts` (testleri `src/lib/__tests__/`); yalnızca gösterimdir, sıralamayı etkilemez, sunucuda karşılığı yoktur.
- **Lig akışı (uygulandı):** "Akış" sekmesi: son 50 sonuçlanan defi, lige katılanlar ve bu ayın en çok yükselen 3 oyuncusu (Türkiye saatiyle ay başından beri).

### 7.5 Ek Yönetici Özellikleri
- **Özet ana ekran:** bekleyen kayıt başvuruları, şu an tatilde ve kırmızıda olan oyuncular, itirazlı maçlar, ceza onayı bekleyen maçlar, 24 saat içinde süresi dolacak teklif/maçlar — her biri sayaçlı ve tıklanınca ilgili işleme gider.
- **Lig istatistikleri (uygulandı):** `yonetici/istatistik`: sezonun sonuçlanan defileri, sonuç türleri (hükmen / çifte hükmen oranı), aylık maç sayısı, en aktif oyuncular, sezonda hiç maç yapmayanlar, ayın en çok yükselen/düşenleri.
- **Duyuru gönderme:** tüm oyunculara (veya seçili oyunculara) push bildirim + uygulama içi duyuru listesi.
- **Sezon yönetimi:** sezonu kapat → son sıralama ve maçlar arşivlenir (salt okunur, geçmiş sezonlar görüntülenebilir); yeni sezon başlat (sıralama devam eder veya yönetici yeniden düzenler).
- **İki aşamalı giriş (2FA):** **Varsayılan kapalı** (kullanıcı kararı: küçük yerel kulüp, kullanım kolaylığı). `league_settings.require_admin_mfa` ile Lig Ayarları'ndan açılabilir; açıkken yönetici işlemleri yalnızca TOTP ile doğrulanmış (aal2) oturumda sunucuda kabul edilir ve `MfaGate` kurulum/kod ekranını gösterir. Kapalıyken yönetici güvenliği şifreye bağlıdır.

### 7.6 Bildirimler (uygulanan)
- Tüm bildirimler sunucuda oluşur (`notifications` tablosu; tetikleyiciler `private.on_challenge_change`, `on_player_change`, `on_rank_history`; hatırlatmalar `private.enqueue_reminders`). Uygulama içi liste: zil simgesi → `/bildirimler`.
- Telefona gönderim: her dakika `private.flush_push()` (pg_net → Expo Push API). Gönderilemeyen bildirim yine listede görünür.
- Hatırlatmalar: cevap süresine 1 saat kala; maçın son gününden önceki gün 09:00; skor otomatik onayına 1 saat kala. `dedupe_key` ile her hatırlatma bir kez gider.
- Defi sonucunda yalnızca iki oyuncuya bildirim gider; birer sıra kayan oyunculara gitmez. Yönetici sıra işlemlerinde etkilenen herkese gider (7.3).
- Telefon push için EAS proje kimliği (`app.json` → `extra.eas.projectId`) ve geliştirme/yayın derlemesi gerekir; Expo Go'da push çalışmaz.
- Android push: Firebase projesi `defi-ligi-5aad0` (görünen ad: defi-ligi); `google-services.json` depoda (`app.json` → `android.googleServicesFile`). FCM V1 hizmet hesabı anahtarı yalnızca Expo kimlik bilgilerinde (expo.dev → Credentials); anahtar dosyası Git'e eklenmez. Android test sürümü: `npx eas-cli build --profile preview --platform android` (Aralık 2026'da telefonda push doğrulandı).

## 8. Altyapı, Yedekleme ve Dışa Aktarma
- **Plan:** Geliştirme ve test süresince Supabase ücretsiz plan; **uygulama oyunculara açılmadan önce Pro plana geçilir** (kullanıcı kararı: teknik aksaklık olmamalı).
  - Pro planla: projenin uykuya geçmesi yok, otomatik günlük yedek, daha yüksek limitler.
- **Yedekleme:** Supabase Pro günlük otomatik yedek. Ek harici yedek servisi kullanılmaz.
- **Dışa aktarma:** Yönetici panelinde "Excel'e Aktar" butonu — sıralama, oyuncu listesi ve maç geçmişini `.xlsx` olarak cihazına indirir. Dosya yalnızca yöneticinin isteğiyle, yönetici yetkisi sunucuda doğrulanarak oluşturulur.
- **Gizli anahtarlar:** Supabase `service_role` anahtarı yalnızca sunucu tarafında (Edge Functions) bulunur; mobil uygulamada yalnızca `anon` anahtar kullanılır ve tüm erişim RLS ile korunur.
- **Güvenilirlik kuralları:**
  - Sıralamayı değiştiren her işlem tek transaction'dır; yarıda kalırsa hiçbir değişiklik uygulanmaz.
  - Zamanlanmış görevler (10:00 cevap süresi, 4 gün oynama süresi) idempotent yazılır: iki kez çalışsa da aynı sonucu üretir.
  - Veritabanında kısıtlarla garanti: benzersiz sıra (unique rank), oyuncu başına tek açık teklif (partial unique index).
- **İki ortam:** `defi-test` ve `defi-canli` olmak üzere iki ayrı Supabase projesi. Her değişiklik (veritabanı migration'ı, fonksiyon, uygulama sürümü) önce test ortamında denenir, sonra canlıya alınır. Canlı ortamda doğrudan elle şema değişikliği yapılmaz; tüm şema değişiklikleri `supabase/migrations/` altında dosya olarak tutulur.
- **Otomatik testler:** Her lig kuralı için test zorunludur (10 sıra sınırı, sıra kaydırma, 10:00 cevap süresi, hükmen mağlubiyet, 4 gün kuralı + 10 sıra ceza, bekleme süresi, tek açık teklif, tatil hakkı ve 5 gün, kırmızı -10 ve Pazar -2 düşüşü, sezon başında hak yenilenmesi). Testler geçmeden canlıya sürüm alınmaz.
- **Hata takibi:** Sentry (mobil uygulama çökmeleri ve Edge Function hataları). Kişisel veri (e-posta, telefon) hata raporlarına gönderilmez.
- **Uzaktan güncelleme:** EAS Update ile küçük düzeltmeler mağaza onayı beklemeden dağıtılır; önce test kanalına, sonra canlı kanala.

## 9. Yasal Zorunluluklar
- **KVKK:** Kayıt ekranında aydınlatma metni gösterilir ve açık onay alınır (onay tarihi saklanır). Toplanan veri: ad soyad, e-posta, telefon, maç/sıra kayıtları. Metin uygulama içinden her zaman okunabilir.
- **Hesap silme:** Oyuncu uygulama içinden hesabını silebilir (Apple App Store zorunluluğu). Silmede: açık teklifleri iptal edilir, sıralamadan çıkarılır (alttakiler yukarı kayar), kişisel verileri silinir; geçmiş maç kayıtlarında adı "Silinmiş oyuncu" olarak anonimleştirilir.

## Proje Yapısı ve Komutlar
- Expo/React Native kuralları için ayrıca bkz. `AGENTS.md`.
- `src/rules/` — saf TypeScript lig kuralları (UI ve veritabanından bağımsız). Testleri `src/rules/__tests__/`.
- `npm test` — kural testleri (Vitest). `npm run typecheck` — TypeScript kontrolü. İkisi de geçmeden iş bitmiş sayılmaz.
- Saat hesapları `src/rules/time.ts` üzerinden yapılır (Türkiye sabit UTC+3); `new Date().getHours()` gibi cihaz saat dilimine bağlı kod yazılmaz.
- `supabase/migrations/` — veritabanı şeması ve kural fonksiyonları (RPC). Kurallar hem `src/rules/` hem SQL'de vardır; **ikisi birlikte değiştirilir**.
- Ekranlar `src/app/` (Expo Router): oyuncu sekmeleri `(tabs)/`, yönetici ekranları `yonetici/` (`MfaGate` arkasında; iki aşamalı giriş yalnızca ayar açıksa istenir). Ortak bileşenler `src/components/`, veri ve API `src/lib/`. Sunucu çağrıları yalnızca `src/lib/api.ts` → `call()` ile.
- Web önizlemesi (yalnızca geliştirme): `npx expo start --web`. Test kullanıcıları `scripts/seed-test.mjs` (yalnızca test ortamı).
- `supabase/tests/` — veritabanı kural testleri (PGlite, gömülü Postgres; Docker gerekmez). `npm test` ile birlikte çalışır.
- Ortamlar: `defi-test` (bağlı proje) ve `defi-canli`; proje ref'leri ve veritabanı şifreleri `.secrets.env` içinde (gizli, Git'e eklenmez). `.env.local`: uygulamanın Supabase adresi ve publishable anahtarı (test ortamı; Git dışı).
- **Auth ayarları (`supabase/config.jsonc`)**: `supabase config push` TÜM auth ayarlarını uzak projeye yazar. Önce `--remote` ile (onaysız) önizleyip farkı okuyun; yalnızca bilinçli değişiklikler kalmalı (e-posta doğrulaması ve TOTP MFA açık kalmalı). Ücretsiz planda Supabase e-posta servisiyle e-posta şablonu değiştirilemez (özel SMTP gerekir).
- Sunucu fonksiyonları `supabase/functions/` (Deno; uygulama tsconfig'inden hariç). Yükleme: `npx supabase functions deploy <ad> --remote --use-api`. Mevcut: `delete-account` (hesap silme: oyuncu kaydı + Auth kullanıcısı).
- Şifre sıfırlama: e-postadaki bağlantı `defiligi://sifre-yenile` (Expo Go'da `exp://…`) ile uygulamayı açar; `RecoveryLinkHandler` oturumu kurar. Bu adresler auth `additional_redirect_urls` içinde olmalı.
- Migration yükleme: önce `npx supabase db push --remote --dry-run`, sonra `--yes` ile test ortamına. **Canlıya yalnızca kullanıcı onayıyla.**
- `npx supabase db advisors --remote`: tek beklenen uyarı `authenticated_security_definer_function_executable` (RPC'ler bilinçli olarak çağrılabilir; yetki kontrolü fonksiyon içinde).

## Geliştirme Kuralları
- Sıralama değişikliği **istemcide değil**, sunucuda tek bir Postgres transaction'ı içinde (RPC fonksiyonları) yapılır; tablolar istemciye salt okunurdur.
- Her sıra değişikliği `rank_history` tablosuna kaydedilir (kim, eski sıra, yeni sıra, maç, tarih).
- Lig kuralları tek bir yerde tutulur: `src/rules/` (teklif uygunluğu, set skoru doğrulama, özel kurallar). Aynı kontroller sunucu tarafında da uygulanır.
- Kural mantığı için birim testleri zorunludur (sıra kaydırma, 10 sıra sınırı, set skoru doğrulama).
- Veritabanı erişimi Supabase RLS politikalarıyla korunur; oyuncu yalnızca kendi teklif/skorlarını oluşturabilir.

## Veri Modeli
Kaynak: `supabase/migrations/`. Mevcut tablolar:
- `players` (full_name, status, role, rank [ligde değilse boş], waiting_until, vacation_delayed, user_id → auth.users) — giriş yapan herkes okur.
- `player_contacts` (email, phone) — yalnızca kendisi ve yönetici; rakip telefonu `opponent_contact()` ile, yalnızca açık maçta.
- `challenges` — teklif ve maç tek tabloda: durum, süreler (respond_by, play_by), `sets` (düz dizi: [teklif yapan, savunan, ...]), kazanan, sonuç tipi.
- `open_challenge_locks` — oyuncu başına tek açık teklif (birincil anahtar = player_id).
- `absences` (tatil / kırmızı), `rank_history`, `admin_log`, `consents`, `league_settings` (tek satır; tüm ayarlanabilir değerler).

- `notifications` (uygulama içi + push kuyruğu), `push_tokens`, `match_schedules` (maç planı), `announcements` (duyurular), `season_archives` + `season_rankings` (sezon sonu sıralaması; sezon arasına girildiğinde otomatik arşivlenir).
