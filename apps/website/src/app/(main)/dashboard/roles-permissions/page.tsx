import RolesPermissionsList from "./_components/roles-permissions-list";
import { SectionCards } from "./_components/section-cards";

export default function RolesPermissionsPage() {
  return (
    <div className="@container/main flex flex-col gap-6 md:gap-8">
      <SectionCards />
      <RolesPermissionsList />
    </div>
  );
}
