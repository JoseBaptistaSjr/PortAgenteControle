import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { PeriodBoard } from './components/PeriodBoard.js';
import { ReceiptSheet } from './components/ReceiptSheet.js';
import { SitesPanel } from './components/SitesPanel.js';
import type { ReceiptView, SiteSummary } from './types.js';

type Screen =
  | { readonly name: 'sites' }
  | { readonly name: 'period'; readonly periodId: string }
  | {
      readonly name: 'receipt';
      readonly receipt: ReceiptView;
      readonly pdfUrl: string;
    };

export function App(): React.JSX.Element {
  const [sites, setSites] = useState<readonly SiteSummary[] | undefined>();
  const [screen, setScreen] = useState<Screen>({ name: 'sites' });
  const [error, setError] = useState<string | undefined>();

  const loadSites = useCallback(async () => {
    try {
      setSites(await api.sites());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    void loadSites();
  }, [loadSites]);

  const openReceipt = useCallback(
    async (periodId: string, workerId: string) => {
      try {
        setScreen({
          name: 'receipt',
          receipt: await api.receipt(periodId, workerId),
          pdfUrl: api.receiptPdfUrl(periodId, workerId),
        });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [],
  );

  return (
    <main>
      <header>
        <h1>Controle de diárias</h1>
        {screen.name !== 'sites' && (
          <button type="button" onClick={() => setScreen({ name: 'sites' })}>
            ← Obras
          </button>
        )}
      </header>

      {error !== undefined && (
        <p role="alert" className="erro">
          {error}
          <button type="button" onClick={() => setError(undefined)}>
            fechar
          </button>
        </p>
      )}

      {screen.name === 'sites' && (
        <SitesPanel
          sites={sites}
          onOpen={(periodId) => setScreen({ name: 'period', periodId })}
        />
      )}

      {screen.name === 'period' && (
        <PeriodBoard
          periodId={screen.periodId}
          onError={setError}
          onClosed={loadSites}
          onReceipt={(workerId) => void openReceipt(screen.periodId, workerId)}
        />
      )}

      {screen.name === 'receipt' && (
        <ReceiptSheet receipt={screen.receipt} pdfUrl={screen.pdfUrl} />
      )}
    </main>
  );
}
