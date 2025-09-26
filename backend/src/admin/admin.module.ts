// src/admin/admin.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { Utilisateur } from '../auth/entities/utilisateur.entity';
import { Conge } from '../conges/entities/conge.entity';
import { Evaluation } from '../evaluations/entities/evaluation.entity';
import { Departement } from '../departements/entities/departement.entity';
import { UserRole } from '../auth/entities/user-role.entity';
import { Role } from '../auth/entities/role.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Utilisateur,
      Conge,
      Evaluation,
      Departement,
      UserRole,
      Role
    ])
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService]
})
export class AdminModule {}