// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

const uploadFile = vi.fn();
vi.mock('./submissionProgramConfig', () => ({
  getSubmissionProgramConfig: () => ({ storageEnabled: true, uploadFile }),
}));
vi.mock('./TaskTemplateDownloads', () => ({ default: () => null }));

import FileUpload from './FileUpload';

afterEach(() => {
  cleanup();
  uploadFile.mockReset();
});

const task = {
  id: 'lep-day8-preparation',
  multipleFiles: true,
  accept: '.pdf,.ppt,.pptx,.doc,.docx',
  uploadPickLabel: 'Choose your deck and Graduation Report',
  uploadSubmitLabel: 'Upload graduation files',
};
const fileOf = (name) => new File(['x'], name, { type: 'application/octet-stream' });

describe('graduation deck and report on one task', () => {
  it('uploads both and keeps both on the submission', async () => {
    uploadFile
      .mockResolvedValueOnce({ url: 'https://f/deck', fileName: 'deck.pptx', path: 'p/deck' })
      .mockResolvedValueOnce({ url: 'https://f/report', fileName: 'report.docx', path: 'p/report' });
    const onSubmit = vi.fn(() => Promise.resolve());
    render(<FileUpload task={task} submission={null} canSubmit userId="u" onSubmit={onSubmit} program="lep" />);

    fireEvent.change(screen.getByLabelText('Choose your deck and Graduation Report'), {
      target: { files: [fileOf('deck.pptx'), fileOf('report.docx')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Upload graduation files' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.files.map((f) => f.name)).toEqual(['deck.pptx', 'report.docx']);
    expect(sent.fileUrl).toBe('https://f/report');
  });

  it('adds to what is already there instead of replacing it', async () => {
    uploadFile.mockResolvedValueOnce({ url: 'https://f/report', fileName: 'report.docx' });
    const onSubmit = vi.fn(() => Promise.resolve());
    const before = { fileUrl: 'https://f/deck', fileName: 'deck.pptx', files: [{ url: 'https://f/deck', name: 'deck.pptx' }] };
    render(<FileUpload task={task} submission={before} canSubmit userId="u" onSubmit={onSubmit} program="lep" />);
    expect(screen.getByText('deck.pptx')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Choose your deck and Graduation Report'), {
      target: { files: [fileOf('report.docx')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Upload graduation files' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].files.map((f) => f.name)).toEqual(['deck.pptx', 'report.docx']);
  });
});
