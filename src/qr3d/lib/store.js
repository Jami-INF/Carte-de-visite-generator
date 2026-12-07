// Sauvegarde locale du projet QR 3D.
//
// Règle N2 du CDC : le mot de passe wifi n'est JAMAIS persisté par défaut.
// L'utilisateur peut l'autoriser explicitement, et ce choix est lui-même
// enregistré pour qu'il reste conscient de ce qu'il a demandé.

const KEY = 'qr3d:project:v1';

export function loadProject() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveProject(project) {
  try {
    const copy = structuredClone(project);
    if (copy.fields && !copy.fields.keepPassword) {
      copy.fields = { ...copy.fields, password: '' };
    }
    localStorage.setItem(KEY, JSON.stringify(copy));
    return true;
  } catch {
    /* stockage indisponible : la sauvegarde est un confort, pas un dû */
    return false;
  }
}

export function clearProject() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}
