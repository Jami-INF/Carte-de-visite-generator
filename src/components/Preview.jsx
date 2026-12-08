import { useEffect, useMemo, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import CardDocument from '../pdf/CardDocument.jsx';

export default function Preview({ data, template, format, qrDataUrl, accent, logo, disabled = false, error = null, onCorrect, downloadRef, onDownloadState, exportEnabled = true, disabledReason }) {
  // Un seul PDF alimente l’aperçu et le téléchargement.
  const doc = useMemo(() => <CardDocument data={data} template={template} format={format} qrDataUrl={qrDataUrl} accent={accent} logo={logo} />, [data, template, format, qrDataUrl, accent, logo]);
  const [instance, setInstance] = useState({ document: null, url: null, error: null });
  useEffect(() => {
    if (disabled) return;
    let cancelled = false, url;
    pdf(doc).toBlob().then((blob) => {
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setInstance({ document: doc, url, error: null });
    }).catch((e) => { if (!cancelled) setInstance({ document: doc, url: null, error: e }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [doc, disabled]);
  const fileName = `carte-de-visite-${[data.firstName, data.lastName].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9à-ÿ_-]/gi, '-') || 'sans-nom'}-${format}.pdf`;
  const current = instance.document === doc;
  const problem = error || (current && instance.error ? 'PDF indisponible : vérifiez le logo et les textes.' : null);
  const blocked = disabled || !current || !!problem || !instance.url;
  useEffect(() => { onDownloadState?.({ ready: !blocked, url: !blocked ? instance.url : null }); }, [blocked, instance.url, onDownloadState]);
  return <section id="export-files" className="flex h-full flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">Aperçu de votre PDF</h2>
      {instance.url && (!current || disabled) && <span role="status" className="text-xs text-slate-500">Aperçu précédent</span>}
      {instance.url && !blocked && <a className="text-xs font-medium text-teal-800 underline" href={instance.url} target="_blank" rel="noreferrer">Ouvrir l’aperçu ↗</a>}
    </div>
    {instance.url ? <iframe title="Aperçu du PDF à imprimer" src={`${instance.url}#toolbar=0&navpanes=0`} className="min-h-[350px] w-full flex-1 rounded-xl border border-stone-200 bg-stone-50" /> : <div role="status" className="flex min-h-[350px] flex-1 items-center justify-center rounded-xl bg-stone-50 text-sm text-slate-500">Préparation de votre carte…</div>}
    {problem && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{problem}{onCorrect && <button type="button" onClick={onCorrect} className="mt-2 block font-semibold underline">Corriger mes informations</button>}</p>}
    {exportEnabled && (blocked ? <button type="button" disabled className="primary-button">{problem ? 'Corrigez les informations avant de télécharger' : disabledReason || 'Préparation du PDF…'}</button> : <a ref={downloadRef} className="primary-button block text-center" href={instance.url} download={fileName}>Télécharger le PDF</a>)}
    <p className="text-center text-xs text-slate-500">{format === 'pro' ? '91 × 61 mm · fond perdu de 3 mm et traits de coupe' : format === 'planche' ? 'Planche A4 · 10 cartes de 85 × 55 mm' : '85 × 55 mm · une carte'} · impression à 100 %</p>
  </section>;
}
