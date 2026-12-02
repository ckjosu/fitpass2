import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class SituacionGimnasioDto {
  @ApiProperty({ enum: ['activo', 'suspendido', 'pendiente'], example: 'activo',
    description: 'activo = aparece en la app; suspendido = rechazado o dado de baja; pendiente = en revision' })
  @IsIn(['activo', 'suspendido', 'pendiente']) situacion: 'activo' | 'suspendido' | 'pendiente';
}

export class DecisionBajaDto {
  @ApiProperty({ enum: ['aprobada', 'rechazada'] })
  @IsIn(['aprobada', 'rechazada']) decision: 'aprobada' | 'rechazada';
}

export class FiltroAdminDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) buscar?: string;
  @ApiPropertyOptional({ enum: ['pendiente', 'activo', 'suspendido', 'todos'] })
  @IsOptional() @IsIn(['pendiente', 'activo', 'suspendido', 'todos']) situacion?: string;
}
