export class ProfileResponseDto {
  id: number;
  email: string;
  roles: string[];
  nom: string;
  prenom: string;
  adresse: string | null;
  numero_telephone: string | null;
  etat_civil: string | null;
  salaire: number | null;
  poste: string | null;
  est_actif: boolean;
  date_naissance: string | null;
  cnss: string | null;
  date_embauche: string | null;
  date_creation: string;
  dernier_connexion: string | null;
}