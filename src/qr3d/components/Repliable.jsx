// Bloc repliable, fermé par défaut.
//
// Raison d'être : un usage choisi dans l'étape 1 donne déjà une plaque
// complète et exportable. Tout ce qui suit n'est qu'un ajustement, et
// n'a donc pas à occuper l'écran tant qu'on ne le demande pas.
//
// Le résumé affiché à droite du titre dit l'état courant du bloc fermé,
// pour qu'on sache ce qu'il contient sans l'ouvrir.

export default function Repliable({ titre, resume, children, ouvert = false }) {
  return (
    <details className="qr-repli group" open={ouvert}>
      <summary className="flex cursor-pointer items-baseline justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {titre}
        </span>
        <span className="flex shrink-0 items-baseline gap-2 text-xs text-slate-400">
          {resume && <span className="max-w-[13rem] truncate">{resume}</span>}
          <span
            aria-hidden="true"
            className="inline-block transition-transform group-open:rotate-90"
          >
            ›
          </span>
        </span>
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
