import { useEffect, useRef } from 'react';

export default function PreviewDialog({ children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} onCancel={onClose} className="project-dialog preview-dialog" aria-labelledby="preview-dialog-title">
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 id="preview-dialog-title" className="text-lg font-semibold">Aperçu de votre création</h2>
      <button type="button" className="qr-button text-sm" onClick={onClose}>Fermer l’aperçu</button>
    </div>
    {children}
  </dialog>;
}
