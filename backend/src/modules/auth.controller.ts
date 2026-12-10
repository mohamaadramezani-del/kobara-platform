import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}
  @Post('register') register(@Body() body:any) { return this.auth.register(body); }
  @Post('login') login(@Body() body:any) { return this.auth.login(body); }
  @Post('forgot-password') forgot(@Body() body:any) { return this.auth.forgot(String(body.identifier || '')); }
  @Post('reset-password') reset(@Body() body:any) { return this.auth.reset(body); }
}
