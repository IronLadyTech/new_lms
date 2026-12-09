/**
 * 100BM cohort on Zoho: programme start date + end = same calendar day + 6 months.
 * Matches accessTiers PROGRAM_LENGTH_MONTHS.100bm.
 */

function parseIso(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0);
}

function toIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addCalendarMonths(iso, months) {
  const d = parseIso(iso);
  if (!d || !months) return '';
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) d.setDate(0);
  return toIso(d);
}

function cohortDatesFromProgramStart(startIso) {
  const start = String(startIso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { start: '', end: '' };
  const end = addCalendarMonths(start, 6);
  return { start, end };
}

function isoToDmy(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-');
  if (!y || !m || !d) return '';
  return `${d}/${m}/${y}`;
}

/** Zoho `BM_Batch` text (dd/mm/yyyy - dd/mm/yyyy). */
function zohoBmBatchRangeDmy(startIso, endIso) {
  const a = isoToDmy(startIso);
  const b = isoToDmy(endIso);
  return a && b ? `${a} - ${b}` : '';
}

module.exports = {
  cohortDatesFromProgramStart,
  addCalendarMonths,
  isoToDmy,
  zohoBmBatchRangeDmy,
};
