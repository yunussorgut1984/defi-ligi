import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Yalnızca web sürümü için HTML iskeleti. Sayfa dili Türkçe: tarayıcının otomatik çevirisi metinleri bozmasın.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="tr" translate="no">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="google" content="notranslate" />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
