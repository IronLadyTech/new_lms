import { buildBrandVideoScriptPreview } from '../../../data/formTemplates/brandVideoScriptTemplate';

export default function BrandVideoReviewPanel({ fields, proTip = '' }) {
  const preview = buildBrandVideoScriptPreview(fields || {});

  return (
    <section className="brand-video-review brand-video-review--submit">
      <h3 className="brand-video-part__title">Review your full script</h3>
      <p className="brand-video-part__hint muted">
        Read it aloud once. When it sounds like you, submit below.
      </p>
      <div className="brand-video-review__script brand-video-review__script--full">
        {preview.lines.length ? (
          preview.lines.map((line, i) => (
            <p key={i} className="brand-video-review__para">
              {line.text}
            </p>
          ))
        ) : (
          <p className="muted">Complete parts 1–3 to see your full script here.</p>
        )}
      </div>
      {proTip ? (
        <div className="brand-video-part__protip" role="note">
          <p>
            <strong>Pro tip:</strong> {proTip}
          </p>
        </div>
      ) : null}
    </section>
  );
}