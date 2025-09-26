// src/auth/auth.service.ts (modifié)
import { Injectable, UnauthorizedException, ConflictException, NotFoundException, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Utilisateur } from './entities/utilisateur.entity';
import { Role } from './entities/role.entity';
import { UserRole } from './entities/user-role.entity';
import { ValidationCompte } from './entities/validation-compte.entity';
import { Document } from './entities/document.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ValidateAccountDto } from './dto/validate-account.dto';
import { ForgotPasswordDto, ConfirmPasswordResetDto } from './dto/forgot-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { JwtService } from '@nestjs/jwt';
import { MailService } from './mail.service';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
    @InjectRepository(Role)
    private roleRepository: Repository<Role>,
    @InjectRepository(UserRole)
    private userRoleRepository: Repository<UserRole>,
    @InjectRepository(ValidationCompte)
    private validationCompteRepository: Repository<ValidationCompte>,
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    private jwtService: JwtService,
    private mailService: MailService,
    private configService: ConfigService,
  ) {}

  async register(registerDto: RegisterDto): Promise<{ message: string }> {
    const { email, cnss, nom, prenom, mot_de_passe, date_naissance, date_embauche, poste, role } = registerDto;

    const existingUser = await this.utilisateurRepository.findOne({
      where: [{ email }, { cnss }],
    });
    if (existingUser) {
      throw new ConflictException("L'email ou le CNSS est déjà utilisé");
    }

    const selectedRole = await this.roleRepository.findOne({ where: { nom: role } });
    if (!selectedRole) {
      throw new BadRequestException(`Le rôle "${role}" n'existe pas dans la base de données`);
    }

    const utilisateur = this.utilisateurRepository.create({
      nom,
      prenom,
      email,
      mot_de_passe,
      date_naissance: date_naissance ? new Date(date_naissance) : null,
      cnss,
      date_embauche: new Date(date_embauche),
      poste,
      est_actif: false,
      est_desactive_definitivement: false,
      date_creation: new Date(),
    } as Utilisateur);

    const savedUser = await this.utilisateurRepository.save(utilisateur);

    const userRole = this.userRoleRepository.create({
      utilisateur: savedUser,
      role: selectedRole,
    } as UserRole);

    await this.userRoleRepository.save(userRole);

    const token = uuidv4();
    const validation = this.validationCompteRepository.create({
      utilisateur: savedUser,
      utilisateur_id: savedUser.id,
      token_validation: token,
      statut: 'Pending',
      date_creation: new Date(),
    } as ValidationCompte);

    await this.validationCompteRepository.save(validation);

    try {
      await this.mailService.sendAccountActivationEmail(email, `${prenom} ${nom}`);
      const adminRole = await this.roleRepository.findOne({ where: { nom: 'Admin' } });
      if (adminRole) {
        const admins = await this.userRoleRepository.find({
          where: { role: adminRole },
          relations: ['utilisateur'],
        });
        for (const admin of admins) {
          const adminEmail = admin.utilisateur.email;
          await this.mailService.sendAdminNotificationEmail(adminEmail, `${prenom} ${nom}`, role, email, token);
        }
      }
    } catch (error) {
      console.error("Erreur lors de l'envoi de l'email:", error);
      throw new InternalServerErrorException("Inscription réussie, mais échec de l'envoi de l'email de confirmation");
    }

    return { message: "Inscription réussie. En attente de l'approbation de l'administrateur." };
  }

  async login(loginDto: LoginDto): Promise<{ access_token: string }> {
    const { email, mot_de_passe } = loginDto;
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { email },
      relations: ['userRoles', 'userRoles.role'],
    });

    if (!utilisateur) {
      throw new UnauthorizedException('l\'email ou le mot de passe est incorrect');
    }

    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }

    if (!utilisateur.est_actif) {
      throw new UnauthorizedException('Compte non activé. Veuillez attendre l\'approbation de l\'administrateur.');
    }

    const isPasswordValid = await bcrypt.compare(mot_de_passe, utilisateur.mot_de_passe);
    if (!isPasswordValid) {
      throw new UnauthorizedException('l\'email ou le mot de passe est incorrect');
    }

    utilisateur.dernier_connexion = new Date();
    await this.utilisateurRepository.save(utilisateur);

    const payload = {
      id: utilisateur.id,
      email: utilisateur.email,
      roles: utilisateur.userRoles.map(userRole => userRole.role.nom),
    };

    return {
      access_token: this.jwtService.sign(payload),
    };
  }

  async updateProfile(userId: number, updateProfileDto: UpdateProfileDto): Promise<{ message: string }> {
    const utilisateur = await this.utilisateurRepository.findOne({ where: { id: userId } });
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }

    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }

    Object.assign(utilisateur, updateProfileDto);
    await this.utilisateurRepository.save(utilisateur);

    return { message: 'Profil mis à jour avec succès' };
  }

  async deactivateAccount(userId: number): Promise<{ message: string }> {
    const utilisateur = await this.utilisateurRepository.findOne({ where: { id: userId } });
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }

    if (utilisateur.est_desactive_definitivement) {
      throw new BadRequestException('Ce compte est déjà désactivé définitivement.');
    }

    utilisateur.est_desactive_definitivement = true;
    utilisateur.est_actif = false;
    await this.utilisateurRepository.save(utilisateur);

    try {
      await this.mailService.sendAccountDeactivationEmail(utilisateur.email, `${utilisateur.prenom} ${utilisateur.nom}`);
    } catch (error) {
      console.error("Erreur lors de l'envoi de l'email de désactivation:", error);
      throw new InternalServerErrorException("Désactivation réussie, mais échec de l'envoi de l'email de confirmation");
    }

    return { message: 'Compte désactivé définitivement avec succès' };
  }

  async validateUserAccount(adminId: number, validateAccountDto: ValidateAccountDto): Promise<{ message: string }> {
    const { token, approve } = validateAccountDto;

    const validation = await this.validationCompteRepository.findOne({
      where: { token_validation: token, statut: 'Pending' },
      relations: ['utilisateur', 'utilisateur.userRoles'],
    });

    if (!validation) {
      throw new NotFoundException('Token invalide ou expiré');
    }

    validation.validateur_id = adminId;
    validation.date_validation = new Date();
    validation.statut = approve ? 'Approved' : 'Rejected';
    await this.validationCompteRepository.save(validation);

    const utilisateur = validation.utilisateur;
    const name = `${utilisateur.prenom} ${utilisateur.nom}`;

    if (approve) {
      utilisateur.est_actif = true;
      await this.utilisateurRepository.save(utilisateur);
      await this.mailService.sendAccountApprovedEmail(utilisateur.email, name);
      return { message: 'Compte approuvé avec succès' };
    } else {
      if (utilisateur.userRoles && utilisateur.userRoles.length > 0) {
        await this.userRoleRepository.remove(utilisateur.userRoles);
      }
      await this.validationCompteRepository.remove(validation);
      await this.utilisateurRepository.delete({ id: utilisateur.id });
      await this.mailService.sendAccountRejectedEmail(utilisateur.email, name);
      return { message: 'Compte rejeté et supprimé de la base de données' };
    }
  }

  async getPendingAccounts(): Promise<any> {
    const validations = await this.validationCompteRepository.find({
      where: { statut: 'Pending' },
      relations: ['utilisateur', 'utilisateur.userRoles', 'utilisateur.userRoles.role'],
    });

    return validations.map(validation => ({
      id: validation.id,
      utilisateur: {
        id: validation.utilisateur.id,
        nom: validation.utilisateur.nom || 'Non défini',
        prenom: validation.utilisateur.prenom || 'Non défini',
        email: validation.utilisateur.email || 'Non défini',
        role: validation.utilisateur.userRoles?.[0]?.role?.nom || 'Non défini',
        date_naissance: validation.utilisateur.date_naissance || 'Non défini',
        cnss: validation.utilisateur.cnss || 'Non défini',
        date_embauche: validation.utilisateur.date_embauche || 'Non défini',
        poste: validation.utilisateur.poste || 'Non défini',
      },
      utilisateur_id: validation.utilisateur_id,
      token_validation: validation.token_validation || null,
      statut: validation.statut,
      date_creation: validation.date_creation,
    }));
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto): Promise<{ message: string }> {
    const { email, newPassword, confirmPassword } = forgotPasswordDto;

    if (newPassword !== confirmPassword) {
      throw new BadRequestException('Les mots de passe ne correspondent pas');
    }

    const utilisateur = await this.utilisateurRepository.findOne({ where: { email } });
    if (!utilisateur) {
      throw new NotFoundException("Aucun utilisateur trouvé avec cet email");
    }

    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }

    const token = uuidv4();
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    const validation = this.validationCompteRepository.create({
      utilisateur,
      utilisateur_id: utilisateur.id,
      token_validation: token,
      new_password: hashedNewPassword,
      statut: 'Pending',
      date_creation: new Date(),
    } as ValidationCompte);

    await this.validationCompteRepository.save(validation);

    try {
      await this.mailService.sendPasswordResetEmail(email, `${utilisateur.prenom} ${utilisateur.nom}`, token, utilisateur.id.toString());
    } catch (error) {
      console.error("Erreur lors de l'envoi de l'email de réinitialisation:", error);
      throw new InternalServerErrorException("Échec de l'envoi de l'email de réinitialisation");
    }

    return { message: "Un email de réinitialisation de mot de passe a été envoyé." };
  }

  async confirmPasswordReset(confirmPasswordResetDto: ConfirmPasswordResetDto): Promise<{ message: string }> {
    const { token, userId } = confirmPasswordResetDto;

    const validation = await this.validationCompteRepository.findOne({
      where: { token_validation: token, utilisateur_id: parseInt(userId), statut: 'Pending' },
      relations: ['utilisateur'],
    });

    if (!validation) {
      throw new NotFoundException('Token invalide ou expiré');
    }

    if (!validation.new_password) {
      throw new BadRequestException('Aucun mot de passe défini pour la réinitialisation');
    }

    const utilisateur = validation.utilisateur;
    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }

    utilisateur.mot_de_passe = validation.new_password;
    validation.statut = 'Approved';
    validation.date_validation = new Date();

    await this.utilisateurRepository.save(utilisateur);
    await this.validationCompteRepository.save(validation);

    try {
      await this.mailService.sendPasswordResetConfirmationEmail(utilisateur.email, `${utilisateur.prenom} ${utilisateur.nom}`);
    } catch (error) {
      console.error("Erreur lors de l'envoi de l'email de confirmation:", error);
      throw new InternalServerErrorException("Échec de l'envoi de l'email de confirmation");
    }

    return { message: "Mot de passe réinitialisé avec succès." };
  }

// src/auth/auth.service.ts (ajoutez cette méthode)

async getUsersByRole(roleName: string): Promise<any[]> {
  const role = await this.roleRepository.findOne({ 
    where: { nom: roleName } 
  });
  
  if (!role) {
    throw new NotFoundException(`Le rôle "${roleName}" n'existe pas`);
  }

  const userRoles = await this.userRoleRepository.find({
    where: { role: { id: role.id } },
    relations: ['utilisateur', 'role'],
  });

  return userRoles.map(userRole => ({
    id: userRole.utilisateur.id,
    nom: userRole.utilisateur.nom,
    prenom: userRole.utilisateur.prenom,
    email: userRole.utilisateur.email,
    role: userRole.role.nom,
    est_actif: userRole.utilisateur.est_actif,
    est_desactive_definitivement:userRole.utilisateur.est_desactive_definitivement,
    poste:userRole.utilisateur.poste
  }));
}

  async getProfile(userId: number): Promise<Utilisateur> {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: userId },
      relations: ['userRoles', 'userRoles.role'],
    });
    
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }
    
    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }
    
    console.log('Profil chargé:', {
      id: utilisateur.id,
      date_naissance: utilisateur.date_naissance,
      date_embauche: utilisateur.date_embauche,
      date_creation: utilisateur.date_creation,
      dernier_connexion: utilisateur.dernier_connexion
    });
    
    return utilisateur;
  }

  async uploadDocument(userId: number, type: string, file: Express.Multer.File): Promise<{ message: string }> {
    const utilisateur = await this.utilisateurRepository.findOne({ where: { id: userId } });
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }

    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }

    const uniqueTypes = ['CV', 'Contrat'];
    if (uniqueTypes.includes(type)) {
      const existingDocument = await this.documentRepository.findOne({
        where: { utilisateur: { id: userId }, type },
      });
      if (existingDocument) {
        const filePath = path.join(__dirname, '..', '..', '..', existingDocument.chemin_fichier);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
        await this.documentRepository.remove(existingDocument);
      }
    }

    const chemin_fichier = `uploads/documents/${file.filename}`;
    const document = this.documentRepository.create({
      utilisateur,
      type,
      chemin_fichier,
      date_upload: new Date(),
      taille: file.size,
    } as Document);

    await this.documentRepository.save(document);

    return { message: 'Document uploadé avec succès' };
  }

  async getUserDocuments(userId: number): Promise<Document[]> {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: userId },
      relations: ['documents'],
    });
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }
    if (utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Ce compte a été désactivé définitivement.');
    }
    return utilisateur.documents || [];
  }

  async getDocumentById(documentId: number, userId: number): Promise<Document> {
  const document = await this.documentRepository.findOne({
    where: { 
      id: documentId,
      utilisateur: { id: userId } 
    }
  });

  if (!document) {
    throw new NotFoundException('Document non trouvé ou accès non autorisé');
  }
  
  // Vérification supplémentaire
  if (!document.chemin_fichier) {
    throw new BadRequestException('Chemin du fichier invalide');
  }

  return document;
}








// Dans src/auth/auth.service.ts (ajouter cette méthode)
async getAllUsers(): Promise<any[]> {
  const users = await this.utilisateurRepository.find({
    relations: ['userRoles', 'userRoles.role'],
    select: [
      'id',
      'nom',
      'prenom',
      'email',
      'poste',
      'est_actif',
      'est_desactive_definitivement',
      'date_creation',
      'dernier_connexion'
    ]
  });

  return users.map(user => ({
    id: user.id,
    nom: user.nom,
    prenom: user.prenom,
    email: user.email,
    poste: user.poste,
    est_actif: user.est_actif,
    est_desactive_definitivement: user.est_desactive_definitivement,
    date_creation: user.date_creation,
    dernier_connexion: user.dernier_connexion,
    role: user.userRoles?.[0]?.role?.nom || 'Non défini'
  }));
}
}