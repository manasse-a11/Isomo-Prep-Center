/**
 * Fetch every row from a paginated data source without silently truncating it.
 * fetchPage(offset, pageSize) returns { data, error }.
 */
export async function fetchAllPages(fetchPage, pageSize = 1000) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error("pageSize must be a positive integer");
  const all = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await fetchPage(offset, pageSize);
    if (error) throw error;
    const page = data || [];
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}
