import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from 'typeorm';
import { Utilisateur } from './utilisateur.entity';

@Entity('ValidationsCompte')
export class ValidationCompte {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, utilisateur => utilisateur.validations)
  utilisateur: Utilisateur;

  @Column()
  utilisateur_id: number;

  @ManyToOne(() => Utilisateur, { nullable: true })
  validateur: Utilisateur;

  @Column({ nullable: true })
  validateur_id: number;

  @Column({ type: 'varchar', length: 100 })
  token_validation: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  new_password: string;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  date_creation: Date;

  @Column({ type: 'datetime', nullable: true })
  date_validation: Date;

  @Column({ 
    type: 'enum', 
    enum: ['Pending', 'Approved', 'Rejected'], 
    default: 'Pending' 
  })
  statut: 'Pending' | 'Approved' | 'Rejected';
}
