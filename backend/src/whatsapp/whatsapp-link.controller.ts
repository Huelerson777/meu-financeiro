import { Controller, Delete, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WhatsappLinkService } from './whatsapp-link.service';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users/me/whatsapp')
export class WhatsappLinkController {
  constructor(private readonly linkService: WhatsappLinkService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Gera o código que a pessoa envia do próprio WhatsApp para vincular o número' })
  createCode(@CurrentUser() user: { id: string }) {
    return this.linkService.createCode(user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Desvincula o número de WhatsApp' })
  unlink(@CurrentUser() user: { id: string }) {
    return this.linkService.unlink(user.id);
  }
}
