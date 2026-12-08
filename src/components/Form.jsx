import { useRef, useState } from 'react';
import { FORMATS, TEMPLATES, ACCENT_PRESETS, QR_MODES, QR_TEMPLATES } from '../pdf/constants.js';
import { fileToLogo } from '../lib/image.js';
import TemplateThumb from './TemplateThumb.jsx';

const FIELDS = [
  { key: 'firstName', label: 'Prénom', placeholder: 'Marie', half: true },
  { key: 'lastName', label: 'Nom', placeholder: 'Dupont', half: true },
  { key: 'role', label: 'Poste', placeholder: 'Directrice artistique', half: true },
  { key: 'company', label: 'Entreprise', placeholder: 'Studio Lumière', half: true },
  { key: 'phone', label: 'Téléphone', placeholder: '+33 6 12 34 56 78', type: 'tel', half: true },
  { key: 'email', label: 'Email', placeholder: 'marie@exemple.fr', type: 'email', half: true },
  { key: 'website', label: 'Site web', placeholder: 'www.exemple.fr', type: 'url' },
  { key: 'address', label: 'Adresse', placeholder: '12 rue des Lilas, 75011 Paris' },
];

function Field({ field, value, onChange, onBlur, error, warning }) {
  return (
    <label className={field.half ? 'col-span-1' : 'col-span-2'}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {field.label}
      </span>
      <input
        type={field.type ?? 'text'}
        aria-label={field.label}
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => onChange(field.key, e.target.value)}
        onBlur={() => onBlur?.(field.key)}
        maxLength={250}
        aria-invalid={!!error}
        aria-describedby={error || warning ? `hint-${field.key}` : undefined}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-200"
      />
      {(error || warning) && <span id={`hint-${field.key}`} role={error ? 'alert' : undefined} className={`mt-1 block text-xs ${error ? 'text-red-700' : 'text-amber-800'}`}>{error || warning}</span>}
    </label>
  );
}

function LogoPicker({ logo, onLogoChange }) {
  const inputRef = useRef(null);
  const [error, setError] = useState(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError(null);
      onLogoChange(await fileToLogo(file));
    } catch {
      setError("Impossible de lire cette image — essayez un PNG ou un JPEG.");
    } finally {
      e.target.value = ''; // permet de re-sélectionner le même fichier
    }
  };

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        Logo / image (optionnel)
      </span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded-lg border border-dashed border-slate-400 bg-white px-4 py-2 text-sm text-slate-600 transition hover:border-teal-500 hover:text-teal-700"
        >
          {logo ? 'Changer l’image…' : 'Importer une image…'}
        </button>
        {logo ? (
          <>
            <img
              src={logo.url}
              alt="Aperçu du logo"
              className="h-10 max-w-24 rounded border border-slate-200 bg-white object-contain p-1"
            />
            <button
              type="button"
              onClick={() => onLogoChange(null)}
              className="text-xs text-slate-400 underline transition hover:text-red-600"
            >
              Retirer
            </button>
          </>
        ) : null}
      </div>
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}

function AccentPicker({ accent, onAccentChange }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        Couleur d'accent
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {ACCENT_PRESETS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onAccentChange(color)}
            aria-label={`Couleur ${color}`}
            aria-pressed={accent === color}
            style={{ backgroundColor: color }}
            className={`h-8 w-8 rounded-full transition ${
              accent === color
                ? 'ring-2 ring-teal-500 ring-offset-2'
                : 'hover:scale-110'
            }`}
          />
        ))}
        <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
          <input
            type="color"
            value={accent}
            onChange={(e) => onAccentChange(e.target.value)}
            className="h-8 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          />
          Autre…
        </label>
      </div>
    </div>
  );
}

function QrPicker({ qrMode, onQrModeChange }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        Code QR
      </span>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(QR_MODES).map(([key, { label, detail }]) => (
          <button
            key={key}
            type="button"
            onClick={() => onQrModeChange(key)}
            aria-pressed={qrMode === key}
            title={detail}
            className={`rounded-lg border px-2 py-2 text-center text-sm font-medium transition ${
              qrMode === key
                ? 'border-teal-500 bg-teal-50 text-teal-700 ring-2 ring-teal-200'
                : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
            }`}
          >
            {label}
            <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
              {detail}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Form({
  data,
  onFieldChange,
  onFieldBlur,
  step = 1,
  editContent = false,
  errors = {},
  warnings = {},
  template,
  onTemplateChange,
  format,
  onFormatChange,
  accent,
  onAccentChange,
  logo,
  onLogoChange,
  qrMode,
  onQrModeChange,
}) {
  return (
    <div className="space-y-6">
      <section hidden={step !== 1 && !editContent}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Vos informations
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map((field) => (
            <Field
              key={field.key}
              field={field}
              value={data[field.key]}
              onChange={onFieldChange}
              onBlur={onFieldBlur}
              error={errors[field.key]}
              warning={warnings[field.key]}
            />
          ))}
        </div>
      </section>

      <section hidden={step !== 0}>
        <h2 className="sr-only">
          Choisissez un style
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Object.entries(TEMPLATES).map(([key, { label }]) => (
            <TemplateThumb
              key={key}
              id={key}
              label={label}
              accent={accent}
              selected={template === key}
              onSelect={onTemplateChange}
            />
          ))}
        </div>
      </section>

      <section hidden={step === 0}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Personnalisation
        </h2>
        <div className="space-y-4">
          {template !== 'minimal' && <AccentPicker accent={accent} onAccentChange={onAccentChange} />}
          <LogoPicker logo={logo} onLogoChange={onLogoChange} />
          {QR_TEMPLATES.includes(template)
            ? <QrPicker qrMode={qrMode} onQrModeChange={onQrModeChange} />
            : <p className="text-sm text-slate-500">Ce style est sans QR. <button type="button" className="font-medium text-teal-800 underline" onClick={() => onTemplateChange('modern')}>Choisir un style avec QR</button></p>}

        </div>
      </section>

      <section hidden={step !== 2}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Format d'impression
        </h2>
        <div className="space-y-2">
          {Object.entries(FORMATS).map(([key, { label, detail }]) => (
            <button
              key={key}
              type="button"
              onClick={() => onFormatChange(key)}
              aria-pressed={format === key}
              className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left transition ${
                format === key
                  ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-200'
                  : 'border-slate-300 bg-white hover:border-slate-400'
              }`}
            >
              <span
                className={`text-sm font-medium ${
                  format === key ? 'text-teal-700' : 'text-slate-600'
                }`}
              >
                {label}
              </span>
              <span className="text-xs text-slate-400">{detail}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
