import { useEffect, useState } from 'react';
import { PAYLOAD_KINDS, WIFI_TYPES } from '../../lib/qr/payload.js';
import { ECC_LEVELS } from '../../lib/qr/matrix.js';
import { MODELS, MODES, LAYER_HEIGHTS } from '../geometry/params.js';
import { CREATOR_NAME } from '../lib/signature.js';
import Repliable from './Repliable.jsx';

function Section({ title, children, aside }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </h2>
        {aside}
      </div>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </section>
  );
}

function Text({ label, value, onChange, span = 2, hint, type = 'text', ...rest }) {
  return (
    <label className={span === 1 ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <input
        type={type}
        maxLength={500}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
        {...rest}
      />
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function Num({ label, value, onChange, suffix, span = 1, hint, ...rest }) {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => { setDraft(value ?? ''); }, [value]);
  return (
    <label className={span === 1 ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (e.target.value === '') return;
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(n);
          }}
          onBlur={() => { if (draft === '') setDraft(value ?? ''); }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
          {...rest}
        />
        {suffix && <span className="shrink-0 text-xs text-slate-400">{suffix}</span>}
      </div>
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function Choice({ label, value, options, onChange, span = 2, hint }) {
  return (
    <div className={span === 1 ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(options).map(([key, opt]) => {
          const active = key === value;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              // Pas d'attribut `title` : il prend le pas sur le nom
              // accessible du bouton, et un lecteur d'écran annoncerait
              // l'explication à la place du libellé.
              aria-pressed={active}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'border-sky-500 bg-sky-50 text-sky-800'
                  : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {hint && <span className="mt-1.5 block text-xs text-slate-400">{hint}</span>}
    </div>
  );
}

function PayloadFields({ kind, fields, setField }) {
  const [showPassword, setShowPassword] = useState(false);
  switch (kind) {
    case 'url':
      return (
        <Text
          label="Adresse"
          value={fields.url}
          onChange={(v) => setField('url', v)}
          placeholder="exemple.fr/contact"
          hint="Plus l'adresse est courte, plus la plaque est petite."
        />
      );
    case 'wifi':
      return (
        <>
          <Text label="Nom du réseau (SSID)" value={fields.ssid} onChange={(v) => setField('ssid', v)} span={1} />
          <Text
            label="Mot de passe"
            value={fields.password}
            onChange={(v) => setField('password', v)}
            span={1}
            type={showPassword ? 'text' : 'password'}
            autoComplete="off"
            disabled={fields.type === 'nopass'}
            maxLength={64}
          />
          <button type="button" className="col-span-2 text-left text-xs text-teal-700 underline" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}</button>
          <Choice
            label="Sécurité"
            value={fields.type ?? 'WPA'}
            options={WIFI_TYPES}
            onChange={(v) => setField('type', v)}
          />
          <label className="col-span-2 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={!!fields.hidden}
              onChange={(e) => setField('hidden', e.target.checked)}
              className="rounded border-slate-300"
            />
            Réseau masqué
          </label>
          <label className="col-span-2 flex items-start gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={!!fields.keepPassword}
              onChange={(e) => setField('keepPassword', e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              Mémoriser le mot de passe sur cet appareil.
              <span className="block text-slate-400">
                Décoché, il est oublié dès que vous fermez l'onglet — c'est le
                comportement par défaut.
              </span>
            </span>
          </label>
        </>
      );
    case 'text':
      return (
        <label className="col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">Texte</span>
          <textarea
            maxLength={2000}
            value={fields.text ?? ''}
            onChange={(e) => setField('text', e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
          />
        </label>
      );
    case 'tel':
      return <Text label="Numéro" value={fields.phone} onChange={(v) => setField('phone', v)} type="tel" />;
    case 'sms':
      return (
        <>
          <Text label="Numéro" value={fields.phone} onChange={(v) => setField('phone', v)} span={1} type="tel" />
          <Text label="Message" value={fields.message} onChange={(v) => setField('message', v)} span={1} />
        </>
      );
    case 'email':
      return (
        <>
          <Text label="Adresse email" value={fields.email} onChange={(v) => setField('email', v)} type="email" />
          <Text label="Objet" value={fields.subject} onChange={(v) => setField('subject', v)} span={1} />
          <Text label="Message" value={fields.body} onChange={(v) => setField('body', v)} span={1} />
        </>
      );
    case 'vcard':
      return (
        <>
          <Text label="Prénom" value={fields.firstName} onChange={(v) => setField('firstName', v)} span={1} />
          <Text label="Nom" value={fields.lastName} onChange={(v) => setField('lastName', v)} span={1} />
          <Text label="Téléphone" value={fields.phone} onChange={(v) => setField('phone', v)} span={1} type="tel" />
          <Text label="Email" value={fields.email} onChange={(v) => setField('email', v)} span={1} type="email" />
          <p className="col-span-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            Un contact prend beaucoup de modules. Pour une plaque compacte,
            encodez plutôt l'adresse d'une page contact.
          </p>
        </>
      );
    case 'geo':
      return (
        <>
          <Num label="Latitude" value={fields.lat ?? 48.8566} onChange={(v) => setField('lat', v)} step="0.0001" />
          <Num label="Longitude" value={fields.lon ?? 2.3522} onChange={(v) => setField('lon', v)} step="0.0001" />
        </>
      );
    default:
      return null;
  }
}

// Sélecteur compact. Huit types de contenu en huit boutons prenaient deux
// lignes pour un choix qu'on ne fait qu'une fois — et que l'usage choisi à
// l'étape 1 a déjà fait dans la plupart des cas.
function Liste({ label, value, options, onChange, span = 2, hint }) {
  return (
    <label className={span === 1 ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="qr-input"
      >
        {Object.entries(options).map(([key, opt]) => (
          <option key={key} value={key}>{opt.label}</option>
        ))}
      </select>
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

const mm = (n) => `${Number(n).toFixed(1).replace('.', ',')} mm`;

// Deux palettes de départ. Le résumé du bloc replié les nomme, pour qu'on
// sache ce qui est réglé sans avoir à ouvrir.
const PALETTES = {
  'Noir et blanc': { light: '#F2F2F2', dark: '#1A1A1A' },
  'Marron et blanc': { light: '#F2F2F2', dark: '#503326' },
};

function nomPalette(colors) {
  for (const [nom, p] of Object.entries(PALETTES)) {
    if (p.light === colors.light && p.dark === colors.dark) return nom;
  }
  return 'Couleurs personnalisées';
}

export default function Form3D({ state, set, setField, setParam, info, fitSize }) {
  const { payloadKind, fields, ecc, modelKind, mode, params, layerHeight } = state;
  const model = MODELS[modelKind];
  const taille = info ? `${mm(info.plateW)} × ${mm(info.plateH)}` : null;

  return (
    <div className="flex flex-col gap-4">
      <Section title="Contenu du QR">
        <Liste label="Type" value={payloadKind} options={PAYLOAD_KINDS} onChange={(v) => set('payloadKind', v)} />
        <PayloadFields kind={payloadKind} fields={fields} setField={setField} />
      </Section>

      <Section
        title="Objet"
        aside={taille && <span className="text-xs text-slate-400">{taille}</span>}
      >
        <Choice label="Support" value={modelKind} options={MODELS} onChange={(v) => set('modelKind', v)} hint={model?.hint} />
        <Choice label="Finition" value={mode} options={MODES} onChange={(v) => set('mode', v)} hint={MODES[mode]?.hint} />
        <div className="col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">Largeur</span>
          <div className="flex flex-wrap gap-1.5">
            {[90, 110, 140].map((width) => (
              <button key={width} type="button" className="qr-button text-xs" aria-pressed={params.targetWidth === width} onClick={() => setParam('targetWidth', width)}>{width} mm</button>
            ))}
            <button type="button" className="qr-button text-xs" onClick={fitSize}>Adapter au QR</button>
          </div>
          <span className="mt-1.5 block text-xs text-slate-400">La largeur reste fixe quand le contenu change ; la hauteur suit le texte et les fixations.</span>
        </div>
      </Section>

      <Repliable titre="Dimensions détaillées" resume={taille}>
        <div className="grid grid-cols-2 gap-3">
          <Num label="Largeur de la plaque" value={params.targetWidth ?? (info ? +info.plateW.toFixed(1) : '')} onChange={(v) => setParam('targetWidth', v)} suffix="mm" span={2} min="40" max="240" step="5" />
          <Num label="Épaisseur" value={params.thickness} onChange={(v) => setParam('thickness', v)} suffix="mm" min="1.2" max="8" step="0.2" />
          <Num label="Coins arrondis" value={params.radius} onChange={(v) => setParam('radius', v)} suffix="mm" min="0" max="20" step="1" />
          <Num label="Largeur du cadre" value={params.frame ?? 0} onChange={(v) => setParam('frame', v)} suffix="mm" min="0" max="3" step="0.2" />
          <Num label="Marge" value={params.margin} onChange={(v) => setParam('margin', v)} suffix="mm" min="2" max="12" step="0.5" />
          {info && <p className="col-span-2 text-xs text-slate-500">Module calculé : {info.module.toFixed(2).replace('.', ',')} mm.</p>}
          {modelKind === 'chevalet' && <><Num label="Inclinaison" value={params.tilt ?? 15} onChange={(v) => setParam('tilt', v)} suffix="°" min="0" max="25" step="1" span={2} /><p className="col-span-2 text-xs leading-relaxed text-slate-500">Socle large et plaque amovible. Une bande dédiée garde le QR et son espace blanc au-dessus de la rainure.</p></>}
          {modelKind === 'porte-cles' && <><Num label="Languette" value={params.tab} onChange={(v) => setParam('tab', v)} suffix="mm" min="8" max="20" step="0.5" /><Num label="Trou d’anneau" value={params.hole} onChange={(v) => setParam('hole', v)} suffix="mm" min="3" max="8" step="0.5" /></>}
          {modelKind === 'aimant' && <>
            <Choice label="Logements d’aimant" value={String(params.magnetCount ?? 1)} options={{ '1': { label: 'Un aimant' }, '2': { label: 'Deux aimants' } }} onChange={(v) => setParam('magnetCount', Number(v))} hint="Deux logements limitent la rotation. Aimants à coller après impression." />
            <Num label="Aimant : diamètre" value={params.magnet} onChange={(v) => setParam('magnet', v)} suffix="mm" min="0" max="40" step="1" />
            <Num label="Aimant : épaisseur" value={params.magnetDepth ?? 2} onChange={(v) => setParam('magnetDepth', v)} suffix="mm" min="0.5" max="5" step="0.1" hint="Jeu de 0,4 mm au diamètre." />
          </>}
          {modelKind === 'murale' && <><Num label="Diamètre des fixations" value={params.hole} onChange={(v) => setParam('hole', v)} suffix="mm" min="3" max="5" step="0.5" span={2} /><p className="col-span-2 text-xs text-slate-500">Deux trous hors du QR ; choisissez les vis et chevilles en fonction du mur.</p></>}
        </div>
      </Repliable>

      <Repliable
        titre="Couleurs et signature"
        resume={`${nomPalette(state.colors)}${state.signed ? ' · signée' : ''}`}
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 flex flex-wrap gap-2">
            {Object.entries(PALETTES).map(([nom, p]) => (
              <button key={nom} type="button" className="qr-button text-xs" aria-pressed={nomPalette(state.colors) === nom} onClick={() => set('colors', p)}>{nom}</button>
            ))}
          </div>
          {['light', 'dark'].map((role) => <label key={role} className="col-span-1"><span className="mb-1 block text-xs font-medium text-slate-600">{role === 'light' ? 'Fond clair' : 'QR sombre'}</span><input type="color" value={state.colors[role]} onChange={(e) => set('colors', { ...state.colors, [role]: e.target.value })} className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white" /></label>)}
          <p className="col-span-2 text-xs text-slate-500">Choisissez deux filaments très contrastés. L’aperçu ne mesure pas leur rendu réel.</p>
          <label className="col-span-2 flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={!!state.signed} onChange={(e) => set('signed', e.target.checked)} className="mt-0.5 rounded border-slate-300" /><span>Signature « {CREATOR_NAME} » au dos<span className="mt-1 block text-slate-400">Petite gravure, sans couleur supplémentaire.</span></span></label>
        </div>
      </Repliable>

      <Repliable
        titre="Réglages de fabrication"
        resume={`couche ${String(layerHeight).replace('.', ',')} mm · correction ${ecc}`}
      >
        <div className="grid grid-cols-2 gap-3">
          <Choice label="Correction d’erreur" value={ecc} options={ECC_LEVELS} onChange={(v) => set('ecc', v)} hint="Plus de correction donne aussi un QR plus dense. M convient à la plupart des plaques." />
          <Choice label="Hauteur de couche" value={String(layerHeight)} options={Object.fromEntries(LAYER_HEIGHTS.map((h) => [String(h), { label: `${h} mm` }]))} onChange={(v) => set('layerHeight', Number(v))} />
          <Num label="Première couche" value={state.firstLayerHeight} onChange={(v) => set('firstLayerHeight', v)} suffix="mm" min="0.08" max="0.32" step="0.04" span={2} hint="Doit correspondre au trancheur. Elle intervient dans le calcul de la pause filament." />
          {mode === 'relief' ? <Num label="Hauteur des modules" value={params.relief} onChange={(v) => setParam('relief', v)} suffix="mm" min="0.2" max="2" step="0.2" span={2} /> : <Num label="Profondeur gravée" value={params.engrave} onChange={(v) => setParam('engrave', v)} suffix="mm" min="0.2" max="1.6" step="0.2" span={2} />}
          <Num label="Dimensionner par module" value={info ? +info.module.toFixed(2) : params.module} onChange={(v) => setParam('module', v)} suffix="mm" min="0.8" max="8" step="0.1" span={2} hint="La saisie manuelle remplace la largeur fixe. En dessous de 1,6 mm, l’export est bloqué." />
        </div>
      </Repliable>
    </div>
  );
}
