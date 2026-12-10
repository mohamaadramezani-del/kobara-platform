import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { DbService } from './db.service';

@Injectable()
export class AuthService {
  constructor(private db: DbService, private jwt: JwtService) {}

  async register(body: any) {
    if (!body.fullName || !body.password || (!body.mobile && !body.nationalCode))
      throw new BadRequestException('اطلاعات ثبت‌نام کامل نیست');
    if (String(body.password).length < 10) throw new BadRequestException('رمز عبور باید حداقل ۱۰ نویسه باشد');
    const hash = await bcrypt.hash(body.password, 12);
    // سازمان اولیه همراه حساب مدیر سازمان ایجاد می‌شود تا حساب تازه‌ثبت‌نام‌شده قابل استفاده باشد.
    // اگر سازمان از قبل وجود دارد، مدیر کل می‌تواند کاربر را به آن متصل کند.
    const orgName = String(body.organizationName || '').trim();
    if (!orgName) throw new BadRequestException('نام سازمان الزامی است');
    const org = await this.db.query('INSERT INTO organizations(name) VALUES($1) RETURNING id', [orgName]);
    const r = await this.db.query(
      `INSERT INTO users(mobile,national_code,password_hash,full_name,role,organization_id)
       VALUES($1,$2,$3,$4,'ORG_ADMIN',$5) RETURNING id,mobile,national_code,full_name,role,organization_id`,
      [body.mobile || null, body.nationalCode || null, hash, body.fullName, org.rows[0].id]);
    return this.issue(r.rows[0]);
  }

  async login(body: any) {
    const identifier = String(body.identifier || '').trim();
    const r = await this.db.query(
      `SELECT id,mobile,national_code,password_hash,full_name,role,organization_id,status
       FROM users WHERE mobile=$1 OR national_code=$1 LIMIT 1`, [identifier]);
    const user = r.rows[0];
    if (!user || user.status !== 'ACTIVE' || !(await bcrypt.compare(body.password || '', user.password_hash)))
      throw new UnauthorizedException('اطلاعات ورود صحیح نیست');
    return this.issue(user);
  }

  private issue(user: any) {
    const payload = { sub: user.id, role: user.role, organizationId: user.organization_id || null };
    return { accessToken: this.jwt.sign(payload), user: {
      id:user.id, fullName:user.full_name, role:user.role,
      organizationId:user.organization_id || null, mobile:user.mobile
    }};
  }

  async forgot(identifier: string) {
    const r = await this.db.query(`SELECT id,mobile FROM users WHERE mobile=$1 OR national_code=$1 LIMIT 1`, [identifier]);
    // پاسخ یکسان برای جلوگیری از افشای وجود حساب
    if (r.rows[0]) {
      const code = String(randomInt(100000, 999999));
      const hash = await bcrypt.hash(code, 10);
      await this.db.query(`INSERT INTO password_reset_codes(user_id,code_hash,expires_at) VALUES($1,$2,now()+interval '5 minutes')`, [r.rows[0].id, hash]);
      // اتصال‌دهنده پیامک باید پیش از تولید فعال شود. در توسعه کد در لاگ سرور چاپ می‌شود.
      if (process.env.NODE_ENV !== 'production') console.log(`[DEV RESET CODE for ${r.rows[0].mobile}] ${code}`);
    }
    return { message: 'در صورت وجود حساب، کد بازیابی به شماره تأییدشده ارسال خواهد شد.' };
  }

  async reset(body: any) {
    const r = await this.db.query(
      `SELECT pr.id,pr.user_id,pr.code_hash FROM password_reset_codes pr
       JOIN users u ON u.id=pr.user_id
       WHERE (u.mobile=$1 OR u.national_code=$1) AND pr.used_at IS NULL
       AND pr.expires_at>now() AND pr.attempts<5 ORDER BY pr.created_at DESC LIMIT 1`,
      [body.identifier]);
    const row = r.rows[0];
    if (!row || !(await bcrypt.compare(String(body.code), row.code_hash))) {
      if (row) await this.db.query(`UPDATE password_reset_codes SET attempts=attempts+1 WHERE id=$1`, [row.id]);
      throw new BadRequestException('کد بازیابی معتبر نیست یا منقضی شده است');
    }
    if (String(body.newPassword || '').length < 10) throw new BadRequestException('رمز جدید باید حداقل ۱۰ نویسه باشد');
    const hash = await bcrypt.hash(body.newPassword, 12);
    await this.db.query('BEGIN');
    try {
      await this.db.query(`UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2`, [hash,row.user_id]);
      await this.db.query(`UPDATE password_reset_codes SET used_at=now() WHERE id=$1`, [row.id]);
      await this.db.query('COMMIT');
    } catch (e) { await this.db.query('ROLLBACK'); throw e; }
    return { message: 'رمز عبور با موفقیت تغییر کرد' };
  }
}
