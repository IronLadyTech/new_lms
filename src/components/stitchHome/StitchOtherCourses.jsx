import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/* Courses outside the three programmes, each opening its own page. */
export default function StitchOtherCourses({ courses }) {
  if (!courses?.length) return null;
  return (
    <section className="sh-card sh-full sh-other-courses" aria-labelledby="sh-other-courses-title">
      <h2 id="sh-other-courses-title" className="sh-other-courses__title">
        Other courses
      </h2>
      <ul className="sh-other-courses__list">
        {courses.map((c) => (
          <li key={c.id}>
            <Link to={c.href} className="sh-other-courses__link">
              <span>
                <span className="sh-other-courses__name">{c.title}</span>
                {c.subtitle ? <span className="sh-other-courses__sub">{c.subtitle}</span> : null}
              </span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
