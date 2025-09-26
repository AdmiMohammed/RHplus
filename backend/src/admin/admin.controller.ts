// src/admin/admin.controller.ts
import { 
  Controller, 
  Get, 
  UseGuards, 
  Patch, 
  Delete, 
  Param, 
  Body,
  HttpException,
  HttpStatus 
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminService } from './admin.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('statistics')
  async getStatistics() {
    try {
      const statistics = await this.adminService.getPlatformStatistics();
      return {
        success: true,
        data: statistics
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors de la récupération des statistiques',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Get('users')
  async getAllUsers() {
    try {
      const users = await this.adminService.getAllUsers();
      return {
        success: true,
        data: users
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors de la récupération des utilisateurs',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Get('users/debug')
  async debugUserRoles() {
    try {
      const debugInfo = await this.adminService.debugUserRoles();
      return {
        success: true,
        data: debugInfo
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors du debug',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Patch('users/:id')
  async updateUser(
    @Param('id') id: string,
    @Body() updateData: UpdateUserDto
  ) {
    try {
      const user = await this.adminService.updateUser(parseInt(id), updateData);
      return {
        success: true,
        data: user,
        message: 'Utilisateur mis à jour avec succès'
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors de la mise à jour de l\'utilisateur',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Delete('users/:id')
  async deleteUser(@Param('id') id: string) {
    try {
      await this.adminService.deleteUser(parseInt(id));
      return {
        success: true,
        message: 'Utilisateur supprimé avec succès'
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors de la suppression de l\'utilisateur',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Patch('users/:id/status')
  async toggleUserStatus(
    @Param('id') id: string,
    @Body() body: { isActive: boolean }
  ) {
    try {
      const user = await this.adminService.toggleUserStatus(parseInt(id), body.isActive);
      return {
        success: true,
        data: user,
        message: `Utilisateur ${body.isActive ? 'activé' : 'désactivé'} avec succès`
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Erreur lors du changement de statut',
          error: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}