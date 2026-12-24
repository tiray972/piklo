'use client';
// Écran commun « Abonnement et modules », branché sur le relais de Piklo (/api/platform/abonnement).
import React from 'react';
import { api } from './client';
import { SubscriptionPanel, type PanelApi } from './SubscriptionPanel';

const call: PanelApi = async <T,>(path: string, init?: { method?: string; body?: unknown }) => {
  const r = await api<T>(`/api/platform/abonnement?chemin=${encodeURIComponent(path)}`, init);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
const LINKS = { crm: 'https://crm-xi-amber.vercel.app', booking: 'https://simply-meet.vercel.app', newsletter: 'https://mailer-nexus.vercel.app', site_builder: '/admin' };

export function SubscriptionScreen({ workspaceId }: { workspaceId: string }) {
  return <SubscriptionPanel api={call} workspaceId={workspaceId} links={LINKS} accent="#8a34c1" hideTitle />;
}
