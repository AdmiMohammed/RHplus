import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Departement, DepartementStatut } from './entities/departement.entity';
import { Equipe } from './entities/equipe.entity';
import { UserTeam } from './entities/user-team.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { MailService } from '../auth/mail.service';
import { CreateDepartementDto } from './dto/create-departement.dto';
import { UpdateDepartementDto } from './dto/update-departement.dto';
import { CreateEquipeDto } from './dto/create-equipe.dto';
import { UpdateEquipeDto } from './dto/update-equipe.dto';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@Injectable()
export class DepartementsService {
  constructor(
    @InjectRepository(Departement)
    private departementRepository: Repository<Departement>,
    @InjectRepository(Equipe)
    private equipeRepository: Repository<Equipe>,
    @InjectRepository(UserTeam)
    private userTeamRepository: Repository<UserTeam>,
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
    private mailService: MailService,
  ) {}

  // Créer un département (Admin uniquement)
  async create(createDepartementDto: CreateDepartementDto): Promise<Departement> {
    const existing = await this.departementRepository.findOne({ where: { nom: createDepartementDto.nom } });
    if (existing) {
      throw new BadRequestException('Un département avec ce nom existe déjà');
    }

    const departementData: Partial<Departement> = {
      nom: createDepartementDto.nom,
      description: createDepartementDto.description,
      budget: createDepartementDto.budget,
      ressources: createDepartementDto.ressources,
      statut: createDepartementDto.statut || DepartementStatut.ACTIF,
      rh: null,
      manager: null,
      updatedBy: null,
    };

    const departement = this.departementRepository.create(departementData);

    // Since rhId is required, always assign an RH
    const rh = await this.findUserWithRole(createDepartementDto.rhId, 'RH');
    departement.rh = rh;
    await this.mailService.sendAssignmentEmail(rh.email, `${rh.prenom} ${rh.nom}`, 'RH', departement.nom);

    if (createDepartementDto.managerId) {
      const manager = await this.findUserWithRole(createDepartementDto.managerId, 'Manager');
      departement.manager = manager;
      await this.mailService.sendAssignmentEmail(manager.email, `${manager.prenom} ${manager.nom}`, 'Manager', departement.nom);
    }

    return this.departementRepository.save(departement);
  }

  // Lister les départements selon le rôle de l'utilisateur
async findAll(user: JwtPayload): Promise<Departement[]> {
  if (user.roles.includes('Admin')) {
    return this.departementRepository.find({
      relations: ['rh', 'manager', 'equipes', 'equipes.userTeams', 'equipes.userTeams.utilisateur', 'updatedBy'],
    });
  } else if (user.roles.includes('Employee')) {
    // Nouvelle logique pour Employee : départements où l'utilisateur est dans au moins une équipe
    const query = this.departementRepository.createQueryBuilder('dep')
      .leftJoinAndSelect('dep.rh', 'rh')
      .leftJoinAndSelect('dep.manager', 'manager')
      .leftJoinAndSelect('dep.equipes', 'equipes')
      .leftJoinAndSelect('equipes.userTeams', 'userTeams')
      .leftJoinAndSelect('userTeams.utilisateur', 'membre')
      .leftJoinAndSelect('dep.updatedBy', 'updatedBy')
      .where('membre.id = :userId', { userId: user.id });
    return query.getMany();
  } else {
    // Logique existante pour RH/Manager (inchangée)
    const query = this.departementRepository.createQueryBuilder('dep')
      .leftJoinAndSelect('dep.rh', 'rh')
      .leftJoinAndSelect('dep.manager', 'manager')
      .leftJoinAndSelect('dep.equipes', 'equipes')
      .leftJoinAndSelect('equipes.userTeams', 'userTeams')
      .leftJoinAndSelect('userTeams.utilisateur', 'membre')
      .leftJoinAndSelect('dep.updatedBy', 'updatedBy')
      .where('(rh.id = :userId OR manager.id = :userId)', { userId: user.id });
    return query.getMany();
  }
}

// Obtenir un département spécifique
async findOne(id: number, user: JwtPayload): Promise<Departement> {
  const departement = await this.departementRepository.findOne({
    where: { id },
    relations: ['rh', 'manager', 'equipes', 'equipes.userTeams', 'equipes.userTeams.utilisateur', 'updatedBy'],
  });
  if (!departement) {
    throw new NotFoundException('Département non trouvé');
  }
  // Ajout de vérification pour Employee
  if (user.roles.includes('Employee')) {
    const isMember = departement.equipes.some(equipe =>
      equipe.userTeams.some(userTeam => userTeam.utilisateur.id === user.id)
    );
    if (!isMember) {
      throw new ForbiddenException('Accès refusé à ce département');
    }
  } else {
    await this.checkAccess(departement, user);  // Logique existante pour autres rôles
  }
  return departement;
}

  // Mettre à jour un département
  async update(id: number, updateDepartementDto: UpdateDepartementDto, user: JwtPayload): Promise<Departement> {
    const departement = await this.findOne(id, user);

    if (user.roles.includes('Admin')) {
      if (updateDepartementDto.nom) {
        const existing = await this.departementRepository.findOne({ where: { nom: updateDepartementDto.nom } });
        if (existing && existing.id !== id) {
          throw new BadRequestException('Un département avec ce nom existe déjà');
        }
        departement.nom = updateDepartementDto.nom;
      }
      if (updateDepartementDto.description) departement.description = updateDepartementDto.description;
      if (updateDepartementDto.rhId !== undefined) {
        const rh = updateDepartementDto.rhId ? await this.findUserWithRole(updateDepartementDto.rhId, 'RH') : null;
        departement.rh = rh;
        if (rh) await this.mailService.sendAssignmentEmail(rh.email, `${rh.prenom} ${rh.nom}`, 'RH', departement.nom);
      }
      if (updateDepartementDto.managerId !== undefined) {
        const manager = updateDepartementDto.managerId ? await this.findUserWithRole(updateDepartementDto.managerId, 'Manager') : null;
        departement.manager = manager;
        if (manager) await this.mailService.sendAssignmentEmail(manager.email, `${manager.prenom} ${manager.nom}`, 'Manager', departement.nom);
      }
      if (updateDepartementDto.budget !== undefined) departement.budget = updateDepartementDto.budget;
      if (updateDepartementDto.ressources !== undefined) departement.ressources = updateDepartementDto.ressources;
      if (updateDepartementDto.statut) departement.statut = updateDepartementDto.statut;
      departement.updatedAt = new Date();
      const updatingUser = await this.utilisateurRepository.findOne({ where: { id: user.id } });
      if (!updatingUser) {
        throw new BadRequestException('Utilisateur connecté non trouvé');
      }
      departement.updatedBy = updatingUser;
    } else if (user.roles.includes('RH') && departement.rh?.id === user.id) {
      if (updateDepartementDto.managerId !== undefined) {
        const manager = updateDepartementDto.managerId ? await this.findUserWithRole(updateDepartementDto.managerId, 'Manager') : null;
        departement.manager = manager;
        if (manager) await this.mailService.sendAssignmentEmail(manager.email, `${manager.prenom} ${manager.nom}`, 'Manager', departement.nom);
        departement.updatedAt = new Date();
        const updatingUser = await this.utilisateurRepository.findOne({ where: { id: user.id } });
        if (!updatingUser) {
          throw new BadRequestException('Utilisateur connecté non trouvé');
        }
        departement.updatedBy = updatingUser;
      }
      if (Object.keys(updateDepartementDto).some(key => key !== 'managerId')) {
        throw new ForbiddenException('Le RH ne peut modifier que le manager');
      }
    } else {
      throw new ForbiddenException('Accès refusé');
    }

    return this.departementRepository.save(departement);
  }

  // Supprimer un département
  async remove(id: number): Promise<void> {
    const departement = await this.departementRepository.findOne({
      where: { id },
      relations: ['equipes'],
    });
    if (!departement) {
      throw new NotFoundException('Département non trouvé');
    }
    await this.departementRepository.remove(departement);
  }

  // Créer une équipe
  async createEquipe(departementId: number, createEquipeDto: CreateEquipeDto, user: JwtPayload): Promise<Equipe> {
    const departement = await this.findOne(departementId, user);
    await this.checkTeamAccess(departement, user);

    const equipe = this.equipeRepository.create({
      nom: createEquipeDto.nom,
      fonction: createEquipeDto.fonction,
      departement,
    });

    const savedEquipe = await this.equipeRepository.save(equipe);

    if (createEquipeDto.membreIds && createEquipeDto.membreIds.length > 0) {
      await this.addMembersToEquipe(savedEquipe.id, createEquipeDto.membreIds);
    }

    return savedEquipe;
  }

  // Lister les équipes d'un département
  async findEquipes(departementId: number, user: JwtPayload): Promise<Equipe[]> {
    const departement = await this.findOne(departementId, user);
    await this.checkTeamAccess(departement, user);
    return this.equipeRepository.find({
      where: { departement: { id: departementId } },
      relations: ['userTeams', 'userTeams.utilisateur'],
    });
  }

  // Obtenir une équipe spécifique
  async findOneEquipe(departementId: number, equipeId: number, user: JwtPayload): Promise<Equipe> {
    const departement = await this.findOne(departementId, user);
    await this.checkTeamAccess(departement, user);
    const equipe = await this.equipeRepository.findOne({
      where: { id: equipeId, departement: { id: departementId } },
      relations: ['userTeams', 'userTeams.utilisateur'],
    });
    if (!equipe) {
      throw new NotFoundException('Équipe non trouvée');
    }
    return equipe;
  }

  // Mettre à jour une équipe
  async updateEquipe(departementId: number, equipeId: number, updateEquipeDto: UpdateEquipeDto, user: JwtPayload): Promise<Equipe> {
  const departement = await this.findOne(departementId, user);
  await this.checkTeamAccess(departement, user);

  const equipe = await this.equipeRepository.findOne({
    where: { id: equipeId, departement: { id: departementId } },
    relations: ['userTeams', 'userTeams.utilisateur'],
  });
  if (!equipe) {
    throw new NotFoundException('Équipe non trouvée');
  }

  if (updateEquipeDto.nom) equipe.nom = updateEquipeDto.nom;
  if (updateEquipeDto.fonction) equipe.fonction = updateEquipeDto.fonction;

  if (updateEquipeDto.addMembreIds && updateEquipeDto.addMembreIds.length > 0) {
    await this.addMembersToEquipe(equipe.id, updateEquipeDto.addMembreIds);
    // Rafraîchir les userTeams après ajout
    equipe.userTeams = await this.userTeamRepository.find({
      where: { equipe: { id: equipe.id } },
      relations: ['utilisateur'],
    });
  }

  if (updateEquipeDto.removeMembreIds && updateEquipeDto.removeMembreIds.length > 0) {
    await this.removeMembersFromEquipe(equipe.id, updateEquipeDto.removeMembreIds);
    // Rafraîchir les userTeams après suppression
    equipe.userTeams = await this.userTeamRepository.find({
      where: { equipe: { id: equipe.id } },
      relations: ['utilisateur'],
    });
  }

  return this.equipeRepository.save(equipe);
}
  // Supprimer une équipe
  async removeEquipe(departementId: number, equipeId: number, user: JwtPayload): Promise<void> {
    const departement = await this.findOne(departementId, user);
    await this.checkTeamAccess(departement, user);

    const equipe = await this.equipeRepository.findOne({
      where: { id: equipeId, departement: { id: departementId } },
    });
    if (!equipe) {
      throw new NotFoundException('Équipe non trouvée');
    }

    await this.equipeRepository.remove(equipe);
  }

  // Vérifier l'accès au département
  private async checkAccess(departement: Departement, user: JwtPayload): Promise<void> {
    if (user.roles.includes('Admin')) return;
    if (user.roles.includes('RH') && departement.rh?.id === user.id) return;
    if (user.roles.includes('Manager') && departement.manager?.id === user.id) return;
    throw new ForbiddenException('Accès refusé à ce département');
  }

  // Vérifier l'accès pour gérer les équipes
  private async checkTeamAccess(departement: Departement, user: JwtPayload): Promise<void> {
    if (user.roles.includes('Admin')) return;
    if (user.roles.includes('RH') && departement.rh?.id === user.id) return;
    if (user.roles.includes('Manager') && departement.manager?.id === user.id) return;
    throw new ForbiddenException('Accès refusé pour gérer les équipes de ce département');
  }

  // Trouver un utilisateur avec un rôle spécifique
  private async findUserWithRole(userId: number, role: string): Promise<Utilisateur> {
    const user = await this.utilisateurRepository.findOne({
      where: { id: userId },
      relations: ['userRoles', 'userRoles.role'],
    });
    if (!user || !user.userRoles.some(ur => ur.role.nom === role)) {
      throw new BadRequestException(`Utilisateur non trouvé ou n'a pas le rôle ${role}`);
    }
    if (user.est_desactive_definitivement || !user.est_actif) {
      throw new BadRequestException('Utilisateur désactivé ou non actif');
    }
    return user;
  }

  private async addMembersToEquipe(equipeId: number, membreIds: number[]): Promise<void> {
  const equipe = await this.equipeRepository.findOne({ where: { id: equipeId } });
  if (!equipe) {
    throw new NotFoundException('Équipe non trouvée');
  }
  console.log('Equipe found with ID:', equipe.id);
  for (const membreId of membreIds) {
    const membre = await this.findUserWithRole(membreId, 'Employee');
    const existing = await this.userTeamRepository.findOne({
      where: { utilisateur: { id: membreId }, equipe: { id: equipeId } },
    });
    if (!existing) {
      const userTeam = this.userTeamRepository.create({
        utilisateur: membre,
        equipe: equipe,
      });
      // Forcer l'association explicite de equipe_id
      userTeam.equipe = equipe; // Réassure la relation
      console.log('Created userTeam with equipeId:', userTeam.equipe?.id);
      await this.userTeamRepository.save(userTeam);
      console.log('Saved userTeam with equipeId:', userTeam.equipe?.id);
      await this.mailService.sendAssignmentEmail(membre.email, `${membre.prenom} ${membre.nom}`, 'Membre', equipe.nom);
    }
  }
}
  // Supprimer des membres d'une équipe
  async removeMembersFromEquipe(equipeId: number, membreIds: number[]): Promise<void> {
    const equipe = await this.equipeRepository.findOne({ where: { id: equipeId } });
    if (!equipe) {
      throw new NotFoundException('Équipe non trouvée');
    }
    for (const membreId of membreIds) {
      const userTeam = await this.userTeamRepository.findOne({
        where: { utilisateur: { id: membreId }, equipe: { id: equipeId } },
      });
      if (userTeam) {
        await this.userTeamRepository.remove(userTeam);
      }
    }
  }

    // Nouvelle méthode pour trouver le département d'un utilisateur
async findDepartmentByUser(userId: number): Promise<Departement | null> {
  const user = await this.utilisateurRepository.findOne({
    where: { id: userId },
    relations: ['userTeams', 'userTeams.equipe', 'userTeams.equipe.departement'],
  });
  console.log('Utilisateur trouvé:', user ? { id: user.id, userTeams: user.userTeams } : 'Aucun utilisateur');
  if (!user || !user.userTeams || user.userTeams.length === 0) {
    console.warn(`Aucun userTeam trouvé pour l'utilisateur ${userId}`);
    return null;
  }

  // Trouver la première équipe avec un département valide
  const validTeam = user.userTeams.find(team => team.equipe && team.equipe.departement);
  if (!validTeam) {
    console.warn(`Aucune équipe valide avec département trouvée pour l'utilisateur ${userId}`);
    return null;
  }

  console.log('Équipe valide trouvée:', {
    equipe_id: validTeam.equipe.id,
    equipe_nom: validTeam.equipe.nom,
    departement_id: validTeam.equipe.departement.id,
  });
  return validTeam.equipe.departement;
}

  // Nouvelle fonction pour récupérer une équipe pour le calendrier
  async findEquipeForCalendar(equipeId: number, user: JwtPayload): Promise<Equipe> {
    const equipe = await this.equipeRepository.findOne({
      where: { id: equipeId },
      relations: ['departement', 'departement.rh', 'departement.manager', 'userTeams', 'userTeams.utilisateur'],
    });
    if (!equipe) {
      throw new NotFoundException('Équipe non trouvée');
    }

    // Vérifier l'accès selon le rôle de l'utilisateur
    if (user.roles.includes('Admin')) {
      return equipe; // Admin a accès à toutes les équipes
    }

    if (user.roles.includes('RH') || user.roles.includes('Manager')) {
      if (equipe.departement && (equipe.departement.rh?.id === user.id || equipe.departement.manager?.id === user.id)) {
        return equipe;
      }
    }

    if (user.roles.includes('Employee')) {
      const isMember = equipe.userTeams.some(userTeam => userTeam.utilisateur.id === user.id);
      if (isMember) {
        return equipe;
      }
    }

    throw new ForbiddenException('Accès refusé à cette équipe');
  }

}