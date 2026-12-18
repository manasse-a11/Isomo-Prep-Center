export function createListenTypeDb() {
  const rows = new Map();
  const progress = new Map();
  return {
    rows,
    progress,
    db: {
      from(table) {
        if (table !== 'isomo_activity') throw new Error('Unexpected table ' + table);
        const filters = [];
        const getRows = () => [...rows.values()].filter(row => filters.every(([key, value]) => row[key] === value));
        const query = {
          select: () => query,
          eq: (key, value) => { filters.push([key, value]); return query; },
          order: () => query,
          limit: async count => ({ data: getRows().reverse().slice(0, count) }),
          single: async () => ({ data: getRows()[0] }),
        };
        return query;
      },
      async rpc(name, params) {
        if (name !== 'isomo_record_listen_type') throw new Error('Unexpected function ' + name);
        const { p_id: id, p_user_id: userId, p_score: score, p_details: details, p_created_at: createdAt } = params;
        if (!rows.has(id)) {
          rows.set(id, { id, userId, score, details, createdAt, skill: 'listen-type', activityType: 'skill_practice' });
          progress.set(userId, Math.max(progress.get(userId) ?? 0, score));
        }
        return {};
      },
    },
  };
}
