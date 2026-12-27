import { HubOverview } from "@/components/hub-overview";

// Retain access to advanced tools not yet migrated to the official UI.
// This route is never a login, onboarding or home destination.
export default function AffiliateToolsPage() {
  return <HubOverview hub="affiliate" />;
}
