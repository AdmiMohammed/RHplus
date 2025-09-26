
import { Entity, PrimaryGeneratedColumn, ManyToOne, Unique, JoinColumn } from 'typeorm';
import { Utilisateur } from '../../auth/entities/utilisateur.entity';
import { Equipe } from './equipe.entity';

// Entité représentant l'association utilisateur-équipe
@Entity('user_teams')
@Unique(['utilisateur', 'equipe'])
export class UserTeam {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, utilisateur => utilisateur.userTeams, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'utilisateur_id' }) // Specify the exact column name in the database
  utilisateur: Utilisateur;

  @ManyToOne(() => Equipe, equipe => equipe.userTeams, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipe_id' }) // Specify the exact column name in the database
  equipe: Equipe;
}
