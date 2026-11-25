export type CheckpointPhase = 'after-baseline' | 'after-midline';

export function resetCheckpointSkillPhase(progress: Record<string, any>, phase: CheckpointPhase) {
  return {
    ...progress,
    _det_checkpoint_phase: phase,
    _det_checkpoint_skill_attempts: [],
  };
}

/**
 * Count only distinct skill attempts made in the current checkpoint phase.
 * Existing mastery marks from before baseline must not advance a learner.
 */
export function recordCheckpointSkillAttempt(
  progress: Record<string, any>,
  journeyStage: string,
  skillId: string,
  skillIds: string[],
) {
  if (journeyStage !== 'skills' || !skillIds.includes(skillId)) {
    return { progressPatch: {}, nextJourneyStage: null as string | null };
  }

  const phase: CheckpointPhase =
    progress._det_checkpoint_phase === 'after-midline' ? 'after-midline' : 'after-baseline';
  const previous = progress._det_checkpoint_phase === phase &&
    Array.isArray(progress._det_checkpoint_skill_attempts)
      ? progress._det_checkpoint_skill_attempts.filter((id: unknown) => skillIds.includes(String(id)))
      : [];
  const attempts = [...new Set([...previous, skillId])];
  const threshold = phase === 'after-baseline' ? Math.ceil(skillIds.length / 2) : skillIds.length;
  const nextJourneyStage = attempts.length >= threshold
    ? phase === 'after-baseline' ? 'midline' : 'endline'
    : null;

  return {
    progressPatch: {
      _det_checkpoint_phase: phase,
      _det_checkpoint_skill_attempts: attempts,
    },
    nextJourneyStage,
  };
}
