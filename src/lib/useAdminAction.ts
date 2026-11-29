import { useState } from 'react';
import { errorMessage } from './api';
import { useLeague } from './league';

/** Yönetici işlemi çalıştırır: meşgul durumu, hata ve başarı mesajı, sonrasında lig verisini yeniler. */
export function useAdminAction() {
  const { reload } = useLeague();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, successMessage = 'İşlem tamamlandı.') {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await fn();
      await reload();
      setDone(successMessage);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, done, run };
}
