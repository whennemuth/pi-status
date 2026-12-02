/**
 * ICondition: a requirement (what must be satisfied before approval) or a condition of approval (recorded with the
 * decision and shown with the person's PI status), either a picklist entry or free text (A6.2, A6.5).
 *
 * A picklist entry's wording is copied onto the application when used, so editing the picklist later never changes a
 * past requirement or decision.
 */
export interface ICondition {
  text: string;
  /** Taken from the condition picklist (its wording as it was then), rather than typed */
  fromPicklist: boolean;
}

/** The longest condition kept: a sentence or two, not a document */
export const MAX_CONDITION_LENGTH = 500;

/**
 * A condition from what was entered: trimmed, and marked as from the picklist when its wording is an entry's. Empty
 * text gives undefined; text over the limit throws.
 */
export const toCondition = (text: string | undefined, picklist: readonly string[]): ICondition | undefined => {
  const trimmed = (text ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_CONDITION_LENGTH) {
    throw new RangeError(`A condition is at most ${MAX_CONDITION_LENGTH} characters`);
  }
  return { text: trimmed, fromPicklist: picklist.includes(trimmed) };
};

/** Conditions from several entries, the empty ones dropped and repeats kept once */
export const toConditions = (texts: readonly (string | undefined)[], picklist: readonly string[]): ICondition[] => {
  const conditions: ICondition[] = [];
  for (const text of texts) {
    const condition = toCondition(text, picklist);
    if (condition && !conditions.some(c => c.text === condition.text)) conditions.push(condition);
  }
  return conditions;
};
