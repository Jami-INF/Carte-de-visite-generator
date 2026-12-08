export function WorkshopHeader({ tool, onLibrary, onImport, onExport, onNew }) {
  return <header className="border-b border-stone-200 bg-white px-4 py-4 sm:px-6">
    <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
      <a href={tool === 'qr3d' ? '../' : './'} className="order-1 text-sm font-bold text-slate-900">Jami <span className="font-normal text-slate-500"><span className="sm:hidden">/ atelier</span><span className="hidden sm:inline">/ atelier d’impression</span></span></a>
      <nav aria-label="Outils d’impression" className="order-3 flex w-full gap-1 rounded-xl bg-stone-100 p-1 text-sm sm:order-2 sm:w-auto">
        <a aria-current={tool === 'card' ? 'page' : undefined} href={tool === 'qr3d' ? '../' : './'} className={`rounded-lg px-3 py-2 ${tool === 'card' ? 'bg-white font-semibold text-teal-900 shadow-sm' : 'text-slate-600'}`}>Cartes de visite</a>
        <a aria-current={tool === 'qr3d' ? 'page' : undefined} href={tool === 'qr3d' ? './' : 'qr-3d/'} className={`rounded-lg px-3 py-2 ${tool === 'qr3d' ? 'bg-white font-semibold text-teal-900 shadow-sm' : 'text-slate-600'}`}>QR 3D</a>
      </nav>
      <div className="order-2 flex items-center gap-2 text-sm sm:order-3">
        <button type="button" className="qr-button" onClick={onLibrary}>Mes projets</button>
        <details className="relative"><summary className="qr-button cursor-pointer list-none">Fichier ▾</summary>
          <div className="absolute right-0 z-30 mt-2 w-60 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
            {[[onImport, 'Importer un projet…'], [onExport, 'Exporter une copie…'], [onNew, 'Nouvelle création']].map(([action, label]) => <button key={label} type="button" className="block w-full rounded-lg px-3 py-3 text-left hover:bg-stone-50" onClick={(e) => { e.currentTarget.closest('details').open = false; action(); }}>{label}</button>)}
          </div>
        </details>
      </div>
    </div>
  </header>;
}

export function HistoryControls({ history, saved, pending = false }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
    <p role="status" className={saved ? 'text-slate-500' : 'text-amber-800'}>{!saved ? 'Sauvegarde locale indisponible : exportez une copie en fichier.' : pending ? 'Modifications en cours…' : 'Brouillon sauvegardé ici'}</p>
    <div className="flex gap-2">
      <button type="button" className="qr-button" disabled={!history.canUndo} onClick={history.undo}>Annuler</button>
      <button type="button" className="qr-button" disabled={!history.canRedo} onClick={history.redo}>Rétablir</button>
    </div>
  </div>;
}

export function FlowNav({ step, onChange, labels = ['Choisir', 'Personnaliser', 'Vérifier et exporter'] }) {
  return <nav aria-label="Étapes de création" className="mb-6"><ol className="grid grid-cols-3 gap-2">
    {labels.map((label, index) => <li key={label} className="min-w-0"><button type="button" aria-current={step === index ? 'step' : undefined} onClick={() => onChange(index)} className={`flex h-full w-full items-center justify-center gap-1 rounded-xl border px-2 py-3 text-left text-xs font-medium sm:justify-start sm:gap-2 sm:px-3 sm:text-sm ${step === index ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white text-slate-600 hover:border-teal-500'}`}><span aria-hidden="true" className={`hidden h-6 w-6 shrink-0 items-center justify-center rounded-full sm:flex ${step === index ? 'bg-white/20' : 'bg-stone-100'}`}>{index + 1}</span><span className="min-w-0 break-words">{label}</span></button></li>)}
  </ol></nav>;
}

export function FlowActions({ step, onChange, onPreview, onExport, exportDisabled = false, exportLabel = 'Télécharger le dossier', nextLabel }) {
  return <div className={`flow-actions ${step === 2 ? 'lg:hidden' : ''}`}>
    {step > 0 ? <button type="button" className="qr-button text-sm" onClick={() => onChange(step - 1)}>Retour</button> : <span className="text-xs text-slate-500">Étape 1 sur 3</span>}
    {onPreview && step < 2 && <button type="button" className="qr-button text-sm lg:hidden" onClick={onPreview}>Aperçu</button>}
    {step < 2 ? <button type="button" className="primary-button text-sm" onClick={() => onChange(step + 1)}>{nextLabel || (step === 0 ? 'Continuer →' : 'Finaliser →')}</button> : <button type="button" disabled={exportDisabled} className="primary-button text-sm" onClick={onExport}>{exportLabel}</button>}
  </div>;
}
