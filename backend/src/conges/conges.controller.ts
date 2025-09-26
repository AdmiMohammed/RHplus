import { Controller, Post, Get, Patch, Body, Param, UseGuards, Req, UseInterceptors, UploadedFile,Res, NotFoundException } from '@nestjs/common';
import { CongesService } from './conges.service';
import { CreateCongeDto, UpdateCongeStatusDto } from './dto/create-conge.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { join } from 'path';
import { existsSync } from 'fs';

interface AuthRequest extends Request {
  user: JwtPayload;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('conges')
export class CongesController {
  constructor(private readonly congesService: CongesService) {}

  // Soumettre une nouvelle demande de congé avec justificatif optionnel
  @Post()
  @Roles('Employee', 'Manager')
  @UseInterceptors(FileInterceptor('justificatif'))
  async create(
    @Req() req: AuthRequest,
    @Body() createCongeDto: CreateCongeDto,
    @UploadedFile() justificatif?: Express.Multer.File,
  ) {
    return this.congesService.create(req.user.id, createCongeDto, justificatif);
  }

  // Récupérer les demandes d'un utilisateur
  @Get('my-requests')
  @Roles('Employee', 'Manager')
  async getMyRequests(@Req() req: AuthRequest) {
    return this.congesService.getUserRequests(req.user.id);
  }

  // Récupérer les demandes en attente pour un approbateur
  @Get('pending')
  @Roles('Manager', 'RH')
  async getPendingRequests(@Req() req: AuthRequest) {
    return this.congesService.getPendingRequestsForApprover(req.user);
  }

  // Mettre à jour le statut d'une demande
  @Patch(':id/status')
  @Roles('Manager', 'RH')
  async updateStatus(
    @Param('id') id: string,
    @Body() updateCongeStatusDto: UpdateCongeStatusDto,
    @Req() req: AuthRequest,
  ) {
    return this.congesService.updateStatus(+id, updateCongeStatusDto.statut, req.user);
  }

  // Récupérer toutes les demandes (Admin)
  @Get()
  @Roles('Admin')
  async findAll() {
    return this.congesService.findAll();
  }

  // Nouvel endpoint pour servir les fichiers justificatifs
  @Get('files/:filename')
  @Roles('Employee', 'Manager', 'RH', 'Admin')
  async serveJustificatif(
    @Param('filename') filename: string,
    @Req() req: AuthRequest,
    @Res() res: Response,
  ) {
    const filePath = join(process.cwd(), 'Uploads/justificatifs', filename);
    if (!existsSync(filePath)) {
      throw new NotFoundException('Fichier justificatif non trouvé');
    }

    // Vérifier l'autorisation de l'utilisateur
    await this.congesService.verifyJustificatifAccess(req.user, filename);

    // Servir le fichier
    res.sendFile(filePath);
  }

  // Nouvel endpoint pour récupérer les congés d'une équipe pour le calendrier
  @Get('calendar/:equipeId')
  @Roles('Admin', 'RH', 'Manager', 'Employee')
  async getCongesForCalendar(@Param('equipeId') equipeId: string, @Req() req: AuthRequest) {
    return this.congesService.getCongesForCalendar(+equipeId, req.user);
  }

}