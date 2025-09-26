// src/auth/auth.controller.ts (modifié)
import { Controller, Post, Body, Get, UseGuards, Req, Patch, Delete, UseInterceptors, UploadedFile, BadRequestException, Param, Query, Res, StreamableFile, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ValidateAccountDto } from './dto/validate-account.dto';
import { ForgotPasswordDto, ConfirmPasswordResetDto } from './dto/forgot-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UploadDocumentDto } from './dto/upload-document.dto'; // Ajouté
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { Request, Response } from 'express'; // Modifié: ajouté Response
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { FileInterceptor } from '@nestjs/platform-express';
import { Document } from './entities/document.entity';
import * as path from 'path'; // Ajouté
import * as fs from 'fs'; // Ajouté

interface AuthRequest extends Request {
  user: JwtPayload;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('validate-account')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  async validateAccount(@Req() req: AuthRequest, @Body() validateAccountDto: ValidateAccountDto) {
    return this.authService.validateUserAccount(req.user.id, validateAccountDto);
  }

  @Get('pending-accounts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  async getPendingAccounts() {
    return this.authService.getPendingAccounts();
  }

  @Post('forgot-password')
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post('confirm-password-reset')
  async confirmPasswordReset(@Body() confirmPasswordResetDto: ConfirmPasswordResetDto) {
    return this.authService.confirmPasswordReset(confirmPasswordResetDto);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  async updateProfile(@Req() req: AuthRequest, @Body() updateProfileDto: UpdateProfileDto) {
    return this.authService.updateProfile(req.user.id, updateProfileDto);
  }

  @Delete('deactivate')
  @UseGuards(JwtAuthGuard)
  async deactivateAccount(@Req() req: AuthRequest) {
    return this.authService.deactivateAccount(req.user.id);
  }

@Get('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin','RH','Manager','Employee')
async getUsersByRole(@Query('role') role: string) {
  return this.authService.getUsersByRole(role);
}

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: AuthRequest) {
    const user = await this.authService.getProfile(req.user.id);
    
    const formatDate = (date: any) => {
      if (!date) return null;
      const d = new Date(date);
      return isNaN(d.getTime()) ? null : d.toISOString();
    };

    return {
      id: user.id,
      email: user.email,
      roles: user.userRoles?.map(userRole => userRole.role?.nom) || [],
      nom: user.nom,
      prenom: user.prenom,
      adresse: user.adresse,
      numero_telephone: user.numero_telephone,
      etat_civil: user.etat_civil,
      salaire: user.salaire,
      poste: user.poste,
      est_actif: user.est_actif,
      date_naissance: formatDate(user.date_naissance),
      cnss: user.cnss,
      date_embauche: formatDate(user.date_embauche),
      date_creation: formatDate(user.date_creation),
      dernier_connexion: formatDate(user.dernier_connexion),
    };
  }

  @Post('upload-document')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @Req() req: AuthRequest,
    @Body() uploadDocumentDto: UploadDocumentDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Fichier requis');
    }
    return this.authService.uploadDocument(req.user.id, uploadDocumentDto.type, file);
  }

  @Get('documents')
  @UseGuards(JwtAuthGuard)
  async getDocuments(@Req() req: AuthRequest): Promise<Document[]> {
    return this.authService.getUserDocuments(req.user.id);
  }

@Get('document/:id')
@UseGuards(JwtAuthGuard)
async getDocument(
  @Param('id') id: string,
  @Query('download') download: string,
  @Req() req: AuthRequest,
  @Res() res: Response
) {
  try {
    const document = await this.authService.getDocumentById(parseInt(id), req.user.id);
    const filePath = path.join(process.cwd(), document.chemin_fichier);

    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Fichier non trouvé sur le serveur');
    }

    // Vérification que c'est bien un PDF
    const fileStats = fs.statSync(filePath);
    if (fileStats.size === 0) {
      throw new BadRequestException('Le fichier est vide');
    }

    // Configurer les headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${document.type}_${document.id}.pdf"`);
    res.setHeader('Content-Length', fileStats.size.toString());

    // Streamer le fichier
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
    
    // Gérer les erreurs de stream
    fileStream.on('error', (err) => {
      console.error('Erreur lors du streaming:', err);
      throw new InternalServerErrorException('Erreur lors de la lecture du fichier');
    });

  } catch (error) {
    throw error; // Laissez Nest gérer les erreurs
  }
}
}