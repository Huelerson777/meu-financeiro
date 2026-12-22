import { Module } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';
import { WhatsappLinkController } from './whatsapp-link.controller';
import { WhatsappLinkService } from './whatsapp-link.service';
import { DigestService } from './digest.service';
import { TransactionsModule } from '../transactions/transactions.module';
import { CategoriesModule } from '../categories/categories.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { ReportsModule } from '../reports/reports.module';

@Module({
  imports: [TransactionsModule, CategoriesModule, DashboardModule, ReportsModule],
  controllers: [WhatsappController, WhatsappLinkController],
  providers: [WhatsappService, WhatsappLinkService, DigestService],
})
export class WhatsappModule {}
