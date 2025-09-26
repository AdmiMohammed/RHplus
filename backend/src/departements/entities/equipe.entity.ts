
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { Departement } from './departement.entity';
import { UserTeam } from './user-team.entity';

// Entité représentant une équipe
@Entity('equipes')
export class Equipe {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  nom: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fonction: string;

  @ManyToOne(() => Departement, departement => departement.equipes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'departement_id' }) // Specify the exact column name in the database
  departement: Departement;

  @OneToMany(() => UserTeam, userTeam => userTeam.equipe)
  userTeams: UserTeam[];
}
