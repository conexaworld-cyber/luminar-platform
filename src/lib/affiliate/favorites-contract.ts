import { z } from "zod";

const id = z.string().regex(/^[1-9][0-9]{0,29}$/);
export const favoriteIdentitySchema = z.object({ shopId: id, itemId: id }).strict();
export const favoriteChangeSchema = favoriteIdentitySchema.extend({
  workspaceId: z.string().uuid(), saved: z.boolean()
}).strict();
export const favoriteRowsSchema = z.array(z.object({
  shop_id: id, item_id: id, created_at: z.string().datetime({ offset: true })
}).strict()).max(20);

export type FavoriteRow = z.infer<typeof favoriteRowsSchema>[number];
export type FavoritesListResult =
  | { status: "success"; workspaceId: string; rows: FavoriteRow[] }
  | { status: "error"; message: string };
export type FavoriteChangeResult =
  | { status: "success"; saved: boolean }
  | { status: "error"; message: string };
