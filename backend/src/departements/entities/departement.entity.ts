import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany, JoinColumn } from 'typeorm';
import { Utilisateur } from '../../auth/entities/utilisateur.entity';
import { Equipe } from './equipe.entity';

export enum DepartementStatut {
  ACTIF = 'ACTIF',
  INACTIF = 'INACTIF',
  ARCHIVE = 'ARCHIVÉ',
}

// Entité représentant un département
@Entity('departements')
export class Departement {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  nom: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  date_creation: Date;

  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'rh_id' })
  rh: Utilisateur | null;

  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'manager_id' })
  manager: Utilisateur | null;

  @OneToMany(() => Equipe, equipe => equipe.departement)
  equipes: Equipe[];

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  budget?: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  ressources?: string;

  @Column({
    type: 'enum',
    enum: DepartementStatut,
    default: DepartementStatut.ACTIF,
  })
  statut: DepartementStatut;

  @Column({ name: 'updated_at', nullable: true })
  updatedAt: Date;

  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: Utilisateur | null;
}