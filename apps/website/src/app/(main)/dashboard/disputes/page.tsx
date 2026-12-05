import { SectionCards } from "./_components/section-cards";
import { DisputeList } from "./_components/dispute-list";

export default function DisputesPage() {
  return (
    <div className="@container/main flex flex-col gap-4 md:gap-6">
      <SectionCards />
      <DisputeList />
    </div>
  );
}