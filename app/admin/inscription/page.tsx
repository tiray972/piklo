// Création de compte en libre-service (PIKLO_SELF_SERVE=1) : le client crée son compte puis sa landing en brouillon privé.
import { notFound, redirect } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { selfServeEnabled } from '@/platform/auth/nexus';
import { AdminBar } from '@/platform/brand/Ugm';
import { SignupForm } from '@/platform/admin/client';

export const dynamic = 'force-dynamic';

export default async function Inscription() {
  if (!selfServeEnabled()) notFound();
  const session = await adminSession();
  if (session.operator) redirect('/admin');
  return <><AdminBar /><main className="mx-auto max-w-sm space-y-6 px-4 py-16">
    <div><h1 className="text-2xl font-bold text-ugm-nuit">Créer ma landing page</h1>
      <p className="text-sm text-neutral-600">Créez votre compte, puis votre page : elle reste un brouillon privé, gratuit, jusqu&apos;à ce que vous décidiez de la publier. Le prix s&apos;affiche avant tout paiement.</p></div>
    {session.configured ? <SignupForm /> : <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Authentification non configurée : définir NEXUS_API_URL.</p>}
    <p className="text-sm text-neutral-600">Déjà un compte ? <a className="font-semibold text-ugm-violet underline" href="/admin/connexion">Se connecter</a></p>
  </main></>;
}
