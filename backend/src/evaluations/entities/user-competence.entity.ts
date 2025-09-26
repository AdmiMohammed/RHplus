// src/evaluations/entities/user-competence.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, Unique, JoinColumn } from 'typeorm';
import { Utilisateur } from '../../auth/entities/utilisateur.entity';
import { Competence } from './competence.entity';

@Entity('UserCompetences')
@Unique(['utilisateur', 'competence'])
export class UserCompetence {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, utilisateur => utilisateur.userCompetences)
  @JoinColumn({ name: 'utilisateur_id' }) // ← Vérifiez ce nom
  utilisateur: Utilisateur;

  @ManyToOne(() => Competence, competence => competence.userCompetences)
  @JoinColumn({ name: 'competence_id' }) // ← Vérifiez ce nom
  competence: Competence;

  @Column({ type: 'int' })
  niveau: number;
}