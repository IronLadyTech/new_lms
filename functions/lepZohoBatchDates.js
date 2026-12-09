/**
 * Zoho LEP cohort dates: batch start is Day 1 Saturday; end is +1 calendar month.
 * CRM LEP_Batch, LEP_Reg_Date, and LEP_End_Date follow this range.
 */

function parseIso(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

function toIso(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addCalendarDays(iso, days) {
  const d = parseIso(iso);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

function addOneCalendarMonth(iso) {
  const d = parseIso(iso);
  if (!d) return '';
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 1);
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return toIso(d);
}

/** Cohort / LEP_Reg_Date start = Day 1 Saturday (not orientation Wednesday). */
function cohortStartFromDay1(day1Iso) {
  const day1 = String(day1Iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day1)) return '';
  return day1;
}

/** @deprecated alias — same as cohortStartFromDay1 (Saturday). */
function cohortStartWednesdayFromDay1(day1Iso) {
  return cohortStartFromDay1(day1Iso);
}

function cohortDatesFromDay1(day1Iso) {
  const start = cohortStartFromDay1(day1Iso);
  if (!start) return { start: '', end: '' };
  const end = addOneCalendarMonth(start);
  return { start, end };
}

function isoToDmy(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-');
  if (!y || !m || !d) return '';
  return `${d}/${m}/${y}`;
}

/** Zoho `LEP_Batch` text (dd/mm/yyyy - dd/mm/yyyy). */
function zohoLepBatchRangeDmy(startIso, endIso) {
  const a = isoToDmy(startIso);
  const b = isoToDmy(endIso);
  return a && b ? `${a} - ${b}` : '';
}

/** Day 1 Saturday from the first date in a Zoho LEP_Batch range (legacy Wed/Thu starts still map to Sat). */
function day1FromLepBatchRange(raw) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-/i.exec(String(raw || '').trim());
  if (!m) return '';
  const iso = `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  const d = parseIso(iso);
  if (!d) return '';
  const dow = d.getUTCDay();
  if (dow === 6) return iso;
  if (dow === 4) return addCalendarDays(iso, 2);
  let add = (6 - dow + 7) % 7;
  if (add === 0 && dow !== 6) add = 7;
  return add ? addCalendarDays(iso, add) : iso;
}

module.exports = {
  cohortStartFromDay1,
  cohortStartWednesdayFromDay1,
  cohortDatesFromDay1,
  addOneCalendarMonth,
  addCalendarDays,
  isoToDmy,
  zohoLepBatchRangeDmy,
  day1FromLepBatchRange,
};
