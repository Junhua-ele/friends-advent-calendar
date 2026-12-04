import { LegalDoc } from "./LegalDoc";
import type { SiteConfig } from "../../lib/site-config";

export function PrivacyPage({ content, config }: { route?: unknown; content?: Record<string, any>; config?: SiteConfig }) {
  return <LegalDoc content={content} config={config} currentPath="/privacy/" />;
}
