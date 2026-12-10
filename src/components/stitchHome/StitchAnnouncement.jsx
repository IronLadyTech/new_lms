import { useState } from 'react';

/*
 * The newest announcement, and "+N more" opens the rest with their full text
 * (the old Home listed every one; a pill that did nothing hid them).
 */
export default function StitchAnnouncement({ announcements }) {
  const [open, setOpen] = useState(false);
  const primary = announcements?.[0];
  if (!primary) return null;
  const rest = announcements.slice(1);

  return (
    <section className="sh-card sh-card--sm">
      <div className="sh-announce">
        <span>
          <span className="sh-announce__title">{primary.title}</span>
          <span className="sh-announce__sub">{primary.subtitle}</span>
        </span>
        {rest.length > 0 && (
          <button
            type="button"
            className="sh-pill sh-announce__more"
            aria-expanded={open}
            aria-controls="sh-announce-rest"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Show less' : `+${rest.length} more`}
          </button>
        )}
      </div>
      {open && rest.length > 0 && (
        <ul id="sh-announce-rest" className="sh-announce__list">
          {rest.map((a) => (
            <li key={a.id || a.title}>
              <span className="sh-announce__title">{a.title}</span>
              <span className="sh-announce__sub">{a.subtitle}</span>
              {a.tags?.length ? (
                <span className="sh-announce__tags">
                  {a.tags.map((t) => (
                    <span key={t} className="sh-pill">
                      {t}
                    </span>
                  ))}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
