/**
 * Vaalikone (election compass) question and answer types.
 *
 * Captures a candidate's response to a vaalikone question,
 * preserving the question context for AI grilling.
 */

/** A single vaalikone question with the candidate's answer. */
export interface VaalikoneAnswer {
  /** The full text of the question as posed in the vaalikone. */
  questionText: string;

  /**
   * The candidate's selected answer.
   * May be a numeric scale value (e.g. 1–5), a label
   * ("Täysin samaa mieltä"), or a multiple-choice option.
   */
  answer: string | number;

  /** Optional freeform justification or explanation from the candidate. */
  justification?: string;
}
