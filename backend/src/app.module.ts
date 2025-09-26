import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { DepartementsModule } from './departements/departements.module';
import { typeOrmConfig } from './config/database.config';
import { CongesModule } from './conges/conges.module';
import { EvaluationsModule } from './evaluations/evaluations.module';
import { AdminModule } from './admin/admin.module';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot(typeOrmConfig),
    AuthModule,
    DepartementsModule,
    CongesModule,
     EvaluationsModule, 
     AdminModule,// Ajout du module départements
  ],
})
export class AppModule {}