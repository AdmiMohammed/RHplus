import { IsNotEmpty, IsString } from 'class-validator';

export class ValidateAccountDto {
  @IsNotEmpty()
  @IsString()
  token: string;

  @IsNotEmpty()
  approve: boolean;
}