import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Utilisateur } from '../../auth/entities/utilisateur.entity';

// Entité représentant une demande de congé
@Entity('conges')
export class Conge {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, { nullable: false })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur: Utilisateur;

  @Column({ type: 'varchar', length: 50 })
  type: string;

  @Column({ type: 'date' })
  date_debut: Date;

  @Column({ type: 'date' })
  date_fin: Date;

  @Column({ type: 'varchar', length: 500, nullable: true })
  raison: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  justificatif_path: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'Pending',
  })
  statut: 'Pending' | 'ManagerApproved' | 'Approved' | 'Rejected';

  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'manager_approbation_id' })
  managerApprobation: Utilisateur | null;

  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'rh_approbation_id' })
  rhApprobation: Utilisateur | null;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  date_soumission: Date;
}