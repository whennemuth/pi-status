/**
 * The online application form, as a versioned definition, following the paper Principal Investigator Status Request
 * form (docs/PI-Status-Request-Form.pdf). Each application keeps the version it was prepared under, so old applications
 * stay readable when the form changes: add a new version rather than editing one in use.
 *
 * The page renders the form, and the read-only view of an application, from this definition, showing only the sections
 * and fields that apply to the applicant's category and approval type.
 */
import { ApprovalType, Category } from './Application';
import { isIsoDate } from './Durations';

export type FieldType = 'text' | 'email' | 'date' | 'number' | 'textarea' | 'yes-no' | 'yes-no-na' | 'choice';

/** When a section or field applies; absent: always */
export type Condition = { categories?: Category[]; notCategories?: Category[]; approvalType?: ApprovalType };

export type FieldDefinition = {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  help?: string;
  options?: { value: string; label: string }[];
  /** Filled from the person's records; shown read-only */
  prefilled?: boolean;
  showWhen?: Condition;
  /** The answer that tells reviewers a criterion isn't met (not a reason the form can't be submitted) */
  concern?: 'yes' | 'no';
};

export type SectionDefinition = {
  id: string;
  title: string;
  description?: string;
  fields: FieldDefinition[];
  showWhen?: Condition;
};

export type FormDefinition = { version: number; sections: SectionDefinition[] };

const ONE_TIME_ONLY: Category[] = ['postdoc', 'lecturer'];

export const FORM_V1: FormDefinition = {
  version: 1,
  sections: [
    {
      id: 'applicant',
      title: 'Section 1: Applicant information',
      fields: [
        { id: 'applicantName', label: 'Applicant name', type: 'text', prefilled: true },
        { id: 'applicantEmail', label: 'Applicant email', type: 'email', prefilled: true },
        { id: 'title', label: 'Title or role', type: 'text', prefilled: true },
        { id: 'school', label: 'College/School', type: 'text', prefilled: true },
        { id: 'department', label: 'Department/Center', type: 'text', prefilled: true },
        { id: 'supervisorName', label: 'Supervisor/Mentor name', type: 'text', required: true },
        { id: 'supervisorEmail', label: 'Supervisor/Mentor email', type: 'email', required: true },
        {
          id: 'approvalType', label: 'Approval requested', type: 'choice', required: true,
          help: 'Blanket status is not available to postdocs or lecturers.',
          options: [
            { value: 'blanket', label: 'Blanket status (five years)' },
            { value: 'one-time', label: 'One-time PI status for this project' }
          ]
        },
        { id: 'projectTitle', label: 'Project title', type: 'text', required: true, showWhen: { approvalType: 'one-time' } },
        { id: 'sponsor', label: 'Sponsor', type: 'text', showWhen: { approvalType: 'one-time' } },
        { id: 'proposalNumber', label: 'Proposal number, if known', type: 'text', showWhen: { approvalType: 'one-time' } },
        { id: 'projectEndDate', label: 'Project end date (PI status ends then)', type: 'date', required: true, showWhen: { approvalType: 'one-time' } },
        {
          id: 'deadline', label: 'Proposal Summary Form date', type: 'date',
          help: 'Applications are due a month before it; the app warns when it is closer.'
        }
      ]
    },
    {
      id: 'criteria',
      title: 'Section 2: PI criteria checklist',
      description: 'These are largely the department\'s statements.',
      fields: [
        { id: 'c1', label: 'The applicant is a paid, full-time employee, and the employment is expected to continue for the life of the project.', type: 'yes-no', required: true, concern: 'no' },
        { id: 'c2', label: 'The applicant will be involved in the project in a significant manner; primary responsibility won\'t be delegated to anyone not qualified and approved as PI.', type: 'yes-no', required: true, concern: 'no' },
        { id: 'c3', label: 'The grant or department will provide sufficient resources (equipment, space, personnel).', type: 'yes-no', required: true, concern: 'no' },
        { id: 'c4', label: 'For each graduate student on the project, a qualified faculty member has been identified to oversee their research.', type: 'yes-no-na', required: true, concern: 'no' }
      ]
    },
    {
      id: 'category-details',
      title: 'Category details',
      description: 'What the policy asks of this category.',
      fields: [
        { id: 'percentTime', label: 'Percent time at BU', type: 'number', showWhen: { categories: ['faculty-under-50'] } },
        { id: 'fullRightsElsewhere', label: 'Permanent (50% or more) employee of, or holding full PI rights at, another institution', type: 'yes-no', required: true, concern: 'yes', showWhen: { categories: ['faculty-under-50'] } },
        { id: 'extensionApproved', label: 'Date the extension of service was approved by the Provost', type: 'date', required: true, showWhen: { categories: ['emeriti'] } },
        { id: 'appointmentStart', label: 'Appointment start date', type: 'date', required: true, showWhen: { categories: ['future-faculty'] } },
        { id: 'appointmentApproved', label: 'The appointment has been approved by the Provost', type: 'yes-no', required: true, concern: 'no', showWhen: { categories: ['future-faculty'] } }
      ],
      showWhen: { categories: ['faculty-under-50', 'emeriti', 'future-faculty'] }
    },
    {
      id: 'postdoc',
      title: 'Section 3: Postdocs only',
      showWhen: { categories: ['postdoc'] },
      fields: [
        { id: 'hireDate', label: 'Applicant hire date', type: 'date', required: true },
        { id: 'endDate', label: 'Applicant end date', type: 'date', required: true },
        { id: 'reappointmentPlan', label: 'If the appointment ends before the award, the plans for reappointment and the funding available (or: the award fully covers the salary)', type: 'textarea' },
        { id: 'p1', label: 'The award is small in scope (under $250k direct costs).', type: 'yes-no', required: true, concern: 'no' },
        { id: 'p2', label: 'The award does not require direct supervision of research personnel or student progress.', type: 'yes-no', required: true, concern: 'no' },
        { id: 'p3', label: 'The postdoc will receive mentoring from the faculty member supervising their appointment and sponsoring this request.', type: 'yes-no', required: true, concern: 'no' }
      ]
    },
    {
      id: 'admin-staff',
      title: 'Section 4: Administrative staff only',
      showWhen: { categories: ['admin-staff'] },
      fields: [
        { id: 'a1', label: 'The proposed research meets a programmatic need of the University and is well aligned with the individual\'s job responsibilities.', type: 'yes-no', required: true, concern: 'no' }
      ]
    }
  ]
};

/** The form versions, by number */
export const FORMS: Record<number, FormDefinition> = { 1: FORM_V1 };

export const CURRENT_FORM = FORM_V1;

/** Whether a condition holds for this category and approval type */
export const applies = (condition: Condition | undefined, category?: Category, approvalType?: string): boolean => {
  if (!condition) return true;
  if (condition.categories && (!category || !condition.categories.includes(category))) return false;
  if (condition.notCategories && category && condition.notCategories.includes(category)) return false;
  if (condition.approvalType && condition.approvalType !== approvalType) return false;
  return true;
};

/** Whether blanket status may be requested for this category */
export const blanketAllowed = (category?: Category): boolean => !category || !ONE_TIME_ONLY.includes(category);

/** Every field of a form, by id */
export const fieldsOf = (form: FormDefinition): Map<string, FieldDefinition> =>
  new Map(form.sections.flatMap(section => section.fields).map(field => [field.id, field]));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The longest answer kept */
export const MAX_ANSWER_LENGTH = 4000;

/** Why an answer isn't valid for its field, or undefined when it is (an empty answer is valid: see missingFields) */
export const answerProblem = (field: FieldDefinition, value: string): string | undefined => {
  if (value === '') return undefined;
  if (value.length > MAX_ANSWER_LENGTH) return `${field.label}: at most ${MAX_ANSWER_LENGTH} characters`;
  switch (field.type) {
    case 'email': return EMAIL.test(value) ? undefined : `${field.label}: not an email address`;
    case 'date': return isIsoDate(value) ? undefined : `${field.label}: not a date`;
    case 'number': {
      const n = Number(value);
      return value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100 ? undefined : `${field.label}: a number from 0 to 100`;
    }
    case 'yes-no': return ['yes', 'no'].includes(value) ? undefined : `${field.label}: yes or no`;
    case 'yes-no-na': return ['yes', 'no', 'na'].includes(value) ? undefined : `${field.label}: yes, no or not applicable`;
    case 'choice': return field.options?.some(o => o.value === value) ? undefined : `${field.label}: not one of the choices`;
    default: return undefined;
  }
};

/** Answers that aren't valid: a field the form doesn't have, or a value its field doesn't accept */
export const invalidAnswers = (form: FormDefinition, answers: Record<string, string>): string[] => {
  const fields = fieldsOf(form);
  return Object.entries(answers).flatMap(([id, value]) => {
    const field = fields.get(id);
    if (!field) return [`The form has no field "${id}"`];
    if (typeof value !== 'string') return [`${field.label}: must be text`];
    const problem = answerProblem(field, value);
    return problem ? [problem] : [];
  });
};

/**
 * The criteria, among those that apply, whose answer says they aren't met: not a reason the form can't be submitted
 * (the department is stating them, and the reviewers judge), but shown to the reviewers
 */
export const answersOfConcern = (form: FormDefinition, category: Category | undefined, answers: Record<string, string>): string[] =>
  form.sections
    .filter(section => applies(section.showWhen, category, answers.approvalType))
    .flatMap(section => section.fields)
    .filter(field => field.concern && applies(field.showWhen, category, answers.approvalType) && answers[field.id] === field.concern)
    .map(field => `${field.label} (answered ${field.concern === 'no' ? 'no' : 'yes'})`);

/** The required fields that apply and are empty: what stops the form from being complete */
export const missingFields = (form: FormDefinition, category: Category | undefined, answers: Record<string, string>): string[] =>
  form.sections
    .filter(section => applies(section.showWhen, category, answers.approvalType))
    .flatMap(section => section.fields)
    .filter(field => field.required && !field.prefilled && applies(field.showWhen, category, answers.approvalType))
    .filter(field => !answers[field.id] || !answers[field.id].trim())
    .map(field => field.label);
