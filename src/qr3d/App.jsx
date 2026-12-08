import { useEffect, useMemo, useRef, useState } from 'react';
import Form3D from './components/Form3D.jsx';
import ZonesSection from './components/ZonesSection.jsx';
import Preview3D from './components/Preview3D.jsx';
import Preview2D from './components/Preview2D.jsx';
import Outputs from './components/Outputs.jsx';
import useDebounce from '../hooks/useDebounce.js';
import { buildPayload, payloadErrors } from '../lib/qr/payload.js';
import { buildMatrix } from '../lib/qr/matrix.js';
import { MODELS, MODULE_SAFE } from './geometry/params.js';
import { buildDecoration } from './lib/decorations.js';
import { buildSignature } from './lib/signature.js';
import { loadProject, saveProject, clearProject } from './lib/store.js';
import { createProject, USE_CASES } from './lib/presets.js';
import { normalizeProject, parseProject, serializeProject } from './lib/project.js';
import { contrastReport } from './lib/contrast.js';
import { downloadBytes } from './lib/download.js';
import { safeName } from './export/bundle.js';
import useModel from './lib/useModel.js';

const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');

export default function App() {
  const [state, setState] = useState(() => {
    const saved = loadProject();
    try { return saved ? normalizeProject(saved) : createProject(); }
    catch { return createProject(); }
  });
  const [saved, setSaved] = useState(true);
  const [fileError, setFileError] = useState(null);
  const importRef = useRef(null);
  const set = (key, value) => setState((s) => ({ ...s, [key]: value }));
  const setField = (key, value) => setState((s) => ({ ...s, fields: { ...s.fields, [key]: value } }));
  const setParam = (key, value) => setState((s) => ({ ...s, params: { ...s.params, [key]: value, ...(key === 'module' ? { targetWidth: null } : {}) } }));
  const setZone = (place, key, value) => setState((s) => ({ ...s, zones: { ...s.zones, [place]: { ...s.zones[place], [key]: value } } }));
  const setModelKind = (kind) => setState((s) => ({ ...s, modelKind: kind, params: { ...MODELS[kind].defaults, targetWidth: kind === 'porte-cles' ? 60 : s.params.targetWidth ?? 100 } }));
  const debounced = useDebounce(state, 350);
  useEffect(() => { setSaved(saveProject(debounced)); }, [debounced]);
  // Révoquer la mémorisation efface le secret immédiatement, sans attendre
  // le délai de frappe ni risquer de le conserver à la fermeture de l'onglet.
  useEffect(() => { if (!state.fields.keepPassword) { clearProject(); saveProject(state); } }, [state.fields.keepPassword]);

  const contentErrors = useMemo(() => payloadErrors(debounced.payloadKind, debounced.fields), [debounced.payloadKind, debounced.fields]);
  const payload = useMemo(() => contentErrors.length ? '' : buildPayload(debounced.payloadKind, debounced.fields), [debounced.payloadKind, debounced.fields, contentErrors]);
  const matrix = useMemo(() => buildMatrix(payload, debounced.ecc), [payload, debounced.ecc]);
  const contrast = useMemo(() => contrastReport(debounced.colors), [debounced.colors]);
  // Largeur reellement disponible pour une decoration : la plaque moins
  // ses marges et son cadre, moins un demi-millimetre de securite. C'est
  // elle qui pilote le retour a la ligne et la taille automatique, donc
  // elle doit etre connue AVANT de composer le texte.
  const largeurUtile = useMemo(() => {
    const marge = debounced.params.margin ?? 4;
    const cadre = debounced.params.frame ?? 0;
    const plaque = debounced.params.targetWidth
      ?? (matrix ? matrix.size * (debounced.params.module ?? 2) + 2 * marge : 100);
    return Math.max(12, plaque - 2 * marge - 2 * cadre - 1);
  }, [debounced.params, matrix]);

  const [decorationResult, setDecorationResult] = useState(null);
  const decorationsReady = decorationResult?.zones === debounced.zones && decorationResult?.largeur === largeurUtile;
  useEffect(() => {
    let cancelled = false;
    const options = { maxWidthMm: largeurUtile };
    // La signature est toujours posee : c'est la marque de l'atelier, pas
    // une option a cocher.
    Promise.all([buildDecoration(debounced.zones.top, options), buildDecoration(debounced.zones.bottom, options), buildSignature(true)])
      .then(([top, bottom, signature]) => {
        if (!cancelled) setDecorationResult({ zones: debounced.zones, largeur: largeurUtile, top, bottom, signature, error: top?.error ?? bottom?.error ?? null });
      })
      .catch((error) => { if (!cancelled) setDecorationResult({ zones: debounced.zones, largeur: largeurUtile, error: error.message }); });
    return () => { cancelled = true; };
  }, [debounced.zones, largeurUtile]);

  const modelInput = useMemo(() => {
    if (!matrix || !decorationsReady || decorationResult.error) return null;
    return {
      kind: debounced.modelKind, mode: debounced.mode, matrix,
      params: debounced.params, decorations: decorationResult, signature: decorationResult.signature,
      layerHeight: debounced.layerHeight, firstLayerHeight: debounced.firstLayerHeight,
    };
  }, [matrix, decorationsReady, decorationResult, debounced.modelKind, debounced.mode, debounced.params, debounced.layerHeight, debounced.firstLayerHeight]);
  const calculation = useModel(modelInput);
  const model = calculation.model;
  const pending = state !== debounced || !decorationsReady || calculation.pending;
  const problem = contentErrors[0] ?? (payload && !matrix ? 'Le contenu est trop long pour un QR code. Raccourcissez-le.' : null) ??
    (decorationsReady ? decorationResult?.error : null) ?? calculation.error;
  const sizeLabel = model ? `${fmt(model.info.plateW)} × ${fmt(model.info.plateH)} × ${fmt(model.info.totalHeight, 2)} mm` : null;

  const importProject = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error('Projet trop volumineux (3 Mo maximum).');
      setState(parseProject(await file.text()));
      setFileError(null);
    } catch (error) { setFileError(error.message); }
    finally { e.target.value = ''; }
  };
  const exportProject = () => {
    downloadBytes(new TextEncoder().encode(serializeProject(state)), `${safeName(state.projectName) || 'creation'}-projet-qr3d.json`, 'application/json');
  };
  const fitSize = () => {
    if (!matrix) return;
    setParam('targetWidth', Math.min(240, Math.ceil((matrix.size * MODULE_SAFE + 2 * state.params.margin) / 5) * 5));
  };

  return (
    <div className="min-h-screen bg-[#f5f4f0] text-slate-900">
      <header className="border-b border-stone-200 bg-white/90 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <a href="../" className="text-sm font-bold tracking-tight text-slate-900">Jami <span className="font-normal text-slate-400">/ outils d’impression</span></a>
          <nav aria-label="Outils et projet" className="flex flex-wrap gap-2 text-xs font-medium">
            <a href="../" className="qr-button">Cartes de visite</a>
            <button type="button" className="qr-button" onClick={() => importRef.current?.click()}>Ouvrir un projet</button>
            <button type="button" className="qr-button" onClick={exportProject}>Enregistrer le projet</button>
            <button type="button" className="qr-button" onClick={() => { clearProject(); setState(createProject(state.preset)); }}>Réinitialiser</button>
          </nav>
          <input ref={importRef} className="hidden" type="file" accept=".json,application/json" onChange={importProject} aria-label="Importer un projet QR 3D" />
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-10 pt-7 sm:px-6">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Atelier QR 3D</h1>
          <p className="text-xs text-slate-500">Calcul local, sans compte. Vos données restent dans ce navigateur.</p>
          <p className="w-full text-sm text-slate-600">Un QR utile, un objet à garder. Choisissez un usage : tout le reste est déjà réglé.</p>
        </div>
        <section aria-labelledby="usage-title" className="mb-7">
          <h2 id="usage-title" className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">1. Choisissez un usage</h2>
          <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 lg:grid-cols-5">
            {Object.entries(USE_CASES).map(([id, c]) => (
              <button type="button" key={id} aria-pressed={state.preset === id} onClick={() => { setState((s) => ({ ...createProject(id), projectName: s.projectName, colors: s.colors })); setFileError(null); }} className={`rounded-2xl border p-4 text-left transition ${state.preset === id ? 'border-teal-700 bg-teal-800 text-white shadow-sm' : 'border-stone-200 bg-white text-slate-700 hover:border-teal-500'}`}>
                <span className="block text-sm font-bold">{c.label}</span>
                <span className={`mt-1 block text-xs leading-relaxed ${state.preset === id ? 'text-teal-100' : 'text-slate-500'}`}>{c.detail}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">Changer d’usage remplace le contenu et les réglages en cours.</p>
        </section>
        {fileError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{fileError}</p>}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[350px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <section className="rounded-2xl border border-stone-200 bg-white p-4">
              <label className="block text-xs font-semibold text-slate-600">Référence de commande
                <input type="text" maxLength={60} value={state.projectName} onChange={(e) => set('projectName', e.target.value)} placeholder="Ex. Gîte des Lilas — 01" className="qr-input mt-2" />
              </label>
              <p className="mt-2 text-xs text-slate-400">Sert à nommer les fichiers, sans modifier le QR.</p>
              {!saved && <p className="mt-1 text-[11px] text-amber-700">Sauvegarde locale indisponible : enregistrez le projet en fichier.</p>}
            </section>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">2. Personnalisez la commande</h2>
            <Form3D state={state} set={(key, value) => key === 'modelKind' ? setModelKind(value) : set(key, value)} setField={setField} setParam={setParam} info={model?.info} fitSize={fitSize} />
            <ZonesSection zones={state.zones} setZone={setZone} decorInfo={model?.info.decorations} />
          </div>
          <div className="min-w-0 space-y-5 lg:sticky lg:top-5">
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">3. Vérifiez le résultat</h2>
                <span className="text-[11px] text-slate-400">Rendu du modèle • les couleurs dépendent du filament</span>
              </div>
              <div className="h-[320px] sm:h-[440px]">
                <Preview3D parts={model?.parts} colors={debounced.colors} size={sizeLabel} info={model?.info} attente={model ? null : (pending ? 'Calcul du modèle…' : problem)} />
              </div>
              <div className="flex flex-col items-center gap-4 border-t border-stone-100 px-5 py-4 sm:flex-row sm:items-start">
                <Preview2D matrix={matrix} colors={debounced.colors} size={150} />
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-slate-500">
                  <p className="font-semibold text-slate-700">Un contrôle avant fabrication</p>
                  <p className="mt-1">Scannez le QR et vérifiez sa destination. L’aperçu à l’écran ne remplace pas le contrôle sur la pièce imprimée.</p>
                  <p className="mt-2">Le lien reste utilisable tant que sa destination existe. Pour changer le menu ou les informations sans réimprimer, gardez la même adresse et modifiez la page correspondante.</p>
                  {debounced.payloadKind === 'wifi' && <p className="mt-2 text-amber-800">Le QR contient le mot de passe wifi. Gardez les aperçus et les fichiers de fabrication privés.</p>}
                </div>
              </div>
            </section>
            {pending && !problem && <p role="status" className="rounded-xl bg-white px-4 py-3 text-sm text-teal-800">Calcul de la création…</p>}
            {problem && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800">{problem}</div>}
            {!matrix && !problem && !pending && <p className="rounded-xl bg-white p-4 text-sm text-slate-500">Renseignez le contenu à encoder.</p>}
            {contrast.message && <p role={contrast.level === 'block' ? 'alert' : 'status'} className={`rounded-xl p-3 text-xs ${contrast.level === 'block' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>{contrast.message}</p>}
            {model && <Outputs model={model} state={debounced} payload={payload} pending={pending} error={problem || (contrast.level === 'block' ? contrast.message : null)} />}
          </div>
        </div>
      </main>
      <footer className="border-t border-stone-200 bg-white px-6 py-6 text-xs leading-relaxed text-slate-500">
        <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-4">
          <p>Conçu par Jami · Géométrie originale générée localement.<br />Votre logo reste soumis à vos droits d’utilisation.</p>
          <p>Les fichiers ne constituent pas un essai d’impression.<br />« QR Code » est une marque de Denso Wave.</p>
        </div>
      </footer>
    </div>
  );
}
