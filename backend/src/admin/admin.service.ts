// src/admin/admin.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { Conge } from '../conges/entities/conge.entity';
import { Evaluation } from '../evaluations/entities/evaluation.entity';
import { Departement } from '../departements/entities/departement.entity';
import { UserRole } from '../auth/entities/user-role.entity';
import { Role } from '../auth/entities/role.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
    @InjectRepository(Conge)
    private congeRepository: Repository<Conge>,
    @InjectRepository(Evaluation)
    private evaluationRepository: Repository<Evaluation>,
    @InjectRepository(Departement)
    private departementRepository: Repository<Departement>,
    @InjectRepository(UserRole)
    private userRoleRepository: Repository<UserRole>,
    @InjectRepository(Role)
    private roleRepository: Repository<Role>,
  ) {}

  async getPlatformStatistics() {
    // Statistiques de base
    const totalUsers = await this.utilisateurRepository.count({
      where: { est_desactive_definitivement: false }
    });
    
    const activeUsers = await this.utilisateurRepository.count({ 
      where: { 
        est_actif: true,
        est_desactive_definitivement: false 
      } 
    });
    
    // Demandes en attente
    const pendingRequests = await this.congeRepository.count({ 
      where: { statut: 'Pending' } 
    });

    // Évaluations ce mois
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    
    const monthlyEvaluations = await this.evaluationRepository.count({
      where: {
        date_evaluation: Between(startOfMonth, new Date())
      }
    });

    // Répartition par rôle - méthode corrigée
    const userRoles = await this.userRoleRepository
      .createQueryBuilder('userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .leftJoinAndSelect('userRole.utilisateur', 'utilisateur')
      .select('role.nom', 'role')
      .addSelect('COUNT(userRole.id)', 'count')
      .where('utilisateur.est_actif = :estActif', { estActif: true })
      .andWhere('utilisateur.est_desactive_definitivement = :estDesactive', { estDesactive: false })
      .groupBy('role.nom')
      .getRawMany();

    // Inscriptions mensuelles (6 derniers mois)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    const monthlyRegistrations = await this.utilisateurRepository
      .createQueryBuilder('user')
      .select("DATE_FORMAT(user.date_creation, '%Y-%m')", 'month')
      .addSelect('COUNT(user.id)', 'count')
      .where('user.date_creation >= :sixMonthsAgo', { sixMonthsAgo })
      .andWhere('user.est_desactive_definitivement = :desactive', { desactive: false })
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    // Statistiques par département
    const departmentStats = await this.departementRepository
      .createQueryBuilder('departement')
      .leftJoin('departement.equipes', 'equipes')
      .leftJoin('equipes.userTeams', 'userTeams')
      .leftJoin('userTeams.utilisateur', 'utilisateur')
      .select('departement.nom', 'nom')
      .addSelect('COUNT(DISTINCT utilisateur.id)', 'employeeCount')
      .where('utilisateur.est_desactive_definitivement = :desactive', { desactive: false })
      .groupBy('departement.id')
      .getRawMany();

    // Statistiques d'évaluation (moyennes mensuelles)
    const evaluationStats = await this.evaluationRepository
      .createQueryBuilder('evaluation')
      .select("DATE_FORMAT(evaluation.date_evaluation, '%Y-%m')", 'month')
      .addSelect('AVG(evaluation.score_total)', 'averageScore')
      .where('evaluation.score_total IS NOT NULL')
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    // Activités récentes (dernières connexions)
    const recentActivities = await this.utilisateurRepository
      .createQueryBuilder('user')
      .select(['user.nom', 'user.prenom', 'user.dernier_connexion'])
      .where('user.dernier_connexion IS NOT NULL')
      .andWhere('user.est_desactive_definitivement = :desactive', { desactive: false })
      .orderBy('user.dernier_connexion', 'DESC')
      .take(10)
      .getMany();

    const formattedActivities = recentActivities.map(user => ({
      userName: `${user.prenom} ${user.nom}`,
      action: 'Connexion',
      date: user.dernier_connexion
    }));

    return {
      totalUsers,
      activeUsers,
      pendingRequests,
      monthlyEvaluations,
      userRoles,
      monthlyRegistrations,
      departmentStats,
      evaluationStats,
      recentActivities: formattedActivities
    };
  }

   async getAllUsers(filters?: {
    includeDisabled?: boolean;
    onlyActive?: boolean;
    role?: string;
  }) {
    let query = this.userRoleRepository
      .createQueryBuilder('userRole')
      .leftJoinAndSelect('userRole.utilisateur', 'utilisateur')
      .leftJoinAndSelect('userRole.role', 'role')
      .select([
        'utilisateur.id',
        'utilisateur.nom',
        'utilisateur.prenom',
        'utilisateur.email',
        'utilisateur.poste',
        'utilisateur.est_actif',
        'utilisateur.est_desactive_definitivement',
        'utilisateur.date_creation',
        'utilisateur.dernier_connexion',
        'role.nom'
      ]);

    // Filtre: inclure les utilisateurs désactivés définitivement?
    if (!filters?.includeDisabled) {
      query = query.where('utilisateur.est_desactive_definitivement = :desactive', {
        desactive: false
      });
    }

    // Filtre: seulement les utilisateurs actifs?
    if (filters?.onlyActive) {
      query = query.andWhere('utilisateur.est_actif = :actif', {
        actif: true
      });
    }

    // Filtre: par rôle spécifique?
    if (filters?.role) {
      query = query.andWhere('role.nom = :role', {
        role: filters.role
      });
    }

    query = query.orderBy('utilisateur.id', 'ASC');

    const userRoles = await query.getRawMany();

    // Grouper par utilisateur
    const usersMap = new Map();
    
    userRoles.forEach(ur => {
      const userId = ur.utilisateur_id;
      if (!usersMap.has(userId)) {
        usersMap.set(userId, {
          id: ur.utilisateur_id,
          nom: ur.utilisateur_nom,
          prenom: ur.utilisateur_prenom,
          email: ur.utilisateur_email,
          poste: ur.utilisateur_poste,
          est_actif: ur.utilisateur_est_actif,
          est_desactive_definitivement: ur.utilisateur_est_desactive_definitivement,
          date_creation: ur.utilisateur_date_creation,
          dernier_connexion: ur.utilisateur_dernier_connexion,
          roles: []
        });
      }
      if (ur.role_nom) {
        usersMap.get(userId).roles.push(ur.role_nom);
      }
    });

    // Convertir en array et sélectionner le rôle principal
    return Array.from(usersMap.values()).map(user => ({
      id: user.id,
      nom: user.nom,
      prenom: user.prenom,
      email: user.email,
      poste: user.poste,
      est_actif: user.est_actif,
      est_desactive_definitivement: user.est_desactive_definitivement,
      date_creation: user.date_creation,
      dernier_connexion: user.dernier_connexion,
      role: user.roles.length > 0 ? user.roles[0] : 'Non défini'
    }));
  }

  async updateUser(userId: number, updateData: Partial<Utilisateur>) {
    const user = await this.utilisateurRepository.findOne({ 
      where: { id: userId },
      relations: ['userRoles', 'userRoles.role']
    });
    
    if (!user) {
      throw new Error('Utilisateur non trouvé');
    }

    Object.assign(user, updateData);
    const updatedUser = await this.utilisateurRepository.save(user);
    
    return {
      id: updatedUser.id,
      nom: updatedUser.nom,
      prenom: updatedUser.prenom,
      email: updatedUser.email,
      poste: updatedUser.poste,
      est_actif: updatedUser.est_actif,
      est_desactive_definitivement: updatedUser.est_desactive_definitivement,
      date_creation: updatedUser.date_creation,
      dernier_connexion: updatedUser.dernier_connexion,
      role: updatedUser.userRoles && updatedUser.userRoles.length > 0 
        ? updatedUser.userRoles[0].role.nom 
        : 'Non défini'
    };
  }

  async deleteUser(userId: number) {
    const user = await this.utilisateurRepository.findOne({ 
      where: { id: userId },
      relations: ['userRoles']
    });

    if (!user) {
      throw new Error('Utilisateur non trouvé');
    }

    // Supprimer les userRoles d'abord
    if (user.userRoles && user.userRoles.length > 0) {
      await this.userRoleRepository.remove(user.userRoles);
    }

    // Puis supprimer l'utilisateur
    await this.utilisateurRepository.remove(user);
  }

  async toggleUserStatus(userId: number, isActive: boolean) {
    const user = await this.utilisateurRepository.findOne({ 
      where: { id: userId },
      relations: ['userRoles', 'userRoles.role']
    });
    
    if (!user) {
      throw new Error('Utilisateur non trouvé');
    }

    user.est_actif = isActive;
    const updatedUser = await this.utilisateurRepository.save(user);
    
    return {
      id: updatedUser.id,
      nom: updatedUser.nom,
      prenom: updatedUser.prenom,
      email: updatedUser.email,
      poste: updatedUser.poste,
      est_actif: updatedUser.est_actif,
      est_desactive_definitivement: updatedUser.est_desactive_definitivement,
      date_creation: updatedUser.date_creation,
      dernier_connexion: updatedUser.dernier_connexion,
      role: updatedUser.userRoles && updatedUser.userRoles.length > 0 
        ? updatedUser.userRoles[0].role.nom 
        : 'Non défini'
    };
  }

  // Méthode utilitaire pour debug
  async debugUserRoles() {
    const users = await this.utilisateurRepository.find({
      relations: ['userRoles', 'userRoles.role'],
      where: { est_desactive_definitivement: false }
    });

    const debugInfo = users.map(user => ({
      id: user.id,
      email: user.email,
      userRolesCount: user.userRoles ? user.userRoles.length : 0,
      roles: user.userRoles ? user.userRoles.map(ur => ur.role?.nom) : []
    }));

    return debugInfo;
  }
}