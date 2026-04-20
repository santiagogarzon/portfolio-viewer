import { requireUser } from "@/lib/auth";
import NavHeader from "@/components/NavHeader";
import ProfileForm from "./ProfileForm";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { user, profile } = await requireUser();
  return (
    <div>
      <NavHeader role={profile.role} email={user.email ?? ""} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <ProfileForm
          email={user.email ?? ""}
          fullName={profile.full_name ?? ""}
          role={profile.role}
        />
      </main>
    </div>
  );
}
