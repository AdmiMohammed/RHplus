import { IsOptional, IsString, IsNumber, IsEnum } from 'class-validator';
import { DepartementStatut } from './create-departement.dto';

// DTO pour la mise à jour d'un département
export class UpdateDepartementDto {
  @IsOptional()
  @IsString()
  nom?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  rhId?: number;

  @IsOptional()
  @IsNumber()
  managerId?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Le budget doit être un nombre' })
  budget?: number;

  @IsOptional()
  @IsString()
  ressources?: string;

  @IsOptional()
  @IsEnum(DepartementStatut)
  statut?: DepartementStatut;
}