// src/evaluations/evaluations.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EvaluationsService } from './evaluations.service';
import { EvaluationsController } from './evaluations.controller';
import { Evaluation } from './entities/evaluation.entity';
import { EvaluationDetail } from './entities/evaluation-detail.entity';
import { Competence } from './entities/competence.entity';
import { UserCompetence } from './entities/user-competence.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Evaluation,
      EvaluationDetail,
      Competence,
      UserCompetence,
      Utilisateur
    ]),
    AuthModule
  ],
  controllers: [EvaluationsController],
  providers: [EvaluationsService],
  exports: [EvaluationsService]
})
export class EvaluationsModule {}