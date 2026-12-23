import { create } from 'zustand';
import type { QuickEntry } from '@/utils/quick-entry';

interface QuickCommandState {
  open: boolean;
  setOpen: (open: boolean) => void;
  /**
   * Lançamento escrito na busca rápida, à espera do formulário de Transações.
   * Vai pela memória, e não pela URL: descrição e valor são dados da pessoa.
   */
  draft: QuickEntry | null;
  setDraft: (draft: QuickEntry | null) => void;
}

export const useQuickCommandStore = create<QuickCommandState>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
  draft: null,
  setDraft: (draft) => set({ draft }),
}));
