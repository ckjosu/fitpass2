import { Body, Controller, Get, Param, ParseIntPipe, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { DecisionBajaDto, FiltroAdminDto, SituacionGimnasioDto } from './admin.dto';
import { JwtGuard, Roles, RolesGuard } from '../common/security';

/** Todo esto es solo para el administrador de Gymred. */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(private admin: AdminService) {}

  @Get('resumen')
  @ApiOperation({ summary: 'Gimnasios pendientes, activos y suspendidos, bajas pendientes y socios' })
  resumen() {
    return this.admin.resumen();
  }

  @Get('gimnasios')
  @ApiOperation({ summary: 'Lista de gimnasios con su dueño (filtro por situación y búsqueda)' })
  gimnasios(@Query() f: FiltroAdminDto) {
    return this.admin.gimnasios(f);
  }

  @Put('gimnasios/:id/situacion')
  @ApiOperation({ summary: 'Aprobar (activo), rechazar o suspender (suspendido) un gimnasio' })
  situacion(@Param('id', ParseIntPipe) id: number, @Body() dto: SituacionGimnasioDto) {
    return this.admin.cambiarSituacion(id, dto.situacion);
  }

  @Get('bajas')
  @ApiOperation({ summary: 'Solicitudes de baja (pendiente, aprobada, rechazada o todas)' })
  bajas(@Query('situacion') situacion?: string) {
    return this.admin.bajas(situacion || 'pendiente');
  }

  @Put('bajas/:id')
  @ApiOperation({ summary: 'Aprueba o rechaza una solicitud de baja' })
  resolverBaja(@Param('id', ParseIntPipe) id: number, @Body() dto: DecisionBajaDto) {
    return this.admin.resolverBaja(id, dto.decision);
  }

  @Get('socios')
  @ApiOperation({ summary: 'Busca socios por nombre, correo o teléfono' })
  socios(@Query('buscar') buscar?: string) {
    return this.admin.socios(buscar || '');
  }
}
