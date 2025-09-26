import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Conge } from './entities/conge.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { MailService } from '../auth/mail.service';
import { DepartementsService } from '../departements/departements.service';
import { CreateCongeDto } from './dto/create-conge.dto';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@Injectable()
export class CongesService {
  constructor(
    @InjectRepository(Conge)
    private congeRepository: Repository<Conge>,
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
    private mailService: MailService,
    private departementsService: DepartementsService,
  ) {}

  // Créer une nouvelle demande de congé avec justificatif optionnel
  async create(userId: number, createCongeDto: CreateCongeDto, justificatif?: Express.Multer.File): Promise<Conge> {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: userId },
      relations: ['userRoles', 'userRoles.role'],
    });
    if (!utilisateur) throw new NotFoundException('Utilisateur non trouvé');
    if (utilisateur.est_desactive_definitivement) throw new ForbiddenException('Compte désactivé');

    // Vérifier que la date de fin est après la date de début
    const dateDebut = new Date(createCongeDto.date_debut);
    const dateFin = new Date(createCongeDto.date_fin);
    if (dateFin <= dateDebut) throw new BadRequestException('La date de fin doit être postérieure à la date de début');

    // Vérifier l'existence d'une demande similaire en attente
    const existingRequest = await this.congeRepository.findOne({
      where: {
        utilisateur: { id: userId },
        type: createCongeDto.type,
        date_debut: dateDebut,
        date_fin: dateFin,
        statut: 'Pending',
      },
    });
    if (existingRequest) {
      throw new BadRequestException('Une demande similaire est déjà en attente.');
    }

    let justificatifPath: string | null = null;
    if (justificatif) {
      justificatifPath = `Uploads/justificatifs/${justificatif.filename}`;
    }

    const conge = this.congeRepository.create({
      utilisateur,
      type: createCongeDto.type,
      date_debut: dateDebut,
      date_fin: dateFin,
      raison: createCongeDto.raison,
      justificatif_path: justificatifPath,
      statut: 'Pending',
      date_soumission: new Date(),
    });

    const savedConge = await this.congeRepository.save(conge);
    await this.handleWorkflow(savedConge);
    return savedConge;
  }

  // Gérer le workflow d'approbation
  private async handleWorkflow(conge: Conge): Promise<void> {
    const userPayload: JwtPayload = {
      id: conge.utilisateur.id,
      email: conge.utilisateur.email,
      roles: conge.utilisateur.userRoles ? conge.utilisateur.userRoles.map(ur => ur.role.nom) : [],
    };

    const departements = await this.departementsService.findAll(userPayload);
    if (departements.length === 0) throw new BadRequestException('Aucun département trouvé pour cet utilisateur');

    const departement = departements[0]; // On prend le premier département (assume un seul principal)

    let approver: Utilisateur | null = null;
    let subject = 'Nouvelle demande de congé à approuver';

    if (userPayload.roles.includes('Manager')) {
      // Demande d'un Manager : va directement au RH
      approver = departement.rh;
      subject = 'Nouvelle demande de congé à approuver (de Manager)';
    } else {
      // Demande d'un Employee : va au Manager
      approver = departement.manager;
      subject = 'Nouvelle demande de congé à approuver (de Employee)';
    }

    if (!approver) throw new BadRequestException('Aucun approbateur trouvé pour ce département');

    await this.mailService.sendCongeNotification(
      approver.email,
      `${approver.prenom} ${approver.nom}`,
      subject,
      conge.id,
    );
  }

  // Récupérer les demandes d'un utilisateur
  async getUserRequests(userId: number): Promise<Conge[]> {
    const utilisateur = await this.utilisateurRepository.findOne({ where: { id: userId } });
    if (!utilisateur) throw new NotFoundException('Utilisateur non trouvé');
    if (utilisateur.est_desactive_definitivement) throw new ForbiddenException('Compte désactivé');

    return this.congeRepository.find({
      where: { utilisateur: { id: userId } },
      relations: ['utilisateur', 'managerApprobation', 'rhApprobation'],
      order: { date_soumission: 'DESC' },
    });
  }

async getPendingRequestsForApprover(user: JwtPayload): Promise<Conge[]> {
  const utilisateur = await this.utilisateurRepository.findOne({
    where: { id: user.id },
    relations: ['userRoles', 'userRoles.role'],
  });
  if (!utilisateur) throw new NotFoundException('Utilisateur non trouvé');
  if (utilisateur.est_desactive_definitivement) throw new ForbiddenException('Compte désactivé');

  const departements = await this.departementsService.findAll(user);
  const deptIds = departements.map(d => d.id);
  console.log('Department IDs:', deptIds); // Debug log

  const query = this.congeRepository
    .createQueryBuilder('conge')
    .leftJoinAndSelect('conge.utilisateur', 'utilisateur')
    .leftJoin('utilisateur.userTeams', 'userTeams')
    .leftJoin('userTeams.equipe', 'equipe')
    .leftJoin('equipe.departement', 'departement')
    .leftJoinAndSelect('conge.managerApprobation', 'managerApprobation')
    .leftJoinAndSelect('conge.rhApprobation', 'rhApprobation')
    .leftJoin('utilisateur.userRoles', 'userRoles')
    .leftJoin('userRoles.role', 'role');

  if (user.roles.includes('Manager')) {
    // Manager sees Pending requests from non-managers in their departments
    query
      .where('departement.id IN (:...deptIds)', { deptIds })
      .andWhere('conge.statut = :statut', { statut: 'Pending' })
      .andWhere('(role.nom IS NULL OR role.nom != :managerRole)', { managerRole: 'Manager' });
  } else if (user.roles.includes('RH')) {
    // RH sees ManagerApproved requests from employees in their departments
    // and Pending requests from managers (regardless of department)
    query.where(
      '(departement.id IN (:...deptIds) AND conge.statut = :managerApproved) OR ' +
      '(conge.statut = :pending AND role.nom = :managerRole)',
      { deptIds, managerApproved: 'ManagerApproved', pending: 'Pending', managerRole: 'Manager' }
    );
  }

  const requests = await query.getMany();
  console.log('Requests found:', requests); // Debug log
  return requests;
}

  // Mettre à jour le statut d'une demande
async updateStatus(congeId: number, newStatut: 'ManagerApproved' | 'Approved' | 'Rejected', user: JwtPayload): Promise<Conge> {
  const conge = await this.congeRepository.findOne({
    where: { id: congeId },
    relations: ['utilisateur', 'utilisateur.userRoles', 'utilisateur.userRoles.role', 'managerApprobation', 'rhApprobation'],
  });
  if (!conge) throw new NotFoundException('Demande non trouvée');

  await this.validateApprover(conge, user, newStatut);

  conge.statut = newStatut;
  if (newStatut === 'ManagerApproved') {
    conge.managerApprobation = await this.utilisateurRepository.findOne({ where: { id: user.id } });
  } else if (newStatut === 'Approved' || newStatut === 'Rejected') {
    conge.rhApprobation = await this.utilisateurRepository.findOne({ where: { id: user.id } });
  }

  const savedConge = await this.congeRepository.save(conge);
  await this.sendStatusUpdateNotification(savedConge);

  if (newStatut === 'Approved') {
    // Convertir les dates en objets Date si elles sont des chaînes
    const dateDebut = typeof conge.date_debut === 'string' ? new Date(conge.date_debut) : conge.date_debut;
    const dateFin = typeof conge.date_fin === 'string' ? new Date(conge.date_fin) : conge.date_fin;

    // Vérifier que les dates sont valides
    if (isNaN(dateDebut.getTime()) || isNaN(dateFin.getTime())) {
      throw new BadRequestException('Dates invalides pour l\'envoi de l\'email');
    }

    await this.mailService.sendCongeApprovedEmail(
      conge.utilisateur.email,
      `${conge.utilisateur.prenom} ${conge.utilisateur.nom}`,
      dateDebut,
      dateFin,
    );
  }

  return savedConge;
}

  // Valider si l'utilisateur est l'approbateur correct
  private async validateApprover(conge: Conge, user: JwtPayload, newStatut: string): Promise<void> {
    const userPayload: JwtPayload = {
      id: conge.utilisateur.id,
      email: conge.utilisateur.email,
      roles: conge.utilisateur.userRoles ? conge.utilisateur.userRoles.map(ur => ur.role.nom) : [],
    };
    const departements = await this.departementsService.findAll(userPayload);
    if (departements.length === 0) throw new BadRequestException('Aucun département trouvé');

    const departement = departements[0];

    const isManagerRequest = userPayload.roles.includes('Manager');

    if (user.roles.includes('Manager') && departement.manager?.id === user.id) {
      if (conge.statut !== 'Pending' || isManagerRequest) {
        throw new ForbiddenException('Non autorisé pour cette demande');
      }
      if (conge.utilisateur.id === user.id) {
        throw new ForbiddenException('Un Manager ne peut pas approuver sa propre demande');
      }
      if (newStatut !== 'ManagerApproved' && newStatut !== 'Rejected') {
        throw new ForbiddenException('Action invalide pour Manager');
      }
    } else if (user.roles.includes('RH') && departement.rh?.id === user.id) {
      if (isManagerRequest) {
        if (conge.statut !== 'Pending') {
          throw new ForbiddenException('Statut invalide pour demande de Manager');
        }
      } else {
        if (conge.statut !== 'ManagerApproved') {
          throw new ForbiddenException('Attente approbation Manager');
        }
      }
      if (newStatut !== 'Approved' && newStatut !== 'Rejected') {
        throw new ForbiddenException('Action invalide pour RH');
      }
    } else {
      throw new ForbiddenException('Non autorisé à approuver cette demande');
    }
  }

  // Envoyer les notifications de mise à jour
  private async sendStatusUpdateNotification(conge: Conge): Promise<void> {
    const demandeurEmail = conge.utilisateur.email;
    const demandeurName = `${conge.utilisateur.prenom} ${conge.utilisateur.nom}`;
    let subject = '';
    if (conge.statut === 'ManagerApproved') {
      subject = 'Votre demande de congé a été approuvée par le Manager';
    } else if (conge.statut === 'Approved') {
      subject = 'Votre demande de congé a été approuvée définitivement';
    } else if (conge.statut === 'Rejected') {
      subject = 'Votre demande de congé a été rejetée';
    }

    await this.mailService.sendCongeNotification(demandeurEmail, demandeurName, subject, conge.id);

    if (conge.statut === 'ManagerApproved') {
      const departements = await this.departementsService.findAll({
        id: conge.utilisateur.id,
        email: conge.utilisateur.email,
        roles: conge.utilisateur.userRoles ? conge.utilisateur.userRoles.map(ur => ur.role.nom) : [],
      });
      const departement = departements[0];
      if (departement.rh) {
        await this.mailService.sendCongeNotification(
          departement.rh.email,
          `${departement.rh.prenom} ${departement.rh.nom}`,
          'Nouvelle demande de congé approuvée par Manager, en attente de validation RH',
          conge.id,
        );
      }
    }
  }

  // Récupérer toutes les demandes (Admin)
  async findAll(): Promise<Conge[]> {
    return this.congeRepository.find({
      relations: ['utilisateur', 'managerApprobation', 'rhApprobation'],
      order: { date_soumission: 'DESC' },
    });
  }

  // Tâche planifiée pour rappels 48h avant fin du congé
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async sendReminders(): Promise<void> {
    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    in48h.setHours(0, 0, 0, 0); // Normaliser à minuit

    const conges = await this.congeRepository.find({
      where: {
        statut: 'Approved',
        date_fin: in48h,
      },
      relations: ['utilisateur'],
    });

    for (const conge of conges) {
      await this.mailService.sendCongeReminderEmail(
        conge.utilisateur.email,
        `${conge.utilisateur.prenom} ${conge.utilisateur.nom}`,
        conge.date_fin,
      );
    }
  }


  // Nouvelle méthode pour vérifier l'accès au justificatif
async verifyJustificatifAccess(user: JwtPayload, filename: string): Promise<void> {
  console.log('Vérification accès pour fichier:', filename, 'Utilisateur:', user.id);
  const conge = await this.congeRepository.findOne({
    where: { justificatif_path: Like(`%${filename}`) },
    relations: ['utilisateur', 'utilisateur.userRoles', 'utilisateur.userRoles.role'],
  });
  console.log('Congé trouvé:', conge ? { id: conge.id, justificatif_path: conge.justificatif_path, utilisateur_id: conge.utilisateur.id } : 'Aucun congé');
  if (!conge) {
    throw new NotFoundException('Demande associée au fichier non trouvée');
  }

  const userEntity = await this.utilisateurRepository.findOne({
    where: { id: user.id },
    relations: ['userRoles', 'userRoles.role'],
  });
  if (!userEntity) {
    throw new NotFoundException('Utilisateur non trouvé');
  }

  const userRoles = userEntity.userRoles.map(ur => ur.role.nom);
  console.log('Rôles utilisateur connecté:', userRoles);

  const isRequestor = conge.utilisateur.id === user.id;
  const isAdmin = userRoles.includes('Admin');
  let isManagerOrRH = false;

  if (userRoles.includes('Manager') || userRoles.includes('RH')) {
    const departements = await this.departementsService.findAll(user);
    const deptIds = departements.map(d => d.id);
    console.log('Départements du Manager:', deptIds);
    const congeDept = await this.departementsService.findDepartmentByUser(conge.utilisateur.id);
    console.log('Département du demandeur:', congeDept ? congeDept.id : 'Aucun département');
    if (congeDept) {
      isManagerOrRH = deptIds.includes(congeDept.id);
    } else {
      console.warn(`Aucun département trouvé pour l'utilisateur ${conge.utilisateur.id}`);
    }
  }

  console.log('Permissions:', { isRequestor, isAdmin, isManagerOrRH });
  if (!isRequestor && !isAdmin && !isManagerOrRH) {
    throw new ForbiddenException('Non autorisé à accéder à ce justificatif');
  }
}

// Nouvelle méthode pour récupérer les congés d'une équipe pour FullCalendar
  async getCongesForCalendar(equipeId: number, user: JwtPayload): Promise<any[]> {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: user.id },
      relations: ['userRoles', 'userRoles.role'],
    });
    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }
    if (utilisateur.est_desactive_definitivement) {
      throw new ForbiddenException('Compte désactivé');
    }

    // Utiliser la nouvelle fonction findEquipeForCalendar
    await this.departementsService.findEquipeForCalendar(equipeId, user);

    // Récupérer les congés approuvés des membres de l'équipe
    const conges = await this.congeRepository
      .createQueryBuilder('conge')
      .leftJoinAndSelect('conge.utilisateur', 'utilisateur')
      .leftJoin('utilisateur.userTeams', 'userTeams')
      .leftJoin('userTeams.equipe', 'equipe')
      .where('equipe.id = :equipeId', { equipeId })
      .andWhere('conge.statut = :statut', { statut: 'Approved' })
      .getMany();

    // Formatter les données pour FullCalendar
    return conges.map(conge => {
      const dateDebut = typeof conge.date_debut === 'string' ? new Date(conge.date_debut) : conge.date_debut;
      const dateFin = typeof conge.date_fin === 'string' ? new Date(conge.date_fin) : conge.date_fin;

      if (isNaN(dateDebut.getTime()) || isNaN(dateFin.getTime())) {
        throw new BadRequestException('Dates invalides pour le congé ID: ' + conge.id);
      }

      return {
        id: conge.id.toString(),
        title: `${conge.utilisateur.prenom} ${conge.utilisateur.nom} - ${conge.type}`,
        start: dateDebut.toISOString(),
        end: dateFin.toISOString(),
        resourceId: equipeId.toString(),
        extendedProps: {
          utilisateurId: conge.utilisateur.id,
          type: conge.type,
          raison: conge.raison || '',
        },
      };
    });
  }
}