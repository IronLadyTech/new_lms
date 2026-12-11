import { describe, it, expect } from 'vitest';
import { missingPromisesFields, promisesFormFrom } from './PromisesAgreementForm';

describe('Promises and Agreements', () => {
  it('reads a form signed in the app (form) or in the LMS (templateData.fields)', () => {
    expect(promisesFormFrom({ form: { fullName: 'A' } }).fullName).toBe('A');
    expect(promisesFormFrom({ templateData: { fields: { email: 'x@y' } } }).email).toBe('x@y');
  });

  it('asks for what the app asks for, in the same order', () => {
    expect(missingPromisesFields(promisesFormFrom(null))).toEqual([
      'Full name',
      'Contact no.',
      'Email',
      'Date',
      'Your signature',
      'Tick that you have read the Promises and Agreements and agree',
    ]);
    const done = {
      fullName: 'A', contactNo: '1', email: 'a@b', agreementDate: '2026-12-11', signatureUrl: 'https://x', agreed: true,
    };
    expect(missingPromisesFields(done)).toEqual([]);
  });
});
