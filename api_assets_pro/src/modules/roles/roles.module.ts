import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Permission } from './entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';
import { Role } from './entities/role.entity';
import { PermissionsController, RolesController } from './roles.controller';
import { RolesService } from './roles.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Role, Permission, RolePermission]),
    AuthModule,
  ],
  controllers: [RolesController, PermissionsController],
  providers: [RolesService],
  exports: [TypeOrmModule],
})
export class RolesModule {}
