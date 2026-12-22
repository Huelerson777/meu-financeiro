import { api } from './api';
import { DashboardSummary } from '@/types';

export const dashboardService = {
  // ITEM 4 — passa month/year como query params
  getSummary: (params?: { month?: number; year?: number }) =>
    api
      .get<{ data: DashboardSummary }>('/dashboard/summary', { params })
      .then((r) => r.data.data),

  // ITEM 7 — busca despesas por categoria com nome/cor
  getExpensesByCategory: (params?: { month?: number; year?: number }) =>
    api
      .get<{ data: CategoryExpense[] }>('/dashboard/expenses-by-category', { params })
      .then((r) => r.data.data),

  getUncategorizedExpenses: (params?: { month?: number; year?: number }) =>
    api
      .get<{ data: UncategorizedExpenses }>('/dashboard/uncategorized-expenses', { params })
      .then((r) => r.data.data),

  getUpcomingBills: () =>
    api.get('/dashboard/upcoming-bills').then((r) => r.data.data),

  getPaymentsStatus: (params?: { month?: number; year?: number }) =>
    api
      .get<{ data: PaymentsStatus }>('/dashboard/payments-status', { params })
      .then((r) => r.data.data),

  getNetWorthTrend: (months?: number) =>
    api
      .get<{ data: NetWorthPoint[] }>('/dashboard/net-worth-trend', { params: { months } })
      .then((r) => r.data.data),

  getGoalsSummary: () =>
    api.get<{ data: GoalsSummary }>('/dashboard/goals-summary').then((r) => r.data.data),
};

export interface NetWorthPoint {
  key: string;
  month: string;
  netWorth: number;
}

export interface GoalsSummaryItem {
  id: string;
  name: string;
  currentAmount: number;
  targetAmount: number;
  progress: number;
  deadline: string | null;
}

export interface GoalsSummary {
  /** Metas em andamento (as concluídas não entram na lista nem nos totais). */
  count: number;
  /** Metas já concluídas (guardado ≥ alvo); continuam na tela de Metas. */
  completedCount: number;
  totalTarget: number;
  totalCurrent: number;
  overallProgress: number;
  goals: GoalsSummaryItem[];
}

export interface PaymentsStatusItem {
  id: string;
  kind: 'transaction' | 'installment';
  /** Lançamento gerado por uma conta fixa: pode ser pulado só neste mês. */
  isRecurring?: boolean;
  type: 'INCOME' | 'EXPENSE';
  description: string;
  amount: number;
  dueDate: string;
  source: string;
  /** Conta do lançamento, ou a conta vinculada ao cartão (parcela). */
  accountId?: string | null;
  category: { name: string; color: string } | null;
  isOverdue: boolean;
}

export interface PaymentsStatus {
  paidExpenseTotal: number;
  paidIncomeTotal: number;
  openExpenseTotal: number;
  openIncomeTotal: number;
  openItems: PaymentsStatusItem[];
  /** Só no mês atual: o que ficou em aberto de meses anteriores (fora dos totais acima). */
  previousOpenItems?: PaymentsStatusItem[];
}

export interface UncategorizedExpenseItem {
  id: string;
  /** Compra à qual a categoria é aplicada (em parcelas de cartão, é a compra inteira). */
  transactionId: string;
  kind: 'transaction' | 'installment';
  description: string;
  amount: number;
  date: string;
  source: string;
}

export interface UncategorizedExpenses {
  total: number;
  items: UncategorizedExpenseItem[];
}

export interface CategoryExpense {
  categoryId: string | null;
  name: string;
  color: string;
  icon: string;
  total: number;
}
