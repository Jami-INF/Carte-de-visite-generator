import { useState } from 'react';
import { partsTo3mf } from '../export/threemf.js';
import { meshToStl } from '../export/stl.js';
import { buildBundle, baseName, assertExportable } from '../export/bundle.js';
import { buildPrintSheet } from '../export/sheet.js';
import { modelToSvg, modelToPng } from '../export/preview.js';
import { downloadBytes } from '../lib/download.js';
import { PAYLOAD_KINDS } from '../../lib/qr/payload.js';

const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
function Stat({ label, children }) {
  return <div><dt className="text-[11px] text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{children}</dd></div>;
}

export default function Outputs({ model, state, pending = false, error = null, downloadRef, onBusyChange }) {
  const [notice, setNotice] = useState(null);
  const [downloadError, setDownloadError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const { info, parts, status, warnings } = model;
  const blocked = status.level === 'block' || pending || !!error || downloading;
  const demo = state.payloadKind === 'url' && /^(?:https?:\/\/)?example\.com(?:\/|$)/i.test(state.fields.url.trim());
  const common = { ...model, kind: state.modelKind, mode: state.mode, colors: state.colors, payloadKind: PAYLOAD_KINDS[state.payloadKind]?.label ?? state.payloadKind, projectName: state.projectName };
  const name = baseName(common);
  const run = async (action) => {
    if (blocked) return;
    setDownloading(true);
    onBusyChange?.(true);
    try { assertExportable(model, state.colors); await action(); setDownloadError(null); }
    catch (e) { setDownloadError(e.message); }
    finally { setDownloading(false); onBusyChange?.(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(buildPrintSheet(common)); setNotice('Fiche copiée.'); }
    catch { setNotice('Copie indisponible : la fiche est aussi dans le dossier ZIP.'); }
  };
  return <div className="space-y-4">
    <section id="export-files" className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Vos fichiers</h2>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.level === 'block' || error ? 'bg-red-50 text-red-800' : 'bg-teal-50 text-teal-800'}`}>{status.level === 'block' || error ? 'À corriger' : 'Géométrie contrôlée'}</span>
      </div>
      <details className="rounded-xl bg-stone-50 p-3"><summary className="cursor-pointer text-sm font-medium text-slate-600">Dimensions et réglages d’impression · {fmt(info.plateW)} × {fmt(info.plateH)} mm</summary>
      <p className="mt-3 text-xs text-slate-600">Couches de {fmt(info.layerHeight, 2)} mm, première couche {fmt(info.firstLayerHeight, 2)} mm : utilisez les mêmes valeurs dans le trancheur.</p>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Plaque">{fmt(info.plateW)} × {fmt(info.plateH)} mm</Stat>
        <Stat label="Épaisseur totale">{fmt(info.totalHeight, 2)} mm</Stat>
        <Stat label="Module QR">{fmt(info.module, 2)} mm</Stat>
        <Stat label="Changement de couleur">Avant couche {info.changeLayer}</Stat>
        <Stat label="Dernière couche de base">z = {fmt(info.changeZ, 2)} mm</Stat>
        <Stat label="Signature">{info.signature ? `${info.signature.text} · gravée au dos` : 'Sans signature'}</Stat>
      </dl>
      {info.stand && <p className="mt-4 text-xs leading-relaxed text-slate-500">Socle : {info.stand.map((v) => fmt(v)).join(' × ')} mm, rainure {fmt(info.assembly.slot, 2)} mm. La plaque se remplace sans réimprimer le socle.</p>}
      {info.magnets && <p className="mt-4 text-xs text-slate-500">À prévoir : {info.magnets.count} aimant{info.magnets.count > 1 ? 's' : ''} Ø {fmt(info.magnets.diameter)} × {fmt(info.magnets.depth)} mm et une colle adaptée. Logement Ø {fmt(info.magnets.pocketDiameter)} mm.</p>}
      {info.mounting && <p className="mt-4 text-xs text-slate-500">Deux trous Ø {fmt(info.mounting.diameter)} mm, entraxe {fmt(info.mounting.distance)} mm. Vis et chevilles à choisir pour le support.</p>}
      </details>
      {status.message && <p role={status.level === 'block' ? 'alert' : 'status'} className={`mt-4 rounded-xl p-3 text-xs leading-relaxed ${status.level === 'block' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>{status.message}</p>}
      {warnings.map((warning) => <p key={warning} className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">{warning}</p>)}
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button ref={downloadRef} type="button" disabled={blocked} onClick={() => run(() => { const bundle = buildBundle(common); downloadBytes(bundle.zip, `${name}.zip`, 'application/zip'); })} className="rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:bg-slate-300">{downloading ? 'Préparation du dossier…' : demo ? 'Télécharger le dossier d’exemple' : 'Télécharger le dossier de fabrication'}</button>
        <button type="button" disabled={blocked} onClick={() => run(async () => downloadBytes(await modelToPng(model, state.colors), `${name}-apercu.png`, 'image/png'))} className="qr-button text-sm font-semibold">Image de validation (PNG)</button>
      </div>
      {demo && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Lien de démonstration : remplacez example.com par la destination du client avant de fabriquer une commande.</p>}
      <p className="mt-3 text-xs leading-relaxed text-slate-500">Le dossier comprend la plaque en 3MF, les STL alignés par couleur, un STL complet sans faces internes, le socle séparé si nécessaire et la notice. Le 3MF décrit les couleurs ; vérifiez leur affectation aux filaments dans le trancheur.</p>
      {downloadError && <p role="alert" className="mt-3 text-xs text-red-700">{downloadError}</p>}
      <details className="mt-4 border-t border-stone-100 pt-4"><summary className="cursor-pointer text-xs font-medium text-slate-600">Fichiers individuels et notice</summary>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="qr-button text-xs" disabled={blocked} onClick={() => run(() => downloadBytes(partsTo3mf(parts.filter((p) => p.role !== 'neutral'), state.colors), `${name}.3mf`, 'model/3mf'))}>Plaque 3MF</button>
          <button type="button" className="qr-button text-xs" disabled={blocked} onClick={() => run(() => downloadBytes(meshToStl(model.completeMesh, name), `${name}-complet.stl`, 'model/stl'))}>STL complet</button>
          <button type="button" className="qr-button text-xs" disabled={blocked} onClick={() => run(() => downloadBytes(new TextEncoder().encode(modelToSvg(model, state.colors)), `${name}-apercu.svg`, 'image/svg+xml'))}>Aperçu SVG</button>
          <button type="button" className="qr-button text-xs" disabled={blocked} onClick={copy}>Copier la notice</button>
        </div>
        {notice && <p role="status" className="mt-2 text-xs text-slate-600">{notice}</p>}
        <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600">{buildPrintSheet(common)}</pre>
      </details>
    </section>
  </div>;
}
