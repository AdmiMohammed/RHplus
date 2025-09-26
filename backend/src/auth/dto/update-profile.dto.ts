import { IsOptional, IsString, IsNumber, IsEnum, Matches, Length } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  nom?: string;

  @IsOptional()
  @IsString()
  @Length(2, 50)
  prenom?: string;

  @IsOptional()
  @IsString()
  @Length(1, 255)
  adresse?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[1-9]\d{1,14}$/, { message: 'Numéro de téléphone invalide' })
  numero_telephone?: string;

  @IsOptional()
  @IsEnum(['Célibataire', 'Marié', 'Divorcé', 'Veuf'], { message: 'État civil invalide' })
  etat_civil?: 'Célibataire' | 'Marié' | 'Divorcé' | 'Veuf';

  @IsOptional()
  @IsNumber()
  salaire?: number;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  poste?: string;
}