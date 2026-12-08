'use client';

import { MotionClassSync } from '@/stores/motion-store';

/** Mantém a classe .reduce-motion do <html> em dia em todas as telas (app, login e apresentação). */
export function MotionSync() {
  return <MotionClassSync />;
}
