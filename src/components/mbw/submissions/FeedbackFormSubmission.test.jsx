// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import FeedbackFormSubmission from './FeedbackFormSubmission';
import { feedbackFormUrl, formBatchLabel } from '../../../utils/feedbackForms';

afterEach(cleanup);
const GOOGLE =
  'https://docs.google.com/forms/d/e/1FAIpQLSdznJWqprFRmTjYOovjixhjC-9rilL4mB0eaK0StjpmYLTlzQ/viewform';
const task = { id: 'lep-day3-feedback', title: 'Feedback for Days 1–2', formUrl: GOOGLE };

describe('a feedback form in the lesson', () => {
  it('shows the form and hands the task in with its address', () => {
    const onSubmit = vi.fn(() => Promise.resolve());
    render(<FeedbackFormSubmission task={task} submission={null} canSubmit onSubmit={onSubmit} />);
    const frame = screen.getByTitle('Feedback for Days 1–2 form');
    expect(frame.getAttribute('src')).toContain('embedded=true');
    const button = screen.getByRole('button', { name: 'I have submitted the form' });
    // The form has only opened: nothing sent yet.
    fireEvent.load(frame);
    expect(button.disabled).toBe(true);
    // The frame loads the form's next page (sent, or the next section).
    fireEvent.load(frame);
    expect(button.disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'I have submitted the form' }));
    expect(onSubmit).toHaveBeenCalledWith({ linkValue: GOOGLE });
  });

  it('turns the button on once the form was opened in a new tab', () => {
    render(<FeedbackFormSubmission task={task} submission={null} canSubmit onSubmit={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'I have submitted the form' });
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByText('Open the form in a new tab'));
    expect(button.disabled).toBe(false);
  });

  it('thanks her once it is in', () => {
    render(
      <FeedbackFormSubmission task={task} submission={{ linkValue: GOOGLE }} canSubmit={false} onSubmit={vi.fn()} />
    );
    expect(screen.getByText('Thank you. Your feedback is in.')).toBeTruthy();
    expect(screen.queryByTitle('Feedback for Days 1–2 form')).toBeNull();
  });
});

describe('prefilling a form', () => {
  it('fills name, city and batch into the Day 1–2 Google form', () => {
    const url = feedbackFormUrl(GOOGLE, {
      displayName: 'Priya Sharma',
      city: 'Pune',
      programAccess: { lep: { day1Date: '2026-11-28' } },
    });
    expect(url).toContain('usp=pp_url');
    expect(url).toContain('entry.1851737840=Priya%20Sharma');
    expect(url).toContain('entry.893030630=Pune');
    expect(url).toContain(`entry.1871340838=${encodeURIComponent('28th Nov 26')}`);
  });

  it('labels batches the way the form does', () => {
    expect(formBatchLabel('2026-11-01')).toBe('1st Nov 26');
    expect(formBatchLabel('2026-11-13')).toBe('13th Nov 26');
  });

  it('passes details to a Zoho survey as variables', () => {
    const url = feedbackFormUrl('https://survey.iamironlady.com/zs/RtDwZ3', { email: 'a@b.co' });
    expect(url).toBe('https://survey.iamironlady.com/zs/RtDwZ3?email=a%40b.co');
  });
});
