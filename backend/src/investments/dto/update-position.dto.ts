import { ApiPropertyOptional } from '@nestjs/swagger';
import { Indexer } from '@prisma/client';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdatePositionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Ticker B3 — só STOCK/FUND. null limpa' })
  @IsOptional()
  @IsString()
  ticker?: string | null;

  @ApiPropertyOptional({ enum: Indexer })
  @IsOptional()
  @IsEnum(Indexer)
  indexer?: Indexer;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Preço/valor atual manual — categorias sem fonte automática (CRYPTO/REAL_ESTATE/OTHER), ou para sobrescrever' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  currentPrice?: number;

  @ApiPropertyOptional({ description: 'Preço médio pago — corrige o custo/valor investido registrado' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  averagePrice?: number;

  @ApiPropertyOptional({ description: 'Quantidade de cotas/ações/unidades — zere pra marcar a posição como vendida/encerrada' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;
}
