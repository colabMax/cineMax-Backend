import { IsNotEmpty, IsUUID } from 'class-validator';

export class AssignCinemaOperatorDto {
  @IsUUID()
  @IsNotEmpty()
  cinemaId!: string;
}
