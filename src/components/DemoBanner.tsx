import { DemoIsland } from "@/components/DemoIsland";
import { demoSite } from "@/lib/demo-site";

export function DemoBanner() {
  return demoSite() ? <DemoIsland /> : null;
}
