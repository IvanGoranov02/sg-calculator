import { SiteFooter } from "@/components/brand/SiteFooter";
import { StatusScreen } from "@/components/layout/StatusScreen";

export default function RootNotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-1 items-center">
        <StatusScreen kind="notFound" />
      </div>
      <SiteFooter className="border-t border-border" />
    </div>
  );
}
