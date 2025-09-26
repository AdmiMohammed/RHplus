import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Utilisateur } from './utilisateur.entity';

@Entity('Documents')
export class Document {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'utilisateur_id' }) // Ajoutez cette ligne
  utilisateurId: number; // Ajoutez cette propriété

  @ManyToOne(() => Utilisateur, utilisateur => utilisateur.documents)
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur: Utilisateur;

  @Column({ type: 'varchar', length: 50 })
  type: string;

  @Column({ type: 'varchar', length: 255 })
  chemin_fichier: string;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  date_upload: Date;

  @Column({ type: 'int' })
  taille: number;
}