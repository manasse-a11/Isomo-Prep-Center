export type CheckpointPhase = 'after-baseline' | 'after-midline';
export function resetCheckpointSkillPhase(progress: Record<string, any>, phase: CheckpointPhase): Record<string, any>;
export function recordCheckpointSkillAttempt(progress: Record<string, any>, journeyStage: string, skillId: string, skillIds: string[]): { progressPatch: Record<string, any>; nextJourneyStage: string | null };
