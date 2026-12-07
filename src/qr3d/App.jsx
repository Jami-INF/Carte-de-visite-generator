import { useEffect, useMemo, useState } from 'react';
import Form3D from './components/Form3D.jsx';
import ZonesSection from './components/ZonesSection.jsx';
import Preview3D from './components/Preview3D.jsx';
import Preview2D from './components/Preview2D.jsx';
import Outputs from './components/Outputs.jsx';
import useDebounce from '../hooks/useDebounce.js';
import { buildPayload } from '../lib/qr/payload.js';
import { buildMatrix, DEFAULT_ECC } from '../lib/qr/matrix.js';
import { buildModel } from './geometry/models.js';
import {
  MODELS,
  DEFAULT_LAYER,
  DEFAULT_COLORS,
  DEFAULT_ZONE,
} from './geometry/params.js';
import { buildDecoration } from './lib/decorations.js';
import { loadProject, saveProject, clearProject } from './lib/store.js';

const INITIAL = {
  payloadKind: 'url',
  fields: {
    url: 'exemple.fr/contact',
    ssid: '',
    password: '',
    type: 'WPA',
    hidden: false,
    keepPassword: false,
    text: '',
    phone: '',
    message: '',
    email: '',
    subject: '',
    body: '',
    firstName: '',
    lastName: '',
    lat: 48.8566,
    lon: 2.3522,
  },
  ecc: DEFAULT_ECC,
  modelKind: 'plaque',
  mode: 'grave',
  params: { ...MODELS.plaque.defaults },
  layerHeight: DEFAULT_LAYER,
  colors: { ...DEFAULT_COLORS },
  zones: {
    top: { ...DEFAULT_ZONE },
    bottom: { ...DEFAULT_ZONE },
  },
};

export default function App() {
  const saved = useMemo(loadProject, []);
  const [state, setState] = useState(() => ({
    ...INITIAL,
    ...(saved ?? {}),
    fields: { ...INITIAL.fields, ...(saved?.fields ?? {}) },
    params: { ...INITIAL.params, ...(saved?.params ?? {}) },
    colors: { ...INITIAL.colors, ...(saved?.colors ?? {}) },
    zones: {
      top: { ...DEFAULT_ZONE, ...(saved?.zones?.top ?? {}) },
      bottom: { ...DEFAULT_ZONE, ...(saved?.zones?.bottom ?? {}) },
    },
  }));

  const set = (key, value) => setState((s) => ({ ...s, [key]: value }));
  const setField = (key, value) =>
    setState((s) => ({ ...s, fields: { ...s.fields, [key]: value } }));
  const setParam = (key, value) =>
    setState((s) => ({ ...s, params: { ...s.params, [key]: value } }));
  const setZone = (place, key, value) =>
    setState((s) => ({
      ...s,
      zones: { ...s.zones, [place]: { ...s.zones[place], [key]: value } },
    }));

  // Changer d'objet réinitialise les cotes propres à cet objet : les
  // réglages d'un porte-clés n'ont pas de sens sur un aimant.
  const setModelKind = (kind) =>
    setState((s) => ({ ...s, modelKind: kind, params: { ...MODELS[kind].defaults } }));

  useEffect(() => {
    saveProject(state);
  }, [state]);

  // Le recalcul du maillage attend 300 ms après la dernière frappe.
  const debounced = useDebounce(state, 300);

  const payload = useMemo(
    () => buildPayload(debounced.payloadKind, debounced.fields),
    [debounced.payloadKind, debounced.fields],
  );

  const matrix = useMemo(() => buildMatrix(payload, debounced.ecc), [payload, debounced.ecc]);

  // Les décorations sont asynchrones : une police s'importe à la demande,
  // une image se décode. On les calcule à part, puis le modèle les reçoit
  // comme de la géométrie déjà prête.
  const [decorations, setDecorations] = useState({ top: null, bottom: null });
  const [decorError, setDecorError] = useState(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const [top, bottom] = await Promise.all([
          buildDecoration(debounced.zones.top),
          buildDecoration(debounced.zones.bottom),
        ]);
        if (!annule) {
          setDecorations({ top, bottom });
          setDecorError(top?.error ?? bottom?.error ?? null);
        }
      } catch (err) {
        if (!annule) {
          setDecorations({ top: null, bottom: null });
          setDecorError(err.message ?? 'Décoration impossible');
        }
      }
    })();
    return () => {
      annule = true;
    };
  }, [debounced.zones]);

  const model = useMemo(() => {
    if (!matrix) return null;
    return buildModel({
      kind: debounced.modelKind,
      mode: debounced.mode,
      matrix,
      params: debounced.params,
      decorations,
      layerHeight: debounced.layerHeight,
    });
  }, [
    matrix,
    debounced.modelKind,
    debounced.mode,
    debounced.params,
    debounced.layerHeight,
    decorations,
  ]);

  const sizeLabel = model
    ? `${model.info.plateW.toFixed(1).replace('.', ',')} × ` +
      `${model.info.plateH.toFixed(1).replace('.', ',')} × ` +
      `${model.info.totalHeight.toFixed(2).replace('.', ',')} mm`
    : null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Générateur de QR code 3D imprimable
            </h1>
            <p className="text-sm text-slate-500">
              Une adresse ou un réseau wifi, un modèle prêt à trancher. Export
              3MF bicolore et STL.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Tout est calculé dans votre navigateur. Cette page n'a pas le
              droit d'émettre une requête réseau — mot de passe wifi compris.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href="../"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-sky-400 hover:text-sky-700"
            >
              Cartes de visite
            </a>
            <button
              type="button"
              onClick={() => {
                clearProject();
                setState(INITIAL);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-red-300 hover:text-red-600"
            >
              Réinitialiser
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-6 lg:grid-cols-[22rem_1fr]">
        <div className="flex flex-col gap-4">
          <Form3D
            state={state}
            set={(k, v) => (k === 'modelKind' ? setModelKind(v) : set(k, v))}
            setField={setField}
            setParam={setParam}
            info={model?.info}
          />
          <ZonesSection
            zones={state.zones}
            setZone={setZone}
            decorInfo={model?.info?.decorations}
          />
          {decorError && (
            <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
              {decorError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {!matrix ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm text-slate-500">
                {payload
                  ? 'Ce contenu est trop long pour un QR code.'
                  : 'Renseignez le contenu à encoder.'}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
                <div className="h-[22rem] sm:h-[26rem]">
                  <Preview3D
                    parts={model?.parts}
                    colors={state.colors}
                    size={sizeLabel}
                  />
                </div>
                <div className="flex items-start justify-center sm:pt-4">
                  <Preview2D matrix={matrix} colors={state.colors} />
                </div>
              </div>

              {model && <Outputs model={model} state={debounced} payload={payload} />}
            </>
          )}
        </div>
      </main>

      <footer className="mx-auto max-w-7xl px-6 pb-8 text-xs text-slate-400">
        <p>
          La géométrie est générée par le code de cette page : les fichiers
          produits ne dépendent d'aucun modèle tiers.
        </p>
        <p className="mt-1">
          « QR Code » est une marque déposée de Denso Wave. La norme
          ISO/IEC 18004 est libre d'implémentation.
        </p>
      </footer>
    </div>
  );
}
