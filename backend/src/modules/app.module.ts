import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { CoreController } from './core.controller';
import { DbService } from './db.service';
import { AuthService } from './auth.service';
import { MapsService } from './maps.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), JwtModule.register({
    secret: process.env.JWT_SECRET || 'development-only-change-me',
    signOptions: { expiresIn: '8h' }
  })],
  controllers: [AuthController, CoreController],
  providers: [DbService, AuthService, MapsService],
})
export class AppModule {}
