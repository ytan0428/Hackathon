import Link from "next/link";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            bAIkilah
          </Link>
          <Link href="/new" className="btn btn-light">
            New inspection
          </Link>
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );
}
