import { IsNotEmpty, IsString, IsOptional, IsNumber, IsEnum } from 'class-validator';

export enum DepartementStatut {
  ACTIF = 'ACTIF',
  INACTIF = 'INACTIF',
  ARCHIVE = 'ARCHIVÉ',
}

// DTO pour la création d'un département
export class CreateDepartementDto {
  @IsNotEmpty({ message: 'Le nom du département est requis' })
  @IsString()
  nom: string;

  @IsNotEmpty({ message: 'La description du département est requise' })
  @IsString()
  description: string;

  @IsNotEmpty({ message: 'Le RH du département est requis' })
  @IsNumber()
  rhId: number; // ID du RH à affecter, non-optional

  @IsOptional()
  @IsNumber()
  managerId?: number; // ID du Manager à affecter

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