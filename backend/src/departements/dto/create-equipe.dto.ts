import { IsNotEmpty, IsString, IsOptional, IsArray, IsNumber } from 'class-validator';

// DTO pour la création d'une équipe
export class CreateEquipeDto {
  @IsNotEmpty({ message: 'Le nom de l\'équipe est requis' })
  @IsString()
  nom: string;

  @IsOptional()
  @IsString()
  fonction?: string;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  membreIds?: number[]; // IDs des membres à affecter
}