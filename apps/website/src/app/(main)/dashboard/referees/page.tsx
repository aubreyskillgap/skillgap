import { RefereeList } from "./_components/referee-list";
import { SectionCards } from "./_components/section-cards";

export default function RefereesPage() {
  return (
    <div className="@container/main flex flex-col gap-6 md:gap-8">
      <SectionCards />
      <RefereeList />
    </div>
  );
}