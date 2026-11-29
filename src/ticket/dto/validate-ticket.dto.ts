import { IsString, Matches } from 'class-validator';

export class ValidateTicketDto {
  @IsString()
  @Matches(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/, {
    message: 'El código de ticket no es válido',
  })
  code!: string;
}
