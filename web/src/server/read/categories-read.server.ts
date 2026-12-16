import { asc, eq } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { categories } from '../db/schema';

export interface ListCategoriesParams {
  userId: string;
}

export interface CategoryReadRow {
  id: string;
  name: string;
  type: string;
  icon: string;
  color: string;
}

// All of one user's categories for the transactions filter select.
// Order is deterministic: type ASC ('expense' < 'income', so spending
// categories group first), then name, then id — the select then
// reads expense-first without client-side regrouping. Every row is
// user-scoped; other users' categories are invisible.
export const listCategories = async (
  db: Db,
  params: ListCategoriesParams
): Promise<CategoryReadRow[]> => {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
      icon: categories.icon,
      color: categories.color
    })
    .from(categories)
    .where(eq(categories.userId, params.userId))
    .orderBy(asc(categories.type), asc(categories.name), asc(categories.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    icon: row.icon,
    color: row.color
  }));
};
