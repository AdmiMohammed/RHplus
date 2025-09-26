import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as SendGrid from '@sendgrid/mail';
import { compile } from 'handlebars';

@Injectable()
export class MailService {
  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('SENDGRID_API_KEY');
    if (!apiKey) {
      throw new InternalServerErrorException('SENDGRID_API_KEY is not defined in environment variables');
    }
    SendGrid.setApiKey(apiKey);
  }

  private readonly activationRequestTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Demande d'inscription enregistrée</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre inscription a été enregistrée avec succès.</p>
      <p>Votre compte est en attente de validation par un administrateur. Vous serez notifié par email une fois que votre demande aura été examinée.</p>
      <p>Si vous n'avez pas initié cette demande, veuillez contacter le département RH.</p>
    </body>
    </html>
  `;

  private readonly activationConfirmationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Compte activé</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre compte a été activé avec succès.</p>
      <p>Vous pouvez maintenant vous connecter au système HRRM.</p>
    </body>
    </html>
  `;

  private readonly activationRejectionTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Rejet de l'activation du compte</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Nous sommes désolés, votre demande d'activation de compte a été rejetée.</p>
      <p>Veuillez contacter le département RH pour plus d'informations.</p>
    </body>
    </html>
  `;

  private readonly adminNotificationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Nouvelle demande d'inscription</title>
    </head>
    <body>
      <h1>Nouvelle demande d'inscription</h1>
      <p>Un nouvel utilisateur a soumis une demande d'inscription :</p>
      <ul>
        <li>Nom : {{userName}}</li>
        <li>Email : {{userEmail}}</li>
        <li>Rôle : {{role}}</li>
      </ul>
      <p>Veuillez examiner la demande en cliquant sur le lien suivant :</p>
      <a href="{{validationLink}}">Valider la demande</a>
    </body>
    </html>
  `;

  private readonly passwordResetTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Réinitialisation de mot de passe</title>
      <style>
        .button {
          display: inline-block;
          padding: 10px 20px;
          background-color: #8f9b22 ;
          color: white;
          text-decoration: none;
          border-radius: 5px;
        }
      </style>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Vous avez demandé une réinitialisation de votre mot de passe.</p>
      <p>Veuillez cliquer sur le lien ou le bouton ci-dessous pour confirmer le changement de mot de passe :</p>
      <p><a href="{{resetLink}}" class="button">Confirmer la réinitialisation</a></p>
      <p>Si vous n'avez pas initié cette demande, veuillez contacter le département RH.</p>
    </body>
    </html>
  `;

  private readonly passwordResetConfirmationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Confirmation de réinitialisation de mot de passe</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre mot de passe a été réinitialisé avec succès.</p>
      <p>Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
    </body>
    </html>
  `;

  private readonly accountDeactivationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Compte désactivé</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre compte a été désactivé définitivement.</p>
      <p>Vous ne pourrez plus vous connecter avec ce compte. Si cela est une erreur, veuillez contacter le département RH.</p>
    </body>
    </html>
  `;

  private readonly assignmentNotificationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Notification d'affectation</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Vous avez été affecté(e) en tant que {{role}} pour {{entityName}}.</p>
      <p>Veuillez contacter le département RH pour toute question.</p>
    </body>
    </html>
  `;

  // Template pour notification de congé
  private readonly congeNotificationTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>{{subject}}</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>{{subject}}</p>
      <p>ID de la demande: {{congeId}}</p>
      <p>Veuillez examiner la demande dans le système.</p>
    </body>
    </html>
  `;

  // Template pour approbation finale
  private readonly congeApprovedTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Demande de congé approuvée</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre demande de congé du {{dateDebut}} au {{dateFin}} a été approuvée.</p>
    </body>
    </html>
  `;

  // Template pour rappel 48h
  private readonly congeReminderTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Rappel de fin de congé</title>
    </head>
    <body>
      <h1>Bonjour {{name}},</h1>
      <p>Votre congé se termine dans 48 heures, le {{dateFin}}.</p>
    </body>
    </html>
  `;

  private readonly evaluationNotificationTemplate = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Nouvelle évaluation disponible</title>
</head>
<body>
  <h1>Bonjour {{name}},</h1>
  <p>Une nouvelle évaluation de performance a été réalisée pour vous.</p>
  <p>ID de l'évaluation: {{evaluationId}}</p>
  <p>Vous pouvez consulter le rapport dans votre espace personnel.</p>
</body>
</html>
`;


  async sendAccountActivationEmail(email: string, name: string): Promise<void> {
    const template = compile(this.activationRequestTemplate);
    const html = template({ name });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: "Demande d'inscription enregistrée",
        html,
      });
      console.log(`Email envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendAccountApprovedEmail(email: string, name: string): Promise<void> {
    const template = compile(this.activationConfirmationTemplate);
    const html = template({ name });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: 'Compte activé',
        html,
      });
      console.log(`Email envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendAccountRejectedEmail(email: string, name: string): Promise<void> {
    const template = compile(this.activationRejectionTemplate);
    const html = template({ name });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: "Rejet de l'activation du compte",
        html,
      });
      console.log(`Email envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendAdminNotificationEmail(adminEmail: string, userName: string, role: string, userEmail: string, token: string): Promise<void> {
    const validationLink = `${this.configService.get<string>('FRONTEND_URL')}/validate/${token}`;
    const template = compile(this.adminNotificationTemplate);
    const html = template({ userName, role, userEmail, validationLink });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: adminEmail,
        from: fromEmail,
        subject: "Nouvelle demande d'inscription",
        html,
      });
      console.log(`Email de notification envoyé à ${adminEmail}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${adminEmail}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${adminEmail}`);
    }
  }

  async sendPasswordResetEmail(email: string, name: string, token: string, userId: string): Promise<void> {
    const resetLink = `${this.configService.get<string>('FRONTEND_URL')}/reset-password/${token}/${userId}`;
    const template = compile(this.passwordResetTemplate);
    const html = template({ name, resetLink });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: "Réinitialisation de mot de passe",
        html,
      });
      console.log(`Email de réinitialisation envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendPasswordResetConfirmationEmail(email: string, name: string): Promise<void> {
    const template = compile(this.passwordResetConfirmationTemplate);
    const html = template({ name });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: "Confirmation de réinitialisation de mot de passe",
        html,
      });
      console.log(`Email de confirmation envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendAccountDeactivationEmail(email: string, name: string): Promise<void> {
    const template = compile(this.accountDeactivationTemplate);
    const html = template({ name });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: 'Compte désactivé',
        html,
      });
      console.log(`Email de désactivation envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

  async sendAssignmentEmail(email: string, name: string, role: string, entityName: string): Promise<void> {
    const template = compile(this.assignmentNotificationTemplate);
    const html = template({ name, role, entityName });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) {
      throw new InternalServerErrorException('EMAIL_USER is not defined in environment variables');
    }

    try {
      await SendGrid.send({
        to: email,
        from: fromEmail,
        subject: `Affectation en tant que ${role}`,
        html,
      });
      console.log(`Email d'affectation envoyé à ${email}`);
    } catch (error) {
      console.error(`Erreur lors de l'envoi de l'email à ${email}:`, error.message, error.stack);
      throw new InternalServerErrorException(`Échec de l'envoi de l'email à ${email}`);
    }
  }

    async sendCongeNotification(email: string, name: string, subject: string, congeId: number): Promise<void> {
    const template = compile(this.congeNotificationTemplate);
    const html = template({ name, subject, congeId });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) throw new InternalServerErrorException('EMAIL_USER non défini');

    await SendGrid.send({
      to: email,
      from: fromEmail,
      subject,
      html,
    });
  }

  async sendCongeApprovedEmail(email: string, name: string, dateDebut: Date, dateFin: Date): Promise<void> {
    const template = compile(this.congeApprovedTemplate);
    const html = template({
      name,
      dateDebut: dateDebut.toISOString().split('T')[0],
      dateFin: dateFin.toISOString().split('T')[0],
    });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) throw new InternalServerErrorException('EMAIL_USER non défini');

    await SendGrid.send({
      to: email,
      from: fromEmail,
      subject: 'Demande de congé approuvée',
      html,
    });
  }

  async sendCongeReminderEmail(email: string, name: string, dateFin: Date): Promise<void> {
    const template = compile(this.congeReminderTemplate);
    const html = template({
      name,
      dateFin: dateFin.toISOString().split('T')[0],
    });
    const fromEmail = this.configService.get<string>('EMAIL_USER');
    if (!fromEmail) throw new InternalServerErrorException('EMAIL_USER non défini');

    await SendGrid.send({
      to: email,
      from: fromEmail,
      subject: 'Rappel: Fin de congé dans 48 heures',
      html,
    });
  }

  async sendEvaluationNotification(email: string, name: string, evaluationId: number): Promise<void> {
  const template = compile(this.evaluationNotificationTemplate);
  const html = template({ name, evaluationId });
  const fromEmail = this.configService.get<string>('EMAIL_USER');
  
  if (!fromEmail) {
    throw new InternalServerErrorException('EMAIL_USER non défini');
  }

  await SendGrid.send({
    to: email,
    from: fromEmail,
    subject: 'Nouvelle évaluation de performance',
    html,
  });
}
}