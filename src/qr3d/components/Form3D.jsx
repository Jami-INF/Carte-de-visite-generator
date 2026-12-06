import { PAYLOAD_KINDS, WIFI_TYPES } from '../../lib/qr/payload.js';
import { ECC_LEVELS } from '../../lib/qr/matrix.js';
import { MODELS, MODES, LAYER_HEIGHTS } from '../geometry/params.js';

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
  return (
    <label className={span === 1 ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(n);
          }}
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
            type="text"
            autoComplete="off"
          />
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

export default function Form3D({ state, set, setField, setParam, info }) {
  const { payloadKind, fields, ecc, modelKind, mode, params, layerHeight } = state;
  const model = MODELS[modelKind];

  return (
    <div className="flex flex-col gap-4">
      <Section title="Contenu">
        <Choice
          label="Type"
          value={payloadKind}
          options={PAYLOAD_KINDS}
          onChange={(v) => set('payloadKind', v)}
        />
        <PayloadFields kind={payloadKind} fields={fields} setField={setField} />
        <Choice
          label="Correction d'erreur"
          value={ecc}
          options={ECC_LEVELS}
          onChange={(v) => set('ecc', v)}
          hint="Un niveau plus élevé tolère les rayures, mais ajoute des modules — donc des millimètres."
        />
      </Section>

      <Section
        title="Modèle"
        aside={
          info && (
            <span className="text-xs text-slate-400">
              {info.matrixSize} × {info.matrixSize} modules
            </span>
          )
        }
      >
        <Choice
          label="Objet"
          value={modelKind}
          options={MODELS}
          onChange={(v) => set('modelKind', v)}
          hint={model?.hint}
        />
        <Choice label="Rendu" value={mode} options={MODES} onChange={(v) => set('mode', v)} />
      </Section>

      <Section title="Dimensions">
        <Num
          label="Côté de module"
          value={params.module}
          onChange={(v) => setParam('module', v)}
          suffix="mm"
          min="0.8"
          max="8"
          step="0.1"
        />
        <Num
          label="Plaque (côté)"
          value={info ? +info.plateW.toFixed(1) : 0}
          onChange={(v) => {
            // Saisie inverse : on remonte à la taille de module.
            if (info && info.matrixSize) {
              const next = (v - 2 * params.margin) / info.matrixSize;
              if (next > 0) setParam('module', +next.toFixed(3));
            }
          }}
          suffix="mm"
          min="20"
          step="1"
          hint="Les deux champs sont liés."
        />
        <Num label="Épaisseur" value={params.thickness} onChange={(v) => setParam('thickness', v)} suffix="mm" min="0.8" step="0.2" />
        {mode === 'relief' ? (
          <Num label="Hauteur des modules" value={params.relief} onChange={(v) => setParam('relief', v)} suffix="mm" min="0.2" step="0.2" />
        ) : (
          <Num label="Profondeur gravée" value={params.engrave} onChange={(v) => setParam('engrave', v)} suffix="mm" min="0.2" step="0.2" />
        )}
        <Num label="Marge" value={params.margin} onChange={(v) => setParam('margin', v)} suffix="mm" min="0" step="0.5" />
        <Num label="Coins arrondis" value={params.radius} onChange={(v) => setParam('radius', v)} suffix="mm" min="0" step="0.5" />

        {modelKind === 'porte-cles' && (
          <>
            <Num label="Languette" value={params.tab} onChange={(v) => setParam('tab', v)} suffix="mm" min="0" step="0.5" />
            <Num label="Trou" value={params.hole} onChange={(v) => setParam('hole', v)} suffix="mm" min="0" step="0.5" />
          </>
        )}
        {modelKind === 'aimant' && (
          <>
            <Num label="Aimant ⌀" value={params.magnet} onChange={(v) => setParam('magnet', v)} suffix="mm" min="0" step="1" />
            <Num
              label="Aimant épaisseur"
              value={params.magnetDepth ?? 2.2}
              onChange={(v) => setParam('magnetDepth', v)}
              suffix="mm"
              min="0.5"
              step="0.1"
              hint="Le logement prend 0,4 mm de jeu au diamètre."
            />
          </>
        )}
        {modelKind === 'chevalet' && (
          <Num
            label="Inclinaison"
            value={params.tilt ?? 15}
            onChange={(v) => setParam('tilt', v)}
            suffix="°"
            min="0"
            max="35"
            step="1"
            span={2}
          />
        )}
      </Section>

      <Section title="Impression">
        <Choice
          label="Hauteur de couche"
          value={String(layerHeight)}
          options={Object.fromEntries(
            LAYER_HEIGHTS.map((h) => [String(h), { label: `${h} mm` }]),
          )}
          onChange={(v) => set('layerHeight', Number(v))}
          hint="Sert à arrondir les épaisseurs et à calculer la couche du changement de filament."
        />
        <label className="col-span-1">
          <span className="mb-1 block text-xs font-medium text-slate-600">Couleur claire</span>
          <input
            type="color"
            value={state.colors.light}
            onChange={(e) => set('colors', { ...state.colors, light: e.target.value })}
            className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white"
          />
        </label>
        <label className="col-span-1">
          <span className="mb-1 block text-xs font-medium text-slate-600">Couleur sombre</span>
          <input
            type="color"
            value={state.colors.dark}
            onChange={(e) => set('colors', { ...state.colors, dark: e.target.value })}
            className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white"
          />
        </label>
      </Section>
    </div>
  );
}
