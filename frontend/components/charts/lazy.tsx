'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

/*
 * Gráficos (recharts, ~100 kB) baixados depois da tela: os números e as ações
 * aparecem primeiro e o desenho entra no lugar já reservado para ele.
 */

const loading = () => <Skeleton className="h-full w-full rounded-xl" />;

export const YearlyAreaChart = dynamic(() => import('./yearly-area-chart'), { ssr: false, loading });
export const NetWorthAreaChart = dynamic(() => import('./net-worth-area-chart'), { ssr: false, loading });
export const CategoryPieChart = dynamic(() => import('./category-pie-chart'), { ssr: false, loading });
export const RecurringBarChart = dynamic(() => import('./recurring-bar-chart'), { ssr: false, loading });
