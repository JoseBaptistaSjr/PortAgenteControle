import { useEffect, useState } from 'react';
import { api } from '../api.js';
import type { ReceiptView } from '../types.js';
import { ReceiptSheet } from './ReceiptSheet.js';

/** Carrega o recibo do endereço, para que o link abra direto nele. */
export function ReceiptScreen({
  periodId,
  siteId,
  workerId,
  onError,
}: {
  readonly periodId: string;
  readonly siteId: string;
  readonly workerId: string;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [receipt, setReceipt] = useState<ReceiptView | undefined>();

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const loaded = await api.receipt(periodId, siteId, workerId);
        if (current) setReceipt(loaded);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : String(cause));
      }
    })();
    return () => {
      current = false;
    };
  }, [periodId, siteId, workerId, onError]);

  if (receipt === undefined) return <p>Carregando recibo…</p>;

  return (
    <ReceiptSheet
      receipt={receipt}
      pdfUrl={api.receiptPdfUrl(periodId, siteId, workerId)}
    />
  );
}
