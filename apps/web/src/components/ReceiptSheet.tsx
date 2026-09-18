import type { ReceiptView } from '../types.js';

/**
 * The receipt as it will be signed.
 *
 * The written amount comes from the API, which derived it from the figure. It
 * is never typed here: the moment the words are written next to the number by
 * a second hand, the two start being able to disagree.
 */
export function ReceiptSheet({
  receipt,
  pdfUrl,
}: {
  readonly receipt: ReceiptView;
  readonly pdfUrl: string;
}): React.JSX.Element {
  return (
    <section aria-label="Recibo" className="recibo">
      {receipt.provisional !== undefined && (
        <p className="previa" role="note">
          {receipt.provisional}
        </p>
      )}
      <h2>
        Recibo de diárias<span className="empresa"> · {receipt.company}</span>
        <a className="pdf" href={pdfUrl} target="_blank" rel="noreferrer">
          abrir em PDF
        </a>
      </h2>
      <p>
        <strong>{receipt.worker}</strong> · {receipt.site}
      </p>

      <table>
        <tbody>
          {receipt.lines.map((line) => (
            <tr key={line.label}>
              <th scope="row">{line.label}</th>
              <td className="numero">{line.amount.formatted}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Total bruto</th>
            <td className="numero">{receipt.gross.formatted}</td>
          </tr>
          {receipt.advance !== undefined && (
            <tr>
              <th scope="row">Adiantamento</th>
              <td className="numero">−{receipt.advance.formatted}</td>
            </tr>
          )}
          <tr className="total">
            <th scope="row">A receber</th>
            <td className="numero">{receipt.total.formatted}</td>
          </tr>
        </tbody>
      </table>

      <p className="extenso">{receipt.totalInWords}</p>
      <p>{receipt.statement}</p>
      <p className="praca">{receipt.place}</p>
      <p className="assinatura">Assinatura: ______________________________</p>
      <p className="aviso">{receipt.notice}</p>
    </section>
  );
}
