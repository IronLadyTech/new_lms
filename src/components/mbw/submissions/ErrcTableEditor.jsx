import { useEffect, useState } from 'react';
import { ERRC_COLUMNS, createErrcRows, errcProblem } from '../../../data/errcTemplate';

export default function ErrcTableEditor({ task, submission, canSubmit, onSave }) {
  const [rows, setRows] = useState(() => submission?.templateData?.rows || createErrcRows());
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (submission?.templateData?.rows?.length) {
      setRows(submission.templateData.rows);
    } else {
      setRows(createErrcRows());
    }
  }, [task.id, submission?.templateData]);

  const updateCell = (rowIdx, col, value) => {
    setProblem('');
    setRows((prev) => prev.map((r, i) => (i === rowIdx ? { ...r, [col]: value } : r)));
  };

  const handleSave = async () => {
    const missing = errcProblem(rows);
    setProblem(missing);
    if (missing) return;
    setSaving(true);
    try {
      await onSave({ templateId: 'errc', rows });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mbw-submission mbw-errc">
      <p className="mbw-task__hint">{task.description}</p>

      <div className="mbw-errc__cards">
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="mbw-errc-card">
            <label className="mbw-errc-card__task">
              <span>Task {rowIdx + 1}</span>
              <input
                type="text"
                value={row.activity || ''}
                onChange={(e) => updateCell(rowIdx, 'activity', e.target.value)}
                placeholder="Type one of your tasks"
              />
            </label>
            {ERRC_COLUMNS.map((col) => (
              <label key={col} className="mbw-errc-card__field">
                <span>{col}</span>
                <textarea
                  rows={2}
                  value={row[col] || ''}
                  onChange={(e) => updateCell(rowIdx, col, e.target.value)}
                  placeholder={col}
                />
              </label>
            ))}
          </div>
        ))}
      </div>

      <div className="mbw-errc__wrap mbw-errc__wrap--desktop">
        <table className="mbw-errc__table">
          <thead>
            <tr>
              <th className="mbw-errc__th-tasks">Tasks</th>
              {ERRC_COLUMNS.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                <th scope="row" className="mbw-errc__task-label">
                  <textarea
                    rows={3}
                    value={row.activity || ''}
                    onChange={(e) => updateCell(rowIdx, 'activity', e.target.value)}
                    placeholder="Type one of your tasks"
                    aria-label={`Task ${rowIdx + 1} name`}
                  />
                </th>
                {ERRC_COLUMNS.map((col) => (
                  <td key={col}>
                    <textarea
                      rows={3}
                      value={row[col] || ''}
                      onChange={(e) => updateCell(rowIdx, col, e.target.value)}
                      placeholder={col}
                      aria-label={`${row.activity || `Task ${rowIdx + 1}`} — ${col}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {problem ? (
        <p className="mbw-errc__problem" role="alert">
          {problem}
        </p>
      ) : null}

      <div className="mbw-submission__actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canSubmit || saving}
          onClick={handleSave}
        >
          {saving ? 'Saving…' : 'Save submission'}
        </button>
      </div>
    </div>
  );
}
