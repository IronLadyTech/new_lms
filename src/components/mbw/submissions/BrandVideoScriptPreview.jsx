import { useMemo, useState } from 'react';
import { Eye, Lightbulb, Rocket } from 'lucide-react';
import {
  buildBrandVideoScriptPreview,
  buildStoryNarrative,
} from '../../../data/formTemplates/brandVideoScriptTemplate';

function PreviewLine({ line }) {
  if (line.kind === 'intro' && line.highlight) {
    const idx = line.text.indexOf(line.highlight);
    if (idx >= 0) {
      const before = line.text.slice(0, idx);
      const after = line.text.slice(idx + line.highlight.length);
      return (
        <p className="mbw-script-preview__line mbw-script-preview__line--intro">
          {before}
          <strong className="mbw-script-preview__name">{line.highlight}</strong>
          {after}
        </p>
      );
    }
  }
  if (line.title) {
    return (
      <div className="mbw-script-preview__story">
        <p className="mbw-script-preview__story-title">{line.title}</p>
        <p className="mbw-script-preview__line">{line.text}</p>
      </div>
    );
  }
  return <p className="mbw-script-preview__line">{line.text}</p>;
}

export default function BrandVideoScriptPreview({ fields, focusStoryIndex = null, compact = false }) {
  const [fullOpen, setFullOpen] = useState(false);
  const preview = useMemo(() => buildBrandVideoScriptPreview(fields || {}), [fields]);
  const focusedStory = useMemo(() => {
    if (!focusStoryIndex) return '';
    return buildStoryNarrative(fields || {}, focusStoryIndex);
  }, [fields, focusStoryIndex]);

  return (
    <aside className="mbw-script-preview" aria-live="polite">
      <div className="mbw-script-preview__head">
        <h3 className="mbw-script-preview__title">Your Script Preview</h3>
        {preview.hasContent ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFullOpen(true)}>
            <Eye size={16} aria-hidden="true" />
            View Full Script
          </button>
        ) : null}
      </div>

      <div className="mbw-script-preview__frame">
        <div className="mbw-script-preview__body">
          {focusedStory ? (
            <p className="mbw-script-preview__line mbw-script-preview__line--focus">{focusedStory}</p>
          ) : preview.hasContent ? (
            <>
              {preview.lines.slice(0, 6).map((line, i) => (
                <PreviewLine key={`${line.kind}-${i}`} line={line} />
              ))}
              {preview.lines.length > 6 ? (
                <p className="muted mbw-script-preview__more">
                  + more as you complete key stories and future vision
                </p>
              ) : null}
            </>
          ) : (
            <p className="muted mbw-script-preview__empty">
              Start typing on the left — your on-camera script will appear here line by line.
            </p>
          )}
        </div>
      </div>

      {focusStoryIndex ? (
        <p className="mbw-script-preview__sample muted">
          <Lightbulb size={14} aria-hidden="true" />
          View a sample story — tap “Use a practice story” on the left.
        </p>
      ) : null}

      {!compact ? (
        <p className="mbw-script-preview__banner">
          <Rocket size={16} className="mbw-script-preview__banner-icon" aria-hidden />
          Complete all 3 parts to build your powerful personal brand story!
        </p>
      ) : null}

      {fullOpen ? (
        <div className="mbw-script-preview__overlay" role="dialog" aria-modal="true">
          <div className="mbw-script-preview__dialog">
            <h2>Full video script</h2>
            <div className="mbw-script-preview__dialog-body">
              {preview.lines.map((line, i) => (
                <PreviewLine key={`full-${i}`} line={line} />
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setFullOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
}