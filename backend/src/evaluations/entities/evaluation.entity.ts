// src/evaluations/entities/evaluation.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, OneToMany, CreateDateColumn } from 'typeorm';
import { Utilisateur } from '../../auth/entities/utilisateur.entity';
import { EvaluationDetail } from './evaluation-detail.entity';

export enum EvaluationStatut {
  BROUILLON = 'Brouillon',
  FINALISEE = 'Finalisée'
}

@Entity('Evaluations')
export class Evaluation {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, { nullable: false })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur: Utilisateur;

  @ManyToOne(() => Utilisateur, { nullable: false })
  @JoinColumn({ name: 'evaluateur_id' })
  evaluateur: Utilisateur;

@Column({ 
  type: 'timestamp', 
  default: () => 'CURRENT_TIMESTAMP',
  nullable: false 
})  date_evaluation: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  periode_evaluation: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score_total: number | null ;

  @Column({ type: 'text', nullable: true })
  commentaire_general: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  rapport_pdf_path: string;

  @Column({
    type: 'enum',
    enum: EvaluationStatut,
    default: EvaluationStatut.BROUILLON
  })
  statut: EvaluationStatut;

  @OneToMany(() => EvaluationDetail, detail => detail.evaluation, { cascade: true })
  details: EvaluationDetail[];
}