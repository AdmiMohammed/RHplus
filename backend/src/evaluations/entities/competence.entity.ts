// src/evaluations/entities/competence.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { UserCompetence } from './user-competence.entity';

export enum CompetenceCategorie {
  HARDSKILL = 'HardSkill',
  SOFTSKILL = 'SoftSkill'
}

@Entity('Competences')
export class Competence {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  nom: string;

  @Column({
    type: 'enum',
    enum: CompetenceCategorie
  })
  categorie: CompetenceCategorie;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string;

  @OneToMany(() => UserCompetence, userCompetence => userCompetence.competence)
  userCompetences: UserCompetence[];
}