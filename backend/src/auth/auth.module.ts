import { BadRequestException, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Utilisateur } from './entities/utilisateur.entity';
import { Role } from './entities/role.entity';
import { UserRole } from './entities/user-role.entity';
import { ValidationCompte } from './entities/validation-compte.entity';
import { Document } from './entities/document.entity';
import { JwtModule } from '@nestjs/jwt';
import { MailService } from './mail.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forFeature([Utilisateur, Role, UserRole, ValidationCompte, Document]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1d' },
      }),
      inject: [ConfigService],
    }),
    MulterModule.registerAsync({
      useFactory: () => ({
        storage: diskStorage({
          destination: './Uploads/documents',
          filename: (req, file, callback) => {
            const filename = `${uuidv4()}.pdf`; // Force l'extension .pdf
            callback(null, filename);
          },
        }),
        fileFilter: (req, file, callback) => {
          if (file.mimetype === 'application/pdf') {
            callback(null, true);
          } else {
            callback(new BadRequestException('Seuls les fichiers PDF sont autorisés'), false);
          }
        },
        limits: {
          fileSize: 5 * 1024 * 1024, // 5MB max
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, MailService, JwtStrategy],
  exports: [MailService], // Export MailService to make it available to other modules
})
export class AuthModule {}
