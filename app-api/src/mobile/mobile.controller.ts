import {
  BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, Req, Res,
  UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MobileService } from './mobile.service';
import { ContratarPlanDto, EntrarDto, PruebaDto, ResenaDto } from './mobile.dto';
import { ClassesService } from '../classes/classes.service';
import { ReservarDto } from '../classes/classes.dto';
import { Auth, JwtGuard, Roles, RolesGuard, UsuarioToken } from '../common/security';

/** https://dominio de la API, para armar direcciones completas (fotos). */
function urlPublica(req: Request): string {
  return process.env.API_PUBLICA || `${req.protocol}://${req.get('host')}`;
}

@ApiTags('movil')
@Controller('movil')
export class MobileController {
  constructor(private movil: MobileService, private clases: ClassesService) {}

  @Get('planes')
  @ApiOperation({ summary: 'Planes de suscripcion disponibles' })
  planes() {
    return this.movil.planesDisponibles();
  }

  @Get('gimnasios')
  @ApiOperation({ summary: 'Catalogo de gimnasios afiliados (con filtros y cercania)' })
  gimnasios(
    @Query('buscar') buscar?: string,
    @Query('categoria') categoria?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return this.movil.gimnasios({
      buscar,
      categoria,
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
    });
  }

  @Get('gimnasios/:id')
  @ApiOperation({ summary: 'Ficha publica de un gimnasio' })
  gimnasio(@Param('id', ParseIntPipe) id: number) {
    return this.movil.gimnasio(id);
  }

  @Get('mi-suscripcion')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Suscripcion vigente del cliente' })
  miSuscripcion(@Auth() u: UsuarioToken, @Req() req: Request) {
    return this.movil.miSuscripcion(u.sub, urlPublica(req));
  }

  @Get('visita-activa')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Si el socio esta dentro de un gimnasio ahora (para el contador de tiempo)' })
  visitaActiva(@Auth() u: UsuarioToken) {
    return this.movil.visitaActiva(u.sub);
  }

  @Post('foto-perfil')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { foto: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Sube la foto de perfil (campo foto, JPG o PNG, max 2 MB)' })
  @UseInterceptors(FileInterceptor('foto', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } }))
  subirFoto(@Auth() u: UsuarioToken, @UploadedFile() foto: any, @Req() req: Request) {
    if (!foto || !/^image\/(jpeg|png)$/.test(foto.mimetype)) {
      throw new BadRequestException('Sube una imagen JPG o PNG de hasta 2 MB');
    }
    return this.movil.subirFotoPerfil(u.sub, foto.buffer, foto.mimetype, urlPublica(req));
  }

  @Get('foto-perfil/:id')
  @ApiOperation({ summary: 'Imagen de la foto de perfil (publica, para mostrarla en la app)' })
  async verFoto(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const { datos, tipo } = await this.movil.fotoPerfil(id);
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.send(datos);
  }

  @Post('suscripcion')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Contrata o renueva un plan' })
  contratar(@Auth() u: UsuarioToken, @Body() dto: ContratarPlanDto) {
    return this.movil.contratar(u.sub, dto);
  }

  @Post('acceso')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Entrar al gimnasio escaneando la pantalla',
    description:
      'La app escanea el QR que muestra la pantalla de la entrada y manda ese codigo aqui. ' +
      'La respuesta dice si se permite el paso y por que. Todo intento queda registrado. ' +
      'Si ya entro y salio hoy del mismo gimnasio, es reingreso (reingreso=true) y se cobra el 50%.',
  })
  entrar(@Auth() u: UsuarioToken, @Body() dto: EntrarDto) {
    return this.movil.entrar(u.sub, dto.codigo);
  }

  @Post('salida')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Salir del gimnasio escaneando la pantalla',
    description:
      'Se escanea el mismo QR de la entrada. Cierra la entrada abierta de hoy en ese gimnasio. ' +
      'Si no hay entrada abierta responde permitido=false.',
  })
  salir(@Auth() u: UsuarioToken, @Body() dto: EntrarDto) {
    return this.movil.salir(u.sub, dto.codigo);
  }

  @Post('prueba')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activa la prueba gratis (solo usuarios nuevos): 10 dias de app con 2 dias de entrada a gimnasios' })
  prueba(@Auth() u: UsuarioToken, @Body() dto: PruebaDto) {
    return this.movil.iniciarPrueba(u.sub, dto);
  }

  @Get('gimnasios/:id/clases')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sesiones de clase de los proximos 7 dias, con lugares y si ya reservaste' })
  clasesDelGimnasio(@Auth() u: UsuarioToken, @Param('id', ParseIntPipe) id: number) {
    return this.clases.sesionesParaSocio(u.sub, id);
  }

  @Post('reservas')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Aparta lugar en una sesion de clase (respeta el cupo y el plan)' })
  reservar(@Auth() u: UsuarioToken, @Body() dto: ReservarDto) {
    return this.clases.reservar(u.sub, dto.idHorario, dto.fecha);
  }

  @Get('mis-reservas')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Clases reservadas del socio' })
  misReservas(@Auth() u: UsuarioToken) {
    return this.clases.misReservas(u.sub);
  }

  @Delete('reservas/:id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancela una reserva antes de que empiece la clase' })
  cancelarReserva(@Auth() u: UsuarioToken, @Param('id', ParseIntPipe) id: number) {
    return this.clases.cancelarReserva(u.sub, id);
  }

  @Get('gimnasios/:id/ocupacion')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ocupacion en vivo del gimnasio (solo plan Plus)' })
  ocupacion(@Auth() u: UsuarioToken, @Param('id', ParseIntPipe) id: number) {
    return this.movil.ocupacion(u.sub, id);
  }

  @Get('gimnasios/:id/inventario')
  @ApiOperation({ summary: 'Que puede entrenar el socio en ese gimnasio' })
  inventario(@Param('id', ParseIntPipe) id: number) {
    return this.movil.inventario(id);
  }

  @Get('mi-historial')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Visitas del cliente' })
  historial(@Auth() u: UsuarioToken) {
    return this.movil.historial(u.sub);
  }

  @Post('gimnasios/:id/resena')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('cliente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Deja o actualiza una resena' })
  resena(
    @Auth() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResenaDto,
  ) {
    return this.movil.resena(u.sub, id, dto);
  }
}
