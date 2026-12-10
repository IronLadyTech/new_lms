// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import TaskBrief from './TaskBrief';
import { getLepStaticTasks } from '../../data/lepStaticTasks';

afterEach(cleanup);
const byId = (id) => getLepStaticTasks().find((t) => t.id === id);

describe('a task brief', () => {
  it('lists all eight Day 2 assignments', () => {
    render(<TaskBrief brief={byId('lep-day2-assignment').brief} />);
    expect(screen.getByText('Day 2 assignments')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('Make 3 powerful requests and get at least one NO.')).toBeTruthy();
  });

  it('bolds **marked** words and lists sub-points', () => {
    render(<TaskBrief brief={byId('lep-day8-preparation').brief} />);
    expect(screen.getByText('Complete your Graduation Report').tagName).toBe('STRONG');
    expect(screen.getByText('B-HAG progress and the breakthroughs').tagName).toBe('STRONG');
  });

  it('renders nothing without items', () => {
    const { container } = render(<TaskBrief brief={null} />);
    expect(container.innerHTML).toBe('');
  });
});
