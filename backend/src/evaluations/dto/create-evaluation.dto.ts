// src/evaluations/dto/create-evaluation.dto.ts
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsEnum, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { EvaluationStatut } from '../entities/evaluation.entity';

export class EvaluationDetailDto {
  @IsNotEmpty()
  @IsNumber()
  competence_id: number;

  @IsNotEmpty()
  @IsNumber()
  note: number;

  @IsOptional()
  @IsString()
  commentaire?: string;
}

export class CreateEvaluationDto {
  @IsNotEmpty()
  @IsNumber()
  utilisateur_id: number;

  @IsOptional()
  @IsString()
  periode_evaluation?: string;

  @IsOptional()
  @IsString()
  commentaire_general?: string;

  @IsNotEmpty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvaluationDetailDto)
  details: EvaluationDetailDto[];
}