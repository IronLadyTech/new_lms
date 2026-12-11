import { describe, it, expect } from 'vitest';
import { keepWatchLesson } from './lepService';
import { getLepStaticTasks } from '../data/lepStaticTasks';

describe('the shared catalogue cannot turn a watch lesson back into a checklist', () => {
  const principles = getLepStaticTasks().find((t) => t.id === 'lep-day3-27-principles');

  it('keeps the watch type and minimum over the Firestore checklist', () => {
    const remote = { id: principles.id, type: 'checklist', requiresWatch: false, checklistItems: ['I have watched'], title: 'From Firestore' };
    const merged = keepWatchLesson(principles, { ...principles, ...remote });
    expect(merged.type).toBe(principles.type);
    expect(merged.minWatchSeconds).toBe(600);
    expect(merged.requiresWatch).toBe(true);
    expect(merged.checklistItems).toBeUndefined();
    expect(merged.title).toBe('From Firestore');
  });

  it('leaves every other lesson as Firestore has it', () => {
    const other = { id: 'x', type: 'checklist', checklistItems: ['a'] };
    expect(keepWatchLesson({ id: 'x', type: 'text' }, other)).toBe(other);
    expect(keepWatchLesson(undefined, other)).toBe(other);
  });
});
