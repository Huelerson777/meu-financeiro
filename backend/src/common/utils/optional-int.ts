import { BadRequestException } from '@nestjs/common';

/**
 * Número inteiro opcional vindo da URL, sempre com mínimo e máximo. Sem teto,
 * um `?months=1000000000` prendia o processo inteiro num laço.
 */
export function optionalInt(name: string, value: string | undefined, min: number, max: number): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : NaN;
  if (!(parsed >= min && parsed <= max)) {
    throw new BadRequestException(`${name} deve ser um número entre ${min} e ${max}`);
  }
  return parsed;
}
