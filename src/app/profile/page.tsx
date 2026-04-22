import { requireUser } from "@/lib/auth";
import Sidebar from "@/components/Sidebar";
import ProfileForm from "./ProfileForm";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { user, profile } = await requireUser();
  return (
    <div className="app">
      <Sidebar role={profile.role} email={user.email ?? ""} />
      <div className="page-shell">
        <main className="page" style={{ maxWidth: 640 }}>
          <ProfileForm
            email={user.email ?? ""}
            fullName={profile.full_name ?? ""}
            role={profile.role}
          />
        </main>
      </div>
    </div>
  );
}
