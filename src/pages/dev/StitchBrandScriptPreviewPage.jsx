import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  STITCH_BRAND_VIDEO_FLOW,
  STITCH_BRAND_VIDEO_PROJECT_ID,
} from '../../data/stitchBrandVideoScreens';

export default function StitchBrandScriptPreviewPage() {
  const [activeId, setActiveId] = useState(STITCH_BRAND_VIDEO_FLOW[0].id);
  const [available, setAvailable] = useState({});

  const active = useMemo(
    () => STITCH_BRAND_VIDEO_FLOW.find((s) => s.id === activeId) || STITCH_BRAND_VIDEO_FLOW[0],
    [activeId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = {};
      await Promise.all(
        STITCH_BRAND_VIDEO_FLOW.map(async (screen) => {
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
          <h1 className="stitch-brand-script-preview__title">Stitch — Session 1 task flow</h1>
          <p className="muted stitch-brand-script-preview__sub">
            Project <code>{STITCH_BRAND_VIDEO_PROJECT_ID}</code> · compare to live{' '}
            <Link to="/app/100bm">100BM Session 1</Link>
          </p>
        </div>
      </header>

      <nav className="stitch-brand-script-preview__flow" aria-label="Stitch screens in order">
        {STITCH_BRAND_VIDEO_FLOW.map((screen) => (
          <button
            key={screen.id}
            type="button"
            className={`stitch-brand-script-preview__pill${screen.id === activeId ? ' is-active' : ''}${available[screen.id] ? ' is-ready' : ''}`}
            onClick={() => setActiveId(screen.id)}
          >
            <span className="stitch-brand-script-preview__pill-step">
              {screen.step === 0 ? '▶' : screen.step}
            </span>
            {screen.title}
          </button>
        ))}
      </nav>

      {!anyHtml && Object.keys(available).length === STITCH_BRAND_VIDEO_FLOW.length && (
        <div className="alert alert-warning stitch-brand-script-preview__missing" role="status">
          <p>
            <strong>No Stitch HTML in the repo yet.</strong> Export each screen into{' '}
            <code>public/screens/…</code> (paths below), or run{' '}
            <code>npm run fetch:stitch:brand-script</code> with <code>STITCH_API_KEY</code> set.
          </p>
          <ul className="stitch-brand-script-preview__paths">
            {STITCH_BRAND_VIDEO_FLOW.map((s) => (
              <li key={s.id}>
                <code>{s.fileRel}</code>
              </li>
            ))}
          </ul>
        </div>
      )}

      {available[activeId] ? (
        <iframe
          className="stitch-brand-script-preview__frame"
          title={active.stitchTitle}
          src={active.publicPath}
        />
      ) : (
        <p className="muted stitch-brand-script-preview__placeholder">
          {active.stitchTitle} — add <code>{active.fileRel}</code>
        </p>
      )}
    </div>
  );
}