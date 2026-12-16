// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ErrcTableEditor from './ErrcTableEditor';
import { createErrcRows, errcProblem } from '../../../data/errcTemplate';

afterEach(cleanup);

const task = { id: 'bm100-wk4', description: 'Fill your ERRC table.' };

describe('ERRC table', () => {
  it('starts with blank task names she can type, and saves them', async () => {
    const onSave = vi.fn().mockResolvedValue();
    render(<ErrcTableEditor task={task} canSubmit onSave={onSave} />);
    const name = screen.getByLabelText('Task 1 name');
    expect(name.value).toBe('');
    fireEvent.change(name, { target: { value: 'Client calls' } });
    fireEvent.change(screen.getByLabelText(/^Client calls — Reduce$/), { target: { value: 'One a day' } });
    fireEvent.click(screen.getByText('Save submission'));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      templateId: 'errc',
      rows: [{ activity: 'Client calls', Reduce: 'One a day' }, ...createErrcRows(6)],
    });
  });

  it('asks for the missing name instead of saving', () => {
    const onSave = vi.fn();
    render(<ErrcTableEditor task={task} canSubmit onSave={onSave} />);
    fireEvent.change(screen.getByLabelText('Task 2 — Create'), { target: { value: 'x' } });
    fireEvent.click(screen.getByText('Save submission'));
    expect(screen.getByRole('alert').textContent).toBe('Type the task name in row 2.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps the names in an earlier submission', () => {
    const rows = [{ activity: 'Homework', Eliminate: 'a' }];
    render(<ErrcTableEditor task={task} submission={{ templateData: { rows } }} canSubmit onSave={vi.fn()} />);
    expect(screen.getByLabelText('Task 1 name').value).toBe('Homework');
    expect(errcProblem(rows)).toBe('');
  });
});
