// Back-office Piklo (hôte de l'application uniquement : le middleware réécrit tout autre hôte vers les sites).
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Piklo — back-office', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-neutral-50 text-neutral-900">{children}</div>;
}
