const PHOTO_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ac/Students_planting_trees.jpg/960px-Students_planting_trees.jpg';

export const DET_MOCK_TASK_TYPES = Object.freeze([
  'Read and Select',
  'Fill in the Blanks',
  'Read and Complete',
  'Listen and Type',
  'Interactive Reading',
  'Interactive Listening',
  'Write About the Photo',
  'Interactive Writing',
  'Speak About the Photo',
  'Read, Then Speak',
  'Interactive Speaking',
  'Writing Sample',
  'Speaking Sample',
]);

const taskArea = {
  'Read and Select': 'Reading',
  'Fill in the Blanks': 'Reading',
  'Read and Complete': 'Reading',
  'Listen and Type': 'Listening',
  'Interactive Reading': 'Reading',
  'Interactive Listening': 'Listening',
  'Write About the Photo': 'Writing',
  'Interactive Writing': 'Writing',
  'Speak About the Photo': 'Speaking',
  'Read, Then Speak': 'Speaking',
  'Interactive Speaking': 'Speaking',
  'Writing Sample': 'Writing',
  'Speaking Sample': 'Speaking',
};

function buildItem(type, topic, index, difficulty) {
  const id = 'det-family-' + index;
  const base = { id, type, area: taskArea[type], difficulty, source: 'ISOMO original practice · DET task-family sampler' };
  switch (type) {
    case 'Read and Select':
      return { ...base, q: 'Select every real English word.', opts: ['meticulous', 'drandish', 'eloquent', 'plimsy'], a: [0, 2], seconds: 20 };
    case 'Fill in the Blanks':
      return { ...base, q: 'The report offered a comprehens___ explanation of ' + topic + '.', expected: 'ive', seconds: 30 };
    case 'Read and Complete':
      return { ...base, q: 'Complete the unfinished word: Researchers collected evid___ before reaching a conclusion about ' + topic + '.', expected: 'ence', seconds: 45 };
    case 'Listen and Type': {
      const audio = 'Researchers studying ' + topic + ' emphasised the importance of reliable evidence and careful planning.';
      return { ...base, q: 'Listen carefully and type the sentence exactly as you hear it.', audio, expected: audio, seconds: 60 };
    }
    case 'Interactive Reading':
      return { ...base, q: 'A short passage discusses ' + topic + '. Which conclusion is best supported by the evidence?', opts: ['Decisions should consider evidence, context and possible trade-offs.', 'One example proves that every situation is identical.', 'The topic has no effect on communities.', 'Further research is never useful.'], a: 0, seconds: 75 };
    case 'Interactive Listening': {
      const audio = 'Student: I am researching ' + topic + '. Lecturer: Begin with a focused question and use reliable sources. Student: That should make the project easier to manage. Lecturer: Exactly; a clear scope helps you evaluate evidence.';
      return { ...base, q: 'Listen to the conversation, then choose the lecturer’s main recommendation.', audio, opts: ['Choose a focused question and use reliable sources.', 'Avoid evaluating evidence.', 'Expand the project without a plan.', 'Replace research with personal opinion.'], a: 0, seconds: 75 };
    }
    case 'Write About the Photo':
      return { ...base, q: 'Describe the photograph. Include the people, setting, actions and visible details. Avoid inventing details that cannot be seen.', imageUrl: PHOTO_URL, imageAlt: 'Students and a teacher planting a young tree together on school grounds.', open: true, seconds: 60 };
    case 'Interactive Writing':
      return { ...base, q: 'Explain why ' + topic + ' matters. State a clear position and support it with a reason.', followUpPrompt: 'Develop your first response further. Give a specific example and explain one possible limitation or alternative perspective.', open: true, seconds: 300 };
    case 'Speak About the Photo':
      return { ...base, q: 'Describe the people, setting and actions shown in the photograph. Explain what may be happening and why.', imageUrl: PHOTO_URL, imageAlt: 'Students and a teacher planting a young tree together on school grounds.', open: true, seconds: 90 };
    case 'Read, Then Speak':
      return { ...base, q: 'Read the statement: “Communities make stronger decisions when residents have access to reliable information.” Do you agree? Explain your view with an example.', open: true, seconds: 90 };
    case 'Interactive Speaking': {
      const audio = 'What is one practical way people in your community could improve ' + topic + '?';
      return { ...base, q: audio, audio, open: true, seconds: 35 };
    }
    case 'Writing Sample':
      return { ...base, q: 'Discuss an important challenge related to ' + topic + '. Explain your position, support it with examples and consider another perspective.', open: true, seconds: 300 };
    case 'Speaking Sample':
      return { ...base, q: 'Speak about ' + topic + '. Explain why it matters, give a specific example and describe what should happen next.', open: true, seconds: 180 };
    default:
      throw new Error('Unsupported DET mock task type: ' + type);
  }
}

export function buildAdaptiveMockBank(topics, count = 200) {
  if (!Array.isArray(topics) || topics.length === 0) throw new Error('At least one topic is required.');
  if (!Number.isInteger(count) || count < DET_MOCK_TASK_TYPES.length) throw new Error('The bank must contain at least one item for every DET task family.');
  return Array.from({ length: count }, (_, index) => {
    const type = DET_MOCK_TASK_TYPES[index % DET_MOCK_TASK_TYPES.length];
    const topic = topics[index % topics.length];
    const difficulty = 1 + (Math.floor(index / 40) % 5);
    return buildItem(type, topic, index, difficulty);
  });
}
