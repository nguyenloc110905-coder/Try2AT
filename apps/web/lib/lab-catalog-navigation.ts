const FILTERS = ['q', 'tab', 'difficulty', 'status', 'topic'];

export function catalogFilterQuery(raw: string): string {
  const supplied = new URLSearchParams(raw);
  const filters = new URLSearchParams();
  for (const name of FILTERS) {
    const value = supplied.get(name);
    if (value) filters.set(name, value);
  }
  return filters.toString();
}

export function labNavigationQuery(mystery: boolean, catalog: string): string {
  const params = new URLSearchParams();
  if (mystery) params.set('mystery', '1');
  if (catalog) params.set('catalog', catalog);
  const query = params.toString();
  return query ? `?${query}` : '';
}
