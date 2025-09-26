import { IsDateString, IsEnum, isNotEmpty, IsNotEmpty, IsOptional, IsString } from 'class-validator';

// DTO pour créer une demande de congé
export class CreateCongeDto {
  @IsNotEmpty({ message: 'Le type de congé est requis' })
  @IsEnum(['Maladie', 'RTT', 'Annuel', 'Autre'], { message: 'Type de congé invalide' })
  type: string;

  @IsNotEmpty({ message: 'La date de début est requise' })
  @IsDateString()
  date_debut: string;

  @IsNotEmpty({ message: 'La date de fin est requise' })
  @IsDateString()
  date_fin: string;

  @IsNotEmpty()
  @IsString()
  raison?: string;
}

// DTO pour mettre à jour le statut d'une demande
export class UpdateCongeStatusDto {
  @IsNotEmpty({ message: 'Le statut est requis' })
  @IsEnum(['ManagerApproved', 'Approved', 'Rejected'], { message: 'Statut invalide' })
  statut: 'ManagerApproved' | 'Approved' | 'Rejected';
}