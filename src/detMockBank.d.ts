export interface AdaptiveMockItem {
  id: string;
  type: string;
  area: string;
  difficulty: number;
  source: string;
  q: string;
  opts?: string[];
  a?: number | number[];
  expected?: string;
  audio?: string;
  imageUrl?: string;
  imageAlt?: string;
  followUpPrompt?: string;
  open?: boolean;
  seconds: number;
}
export const DET_MOCK_TASK_TYPES: readonly string[];
export function buildAdaptiveMockBank(topics: string[], count?: number): AdaptiveMockItem[];
