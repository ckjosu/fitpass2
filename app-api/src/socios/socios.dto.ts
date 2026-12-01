import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class FiltroSociosDto {
  @ApiPropertyOptional({ enum: ['todos', 'nuevos', 'dentro', 'inactivos'], example: 'todos',
    description: 'nuevos = primera visita este mes; dentro = sin salida ahora; inactivos = sin venir en 30 dias' })
  @IsOptional() @IsIn(['todos', 'nuevos', 'dentro', 'inactivos']) filtro?: 'todos' | 'nuevos' | 'dentro' | 'inactivos';

  @ApiPropertyOptional({ description: 'Nombre o correo' })
  @IsOptional() @IsString() buscar?: string;
}
