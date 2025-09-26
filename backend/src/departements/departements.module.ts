
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Departement } from './entities/departement.entity';
import { Equipe } from './entities/equipe.entity';
import { UserTeam } from './entities/user-team.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity'; // Import Utilisateur
import { DepartementsService } from './departements.service';
import { DepartementsController } from './departements.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Departement, Equipe, UserTeam, Utilisateur]), // Add Utilisateur
    AuthModule,
  ],
  controllers: [DepartementsController],
  providers: [DepartementsService],
  exports: [DepartementsService],
})
export class DepartementsModule {}
