import { useState } from 'react';
import { partsTo3mf } from '../export/threemf.js';
import { meshToStl } from '../export/stl.js';
import { buildBundle, baseName } from '../export/bundle.js';
import { buildPrintSheet } from '../export/sheet.js';
import { mergeMeshes } from '../geometry/mesh.js';
import { downloadBytes } from '../lib/download.js';
import { PAYLOAD_KINDS } from '../../lib/qr/payload.js';
import { MODULE_SAFE } from '../geometry/params.js';

const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');

function Stat({ label, value, tone = 'normal' }) {
  const tones = {
    normal: 'text-slate-900',
    warn: 'text-amber-700',
    block: 'text-red-700',
  };
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-sm font-semibold ${tones[tone]}`}>{value}</dd>
    </div>
  );
}

export default function Outputs({ model, state, payload }) {
  const [copied, setCopied] = useState(false);
  const { info, parts, status, warnings } = model;
  const blocked = status.level === 'block';
  const payloadLabel = PAYLOAD_KINDS[state.payloadKind]?.label ?? state.payloadKind;

  const common = {
    kind: state.modelKind,
    mode: state.mode,
    info,
    colors: state.colors,
    payloadKind: payloadLabel,
  };
  const name = baseName({ kind: state.modelKind, info, mode: state.mode });

  const download3mf = () =>
    downloadBytes(partsTo3mf(parts, state.colors), `${name}.3mf`, 'model/3mf');

  const downloadStl = () => {
    const merged = mergeMeshes(
      'complet',
      parts.filter((p) => p.role !== 'neutral').map((p) => p.mesh),
    );
    downloadBytes(meshToStl(merged, name), `${name}-complet.stl`, 'model/stl');
  };

  const downloadBundleZip = () => {
    const { zip } = buildBundle({ ...common, parts });
    downloadBytes(zip, `${name}.zip`, 'application/zip');
  };

  const copySheet = async () => {
    try {
      await navigator.clipboard.writeText(buildPrintSheet(common));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const moduleTone =
    status.level === 'ok' ? 'normal' : status.level === 'warn' ? 'warn' : 'block';

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Côté de module" value={`${fmt(info.module, 2)} mm`} tone={moduleTone} />
          <Stat
            label="Plaque"
            value={`${fmt(info.plateW)} × ${fmt(info.plateH)} mm`}
          />
          <Stat label="Épaisseur totale" value={`${fmt(info.totalHeight, 2)} mm`} />
          <Stat label="Matière" value={`${fmt(info.volumeCm3, 2)} cm³`} />
          <Stat
            label="Matrice"
            value={`${info.matrixSize}² · v${info.version} · ${info.ecc}`}
          />
          <Stat label="Rectangles" value={info.rectCount} />
          <Stat label="Triangles" value={info.triangles} />
          <Stat
            label="Changement de filament"
            value={`z ${fmt(info.changeZ, 2)} mm · couche ${info.changeLayer}`}
          />
        </dl>

        {status.message && (
          <p
            className={`mt-3 rounded-lg p-2.5 text-xs ${
              blocked ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'
            }`}
          >
            {status.message}
          </p>
        )}
        {info.module >= MODULE_SAFE && info.matrixSize > 45 && (
          <p className="mt-3 rounded-lg bg-sky-50 p-2.5 text-xs text-sky-900">
            {info.matrixSize} modules de côté, c'est beaucoup. Raccourcir le
            contenu est le levier le plus efficace : chaque caractère retiré
            peut faire gagner des millimètres.
          </p>
        )}
        {warnings.map((w) => (
          <p key={w} className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
            {w}
          </p>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Fichiers prêts à imprimer
        </h2>
        <p className="mb-3 text-xs text-slate-500">
          Le 3MF contient les deux couleurs déjà affectées : c'est le fichier à
          ouvrir en priorité dans Bambu Studio ou Orca.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={download3mf}
            disabled={blocked}
            className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/20 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            3MF bicolore
          </button>
          <button
            type="button"
            onClick={downloadBundleZip}
            disabled={blocked}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            Lot complet (ZIP)
          </button>
          <button
            type="button"
            onClick={downloadStl}
            disabled={blocked}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            STL fusionné
          </button>
          <button
            type="button"
            onClick={copySheet}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:border-slate-400"
          >
            {copied ? 'Fiche copiée' : 'Copier la fiche d’impression'}
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Le lot contient le 3MF, les STL par couleur, le STL fusionné et la
          fiche d'impression. {payload.length} caractères encodés.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Fiche d'impression
        </h2>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700">
          {buildPrintSheet(common)}
        </pre>
      </section>
    </div>
  );
}
