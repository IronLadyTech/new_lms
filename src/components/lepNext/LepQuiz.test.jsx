// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

afterEach(cleanup);

vi.mock('../../services/quizService', () => ({
  loadQuiz: async () => ({
    title: 'Test Quiz',
    passPercent: 50,
    questions: [
      { q: 'One?', options: ['a', 'b'], answer: 1, explain: 'b is right' },
      { q: 'Two?', options: ['c', 'd'], answer: 0, explain: '' },
    ],
  }),
}));

import LepQuiz from './LepQuiz';

async function answer(choices) {
  for (const c of choices) {
    fireEvent.click(await screen.findByLabelText(c));
    fireEvent.click(screen.getByRole('button', { name: /Next question|See my score/ }));
  }
}

describe('the LEP quiz', () => {
  it('saves the same score line the app saves once she passes', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<LepQuiz quizId="q" onSubmit={onSubmit} />);
    await answer(['b', 'd']);
    fireEvent.click(await screen.findByRole('button', { name: 'Save my score' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ textValue: 'Scored 1 of 2 (50%) on Test Quiz.' })
    );
  });

  it('asks her to try again below the pass mark and shows what she missed', async () => {
    const onSubmit = vi.fn();
    render(<LepQuiz quizId="q" onSubmit={onSubmit} />);
    await answer(['a', 'd']);
    expect(await screen.findByText('Answer: b')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save my score' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('shows a passed quiz as passed until she retakes it', async () => {
    render(<LepQuiz quizId="q" doneText="Scored 2 of 2 (100%) on Test Quiz." onSubmit={() => {}} />);
    expect(await screen.findByText('Quiz passed')).toBeTruthy();
  });
});
