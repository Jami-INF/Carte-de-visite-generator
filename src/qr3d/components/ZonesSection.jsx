import { useRef, useState } from 'react';
import { FONTS } from '../text/fonts/index.js';
import { ZONE_TYPES, MIN_TRAIT } from '../geometry/params.js';
import { MODES_MASQUE } from '../image/trace.js';
import { fileToDataUrl } from '../lib/decorations.js';
import { ZONE_TEXT_LIMIT } from '../lib/project.js';

// Zones de décoration : une bande au-dessus du code, une au-dessous.
// Chacune reçoit du texte ou un logo.
//
// Le texte et le logo sont posés dans la même couche de couleur que les
// modules du QR : ils ne coûtent aucun changement de filament de plus.

function Curseur({ label, value, onChange, min, max, step, format }) {
  return (
    <label className="col-span-2">
      <span className="mb-1 flex items-baseline justify-between text-xs font-medium text-slate-600">
        {label}
        <span className="font-normal tabular-nums text-slate-500">
          {format ? format(value) : value}
        </span>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-teal-600"
      />
    </label>
  );
}

function ChoixLogo({ zone, place, setZone }) {
  const inputRef = useRef(null);
  const [erreur, setErreur] = useState(null);

  const choisir = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setErreur(null);
      const dataUrl = await fileToDataUrl(file);
      setZone(place, 'logo', { name: file.name, dataUrl });
    } catch (error) {
      setErreur(error.message ?? 'Impossible de lire cette image.');
    } finally {
      e.target.value = ''; // permet de re-choisir le même fichier
    }
  };

  return (
    <>
      <div className="col-span-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={choisir}
          className="hidden"
        />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-lg border border-dashed border-slate-400 bg-white px-3 py-2 text-xs text-slate-600 transition hover:border-teal-500 hover:text-teal-700"
          >
            {zone.logo ? 'Changer l’image…' : 'Importer une image…'}
          </button>
          {zone.logo && (
            <>
              <img
                src={zone.logo.dataUrl}
                alt=""
                className="h-9 w-9 rounded border border-slate-200 bg-white object-contain p-0.5"
              />
              <button
                type="button"
                onClick={() => setZone(place, 'logo', null)}
                className="text-xs text-slate-500 underline hover:text-red-600"
              >
                retirer
              </button>
            </>
          )}
        </div>
        {erreur && <p className="mt-1 text-xs text-red-600">{erreur}</p>}
        <p className="mt-1 text-xs text-slate-500">
          PNG, JPEG, WebP ou SVG. L'image est ramenée à deux niveaux : une
          buse ne fait pas de demi-teinte.
        </p>
      </div>

      {zone.logo && (
        <>
          <Curseur
            label="Largeur"
            value={zone.logoWidth}
            onChange={(v) => setZone(place, 'logoWidth', v)}
            min={8}
            max={80}
            step={1}
            format={(v) => `${v} mm`}
          />
          <Curseur
            label="Seuil"
            value={zone.threshold}
            onChange={(v) => setZone(place, 'threshold', v)}
            min={0.05}
            max={0.95}
            step={0.01}
            format={(v) => Math.round(v * 100) + ' %'}
          />
          <Curseur
            label="Épaissir les traits"
            value={zone.thicken}
            onChange={(v) => setZone(place, 'thicken', v)}
            min={0}
            max={2}
            step={0.1}
            format={(v) => (v ? `+${v.toFixed(1)} mm` : 'non')}
          />
          <label className="col-span-1 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={!!zone.invert}
              onChange={(e) => setZone(place, 'invert', e.target.checked)}
              className="rounded border-slate-300"
            />
            Inverser
          </label>
          <label className="col-span-1">
            <span className="mb-1 block text-xs font-medium text-slate-600">Masque</span>
            <select
              value={zone.maskMode}
              onChange={(e) => setZone(place, 'maskMode', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
            >
              {Object.entries(MODES_MASQUE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </>
  );
}

function Zone({ place, titre, zone, setZone, info }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-stone-50 p-3">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {titre}
        </h2>
        {info && (
          <span className="text-xs text-slate-500">
            {info.width.toFixed(1).replace('.', ',')} ×{' '}
            {info.height.toFixed(1).replace('.', ',')} mm
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 flex flex-wrap gap-1.5">
          {Object.entries(ZONE_TYPES).map(([key, opt]) => {
            const actif = key === zone.type;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setZone(place, 'type', key)}
                aria-pressed={actif}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  actif
                    ? 'border-teal-500 bg-teal-50 text-teal-800'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {zone.type === 'text' && (
          <>
            <label className="col-span-2">
              <span className="mb-1 block text-xs font-medium text-slate-600">Texte</span>
              <textarea
                aria-label={place === 'top' ? 'Titre au-dessus du QR' : 'Message au-dessous du QR'}
                rows={2}
                value={zone.text}
                onChange={(e) => setZone(place, 'text', e.target.value)}
                placeholder="Wifi invités"
                maxLength={ZONE_TEXT_LIMIT}
                className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-200"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Le texte revient à la ligne tout seul s'il dépasse la plaque. Vous pouvez aussi couper où vous voulez avec Entrée.
              </span>
            </label>

            <label className="col-span-2">
              <span className="mb-1 block text-xs font-medium text-slate-600">Police</span>
              <select
                value={zone.font}
                onChange={(e) => setZone(place, 'font', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-slate-500">
                {FONTS.find((f) => f.id === zone.font)?.note}
              </span>
            </label>

            <details className="col-span-2 rounded-lg border border-stone-200 bg-white p-3">
              <summary className="cursor-pointer text-xs font-medium text-slate-600">Taille et espacement du texte</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="col-span-2 flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={zone.autoSize !== false}
                onChange={(e) => setZone(place, 'autoSize', e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                Taille automatique
                <span className="mt-0.5 block text-slate-500">
                  {zone.autoSize === false
                    ? 'Décochée : vous fixez le corps vous-même.'
                    : info?.size
                      ? `Corps de ${info.size.toFixed(1).replace('.', ',')} mm sur ${info.lines} ligne${info.lines > 1 ? 's' : ''}.`
                      : 'La plus grande taille qui tienne dans la plaque, en trois lignes au plus.'}
                </span>
              </span>
            </label>
            {zone.autoSize === false && (
              <Curseur
                label="Taille"
                value={zone.size}
                onChange={(v) => setZone(place, 'size', v)}
                min={3}
                max={24}
                step={0.5}
                format={(v) => `${String(v).replace('.', ',')} mm`}
              />
            )}
            <Curseur
              label="Interlettrage"
              value={zone.spacing}
              onChange={(v) => setZone(place, 'spacing', v)}
              min={0}
              max={3}
              step={0.1}
              format={(v) => `${v.toFixed(1).replace('.', ',')} mm`}
            />

              </div>
            </details>
            {info?.thin != null && info.thin > 0.12 && (
              <p className="col-span-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                Les fûts descendent sous {String(MIN_TRAIT).replace('.', ',')} mm.
                Agrandissez le texte ou prenez une graisse plus forte.
              </p>
            )}
          </>
        )}

        {zone.type === 'logo' && (
          <ChoixLogo zone={zone} place={place} setZone={setZone} />
        )}
      </div>
    </section>
  );
}

export default function ZonesSection({ zones, setZone, decorInfo = [] }) {
  const info = (place) => decorInfo.find((d) => d.place === place);
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold">Texte et logo</h2>
      <div className="flex flex-col gap-4">
        <Zone
          place="top"
          titre="Titre · au-dessus du QR"
          zone={zones.top}
          setZone={setZone}
          info={info('top')}
        />
        <Zone
          place="bottom"
          titre="Message · au-dessous du QR"
          zone={zones.bottom}
          setZone={setZone}
          info={info('bottom')}
        />
      </div>
    </section>
  );
}
