import { IsEmail, IsNotEmpty, IsString, MinLength, IsDateString, IsOptional, IsEnum } from 'class-validator';

export class RegisterDto {
  @IsNotEmpty()
  @IsString()
  nom: string;

  @IsNotEmpty()
  @IsString()
  prenom: string;

  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  mot_de_passe: string;

  @IsNotEmpty()
  @IsDateString()
  date_naissance?: string;

  @IsNotEmpty()
  @IsString()
  cnss?: string;

  @IsNotEmpty()
  @IsDateString()
  date_embauche: string;

  @IsNotEmpty()
  @IsString()
  poste?: string;

  @IsNotEmpty()
  @IsEnum(['RH', 'Manager', 'Employee'], { message: 'Le rôle doit être "RH", "Manager" ou "Employee"' })
  role: 'RH' | 'Manager' | 'Employee';
}