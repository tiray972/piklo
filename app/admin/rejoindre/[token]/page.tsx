// Invitation d'une agence (lien à usage unique, 14 jours) : le client se connecte ou crée son compte, choisit son
// espace et accepte. Transfert : la page passe dans son espace, puis « Payer et publier ».
import { adminSession, workspacesOf } from '@/platform/auth/session';
import { getStore } from '@/platform/server';
import { inviteByToken } from '@/platform/core/spaces';
import { AdminBar } from '@/platform/brand/Ugm';
import { LoginForm, LogoutButton, SignupForm } from '@/platform/admin/client';
import { AcceptInvite } from '@/platform/admin/SpacesPanels';

export const dynamic = 'force-dynamic';

const STATES: Record<string, string> = {
  accepted: 'Cette invitation a déjà été acceptée. Connectez-vous pour retrouver votre espace.',
  canceled: 'Cette invitation a été annulée par l\'agence. Demandez-lui un nouveau lien.',
  expired: 'Cette invitation a expiré. Demandez un nouveau lien à votre agence.',
};

export default async function Rejoindre(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const invite = await inviteByToken(getStore(), token);
  const here = `/admin/rejoindre/${token}`;
  const shell = (children: React.ReactNode) => <><AdminBar agency={invite?.agencyWorkspaceId} /><main className="mx-auto max-w-xl space-y-6 px-4 py-12">{children}</main></>;
  if (!invite) return shell(<><h1 className="text-2xl font-bold text-ugm-nuit">Lien invalide</h1><p className="text-sm text-neutral-600">Vérifiez le lien reçu ou demandez-en un nouveau à votre agence.</p></>);
  if (invite.status !== 'pending') return shell(<><h1 className="text-2xl font-bold text-ugm-nuit">Invitation de {invite.agencyName}</h1><p className="text-sm text-neutral-700">{STATES[invite.status]}</p><a className="text-sm font-semibold text-ugm-violet underline" href="/admin/connexion">Se connecter</a></>);
  const transfer = invite.kind === 'transfer';
  const session = await adminSession();
  const intro = <div className="space-y-2">
    <h1 className="text-2xl font-bold text-ugm-nuit">{transfer ? `${invite.agencyName} vous confie votre page « ${invite.siteName} »` : `${invite.agencyName} vous invite sur Piklo`}</h1>
    <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
      {transfer && <li>La page passe dans <strong>votre</strong> espace : vous en êtes propriétaire, même si vous changez d&apos;agence plus tard.</li>}
      {transfer && <li>Elle reste privée jusqu&apos;à ce que vous la publiiez : le prix s&apos;affiche avant tout paiement.</li>}
      <li>{invite.agencyName} garde l&apos;accès « {invite.permissionLabel} » à vos pages ; vous pouvez le changer ou le retirer à tout moment.</li>
      <li>Les paiements et les noms de domaine restent validés par vous seul.</li>
    </ul>
  </div>;
  if (!session.configured) return shell(<>{intro}<p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Authentification non configurée : définir NEXUS_API_URL.</p></>);
  if (!session.token) return shell(<>{intro}
    <div className="grid gap-6 sm:grid-cols-2">
      <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5"><h2 className="font-semibold">Nouveau ? Créez votre compte</h2><SignupForm invite={token} next={here} /></section>
      <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5"><h2 className="font-semibold">Déjà un compte ?</h2><LoginForm next={here} invitation /></section>
    </div></>);
  // Espaces du compte (tous, y compris ceux qui n'ont pas encore accès à Piklo), sauf celui de l'agence qui invite.
  const all = (await workspacesOf(session.token, { all: true })).filter((w) => w.id !== invite.agencyWorkspaceId);
  const current = session.operator?.workspaceId;
  const workspaces = [...all.filter((w) => w.id === current), ...all.filter((w) => w.id !== current)];
  return shell(<>{intro}
    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      {workspaces.length ? <AcceptInvite token={token} workspaces={workspaces} transfer={transfer} />
        : <p className="text-sm text-neutral-700">Ce compte n&apos;a pas d&apos;espace client (seulement celui de l&apos;agence). Déconnectez-vous puis créez votre compte avec ce même lien.</p>}
    </section>
    <div className="flex items-center gap-3 text-sm text-neutral-600"><span>Ce n&apos;est pas vous ?</span><LogoutButton /></div>
  </>);
}
