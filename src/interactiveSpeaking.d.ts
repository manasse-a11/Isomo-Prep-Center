export interface SpeakingEvaluation {
  score: number;
  criteria?: Record<string, number>;
  strengths?: string[];
  improvements?: string[];
  feedback?: string;
  followUpQuestion?: string;
}
export function interactiveSpeakingPrompt(turn: number, responses?: string[]): string;
export function interactiveSpeakingFollowUp(turn: number, evaluation: SpeakingEvaluation | null | undefined, responses?: string[]): string;
export function buildInteractiveSpeakingSummary(evaluations: SpeakingEvaluation[]): Required<Pick<SpeakingEvaluation, 'score' | 'criteria' | 'strengths' | 'improvements' | 'feedback'>>;
