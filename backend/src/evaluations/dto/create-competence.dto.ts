// src/evaluations/dto/create-competence.dto.ts
import { IsNotEmpty, IsString, IsEnum, IsOptional } from 'class-validator';
import { CompetenceCategorie } from '../entities/competence.entity';

export class CreateCompetenceDto {
  @IsNotEmpty()
  @IsString()
  nom: string;

  @IsNotEmpty()
  @IsEnum(CompetenceCategorie)
  categorie: CompetenceCategorie;

  @IsOptional()
  @IsString()
  description?: string;
}