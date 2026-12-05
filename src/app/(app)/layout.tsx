
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <span
              className="brand-mark"
              aria-hidden="true"
            />
            bAIkilah
          </Link>

          <div className="header-actions">
            <Link href="/new" className="btn btn-light">
              New inspection
            </Link>

            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="container">
        <div className="user-welcome">
          <span className="user-avatar">
            {session.user.name.charAt(0).toUpperCase()}
          </span>

          <div>
            <p className="welcome-label">
              Welcome back
            </p>

            <p className="welcome-name">
              {session.user.name}
            </p>
          </div>
        </div>

        {children}
      </main>
    </>
  );
}
