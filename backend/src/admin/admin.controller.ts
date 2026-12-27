import {
  Body,
  Controller,
  Get,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import {
  AdminGuard,
  getAdminCredentials,
  signAdminToken,
} from './admin-auth.js';

class AdminLoginDto {
  @IsString()
  username!: string;

  @IsString()
  password!: string;
}

@Controller('admin')
export class AdminController {
  @Post('login')
  login(@Body() dto: AdminLoginDto) {
    const creds = getAdminCredentials();
    const identifier = dto.username.trim().toLowerCase();
    const matchesUser =
      identifier === creds.username.toLowerCase() ||
      identifier === creds.email.toLowerCase();

    if (!matchesUser || dto.password !== creds.password) {
      throw new UnauthorizedException(
        'Username/email atau password admin salah',
      );
    }

    const token = signAdminToken(creds.username);
    return {
      token,
      username: creds.username,
      email: creds.email,
      expiresInHours: 24,
    };
  }

  @UseGuards(AdminGuard)
  @Get('me')
  me() {
    return { authenticated: true, role: 'ADMIN' };
  }

  @UseGuards(AdminGuard)
  @Get('system-status')
  async systemStatus() {
    const midtransProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
    const waToken = process.env.WA_GATEWAY_TOKEN?.trim();

    let fonnteConnected = false;
    let fonnteStatusLabel = 'Token Fonnte belum diatur';
    let fonnteDevice: string | null = null;

    if (waToken) {
      try {
        const res = await fetch('https://api.fonnte.com/device', {
          method: 'POST',
          headers: {
            Authorization: waToken,
          },
        });
        const data = (await res.json()) as {
          status?: boolean;
          device_status?: string;
          device?: string;
          reason?: string;
        };
        if (res.ok && data.status !== false) {
          const state = (data.device_status ?? '').toLowerCase();
          fonnteConnected = state === 'connect' || state === 'connected';
          fonnteDevice = data.device ?? null;
          fonnteStatusLabel = fonnteConnected
            ? 'Terhubung'
            : data.device_status
              ? `Status: ${data.device_status}`
              : 'Belum terhubung (Scan QR di Fonnte)';
        } else {
          fonnteStatusLabel = data.reason || `Gagal cek (${res.status})`;
        }
      } catch {
        fonnteStatusLabel = 'Tidak dapat menjangkau server Fonnte';
      }
    }

    return {
      midtransMode: midtransProduction ? 'PRODUCTION' : 'SANDBOX',
      frontendUrl: process.env.FRONTEND_URL?.trim() || 'http://localhost:5173',
      fonnte: {
        configured: Boolean(waToken),
        connected: fonnteConnected,
        device: fonnteDevice,
        label: fonnteStatusLabel,
      },
    };
  }
}
