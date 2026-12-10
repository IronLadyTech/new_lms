/*
 * The steps of a task written out in the lesson (`task.brief`), for tasks whose
 * instructions are not in a document: the Day 2 assignments, graduation
 * preparation, community sessions. Same words as the mobile app
 * (app-new constants/lepAssignmentCopy.js). **Bold** is the only markup.
 */
function Rich({ text }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p
  );
}

export default function TaskBrief({ brief }) {
  if (!brief?.items?.length) return null;
  return (
    <section className="task-brief" aria-label={brief.title || 'What to do'}>
      {brief.title ? <h3 className="task-brief__title">{brief.title}</h3> : null}
      {brief.intro ? (
        <p className="task-brief__intro">
          <Rich text={brief.intro} />
        </p>
      ) : null}
      <ol className="task-brief__list">
        {brief.items.map((item, i) => {
          const text = typeof item === 'string' ? item : item.text;
          const points = typeof item === 'string' ? null : item.points;
          return (
            <li key={i}>
              <Rich text={text} />
              {points?.length ? (
                <ul>
                  {points.map((p, j) => (
                    <li key={j}>
                      <Rich text={p} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>
      {brief.note ? (
        <p className="task-brief__note">
          <Rich text={brief.note} />
        </p>
      ) : null}
    </section>
  );
}
