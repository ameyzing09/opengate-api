export type Paginated<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
};

export function skipFor(page: number, limit: number): number {
  return (page - 1) * limit;
}
