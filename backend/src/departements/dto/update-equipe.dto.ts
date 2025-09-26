import { IsOptional, IsString, IsArray, IsNumber } from 'class-validator';

// DTO pour la mise à jour d'une équipe
export class UpdateEquipeDto {
  @IsOptional()
  @IsString()
  nom?: string;

  @IsOptional()
  @IsString()
  fonction?: string;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  addMembreIds?: number[]; // Membres à ajouter

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  removeMembreIds?: number[]; // Membres à supprimer
}