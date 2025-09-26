import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { Utilisateur } from '../entities/utilisateur.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    @InjectRepository(Utilisateur)
    private utilisateurRepository: Repository<Utilisateur>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') ?? 'default-secret-key',
    });
  }

  async validate(payload: JwtPayload) {
    const utilisateur = await this.utilisateurRepository.findOne({
      where: { id: payload.id },
      relations: ['userRoles', 'userRoles.role'],
    });
    if (!utilisateur || !utilisateur.est_actif || utilisateur.est_desactive_definitivement) {
      throw new UnauthorizedException('Utilisateur non trouvé, compte non activé ou désactivé définitivement');
    }
    return {
      id: utilisateur.id,
      email: utilisateur.email,
      roles: utilisateur.userRoles.map(userRole => userRole.role.nom),
      nom: utilisateur.nom,
      prenom: utilisateur.prenom,
      adresse: utilisateur.adresse,
      numero_telephone: utilisateur.numero_telephone,
      etat_civil: utilisateur.etat_civil,
      salaire: utilisateur.salaire,
      poste: utilisateur.poste,
      est_actif: utilisateur.est_actif,
      date_naissance: utilisateur.date_naissance instanceof Date && !isNaN(utilisateur.date_naissance.getTime())
        ? utilisateur.date_naissance.toISOString()
        : null,
      cnss: utilisateur.cnss,
      date_embauche: utilisateur.date_embauche instanceof Date && !isNaN(utilisateur.date_embauche.getTime())
        ? utilisateur.date_embauche.toISOString()
        : null,
      date_creation: utilisateur.date_creation instanceof Date && !isNaN(utilisateur.date_creation.getTime())
        ? utilisateur.date_creation.toISOString()
        : null,
      dernier_connexion: utilisateur.dernier_connexion instanceof Date && !isNaN(utilisateur.dernier_connexion.getTime())
        ? utilisateur.dernier_connexion.toISOString()
        : null,
    };
  }
}