import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class DbService implements OnModuleDestroy {
  private pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
  query(sql: string, params: any[] = []) { return this.pool.query(sql, params); }
  async onModuleDestroy() { await this.pool.end(); }
}
