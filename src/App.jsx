import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import Form from './components/Form.jsx';
import ProjectLibrary from './components/ProjectLibrary.jsx';
import { WorkshopHeader, HistoryControls, FlowNav, FlowActions } from './components/Workshop.jsx';
import useDebounce from './hooks/useDebounce.js';
import useHistoryState from './hooks/useHistoryState.js';
import useFlowSteps from './hooks/useFlowSteps.js';
import PreviewDialog from './components/PreviewDialog.jsx';
import { generateQrDataUrl } from './lib/qrcode.js';
import { loadProject, saveProject } from './lib/storage.js';
import { createCardProject, normalizeCardProject, parseCardProject, serializeCardProject, cardErrors, cardWarnings, CARD_PROJECT_MAX_BYTES } from './lib/cardProject.js';
import { QR_TEMPLATES, TEMPLATES } from './pdf/constants.js';
import { downloadBytes } from './qr3d/lib/download.js';

const STEP_LABELS = ['Choisir un style', 'Informations', 'Ajuster et exporter'];
const STAGE_TITLES = ['Choisissez un style', 'Ajoutez vos informations', 'Finalisez votre carte'];
const Preview = lazy(() => import('./components/Preview.jsx'));

export default function App() {
  const [project, setProject, history] = useHistoryState(() => {
    try { const saved = loadProject(); return saved ? normalizeCardProject(saved) : createCardProject(); }
    catch { return createCardProject(); }
  });
  const { data, template, format, accent, logo, qrMode } = project;
  const [step, navigate, headingRef] = useFlowSteps('card', 'Cartes de visite', STEP_LABELS);
  const [peek, setPeek] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reviewRequested, setReviewRequested] = useState(false);
  const [blurred, setBlurred] = useState({});
  const [pdfStatus, setPdfStatus] = useState({ ready: false, url: null });
  const downloadRef = useRef(null);
  const [library, setLibrary] = useState(false);
  const [saved, setSaved] = useState(true);
  const [fileError, setFileError] = useState(null);
  const [qr, setQr] = useState({ project: null, url: null, error: null });
  const importRef = useRef(null);
  const debounced = useDebounce(project, 400);
  const effectiveQrMode = QR_TEMPLATES.includes(debounced.template) ? debounced.qrMode : 'none';
  const errors = cardErrors(project);
  const invalid = Object.keys(errors).length > 0;
  const set = (key, value) => setProject((p) => ({ ...p, [key]: value }), key);
  const go = (next) => {
    if (next === 2 && invalid) { setReviewRequested(true); navigate(1); requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus()); return; }
    setEditing(false); navigate(next);
  };
  const name = [data.firstName, data.lastName].filter(Boolean).join(' ') || data.company || 'Ma carte';

  useEffect(() => { setSaved(saveProject(debounced)); }, [debounced]);
  useEffect(() => {
    let cancelled = false;
    generateQrDataUrl(debounced.data, effectiveQrMode)
      .then((url) => { if (!cancelled) setQr({ project: debounced, url, error: null }); })
      .catch((error) => { if (!cancelled) setQr({ project: debounced, url: null, error: error.message || 'Impossible de préparer le QR. Raccourcissez son contenu.' }); });
    return () => { cancelled = true; };
  }, [debounced, effectiveQrMode]);
  const importProject = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > CARD_PROJECT_MAX_BYTES) throw new Error('Projet trop volumineux (4 Mo maximum).');
      setProject(parseCardProject(await file.text())); setFileError(null); setBlurred({}); setReviewRequested(false); navigate(1);
    } catch (error) { setFileError(error.message); }
    finally { e.target.value = ''; }
  };
  const exportProject = () => {
    try { downloadBytes(new TextEncoder().encode(serializeCardProject(project)), 'carte-projet.json', 'application/json'); setFileError(null); }
    catch (error) { setFileError(error.message); }
  };
  const pending = project !== debounced || qr.project !== debounced;
  const error = (step === 2 && !editing ? Object.values(errors)[0] : null) || (step > 0 && !pending && !invalid ? qr.error : null);
  const visibleErrors = Object.fromEntries(Object.entries(errors).filter(([field]) => reviewRequested || blurred[field]));

  return <div className="min-h-screen bg-[#f5f4f0] text-slate-900">
    <WorkshopHeader tool="card" onLibrary={() => setLibrary(true)} onImport={() => importRef.current?.click()} onExport={exportProject} onNew={() => { setProject(createCardProject(false)); setBlurred({}); setReviewRequested(false); navigate(0); }} />
    <input ref={importRef} className="hidden" type="file" accept=".json,application/json" onChange={importProject} aria-label="Importer un projet de carte" />
    {library && <ProjectLibrary kind="card" defaultName={name} readProject={() => JSON.parse(serializeCardProject(project))} onOpen={(p) => { setProject(normalizeCardProject(p)); setBlurred({}); setReviewRequested(false); navigate(1); }} onClose={() => setLibrary(false)} />}
    {peek && <PreviewDialog onClose={() => setPeek(false)}>{pdfStatus.url ? <><iframe className="h-[55dvh] w-full rounded-lg border border-stone-200" title="Aperçu rapide du PDF" src={pdfStatus.url} /><a className="mt-3 inline-block text-sm text-teal-800 underline" href={pdfStatus.url} target="_blank" rel="noreferrer">Ouvrir l’aperçu PDF ↗</a></> : <p role="status" className="p-6 text-sm text-slate-600">{invalid ? 'Complétez les informations pour préparer l’aperçu.' : 'Préparation du PDF…'}</p>}</PreviewDialog>}
    <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:pb-10">
      <h1 className="text-2xl font-semibold tracking-tight">Cartes de visite</h1>
      <p className="mb-4 mt-1 text-sm text-slate-600">Votre carte personnalisée, prête à imprimer chez vous ou chez un professionnel.</p>
      <HistoryControls history={history} saved={saved} pending={project !== debounced} />
      <FlowNav step={step} onChange={go} labels={STEP_LABELS} />
      <h2 ref={headingRef} tabIndex={-1} className="mb-4 text-xl font-semibold outline-none">{STAGE_TITLES[step]}</h2>
      {fileError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{fileError}</p>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(350px,500px)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
            {step === 0 && <p className="mb-4 text-sm text-slate-500">Les exemples servent de point de départ. Vos informations restent modifiables à l’étape suivante.</p>}
            {step === 1 && <div className="mb-4 flex flex-wrap gap-2 text-xs"><button type="button" className="qr-button" onClick={() => setProject((p) => ({ ...p, data: createCardProject(false).data }))}>Vider les informations</button><button type="button" className="qr-button" onClick={() => setProject((p) => ({ ...p, data: createCardProject().data }))}>Utiliser l’exemple</button></div>}
            {step === 2 && <div className="mb-5 space-y-4">
              <label className="block text-sm font-medium">Style de la carte<select aria-label="Style de la carte" className="qr-input mt-2" value={template} onChange={(e) => set('template', e.target.value)}>{Object.entries(TEMPLATES).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}</select></label>
              <div className="flex items-center justify-between gap-3"><p className="min-w-0 break-words text-sm text-slate-600">{name}</p><button type="button" className="shrink-0 text-xs font-medium text-teal-800 underline" aria-expanded={editing} onClick={() => { if (editing && invalid) { setReviewRequested(true); return; } setEditing(!editing); }}>{editing ? 'Terminer la modification' : 'Modifier les informations'}</button></div>
            </div>}
            <Form step={step} editContent={step === 2 && editing} onFieldBlur={(field) => setBlurred((previous) => ({ ...previous, [field]: true }))} errors={visibleErrors} warnings={cardWarnings(project)} data={data} onFieldChange={(key, value) => setProject((p) => ({ ...p, data: { ...p.data, [key]: value } }), `field:${key}`)} template={template} onTemplateChange={(v) => set('template', v)} format={format} onFormatChange={(v) => set('format', v)} accent={accent} onAccentChange={(v) => set('accent', v)} logo={logo} onLogoChange={(v) => set('logo', v)} qrMode={qrMode} onQrModeChange={(v) => set('qrMode', v)} />
            {step === 2 && <div className="mt-5 space-y-3 border-t border-stone-200 pt-4 text-sm leading-relaxed text-slate-600"><p><strong>Imprimez à 100 % / taille réelle.</strong> Désactivez « Ajuster à la page » pour conserver les dimensions.</p><p>Faites un essai sur papier ordinaire et vérifiez les textes et le scan du QR avant d’utiliser votre papier définitif.</p><button type="button" className="qr-button text-sm" onClick={() => setLibrary(true)}>Conserver dans mes projets</button></div>}
          </div>
          <FlowActions step={step} onChange={go} onPreview={() => setPeek(true)} onExport={() => downloadRef.current?.click()} exportDisabled={pending || invalid || !pdfStatus.ready} exportLabel="Télécharger le PDF" />
        </div>
        <div className={`${step === 2 ? '' : 'hidden lg:block'} min-w-0 lg:sticky lg:top-5 lg:h-[calc(100vh-3rem)]`}>
          <Suspense fallback={<p role="status" className="rounded-xl bg-white p-6 text-sm text-slate-500">Préparation de l’aperçu PDF…</p>}>
            <Preview downloadRef={downloadRef} onDownloadState={setPdfStatus} exportEnabled={step === 2} disabledReason={invalid ? 'Informations à compléter' : undefined} data={debounced.data} template={debounced.template} format={debounced.format} qrDataUrl={qr.url} accent={debounced.accent} logo={debounced.logo} disabled={pending || invalid || !!qr.error} error={error} onCorrect={() => go(1)} />
          </Suspense>
        </div>
      </div>
    </main>
  </div>;
}
