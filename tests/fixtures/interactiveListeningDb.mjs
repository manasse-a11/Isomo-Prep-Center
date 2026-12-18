export function createInteractiveListeningDb() {
  const rows = new Map();
  const db = {
    from(table) {
      if (table !== 'isomo_interactive_listening') throw new Error('Unexpected table ' + table);
      let projection, patch, size = Infinity;
      const equal = [];
      const finish = () => {
        const result = [...rows.values()].filter(item => equal.every(([column, value]) => item[column] === value))
          .slice(0, size).map(item => {
            if (patch) Object.assign(item, patch);
            return Object.fromEntries(projection.split(',').map(key => [key, item[key]]));
          });
        return { data: structuredClone(result), error: null };
      };
      return {
        select(columns) { projection = columns; return this; },
        eq(column, value) { equal.push([column, value]); return this; },
        order() { return this; },
        limit(limit) { size = limit; return this; },
        update(values) { patch = values; return this; },
        then(resolve, reject) { return Promise.resolve().then(finish).then(resolve, reject); },
        async maybeSingle() { return { data: finish().data[0] || null }; },
        async single() { return { data: finish().data[0] }; },
        async upsert(values) {
          if (!rows.has(values.id)) rows.set(values.id, {
            ...values, revision: 0, heard: [], selections: {}, started_at: Date.now(), updated_at: Date.now(),
            comprehension_score: null, completed_at: null, recording_seconds: null,
            summary_started_at: null, summary_feedback: null, assessment_started_at: null,
          });
          return {};
        },
      };
    },
  };
  return { db, rows };
}
