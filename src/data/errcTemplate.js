/** Columns of the Iron Lady ERRC grid. */
export const ERRC_COLUMNS = ['Eliminate', 'Reduce', 'Raise', 'Create'];

/** Rows start blank: the learner types her own tasks, not a printed list. */
export const ERRC_ROW_COUNT = 7;

export function createErrcRows(count = ERRC_ROW_COUNT) {
  return Array.from({ length: count }, () => ({
    activity: '',
    Eliminate: '',
    Reduce: '',
    Raise: '',
    Create: '',
  }));
}

const filled = (value) => Boolean(String(value ?? '').trim());
const hasBox = (row) => ERRC_COLUMNS.some((col) => filled(row?.[col]));

/** What still stops the table from being saved, in her words. Empty when it is ready. */
export function errcProblem(rows = []) {
  const unnamed = rows.findIndex((row) => hasBox(row) && !filled(row.activity));
  if (unnamed >= 0) return `Type the task name in row ${unnamed + 1}.`;
  if (!rows.some((row) => filled(row.activity) && hasBox(row))) {
    return 'Type at least one of your tasks and fill one of its boxes.';
  }
  return '';
}
