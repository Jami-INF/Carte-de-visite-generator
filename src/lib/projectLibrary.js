// IndexedDB évite de dupliquer les images dans le petit quota localStorage.
// Aucun contenu de projet ne quitte le navigateur.
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('La bibliothèque locale est indisponible. Exportez une copie en fichier.')); return; }
    const request = indexedDB.open('jami-print-projects', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Impossible d’ouvrir les projets locaux. Exportez une copie en fichier.'));
    request.onblocked = () => reject(new Error('Fermez les autres onglets de l’atelier puis réessayez.'));
  });
}

async function transaction(mode, action) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('projects', mode);
      const request = action(tx.objectStore('projects'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(new Error('Enregistrement local impossible. Exportez une copie en fichier.'));
    });
  } finally { db.close(); }
}

export async function listProjects(kind) {
  const all = await transaction('readonly', (store) => store.getAll());
  return all.filter((p) => p.kind === kind).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function storeProject(kind, name, project, id = crypto.randomUUID()) {
  const entry = { id, kind, name: name.trim().slice(0, 80) || 'Sans nom', project, updatedAt: Date.now() };
  await transaction('readwrite', (store) => store.put(entry));
  return entry;
}
export async function deleteProject(id) { await transaction('readwrite', (store) => store.delete(id)); }
