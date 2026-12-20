import { AffiliateContentStudio } from "@/components/affiliate/content-studio";
import { studioProductName } from "@/lib/affiliate/garimpo-selection";

export default async function AffiliateContentStudioRoute({ searchParams }: {
  searchParams: Promise<{ produto?: string | string[] }>;
}) {
  const product = studioProductName((await searchParams).produto);
  return <AffiliateContentStudio key={product} initialProductName={product} />;
}
