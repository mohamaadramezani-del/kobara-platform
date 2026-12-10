import { Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class MapsService {
  async reverseGeocode(lat:number, lng:number) {
    const key = process.env.NESHAN_API_KEY;
    if (!key) throw new ServiceUnavailableException('کلید API نشان تنظیم نشده است');
    const url = `https://api.neshan.org/v5/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`;
    const response = await fetch(url, { headers: { 'Api-Key': key } });
    if (!response.ok) throw new ServiceUnavailableException('سرویس نقشه موقتاً در دسترس نیست');
    return response.json();
  }
}
