'use client';

import { CardsView } from '@/components/cards/cards-view';
import { InstallmentsTimeline } from '@/components/cards/installments-timeline';
import { PageTitle3D } from '@/components/three/page-title';

// Cartões em tela própria (antes era uma aba dentro de Contas): fatura,
// compras e parcelas ficam a um toque no menu e na barra do celular.
export default function CardsPage() {
  return (
    <div>
      <div className="mb-6">
        <PageTitle3D kind="cards">Cartões</PageTitle3D>
      </div>
      <CardsView />
      <InstallmentsTimeline />
    </div>
  );
}
