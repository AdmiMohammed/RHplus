import { Controller, Post, Get, Patch, Delete, Body, Param, UseGuards, Req } from '@nestjs/common';
import { DepartementsService } from './departements.service';
import { CreateDepartementDto } from './dto/create-departement.dto';
import { UpdateDepartementDto } from './dto/update-departement.dto';
import { CreateEquipeDto } from './dto/create-equipe.dto';
import { UpdateEquipeDto } from './dto/update-equipe.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

// Interface pour la requête authentifiée
interface AuthRequest extends Request {
  user: JwtPayload;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('departements')
export class DepartementsController {
  constructor(private readonly departementsService: DepartementsService) {}

  // Créer un département (Admin uniquement)
  @Post()
  @Roles('Admin')
  create(@Body() createDepartementDto: CreateDepartementDto) {
    return this.departementsService.create(createDepartementDto);
  }

  // Lister tous les départements (Admin: tous, RH/Manager: uniquement leurs départements)
  @Get()
  @Roles('Admin', 'RH', 'Manager', 'Employee')
  findAll(@Req() req: AuthRequest) {
    return this.departementsService.findAll(req.user);
  }

  // Obtenir un département spécifique
  @Get(':id')
  @Roles('Admin', 'RH', 'Manager', 'Employee')
  findOne(@Param('id') id: string, @Req() req: AuthRequest) {
    return this.departementsService.findOne(+id, req.user);
  }

  // Mettre à jour un département (Admin: tout, RH: uniquement manager)
  @Patch(':id')
  @Roles('Admin', 'RH')
  update(@Param('id') id: string, @Body() updateDepartementDto: UpdateDepartementDto, @Req() req: AuthRequest) {
    return this.departementsService.update(+id, updateDepartementDto, req.user);
  }

  // Supprimer un département (Admin uniquement)
  @Delete(':id')
  @Roles('Admin')
  remove(@Param('id') id: string) {
    return this.departementsService.remove(+id);
  }

  // Créer une équipe dans un département
  @Post(':id/equipes')
  @Roles('RH', 'Manager')
  createEquipe(@Param('id') id: string, @Body() createEquipeDto: CreateEquipeDto, @Req() req: AuthRequest) {
    return this.departementsService.createEquipe(+id, createEquipeDto, req.user);
  }

  // Lister les équipes d'un département
  @Get(':id/equipes')
  @Roles('RH', 'Manager','Employee')
  findEquipes(@Param('id') id: string, @Req() req: AuthRequest) {
    return this.departementsService.findEquipes(+id, req.user);
  }

  // Obtenir une équipe spécifique
  @Get(':id/equipes/:equipeId')
  @Roles('RH', 'Manager','Employee')
  findOneEquipe(@Param('id') id: string, @Param('equipeId') equipeId: string, @Req() req: AuthRequest) {
    console.log('Received equipeId:', equipeId); // Log pour déboguer
    return this.departementsService.findOneEquipe(+id, +equipeId, req.user);
  }

  // Mettre à jour une équipe
  @Patch(':id/equipes/:equipeId')
  @Roles('RH', 'Manager')
  updateEquipe(
    @Param('id') id: string,
    @Param('equipeId') equipeId: string,
    @Body() updateEquipeDto: UpdateEquipeDto,
    @Req() req: AuthRequest,
  ) {
    console.log('Received equipeId:', equipeId, 'updateEquipeDto:', updateEquipeDto); // Log pour déboguer
    return this.departementsService.updateEquipe(+id, +equipeId, updateEquipeDto, req.user);
  }

  // Supprimer une équipe
  @Delete(':id/equipes/:equipeId')
  @Roles('RH', 'Manager')
  removeEquipe(@Param('id') id: string, @Param('equipeId') equipeId: string, @Req() req: AuthRequest) {
    return this.departementsService.removeEquipe(+id, +equipeId, req.user);
  }
}