// src/evaluations/evaluations.controller.ts
import { 
  Controller, 
  Post, 
  Get, 
  Patch, 
  Body, 
  Param, 
  UseGuards, 
  Req, 
  Res, 
  NotFoundException,
  StreamableFile
} from '@nestjs/common';
import { EvaluationsService } from './evaluations.service';
import { CreateEvaluationDto } from './dto/create-evaluation.dto';
import { UpdateEvaluationDto } from './dto/update-evaluation.dto';
import { CreateCompetenceDto } from './dto/create-competence.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { Response } from 'express';
import * as fs from 'fs';

interface AuthRequest extends Request {
  user: JwtPayload;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('evaluations')
export class EvaluationsController {
  constructor(private readonly evaluationsService: EvaluationsService) {}

  @Post()
  @Roles('Manager', 'RH')
  create(@Req() req: AuthRequest, @Body() createEvaluationDto: CreateEvaluationDto) {
    return this.evaluationsService.createEvaluation(req.user, createEvaluationDto);
  }

  @Get()
  findAll(@Req() req: AuthRequest) {
    return this.evaluationsService.findAll(req.user);
  }

  @Get(':id')
  findOne(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.evaluationsService.findOne(+id, req.user);
  }

  @Patch(':id')
  @Roles('Manager', 'RH')
  update(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() updateEvaluationDto: UpdateEvaluationDto
  ) {
    return this.evaluationsService.updateEvaluation(+id, updateEvaluationDto, req.user);
  }

  @Post(':id/finalize')
  @Roles('Manager', 'RH')
  finalize(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.evaluationsService.finalizeEvaluation(+id, req.user);
  }

  @Get(':id/pdf')
@UseGuards(JwtAuthGuard)
async getPDF(
  @Param('id') id: string,
  @Req() req: AuthRequest,
  @Res() res: Response
): Promise<void> {
  try {
    const filePath = await this.evaluationsService.getEvaluationPDF(+id, req.user);
    
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="evaluation_${id}.pdf"`,
    });

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

  } catch (error) {
    throw error;
  }
}

  // Routes pour la gestion des compétences
  @Post('competences')
  @Roles('Admin', 'RH')
  createCompetence(@Body() createCompetenceDto: CreateCompetenceDto) {
    return this.evaluationsService.createCompetence(createCompetenceDto);
  }

  @Get('competences/all')
  findAllCompetences() {
    return this.evaluationsService.findAllCompetences();
  }

  @Get('user/:userId/competences')
  getUserCompetences(@Param('userId') userId: string) {
    return this.evaluationsService.getUserCompetences(+userId);
  }
}