'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AccountsView } from '@/components/accounts/accounts-view';

import { PageTitle3D } from '@/components/three/page-title';
function AccountsPageContent() {
  const params = useSearchParams();
  const router = useRouter();
  const toCards = params.get('tab') === 'cards';

  // Cartões viraram uma tela própria (/cards); links antigos com ?tab=cards seguem funcionando
  useEffect(() => {
    if (toCards) router.replace('/cards');
  }, [toCards, router]);

  if (toCards) return null;

  return (
    <div>
      <div className="mb-6"><PageTitle3D kind="accounts">Contas</PageTitle3D></div>
      <AccountsView />
    </div>
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={null}>
      <AccountsPageContent />
    </Suspense>
  );
}
