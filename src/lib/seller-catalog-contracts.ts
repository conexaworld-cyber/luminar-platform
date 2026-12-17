import { z } from "zod";
import { getMarketplace, type MarketplaceId } from "./marketplaces";

export const SELLER_PRODUCT_CONDITIONS = ["new", "used", "refurbished"] as const;
export const SELLER_PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const SELLER_LISTING_STATUSES = ["draft", "pending", "published", "paused", "rejected", "ended", "error"] as const;
export const SELLER_LISTING_SYNC_STATUSES = ["not_synced", "queued", "succeeded", "failed"] as const;

const marketplaceKeySchema = z.string().refine((value): value is MarketplaceId => getMarketplace(value) !== undefined, {
  message: "Marketplace não habilitado no catálogo da Luminar."
});
const optionalText = (maxLength: number) => z.string().trim().min(1).max(maxLength).nullable().optional();

export const sellerProductInputSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(10_000).nullable().optional(),
  sku: optionalText(100),
  brand: optionalText(120),
  gtin: z.string().trim().regex(/^([0-9]{8}|[0-9]{12,14})$/, "GTIN deve conter 8, 12, 13 ou 14 dígitos.").nullable().optional(),
  categoryName: optionalText(120),
  itemCondition: z.enum(SELLER_PRODUCT_CONDITIONS).default("new"),
  status: z.enum(SELLER_PRODUCT_STATUSES).default("draft"),
  weightGrams: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  lengthMm: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  widthMm: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  heightMm: z.number().int().min(0).max(2_147_483_647).nullable().optional()
}).strict();

export const sellerProductUpdateInputSchema = sellerProductInputSchema
  .omit({ itemCondition: true, status: true })
  .partial()
  .extend({
    itemCondition: z.enum(SELLER_PRODUCT_CONDITIONS).optional(),
    status: z.enum(SELLER_PRODUCT_STATUSES).optional()
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    { message: "Informe ao menos um campo para atualizar." }
  );

export const sellerMarketplaceListingInputSchema = z.object({
  sellerProductId: z.string().uuid(),
  connectionId: z.string().uuid(),
  marketplaceKey: marketplaceKeySchema,
  externalProductId: optionalText(200),
  externalListingId: optionalText(200),
  listingTitleOverride: z.string().trim().min(2).max(200).nullable().optional(),
  listingDescriptionOverride: z.string().trim().max(10_000).nullable().optional(),
  listingStatus: z.enum(SELLER_LISTING_STATUSES).default("draft"),
  priceAmount: z.number().finite().min(0).multipleOf(0.01).max(999_999_999_999.99).nullable().optional(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  availableQuantity: z.number().int().min(0).max(2_147_483_647).nullable().optional()
}).strict().superRefine((value, context) => {
  const hasPrice = value.priceAmount !== undefined && value.priceAmount !== null;
  const hasCurrency = value.currencyCode !== undefined && value.currencyCode !== null;
  if (hasPrice !== hasCurrency) {
    context.addIssue({ code: "custom", path: ["currencyCode"], message: "Preço e código de moeda devem ser informados juntos." });
  }
});

export type SellerProductInput = z.infer<typeof sellerProductInputSchema>;
export type SellerProductUpdateInput = z.infer<typeof sellerProductUpdateInputSchema>;
export type SellerMarketplaceListingInput = z.infer<typeof sellerMarketplaceListingInputSchema>;
export type SellerProductCondition = (typeof SELLER_PRODUCT_CONDITIONS)[number];
export type SellerProductStatus = (typeof SELLER_PRODUCT_STATUSES)[number];
export type SellerListingStatus = (typeof SELLER_LISTING_STATUSES)[number];
export type SellerListingSyncStatus = (typeof SELLER_LISTING_SYNC_STATUSES)[number];
