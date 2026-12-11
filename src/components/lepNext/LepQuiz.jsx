import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { loadQuiz } from '../../services/quizService';

/**
 * A quiz inside its lesson, as in the app (components/program/QuizView): one
 * question at a time, then her score with the right answer and a line of why
 * for anything she missed. Passing saves "Scored X of Y (P%) on <quiz>." as her
 * answer — the same text the app saves, so either side reads the other's.
 *
 * @param {object} props
 * @param {string} props.quizId
 * @param {string} [props.doneText] - her saved result; shown until she retakes
 * @param {boolean} [props.canSubmit]
 * @param {(fields: { textValue: string }) => void} props.onSubmit
 */
export default function LepQuiz({ quizId, doneText = '', canSubmit = true, onSubmit }) {
  const [quiz, setQuiz] = useState(null);
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState([]);
  const [finished, setFinished] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    loadQuiz(quizId).then((q) => alive && setQuiz(q));
    return () => {
      alive = false;
    };
  }, [quizId]);

  const restart = () => {
    setI(0);
    setPicks([]);
    setFinished(false);
    setRetaking(true);
  };

  if (!quiz) return <p className="muted lep-quiz__loading">Loading the quiz…</p>;

  if (doneText && !retaking) {
    return (
      <div className="lep-quiz lep-quiz--passed" role="status">
        <p className="lep-quiz__passed-title">
          <Trophy size={18} aria-hidden /> Quiz passed
        </p>
        <p className="lep-quiz__passed-text">{String(doneText).split('\n')[0]}</p>
        {canSubmit ? (
          <button type="button" className="btn btn-outline btn-sm" onClick={restart}>
            Take it again
          </button>
        ) : null}
      </div>
    );
  }

  const total = quiz.questions.length;

  if (finished) {
    const score = quiz.questions.filter((x, n) => picks[n] === x.answer).length;
    const pct = Math.round((score / total) * 100);
    const passed = pct >= quiz.passPercent;
    return (
      <div className="lep-quiz">
        <div className={`lep-quiz__result${passed ? ' is-passed' : ''}`} role="status">
          <p className="lep-quiz__score">{`${score}/${total}`}</p>
          <p>
            {passed
              ? 'You passed. Save your score to complete this lesson.'
              : `You need ${Math.ceil((quiz.passPercent / 100) * total)} of ${total} to pass. Look at the answers below and try again.`}
          </p>
        </div>
        {quiz.questions.map((x, n) =>
          picks[n] === x.answer ? null : (
            <div key={x.q} className="lep-quiz__missed">
              <p className="lep-quiz__missed-q">{x.q}</p>
              <p className="lep-quiz__missed-a">Answer: {x.options[x.answer]}</p>
              {x.explain ? <p className="muted">{x.explain}</p> : null}
            </div>
          )
        )}
        <div className="lep-quiz__actions">
          {passed ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canSubmit || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSubmit({
                    textValue: `Scored ${score} of ${total} (${pct}%) on ${quiz.title}.`,
                  });
                  setRetaking(false);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? 'Saving…' : 'Save my score'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={restart}>
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  const x = quiz.questions[i];
  const picked = picks[i];
  const next = () => {
    if (picked == null) return;
    if (i + 1 >= total) setFinished(true);
    else setI(i + 1);
  };

  return (
    <div className="lep-quiz">
      <p className="lep-quiz__count">
        Question {i + 1} of {total}
      </p>
      <fieldset className="lep-quiz__question">
        <legend>{x.q}</legend>
        {x.options.map((o, n) => (
          <label key={o} className={`lep-quiz__option${picked === n ? ' is-picked' : ''}`}>
            <input
              type="radio"
              name={`${quizId}-q${i}`}
              checked={picked === n}
              onChange={() =>
                setPicks((p) => {
                  const nextPicks = [...p];
                  nextPicks[i] = n;
                  return nextPicks;
                })
              }
            />
            <span>{o}</span>
          </label>
        ))}
      </fieldset>
      <div className="lep-quiz__actions">
        {i > 0 ? (
          <button type="button" className="btn btn-outline" onClick={() => setI(i - 1)}>
            Back
          </button>
        ) : null}
        <button type="button" className="btn btn-primary" disabled={picked == null} onClick={next}>
          {i + 1 >= total ? 'See my score' : 'Next question'}
        </button>
      </div>
    </div>
  );
}
