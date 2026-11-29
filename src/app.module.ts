import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { PrismaModule } from './prisma/prisma.module';
import { EmailVerificationService } from './email-verification/email-verification.service';
import { EmailVerificationModule } from './email-verification/email-verification.module';
import { EmailModule } from './email/email.module';
import { CinemaModule } from './cinema/cinema.module';
import { RoomModule } from './room/room.module';
import { MovieModule } from './movie/movie.module';
import { ShowtimeModule } from './showtime/showtime.module';
import { OrderModule } from './order/order.module';
import { CatalogModule } from './catalog/catalog.module';
import { TicketModule } from './ticket/ticket.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    UserModule,
    AuthModule,
    PrismaModule,
    EmailVerificationModule,
    EmailModule,
    CinemaModule,
    RoomModule,
    MovieModule,
    ShowtimeModule,
    OrderModule,
    CatalogModule,
    TicketModule,
  ],
  controllers: [AppController],
  providers: [AppService, EmailVerificationService],
})
export class AppModule {}
