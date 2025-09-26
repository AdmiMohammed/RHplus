import { BadRequestException, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conge } from './entities/conge.entity';
import { Utilisateur } from '../auth/entities/utilisateur.entity'; // Importez l'entité Utilisateur
import { CongesService } from './conges.service';
import { CongesController } from './conges.controller';
import { AuthModule } from '../auth/auth.module';
import { DepartementsModule } from '../departements/departements.module';
import { ScheduleModule } from '@nestjs/schedule';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conge, Utilisateur]), // Ajoutez Utilisateur ici
    AuthModule,
    DepartementsModule,
    ScheduleModule.forRoot(),
    MulterModule.registerAsync({
      useFactory: () => ({
        storage: diskStorage({
          destination: './Uploads/justificatifs',
          filename: (req, file, callback) => {
            const filename = `${uuidv4()}${file.originalname}`;
            callback(null, filename);
          },
        }),
        fileFilter: (req, file, callback) => {
          if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
            callback(null, true);
          } else {
            callback(new BadRequestException('Seuls les fichiers image et PDF sont autorisés'), false);
          }
        },
        limits: {
          fileSize: 5 * 1024 * 1024, // 5MB max
        },
      }),
    }),
  ],
  controllers: [CongesController],
  providers: [CongesService],
})
export class CongesModule {}