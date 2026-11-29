import { Module } from '@nestjs/common';
import { AuthModule } from 'src/auth/auth.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { TicketController } from './ticket.controller';
import { TicketService } from './ticket.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [TicketController],
  providers: [TicketService],
})
export class TicketModule {}
