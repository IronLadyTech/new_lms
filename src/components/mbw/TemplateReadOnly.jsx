import GridTemplateReadOnly from './GridTemplateReadOnly';
import FormTemplateReadOnly from './FormTemplateReadOnly';
import { getFormTemplate } from '../../data/formTemplates/registry';
import DeltaReadOnlyTable from './DeltaReadOnlyTable';
import ErrcReadOnlyTable from './ErrcReadOnlyTable';
import { TEMPLATE_IDS } from '../../data/formTemplates/registry';

const PROMISES_ROWS = [
  ['fullName', 'Full name'],
  ['contactNo', 'Contact no.'],
  ['email', 'Email'],
  ['linkedinUrl', 'LinkedIn profile'],
  ['salaryRange', 'Salary range'],
  ['agreementDate', 'Date'],
];

/* LEP Promises and Agreements, signed in the app or the LMS. */
function PromisesReadOnly({ fields }) {
  return (
    <dl className="promises-readonly">
      {PROMISES_ROWS.filter(([k]) => String(fields[k] || '').trim()).map(([k, label]) => (
        <div key={k}>
          <dt>{label}</dt>
          <dd>{fields[k]}</dd>
        </div>
      ))}
      <div>
        <dt>Agreed</dt>
        <dd>{fields.agreed ? 'Yes' : 'No'}</dd>
      </div>
      {fields.signatureUrl ? (
        <div>
          <dt>Signature</dt>
          <dd>
            <img src={fields.signatureUrl} alt="Signature" className="promises__signature-img" />
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

export default function TemplateReadOnly({ templateData, task }) {
  if (!templateData) return null;

  const templateId = templateData.templateId || task?.templateId;
  const def = getFormTemplate(templateId);

  if (templateId === 'promises-agreement' && templateData.fields) {
    return <PromisesReadOnly fields={templateData.fields} />;
  }

  if (templateData.fields && def?.type === 'fields') {
    return <FormTemplateReadOnly templateId={templateId} fields={templateData.fields} />;
  }

  if (templateData.rows?.length) {
    if (templateId === TEMPLATE_IDS.DELTA) {
      return <DeltaReadOnlyTable rows={templateData.rows} />;
    }
    if (templateId === TEMPLATE_IDS.ERRC) {
      return <ErrcReadOnlyTable rows={templateData.rows} />;
    }
    if (def?.type === 'grid') {
      return <GridTemplateReadOnly templateId={templateId} rows={templateData.rows} />;
    }
  }

  return null;
}
