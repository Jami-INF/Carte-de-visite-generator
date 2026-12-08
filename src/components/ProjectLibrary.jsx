import { useEffect, useRef, useState } from 'react';
import { deleteProject, listProjects, storeProject } from '../lib/projectLibrary.js';

export default function ProjectLibrary({ kind, defaultName, readProject, onOpen, onClose }) {
  const dialog = useRef(null);
  const [entries, setEntries] = useState([]);
  const [name, setName] = useState(defaultName || 'Ma création');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [removed, setRemoved] = useState(null);
  const refresh = async () => setEntries(await listProjects(kind));
  useEffect(() => {
    dialog.current.showModal();
    refresh().catch((e) => setError(e.message));
  }, []);
  const run = async (action) => {
    setBusy(true); setError(null);
    try { await action(); await refresh(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return <dialog ref={dialog} onCancel={onClose} className="project-dialog" aria-labelledby="library-title">
    <div className="flex items-center justify-between gap-4">
      <h2 id="library-title" className="text-xl font-semibold">Mes projets {kind === 'qr3d' ? 'QR 3D' : 'de cartes'}</h2>
      <button type="button" className="qr-button text-sm" onClick={onClose}>Fermer</button>
    </div>
    <p className="mt-2 text-sm text-slate-500">Conservez plusieurs créations sur cet appareil. Pour les transférer ou les garder ailleurs, exportez une copie en fichier.</p>
    <form className="mt-5 rounded-xl bg-stone-50 p-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await storeProject(kind, name, readProject()); setMessage('Une nouvelle copie a été ajoutée à vos projets.'); }); }}>
      <label className="block text-sm font-medium">Nom de cette création<input className="qr-input mt-2" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
      <button disabled={busy} type="submit" className="primary-button mt-3">Enregistrer une nouvelle copie</button>
      {kind === 'qr3d' && <p className="mt-2 text-xs text-slate-500">Le mot de passe wifi est exclu, sauf si vous avez autorisé sa mémorisation.</p>}
    </form>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-3 text-sm text-teal-800">{message}</p>}
    {removed && <div role="status" className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm"><span>« {removed.name} » retiré.</span><button type="button" disabled={busy} className="text-teal-800 underline" onClick={() => run(async () => { await storeProject(kind, removed.name, removed.project, removed.id); setRemoved(null); })}>Annuler le retrait</button></div>}
    <ul className="mt-5 space-y-3">
      {entries.map((entry) => <li key={entry.id} className="rounded-xl border border-stone-200 p-4">
        <p className="break-words font-semibold">{entry.name}</p>
        <p className="mt-1 text-xs text-slate-500">{new Date(entry.updatedAt).toLocaleString('fr-FR')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="qr-button text-sm" onClick={() => { try { onOpen(entry.project); onClose(); } catch (e) { setError(e.message); } }}>Ouvrir<span className="sr-only"> {entry.name}</span></button>
          <button type="button" disabled={busy} className="qr-button text-sm" onClick={() => run(() => storeProject(kind, `${entry.name} — copie`, entry.project))}>Dupliquer<span className="sr-only"> {entry.name}</span></button>
          <button type="button" disabled={busy} className="qr-button text-sm" onClick={() => run(async () => { await deleteProject(entry.id); setRemoved(entry); })}>Retirer<span className="sr-only"> {entry.name}</span></button>
        </div>
      </li>)}
    </ul>
    {!entries.length && !error && <p className="mt-4 text-sm text-slate-500">Vos créations enregistrées apparaîtront ici.</p>}
  </dialog>;
}
