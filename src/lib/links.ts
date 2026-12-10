/**
 * Uygulamanın dışındaki web sayfaları (GitHub Pages, depodaki docs/ klasörü).
 * Bu adresler Supabase auth ayarında (supabase/config.jsonc → site_url / additional_redirect_urls) izinli olmalı.
 */
export const WEB_BASE = 'https://yunussorgut1984.github.io/defi-ligi';

/** Kayıt e-postasındaki doğrulama bağlantısı, hesabı doğruladıktan sonra bu sayfayı açar. */
export const EMAIL_CONFIRMED_URL = `${WEB_BASE}/dogrulandi.html`;
