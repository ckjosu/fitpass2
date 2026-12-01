import { Controller, Get, Param, ParseIntPipe, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SociosService } from './socios.service';
import { FiltroSociosDto } from './socios.dto';
import { DuenoDelGimnasioGuard, JwtGuard, RolesGuard } from '../common/security';

@ApiTags('socios')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@Controller('socios')
export class SociosController {
  constructor(private socios: SociosService) {}

  @Get(':gymId')
  @UseGuards(DuenoDelGimnasioGuard)
  @ApiOperation({ summary: 'Gestor de usuarios: socios que han venido al gimnasio, con filtros' })
  lista(@Param('gymId', ParseIntPipe) gymId: number, @Query() f: FiltroSociosDto) {
    return this.socios.lista(gymId, f);
  }

  @Get(':gymId/:idCliente')
  @UseGuards(DuenoDelGimnasioGuard)
  @ApiOperation({ summary: 'Ficha del socio y sus ultimas visitas a este gimnasio' })
  detalle(@Param('gymId', ParseIntPipe) gymId: number, @Param('idCliente', ParseIntPipe) idCliente: number) {
    return this.socios.detalle(gymId, idCliente);
  }

  @Put(':gymId/:idCliente/salida')
  @UseGuards(DuenoDelGimnasioGuard)
  @ApiOperation({ summary: 'Registra la salida de un socio que olvido escanear al salir' })
  salida(@Param('gymId', ParseIntPipe) gymId: number, @Param('idCliente', ParseIntPipe) idCliente: number) {
    return this.socios.registrarSalida(gymId, idCliente);
  }
}
