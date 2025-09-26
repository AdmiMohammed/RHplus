// src/evaluations/evaluations.service.ts
import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, EntityManager } from 'typeorm';
import { Evaluation, EvaluationStatut } from './entities/evaluation.entity';
import { EvaluationDetail } from './entities/evaluation-detail.entity';
import { Competence, CompetenceCategorie } from './entities/competence.entity';
import { UserCompetence } from './entities/user-competence.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { CreateEvaluationDto } from './dto/create-evaluation.dto';
import { UpdateEvaluationDto } from './dto/update-evaluation.dto';
import { CreateCompetenceDto } from './dto/create-competence.dto';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { MailService } from '../auth/mail.service';
import * as path from 'path';
import * as fs from 'fs';
const PDFDocument = require('pdfkit');

@Injectable()
export class EvaluationsService {
  constructor(
    @InjectRepository(Evaluation)
    private evaluationRepository: Repository<Evaluation>,
    @InjectRepository(EvaluationDetail)
    private evaluationDetailRepository: Repository<EvaluationDetail>,
    @InjectRepository(Competence)
    private competenceRepository: Repository<Competence>,
    @InjectRepository(UserCompetence)
    private userCompetenceRepository: Repository<UserCompetence>,
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
    private mailService: MailService,
  ) {}

  async createEvaluation(user: JwtPayload, createEvaluationDto: CreateEvaluationDto): Promise<Evaluation> {
    // Vérifier que l'évaluateur existe
    const evaluateur = await this.utilisateurRepository.findOne({
      where: { id: user.id },
      relations: ['userRoles', 'userRoles.role']
    });
    if (!evaluateur) {
      throw new NotFoundException('Évaluateur non trouvé');
    }

    // Vérifier que l'employé évalué existe
    const employe = await this.utilisateurRepository.findOne({
      where: { id: createEvaluationDto.utilisateur_id },
      relations: ['userRoles', 'userRoles.role']
    });
    if (!employe) {
      throw new NotFoundException('Employé non trouvé');
    }

    // Vérifier les permissions (Manager ou RH seulement)
    const isManager = evaluateur.userRoles.some(ur => ur.role.nom === 'Manager');
    const isRH = evaluateur.userRoles.some(ur => ur.role.nom === 'RH');
    
    if (!isManager && !isRH) {
      throw new ForbiddenException('Seuls les Managers et RH peuvent créer des évaluations');
    }

    // Vérifier les compétences
    const competenceIds = createEvaluationDto.details.map(detail => detail.competence_id);
    const competences = await this.competenceRepository.find({
      where: { id: In(competenceIds) }
    });

    if (competences.length !== competenceIds.length) {
      throw new NotFoundException('Certaines compétences n\'existent pas');
    }

    // Créer l'évaluation
    const evaluation = this.evaluationRepository.create({
      utilisateur: employe,
      evaluateur: evaluateur,
      periode_evaluation: createEvaluationDto.periode_evaluation,
      commentaire_general: createEvaluationDto.commentaire_general,
      statut: EvaluationStatut.BROUILLON
    });

    const savedEvaluation = await this.evaluationRepository.save(evaluation);

    // Créer les détails d'évaluation
    const evaluationDetails = createEvaluationDto.details.map(detail => {
      const competence = competences.find(c => c.id === detail.competence_id);
      return this.evaluationDetailRepository.create({
        evaluation: savedEvaluation,
        competence: competence!,
        note: detail.note,
        commentaire: detail.commentaire
      });
    });

    await this.evaluationDetailRepository.save(evaluationDetails);

    // Calculer le score total
    await this.calculateScoreTotal(savedEvaluation.id);

    return this.findOne(savedEvaluation.id, user);
  }

  // private async calculateScoreTotal(evaluationId: number): Promise<void> {
  //   const evaluation = await this.evaluationRepository.findOne({
  //     where: { id: evaluationId },
  //     relations: ['details', 'details.competence', 'utilisateur', 'utilisateur.userRoles', 'utilisateur.userRoles.role']
  //   });

  //   if (!evaluation) return;

  //   const poste = evaluation.utilisateur.poste;
  //   let poidsTechnique = 0.5; // Par défaut 50/50
  //   let poidsSoftSkills = 0.5;

  //   // Pondérations selon le type de poste
  //   if (poste?.toLowerCase().includes('dev') || poste?.toLowerCase().includes('développeur')) {
  //     poidsTechnique = 0.6;
  //     poidsSoftSkills = 0.4;
  //   } else if (poste?.toLowerCase().includes('manager') || poste?.toLowerCase().includes('rh')) {
  //     poidsTechnique = 0.4;
  //     poidsSoftSkills = 0.6;
  //   } else if (poste?.toLowerCase().includes('commercial') || poste?.toLowerCase().includes('vente')) {
  //     poidsTechnique = 0.3;
  //     poidsSoftSkills = 0.7;
  //   }

  //   let totalScore = 0;
  //   let totalPoids = 0;

  //   for (const detail of evaluation.details) {
  //     let poids = 1;
      
  //     if (detail.competence.categorie === CompetenceCategorie.HARDSKILL) {
  //       poids = poidsTechnique;
  //     } else if (detail.competence.categorie === CompetenceCategorie.SOFTSKILL) {
  //       poids = poidsSoftSkills;
  //     }

  //     totalScore += detail.note * poids;
  //     totalPoids += poids;
  //   }

  //   evaluation.score_total = totalPoids > 0 ? parseFloat((totalScore / totalPoids).toFixed(2)) : 0;
  //   await this.evaluationRepository.save(evaluation);
  // }

  async findAll(user: JwtPayload): Promise<Evaluation[]> {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: user.id },
      relations: ['userRoles', 'userRoles.role']
    });

    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }

    const isAdmin = utilisateur.userRoles.some(ur => ur.role.nom === 'Admin');
    const isRH = utilisateur.userRoles.some(ur => ur.role.nom === 'RH');

    let query = this.evaluationRepository
      .createQueryBuilder('evaluation')
      .leftJoinAndSelect('evaluation.utilisateur', 'utilisateur')
      .leftJoinAndSelect('evaluation.evaluateur', 'evaluateur')
      .leftJoinAndSelect('evaluation.details', 'details')
      .leftJoinAndSelect('details.competence', 'competence')
      .orderBy('evaluation.date_evaluation', 'DESC');

    if (!isAdmin && !isRH) {
      // Managers voient seulement leurs évaluations ou celles de leur équipe
      query = query.where('evaluation.evaluateur_id = :userId OR evaluation.utilisateur_id = :userId', {
        userId: user.id
      });
    }

    return query.getMany();
  }

  async findOne(id: number, user: JwtPayload): Promise<Evaluation> {
    const evaluation = await this.evaluationRepository.findOne({
      where: { id },
      relations: [
        'utilisateur', 
        'evaluateur', 
        'details', 
        'details.competence',
        'utilisateur.userRoles',
        'utilisateur.userRoles.role',
        'evaluateur.userRoles',
        'evaluateur.userRoles.role'
      ]
    });

    if (!evaluation) {
      throw new NotFoundException('Évaluation non trouvée');
    }

    // Vérifier les permissions
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: user.id },
      relations: ['userRoles', 'userRoles.role']
    });

    if (!utilisateur) {
      throw new NotFoundException('Utilisateur non trouvé');
    }

    const isAdmin = utilisateur.userRoles.some(ur => ur.role.nom === 'Admin');
    const isRH = utilisateur.userRoles.some(ur => ur.role.nom === 'RH');
    const isEvaluateur = evaluation.evaluateur.id === user.id;
    const isEvalue = evaluation.utilisateur.id === user.id;

    if (!isAdmin && !isRH && !isEvaluateur && !isEvalue) {
      throw new ForbiddenException('Accès non autorisé à cette évaluation');
    }

    return evaluation;
  }

async updateEvaluation(id: number, updateEvaluationDto: UpdateEvaluationDto, user: JwtPayload): Promise<Evaluation> {
  const evaluation = await this.findOne(id, user);

  // Vérifier que seul l'évaluateur peut modifier
  if (evaluation.evaluateur.id !== user.id) {
    throw new ForbiddenException("Seul l'évaluateur peut modifier cette évaluation");
  }

  // Vérifier que l'évaluation n'est pas finalisée
  if (evaluation.statut === EvaluationStatut.FINALISEE) {
    throw new BadRequestException("Impossible de modifier une évaluation finalisée");
  }

  // Utiliser une transaction pour garantir l'atomicité
  return await this.evaluationRepository.manager.transaction(async (transactionalEntityManager) => {
    
    // Mettre à jour les champs de base
    if (updateEvaluationDto.commentaire_general !== undefined) {
      evaluation.commentaire_general = updateEvaluationDto.commentaire_general;
    }

    if (updateEvaluationDto.periode_evaluation !== undefined) {
      evaluation.periode_evaluation = updateEvaluationDto.periode_evaluation;
    }

    // Sauvegarder les modifications de base d'abord
    await transactionalEntityManager.save(Evaluation, evaluation);

    // Gérer les détails de l'évaluation si fournis
    if (updateEvaluationDto.details !== undefined && Array.isArray(updateEvaluationDto.details)) {
      
      // Vérifier les compétences
      const competenceIds = updateEvaluationDto.details.map(detail => detail.competence_id);
      const competences = await transactionalEntityManager.find(Competence, {
        where: { id: In(competenceIds) },
      });

      if (competences.length !== new Set(competenceIds).size) {
        throw new NotFoundException("Certaines compétences n'existent pas");
      }

      // Récupérer tous les détails existants
      const existingDetails = await transactionalEntityManager.find(EvaluationDetail, {
        where: { evaluation: { id } },
        relations: ['competence'],
      });

      // Map pour faciliter l'accès aux détails existants par competence_id
      const existingDetailsMap = new Map();
      existingDetails.forEach(detail => {
        existingDetailsMap.set(detail.competence.id, detail);
      });

      // Préparer les opérations
      const detailsToSave: EvaluationDetail[] = [];
      const competenceIdsToKeep = new Set();

      // Traiter chaque détail de la requête
      for (const detailDto of updateEvaluationDto.details) {
        // Valider la note
        if (detailDto.note < 0 || detailDto.note > 5) {
          throw new BadRequestException("La note doit être comprise entre 0 et 5");
        }

        const competence = competences.find(c => c.id === detailDto.competence_id);
        if (!competence) {
          throw new NotFoundException(`Compétence ${detailDto.competence_id} non trouvée`);
        }

        let detail: EvaluationDetail;
        
        if (existingDetailsMap.has(detailDto.competence_id)) {
          // Mettre à jour le détail existant
          detail = existingDetailsMap.get(detailDto.competence_id);
          detail.note = detailDto.note;
          detail.commentaire = detailDto.commentaire ?? null;
        } else {
          // Créer un nouveau détail
          detail = transactionalEntityManager.create(EvaluationDetail, {
            evaluation: { id },
            competence,
            note: detailDto.note,
            commentaire: detailDto.commentaire ?? null,
          });
        }
        
        detailsToSave.push(detail);
        competenceIdsToKeep.add(detailDto.competence_id);
      }

      // Identifier les détails à supprimer (ceux qui existent mais ne sont pas dans la nouvelle requête)
      const detailsToDelete = existingDetails.filter(
        detail => !competenceIdsToKeep.has(detail.competence.id)
      );

      // Supprimer les détails obsolètes
      if (detailsToDelete.length > 0) {
        await transactionalEntityManager.remove(EvaluationDetail, detailsToDelete);
      }

      // Sauvegarder les détails (nouveaux et modifiés)
      if (detailsToSave.length > 0) {
        await transactionalEntityManager.save(EvaluationDetail, detailsToSave);
      }
    }

    // Recalculer le score total
    await this.calculateScoreTotal(id, transactionalEntityManager);

    // Retourner l'évaluation mise à jour
    return await this.findOne(id, user);
  });
}

// Méthode calculateScoreTotal modifiée pour accepter un entityManager transactionnel
private async calculateScoreTotal(
  evaluationId: number, 
  entityManager?: EntityManager
): Promise<void> {
  const manager = entityManager || this.evaluationRepository.manager;
  
  const details = await manager.find(EvaluationDetail, {
    where: { evaluation: { id: evaluationId } },
  });

  if (details.length === 0) {
    await manager.update(Evaluation, evaluationId, { score_total: null });
    return;
  }

  const totalScore = details.reduce((sum: any, detail: { note: any; }) => sum + detail.note, 0);
  const averageScore = totalScore / details.length;

  await manager.update(Evaluation, evaluationId, { 
    score_total: parseFloat(averageScore.toFixed(2)) 
  });
}

  async finalizeEvaluation(id: number, user: JwtPayload): Promise<Evaluation> {
    const evaluation = await this.findOne(id, user);
    
    // Vérifier que seul l'évaluateur peut finaliser
    if (evaluation.evaluateur.id !== user.id) {
      throw new ForbiddenException('Seul l\'évaluateur peut finaliser cette évaluation');
    }

    if (evaluation.statut === EvaluationStatut.FINALISEE) {
      throw new BadRequestException('L\'évaluation est déjà finalisée');
    }

    // Générer le PDF
    const pdfPath = await this.generateEvaluationPDF(evaluation);
    evaluation.rapport_pdf_path = pdfPath;
    evaluation.statut = EvaluationStatut.FINALISEE;

    await this.evaluationRepository.save(evaluation);

    // Mettre à jour les compétences de l'utilisateur
    await this.updateUserCompetences(evaluation);

    // Envoyer une notification
    await this.mailService.sendEvaluationNotification(
      evaluation.utilisateur.email,
      `${evaluation.utilisateur.prenom} ${evaluation.utilisateur.nom}`,
      evaluation.id
    );

    return evaluation;
  }

  private async generateEvaluationPDF(evaluation: Evaluation): Promise<string> {
    const doc = new PDFDocument();
    const fileName = `evaluation_${evaluation.id}_${Date.now()}.pdf`;
    const filePath = path.join(process.cwd(), 'uploads', 'evaluations', fileName);

    // Créer le dossier s'il n'existe pas
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Écrire le contenu du PDF
    doc.pipe(fs.createWriteStream(filePath));

    // En-tête
    doc.fontSize(20).text('RAPPORT D\'ÉVALUATION', 100, 100);
    doc.fontSize(12).text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, 100, 130);
    doc.text(`Période: ${evaluation.periode_evaluation || 'Non spécifiée'}`, 100, 150);
    doc.text(`Évalué: ${evaluation.utilisateur.prenom} ${evaluation.utilisateur.nom}`, 100, 170);
    doc.text(`Évaluateur: ${evaluation.evaluateur.prenom} ${evaluation.evaluateur.nom}`, 100, 190);
    doc.text(`Score total: ${evaluation.score_total}/5`, 100, 210);

    // Détails des compétences
    let y = 250;
    doc.fontSize(14).text('DÉTAIL DES COMPÉTENCES', 100, y);
    y += 30;

    evaluation.details.forEach(detail => {
      if (y > 700) {
        doc.addPage();
        y = 100;
      }

      doc.fontSize(12).text(`${detail.competence.nom} (${detail.competence.categorie}): ${detail.note}/5`, 100, y);
      y += 20;
      
      if (detail.commentaire) {
        doc.fontSize(10).text(`Commentaire: ${detail.commentaire}`, 120, y, { width: 400 });
        y += 30;
      } else {
        y += 10;
      }
    });

    // Commentaire général
    if (evaluation.commentaire_general) {
      if (y > 650) {
        doc.addPage();
        y = 100;
      }

      doc.fontSize(14).text('COMMENTAIRE GÉNÉRAL', 100, y);
      y += 30;
      doc.fontSize(12).text(evaluation.commentaire_general, 100, y, { width: 400 });
    }

    doc.end();

    return `uploads/evaluations/${fileName}`;
  }

  private async updateUserCompetences(evaluation: Evaluation): Promise<void> {
    for (const detail of evaluation.details) {
      let userCompetence = await this.userCompetenceRepository.findOne({
        where: {
          utilisateur: { id: evaluation.utilisateur.id },
          competence: { id: detail.competence.id }
        }
      });

      if (userCompetence) {
        // Mettre à jour le niveau existant
        userCompetence.niveau = detail.note;
      } else {
        // Créer une nouvelle compétence utilisateur
        userCompetence = this.userCompetenceRepository.create({
          utilisateur: evaluation.utilisateur,
          competence: detail.competence,
          niveau: detail.note
        });
      }

      await this.userCompetenceRepository.save(userCompetence);
    }
  }

  async getEvaluationPDF(id: number, user: JwtPayload): Promise<string> {
    const evaluation = await this.findOne(id, user);
    
    if (!evaluation.rapport_pdf_path) {
      throw new NotFoundException('Rapport PDF non généré');
    }

    const filePath = path.join(process.cwd(), evaluation.rapport_pdf_path);
    
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Fichier PDF non trouvé');
    }

    return filePath;
  }

  // Gestion des compétences
  async createCompetence(createCompetenceDto: CreateCompetenceDto): Promise<Competence> {
    const existing = await this.competenceRepository.findOne({
      where: { nom: createCompetenceDto.nom }
    });

    if (existing) {
      throw new BadRequestException('Une compétence avec ce nom existe déjà');
    }

    const competence = this.competenceRepository.create(createCompetenceDto);
    return this.competenceRepository.save(competence);
  }

  async findAllCompetences(): Promise<Competence[]> {
    return this.competenceRepository.find();
  }

  async getUserCompetences(userId: number): Promise<UserCompetence[]> {
    return this.userCompetenceRepository.find({
      where: { utilisateur: { id: userId } },
      relations: ['competence']
    });
  }
}