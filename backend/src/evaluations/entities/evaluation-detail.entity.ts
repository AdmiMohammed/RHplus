// src/evaluations/entities/evaluation-detail.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Evaluation } from './evaluation.entity';
import { Competence } from './competence.entity';

@Entity('EvaluationDetails')
export class EvaluationDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Evaluation, evaluation => evaluation.details, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'evaluation_id' })
  evaluation: Evaluation;

  @ManyToOne(() => Competence, { nullable: false })
  @JoinColumn({ name: 'competence_id' })
  competence: Competence;

  @Column({ type: 'int' })
  note: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  commentaire: string | null ;
}