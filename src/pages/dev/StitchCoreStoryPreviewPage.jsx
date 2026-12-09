import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { STITCH_CORE_STORY_FLOW, STITCH_CORE_STORY_PROJECT_ID } from '../../data/stitchCoreStoryScreens';

export default function StitchCoreStoryPreviewPage() {
  const [activeId, setActiveId] = useState(STITCH_CORE_STORY_FLOW[0].id);
  const [available, setAvailable] = useState({});

  const active = useMemo(
    () => STITCH_CORE_STORY_FLOW.find((s) => s.id === activeId) || STITCH_CORE_STORY_FLOW[0],
    [activeId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = {};
      await Promise.all(
        STITCH_CORE_STORY_FLOW.map(async (screen) => {
          try {
            const res = await fetch(screen.publicPath, { method: 'HEAD' });
            next[screen.id] = res.ok;
          } catch {
            next[screen.id] = false;
          }
        })
      );
      if (!cancelled) setAvailable(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const anyHtml = Object.values(available).some(Boolean);

  return (
    <div className="stitch-brand-script-preview">
      <header className="stitch-brand-script-preview__bar">
        <div>
          <h1 className="stitch-brand-script-preview__title">Stitch — Core story practice</h1>
          <p className="muted stitch-brand-script-preview__sub">
            Project <code>{STITCH_CORE_STORY_PROJECT_ID}</code> · compare to live{' '}
            <Link to="/app/100bm">100BM Prep 1</Link>
          </p>
        </div>
      </header>

      <nav className="stitch-brand-script-preview__flow" aria-label="Stitch screens in order">
        {STITCH_CORE_STORY_FLOW.map((screen) => (
          <button
            key={screen.id}
            type="button"
            className={`stitch-brand-script-preview__pill${screen.id === activeId ? ' is-active' : ''}${available[screen.id] ? ' is-ready' : ''}`}
            onClick={() => setActiveId(screen.id)}
          >
            <span className="stitch-brand-script-preview__pill-step">{screen.step + 1}</span>
            {screen.title}
          </button>
        ))}
      </nav>

      {anyHtml ? (
        <iframe
          title={active.stitchTitle}
          src={active.publicPath}
          className="stitch-brand-script-preview__frame"
        />
      ) : (
        <p className="muted stitch-brand-script-preview__placeholder">
          Run <code>npm run fetch:stitch:core-story</code> to load HTML exports.
        </p>
      )}
    </div>
  );
}