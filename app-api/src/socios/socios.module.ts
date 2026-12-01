import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Gimnasio } from '../entities';
import { SociosService } from './socios.service';
import { SociosController } from './socios.controller';

@Module({
  // Gimnasio lo usa el guard que revisa que seas el dueno.
  imports: [TypeOrmModule.forFeature([Gimnasio])],
  controllers: [SociosController],
  providers: [SociosService],
})
export class SociosModule {}
