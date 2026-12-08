import { MODELS } from '../geometry/params.js';

function ObjectThumb({ kind }) {
  const keyring = kind === 'porte-cles';
  return <svg viewBox="0 0 100 90" className="h-16 w-20 shrink-0 text-teal-900" aria-hidden="true">
    {kind === 'chevalet' && <path d="M16 73h64l8 9H9z" fill="#d5ded5" stroke="currentColor" strokeWidth="1.5" />}
    {keyring && <path d="M42 20v-7a8 8 0 0 1 16 0v7" fill="none" stroke="currentColor" strokeWidth="6" />}
    <rect x={keyring ? 26 : 20} y="19" width={keyring ? 48 : 60} height="56" rx="5" fill="#f2f2eb" stroke="currentColor" strokeWidth="2" />
    {kind === 'murale' && <><circle cx="50" cy="24" r="2" fill="currentColor" /><circle cx="50" cy="70" r="2" fill="currentColor" /></>}
    <g fill="currentColor"><rect x="33" y="34" width="13" height="13" /><rect x="54" y="34" width="13" height="13" /><rect x="33" y="52" width="13" height="13" /><path d="M51 51h6v5h8v9h-5v-6h-9zM48 38h3v11h-3z" /></g>
    <g fill="#f2f2eb"><rect x="36" y="37" width="7" height="7" /><rect x="57" y="37" width="7" height="7" /><rect x="36" y="55" width="7" height="7" /></g>
    {kind === 'aimant' && <><circle cx="80" cy="68" r="9" fill="#99a89c" stroke="currentColor" /><circle cx="80" cy="68" r="4" fill="#cfd8ce" /></>}
  </svg>;
}

export default function ObjectPicker({ value, onChange, compact = false }) {
  return <fieldset>
    <legend className="sr-only">Objet</legend>
    <div className={compact ? 'flex flex-wrap gap-2' : 'grid grid-cols-1 gap-3 min-[380px]:grid-cols-2'}>
      {['chevalet', 'murale', 'aimant', 'plaque', 'porte-cles'].map((kind) => { const model = MODELS[kind]; return <button key={kind} type="button" aria-label={model.label} aria-pressed={value === kind} onClick={() => onChange(kind)} className={`${compact ? 'qr-button text-xs' : 'flex min-h-32 flex-col items-start rounded-xl border p-3 text-left'} ${value === kind ? 'border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700' : 'border-stone-200 bg-white text-slate-700 hover:border-teal-500'}`}>
        {!compact && <ObjectThumb kind={kind} />}
        <span className={compact ? '' : 'mt-2 text-sm font-semibold'}>{model.label}</span>
        {!compact && <span className="mt-1 text-xs leading-relaxed text-slate-500">{model.hint}</span>}
      </button>; })}
    </div>
  </fieldset>;
}
