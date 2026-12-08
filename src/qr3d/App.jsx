import { useEffect, useMemo, useRef, useState } from 'react';
import useHistoryState from '../hooks/useHistoryState.js';
import useFlowSteps from '../hooks/useFlowSteps.js';
import PreviewDialog from '../components/PreviewDialog.jsx';
import ObjectPicker from './components/ObjectPicker.jsx';
import { changeModelKind, modelChangeNotice, applyUseCase } from './lib/choices.js';
import ProjectLibrary from '../components/ProjectLibrary.jsx';
import { WorkshopHeader, HistoryControls, FlowNav, FlowActions } from '../components/Workshop.jsx';
import Form3D from './components/Form3D.jsx';
import ZonesSection from './components/ZonesSection.jsx';
import Preview3D from './components/Preview3D.jsx';
import Preview2D from './components/Preview2D.jsx';
import Outputs from './components/Outputs.jsx';
import useDebounce from '../hooks/useDebounce.js';
import { buildPayload, payloadErrors, normalizeUrl, PAYLOAD_KINDS } from '../lib/qr/payload.js';
import { buildMatrix } from '../lib/qr/matrix.js';
import { MODELS, MODULE_SAFE } from './geometry/params.js';
import { buildDecoration } from './lib/decorations.js';
import { buildSignature } from './lib/signature.js';
import { loadProject, saveProject, clearProject } from './lib/store.js';
import { createProject, USE_CASES } from './lib/presets.js';
import { normalizeProject, parseProject, serializeProject, PROJECT_MAX_BYTES } from './lib/project.js';
import { contrastReport } from './lib/contrast.js';
import { downloadBytes } from './lib/download.js';
import { safeName } from './export/bundle.js';
import useModel from './lib/useModel.js';

const STEP_LABELS = ['Choisir l’objet', 'Ajouter le contenu', 'Ajuster et exporter'];
const STAGE_TITLES = ['Choisissez votre objet', 'Ajoutez votre contenu', 'Finalisez votre création'];
const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');

export default function App() {
  const [state, setState, history] = useHistoryState(() => {
    const saved = loadProject();
    try { return saved ? normalizeProject(saved) : createProject(); }
    catch { return createProject(); }
  });
  const [step, navigate, headingRef] = useFlowSteps('qr3d', 'Atelier QR 3D', STEP_LABELS);
  const [peek, setPeek] = useState(false);
  const [editing, setEditing] = useState(false);
  const [blurredKind, setBlurredKind] = useState(null);
  const [attemptedKind, setAttemptedKind] = useState(null);
  const [adjustment, setAdjustment] = useState(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [copyNotice, setCopyNotice] = useState(null);
  const downloadRef = useRef(null);
  const errorsNow = payloadErrors(state.payloadKind, state.fields);
  const go = (next) => {
    if (next === 2 && errorsNow.length) {
      setAttemptedKind(state.payloadKind);
      if (step === 2) setEditing(true); else navigate(1);
      requestAnimationFrame(() => document.getElementById('qr-content-error')?.focus());
      return;
    }
    setEditing(false); navigate(next);
  };
  const [library, setLibrary] = useState(false);
  const [saved, setSaved] = useState(true);
  const [fileError, setFileError] = useState(null);
  const importRef = useRef(null);
  const set = (key, value) => setState((s) => ({ ...s, [key]: value }), key);
  const setField = (key, value) => setState((s) => ({ ...s, fields: { ...s.fields, [key]: value } }), `field:${key}`);
  const setParam = (key, value) => setState((s) => ({ ...s, params: { ...s.params, [key]: value, ...(key === 'module' ? { targetWidth: null } : {}) } }), `param:${key}`);
  const setZone = (place, key, value) => setState((s) => ({ ...s, zones: { ...s.zones, [place]: { ...s.zones[place], [key]: value } } }), `zone:${place}:${key}`);
  const chooseModel = (kind) => {
    const next = changeModelKind(state, kind);
    setAdjustment(modelChangeNotice(state, next));
    setState(next);
  };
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
  const decorationsReady = decorationResult?.zones === debounced.zones && decorationResult?.largeur === largeurUtile && decorationResult?.signed === debounced.signed;
  useEffect(() => {
    let cancelled = false;
    const options = { maxWidthMm: largeurUtile };
    Promise.all([buildDecoration(debounced.zones.top, options), buildDecoration(debounced.zones.bottom, options), buildSignature(debounced.signed !== false)])
      .then(([top, bottom, signature]) => {
        if (!cancelled) setDecorationResult({ zones: debounced.zones, largeur: largeurUtile, signed: debounced.signed, top, bottom, signature, error: top?.error ?? bottom?.error ?? null });
      })
      .catch((error) => { if (!cancelled) setDecorationResult({ zones: debounced.zones, largeur: largeurUtile, signed: debounced.signed, error: error.message }); });
    return () => { cancelled = true; };
  }, [debounced.zones, largeurUtile, debounced.signed]);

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
  const geometryPending = !decorationsReady || calculation.pending || ['params', 'zones', 'fields', 'payloadKind', 'ecc', 'modelKind', 'mode', 'signed', 'layerHeight', 'firstLayerHeight'].some((key) => state[key] !== debounced[key]);
  const problem = contentErrors[0] ?? (payload && !matrix ? 'Le contenu est trop long pour un QR code. Raccourcissez-le.' : null) ??
    (decorationsReady ? decorationResult?.error : null) ?? calculation.error;

  const importProject = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (8 Mo maximum).');
      setState(parseProject(await file.text()));
      setBlurredKind(null); setAttemptedKind(null); navigate(1);
      setFileError(null);
    } catch (error) { setFileError(error.message); }
    finally { e.target.value = ''; }
  };
  const exportProject = () => {
    try {
      downloadBytes(new TextEncoder().encode(serializeProject(state)), `${safeName(state.projectName) || 'creation'}-projet-qr3d.json`, 'application/json');
      setFileError(null);
    } catch (error) { setFileError(error.message); }
  };
  const fitSize = () => {
    if (!matrix) return;
    setParam('targetWidth', Math.min(240, Math.ceil((matrix.size * MODULE_SAFE + 2 * state.params.margin) / 5) * 5));
  };

  const formProps = { state, set, setField, setParam, info: model?.info, fitSize, onModelChange: chooseModel };
  const contentError = (blurredKind === state.payloadKind || attemptedKind === state.payloadKind) ? errorsNow[0] : null;
  const designProblem = contentErrors.length ? null : problem;
  const previewModel = model ?? calculation.previousModel;
  const previewSize = previewModel ? `${fmt(previewModel.info.plateW)} × ${fmt(previewModel.info.plateH)} × ${fmt(previewModel.info.totalHeight, 2)} mm` : null;
  const outdated = !!previewModel && (!model || geometryPending);
  const blocked = !model || pending || errorsNow.length > 0 || !!designProblem || contrast.level === 'block' || model?.status.level === 'block' || exportBusy;
  const destination = state.payloadKind === 'url' ? normalizeUrl(state.fields.url) : null;
  const contentSummary = ['top', 'bottom'].map((place) => state.zones[place]).filter((z) => z.type === 'text' && z.text.trim()).map((z) => z.text).join(' · ');
  const contentEditor = <div id="content-editor" className="space-y-4">
    <Form3D {...formProps} section="content" error={contentError} onContentBlur={() => setBlurredKind(state.payloadKind)} />
    <ZonesSection zones={state.zones} setZone={setZone} decorInfo={model?.info.decorations} />
    {step === 2 && <button type="button" className="qr-button w-full text-sm" onClick={() => {
      if (errorsNow.length) { setAttemptedKind(state.payloadKind); requestAnimationFrame(() => document.getElementById('qr-content-error')?.focus()); }
      else { setEditing(false); requestAnimationFrame(() => document.getElementById('edit-content-button')?.focus()); }
    }}>Terminer la modification</button>}
  </div>;
  const preview = <div className="h-[320px] sm:h-[440px]"><Preview3D parts={previewModel?.parts} colors={state.colors} size={previewSize} info={previewModel?.info} attente={pending ? 'Préparation du modèle…' : 'Ajoutez le contenu du QR pour voir votre objet.'} /></div>;

  return <div className="min-h-screen bg-[#f5f4f0] text-slate-900">
    <WorkshopHeader tool="qr3d" onLibrary={() => setLibrary(true)} onImport={() => importRef.current?.click()} onExport={exportProject} onNew={() => { setState(createProject(state.preset)); setAttemptedKind(null); setBlurredKind(null); navigate(0); }} />
    <input ref={importRef} className="hidden" type="file" accept=".json,application/json" onChange={importProject} aria-label="Importer un projet QR 3D" />
    {library && <ProjectLibrary kind="qr3d" defaultName={state.projectName || USE_CASES[state.preset]?.label} readProject={() => JSON.parse(serializeProject(state))} onOpen={(project) => { setState(normalizeProject(project)); setAttemptedKind(null); setBlurredKind(null); navigate(1); }} onClose={() => setLibrary(false)} />}
    {peek && <PreviewDialog onClose={() => setPeek(false)}>{preview}{outdated && <p className="mt-3 text-xs text-slate-500">Aperçu précédent · {pending ? 'mise à jour en cours' : 'contenu à compléter'}.</p>}</PreviewDialog>}
    <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:pb-10">
      <h1 className="text-2xl font-semibold tracking-tight">Atelier QR 3D</h1>
      <p className="mb-4 mt-1 text-sm text-slate-600">Un objet personnalisé, du premier lien aux fichiers d’impression.</p>
      <HistoryControls history={{ ...history, undo: () => { history.undo(); setAdjustment(null); }, redo: () => { history.redo(); setAdjustment(null); } }} saved={saved} pending={state !== debounced} />
      <FlowNav step={step} onChange={go} labels={STEP_LABELS} />
      <h2 ref={headingRef} tabIndex={-1} className="mb-4 text-xl font-semibold outline-none">{STAGE_TITLES[step]}</h2>
      {fileError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{fileError}</p>}
      {designProblem && step > 0 && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{designProblem}</p>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(350px,1fr)]">
        <section className={`${step === 2 ? '' : 'hidden lg:block'} min-w-0 overflow-hidden rounded-2xl border border-stone-200 bg-white lg:sticky lg:top-5`} aria-label="Aperçu de la création">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3"><h3 className="text-sm font-semibold">Votre création</h3><span role="status" className="text-xs text-slate-500">{outdated ? 'Aperçu précédent' : pending ? 'Mise à jour…' : !model ? 'Contenu à compléter' : MODELS[state.modelKind].label}</span></div>
          {preview}
          {outdated && <p className="border-t border-stone-100 px-4 py-2 text-xs text-slate-500">{pending ? 'Mise à jour en cours. Les exports attendent le nouveau modèle.' : 'Dernier modèle calculé. Complétez le contenu pour actualiser l’aperçu.'}</p>}
        </section>
        <div className="min-w-0 space-y-4">
          {step === 0 && <>
            <section className="workflow-panel"><ObjectPicker value={state.modelKind} onChange={chooseModel} /></section>
            <section className="workflow-panel"><label className="text-sm font-semibold">Préparer pour un usage
              <select aria-label="Préparer pour un usage" className="qr-input mt-2 font-normal" value={state.preset} onChange={(e) => { setState(applyUseCase(state, e.target.value)); setBlurredKind(null); setAttemptedKind(null); }}>
                {Object.entries(USE_CASES).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
              </select>
            </label><p className="mt-2 text-xs leading-relaxed text-slate-500">Facultatif : propose un contenu de départ. L’objet choisi et vos textes personnalisés sont conservés.</p></section>
          </>}
          {step === 1 && contentEditor}
          {step === 2 && <>
            <Form3D {...formProps} section="object" />
            {adjustment && <p role="status" className="rounded-xl bg-teal-50 p-3 text-xs leading-relaxed text-teal-900">{adjustment}</p>}
            <Form3D {...formProps} section="appearance" />
            <section className="workflow-panel">
              <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Contenu</h3><button id="edit-content-button" type="button" className="text-xs font-medium text-teal-800 underline" aria-expanded={editing} aria-controls="content-editor" onClick={() => { if (editing && errorsNow.length) { setAttemptedKind(state.payloadKind); requestAnimationFrame(() => document.getElementById('qr-content-error')?.focus()); } else setEditing(!editing); }}>{editing ? 'Replier le contenu' : 'Modifier le contenu'}</button></div>
              {!editing && <><p className="mt-2 text-sm text-slate-600">{PAYLOAD_KINDS[state.payloadKind].label}</p><p className="mt-1 break-words text-xs text-slate-500">{contentSummary || 'Sans texte ajouté'}</p><p className="mt-1 text-xs text-slate-500">{['top', 'bottom'].some((place) => state.zones[place].type === 'logo' && state.zones[place].logo) ? 'Logo personnalisé' : 'Sans logo'}</p></>}
              {editing && <div className="mt-4">{contentEditor}</div>}
            </section>
            <Form3D {...formProps} section="fabrication" />
          </>}
          {step < 2 && <FlowActions step={step} onChange={go} onPreview={() => setPeek(true)} />}
        </div>
      </div>
      {step === 2 && <div className="mt-6 space-y-4">
        <section id="destination-check" className="workflow-panel" aria-labelledby="destination-title">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Preview2D matrix={['fields', 'payloadKind', 'ecc'].every((key) => state[key] === debounced[key]) ? matrix : null} colors={state.colors} size={120} />
            <div className="min-w-0 flex-1 text-sm leading-relaxed text-slate-600">
              <h3 id="destination-title" className="font-semibold text-slate-900">Vérifiez avant d’exporter</h3>
              {destination ? <><p className="mt-2 break-all">{destination}</p><div className="mt-3 flex flex-wrap items-center gap-3"><a className="qr-button text-xs" href={destination} target="_blank" rel="noopener noreferrer">Ouvrir le lien ↗</a><button type="button" className="qr-button text-xs" onClick={async () => { try { await navigator.clipboard.writeText(destination); setCopyNotice('Lien copié.'); } catch { setCopyNotice('Copie indisponible : sélectionnez l’adresse affichée.'); } }}>Copier le lien</button></div>{copyNotice && <p role="status" className="mt-2 text-xs">{copyNotice}</p>}</> : <p className="mt-2">{state.payloadKind === 'wifi' ? `Réseau wifi : ${state.fields.ssid}` : PAYLOAD_KINDS[state.payloadKind].label}. Scannez le QR depuis un autre appareil pour vérifier son contenu.</p>}
              {state.payloadKind === 'wifi' && <p className="mt-2 text-xs text-amber-800">Le QR et les fichiers de fabrication contiennent le mot de passe wifi. Gardez-les privés.</p>}
              <p className="mt-3 text-xs text-slate-500">Contrôlez aussi le texte et les proportions. Un aperçu numérique ne remplace pas un essai sur la pièce imprimée.</p>
            </div>
          </div>
        </section>
        {contrast.message && <p role={contrast.level === 'block' ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm ${contrast.level === 'block' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>{contrast.message}</p>}
        <section className="workflow-panel"><div className="flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-xs font-medium text-slate-600">Nom ou référence du projet<input type="text" maxLength={60} value={state.projectName} onChange={(e) => set('projectName', e.target.value)} placeholder="Ex. Gîte des Lilas" className="qr-input mt-2" /></label><button type="button" className="qr-button text-xs" onClick={() => setLibrary(true)}>Conserver dans mes projets</button></div></section>
        {model ? <Outputs downloadRef={downloadRef} onBusyChange={setExportBusy} model={model} state={debounced} pending={pending} error={errorsNow[0] || designProblem || (contrast.level === 'block' ? contrast.message : null)} /> : <p role="status" className="workflow-panel text-sm text-slate-600">{pending ? 'Préparation des fichiers…' : 'Complétez la création pour préparer les fichiers.'}</p>}
        <FlowActions step={step} onChange={go} onExport={() => downloadRef.current?.click()} exportDisabled={blocked} exportLabel={exportBusy ? 'Préparation…' : 'Télécharger le dossier'} />
      </div>}
    </main>
    <footer className="border-t border-stone-200 bg-white px-6 pb-24 pt-5 text-xs leading-relaxed text-slate-500 lg:pb-5"><div className="mx-auto max-w-[1440px]">Conçu par Jami · Calcul local, sans compte. Votre logo reste soumis à vos droits.<br />« QR Code » est une marque de Denso Wave.</div></footer>
  </div>;
}
