// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BM100TaskContent from './BM100TaskContent';
import { SUBMISSION_STATUS, TASK_TYPES } from '../../services/mbwService';

let asset = { url: null, loading: false, reason: 'unavailable' };
vi.mock('../../hooks/useLessonAsset', () => ({ useLessonAsset: () => asset }));
vi.mock('../mbw/WatchGatedVideo', () => ({
  default: ({ videoUrl }) => <div data-testid="player">{videoUrl}</div>,
}));

afterEach(cleanup);

const show = (task, answer) => {
  asset = { url: null, loading: false, reason: 'unavailable', ...answer };
  return render(
    <MemoryRouter>
      <BM100TaskContent
        variant="lesson"
        taskState={{
          task: { title: 'A session', description: 'Do it.', type: TASK_TYPES.TEXT, phase: 'phase-1', ...task },
          submission: null,
          status: SUBMISSION_STATUS.UNLOCKED,
          watched: true,
          canSubmit: true,
          isComplete: false,
          prevTaskId: null,
        }}
        userId="u1"
        onWatchProgress={vi.fn()}
        onWatchComplete={vi.fn()}
        onSubmit={vi.fn()}
        onSaveTemplate={vi.fn()}
        onAddRecurringPost={vi.fn()}
        threshold={0.9}
      />
    </MemoryRouter>
  );
};
const STANDARD = 'https://youtu.be/standard';

describe('the session recording on a 100BM task', () => {
  it('keeps a place for a recording nobody has added yet', () => {
    show({ id: 'bm100-politics-pre', videoUrl: '' });
    expect(screen.getByText(/recording will appear here/i)).toBeTruthy();
    expect(screen.queryByTestId('player')).toBeNull();
  });

  it('plays the standard recording, and the batch’s own once CX adds it', () => {
    show({ id: 'bm100-wk4', videoUrl: STANDARD });
    expect(screen.getByTestId('player').textContent).toBe(STANDARD);
    cleanup();
    show({ id: 'bm100-wk4', videoUrl: STANDARD }, { url: 'https://youtu.be/batch', reason: null });
    expect(screen.getByTestId('player').textContent).toBe('https://youtu.be/batch');
  });

  it('opens a Zoom or Drive recording in a new tab', () => {
    show({ id: 'bm100-politics-pre' }, { url: 'https://us02web.zoom.us/rec/share/abc' });
    expect(screen.getByText('Watch session').getAttribute('href')).toContain('zoom.us');
    expect(screen.queryByTestId('player')).toBeNull();
  });

  it('says nothing while looking, and leaves other programmes as they were', () => {
    show({ id: 'bm100-politics-pre' }, { loading: true });
    expect(screen.queryByText(/recording will appear here/i)).toBeNull();
    cleanup();
    show({ id: 'lep-day1-errc', videoUrl: STANDARD });
    expect(screen.queryByTestId('player')).toBeNull();
    expect(screen.queryByText(/recording will appear here/i)).toBeNull();
  });
});
