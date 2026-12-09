import { Compass, Target } from 'lucide-react';

const FIELDS = [
  {
    key: 'experience',
    label: 'My Experience & Methodology Mastered',
    icon: Compass,
    placeholder: 'Companies, situations and methodology you have mastered',
    rows: 4,
  },
  {
    key: 'futureMission',
    label: 'My Future Mission / Contribution',
    icon: Target,
    placeholder: 'What you look forward to contributing',
    rows: 4,
  },
];

export default function BrandVideoFutureVisionPanel({ fields, locked, changed, onUpdate }) {
  return (
    <div className="brand-video-vision">
      {FIELDS.map(({ key, label, icon: Icon, placeholder, rows }) => (
        <div
          key={key}
          className={`brand-video-field brand-video-vision__field${changed?.has(key) ? ' is-changed' : ''}`}
        >
          <div className="brand-video-field__head">
            <span className="brand-video-field__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <label className="brand-video-field__label" htmlFor={key}>
              {label}
            </label>
          </div>
          <textarea
            id={key}
            rows={rows}
            readOnly={locked}
            value={fields[key] || ''}
            placeholder={locked ? '' : placeholder}
            onChange={(e) => onUpdate(key, e.target.value)}
            required={!locked}
          />
        </div>
      ))}
    </div>
  );
}