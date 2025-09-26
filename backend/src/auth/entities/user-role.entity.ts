import { Entity, PrimaryGeneratedColumn, ManyToOne, Unique } from 'typeorm';
import { Utilisateur } from './utilisateur.entity';
import { Role } from './role.entity';

@Entity('UserRoles')
@Unique(['utilisateur', 'role'])
export class UserRole {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Utilisateur, utilisateur => utilisateur.userRoles)
  utilisateur: Utilisateur;

  @ManyToOne(() => Role, role => role.userRoles)
  role: Role;
}