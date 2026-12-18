import { SellerProductDetailsPage } from "@/components/seller/seller-product-details-page";

export default async function SellerProductDetailsRoute({
  params
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  return <SellerProductDetailsPage productId={productId} />;
}
