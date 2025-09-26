// src/auth/dto/upload-document.dto.ts (nouveau fichier)
import { IsEnum, IsNotEmpty } from 'class-validator';

export class UploadDocumentDto {
  @IsNotEmpty()
  @IsEnum(['CV', 'Contrat', 'JustificatifCongé', 'Autre'], { message: 'Type de document invalide' })
  type: 'CV' | 'Contrat' | 'JustificatifCongé' | 'Autre';
}