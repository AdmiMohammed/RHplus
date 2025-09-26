import { Entity, PrimaryGeneratedColumn, Column, OneToMany, BeforeInsert } from 'typeorm';
import { UserRole } from './user-role.entity';
import { ValidationCompte } from './validation-compte.entity';
import { Document } from './document.entity';
import { UserTeam } from '../../departements/entities/user-team.entity';
import { UserCompetence } from '../../evaluations/entities/user-competence.entity';
import * as bcrypt from 'bcrypt';

@Entity('users')
export class Utilisateur {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  nom: string;

  @Column({ type: 'varchar', length: 50 })
  prenom: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255 })
  mot_de_passe: string;

  @Column({ 
    type: 'date', 
    nullable: true,
    transformer: {
      to: (value: Date) => value ? value.toISOString().split('T')[0] : null,
      from: (value: string) => value ? new Date(value) : null
    }
  })
  date_naissance: Date | null;

  @Column({ type: 'varchar', length: 50, nullable: true, unique: true })
  cnss: string;

  @Column({ 
    type: 'date',
    transformer: {
      to: (value: Date) => value.toISOString().split('T')[0],
      from: (value: string) => new Date(value)
    }
  })
  date_embauche: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  poste: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  salaire: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  adresse: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  numero_telephone: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  etat_civil: string | null;

  @Column({ type: 'boolean', default: false })
  est_actif: boolean;

  @Column({ type: 'boolean', default: false })
  est_desactive_definitivement: boolean;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  date_creation: Date;

  @Column({ type: 'datetime', nullable: true })
  dernier_connexion: Date | null;

  @OneToMany(() => UserRole, userRole => userRole.utilisateur)
  userRoles: UserRole[];

  @OneToMany(() => ValidationCompte, validation => validation.utilisateur)
  validations: ValidationCompte[];

  @OneToMany(() => Document, document => document.utilisateur)
  documents: Document[];

  @OneToMany(() => UserTeam, userTeam => userTeam.utilisateur)
  userTeams: UserTeam[];

  @OneToMany(() => UserCompetence, userCompetence => userCompetence.utilisateur)
userCompetences: UserCompetence[];

  @BeforeInsert()
  async hashPassword() {
    if (this.mot_de_passe) {
      this.mot_de_passe = await bcrypt.hash(this.mot_de_passe, 10);
    }
  }
}