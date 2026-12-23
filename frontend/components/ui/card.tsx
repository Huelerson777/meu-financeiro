import { HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/utils/cn';

export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-tilt=""
      // "vidro" semitransparente: o fundo 3D aparece de leve por trás. Sem
      // backdrop-blur de propósito — ele (assim como transform) prenderia os
      // modais `fixed` que moram dentro dos cards.
      className={cn(
        'relative rounded-[1.75rem] bg-card/90 text-card-foreground ring-1 ring-border/50 dark:bg-card/[0.86]',
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = 'Card';

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col gap-1 p-5 pb-2 sm:p-6 sm:pb-2', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('font-display text-[0.95rem] font-semibold tracking-tight text-foreground', className)} {...props} />
  ),
);
CardTitle.displayName = 'CardTitle';

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn('p-5 pt-2 sm:p-6 sm:pt-2', className)} {...props} />,
);
CardContent.displayName = 'CardContent';
