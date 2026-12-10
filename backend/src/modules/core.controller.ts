import { Body, Controller, Get, Post, Patch, Param, Query, Req, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';
import { DbService } from './db.service';
import { MapsService } from './maps.service';

@Controller()
export class CoreController {
  private jwt = new JwtService({ secret: process.env.JWT_SECRET || 'development-only-change-me' });
  constructor(private db:DbService, private maps:MapsService) {}
  private async actor(req:any) {
    const h = String(req.headers.authorization || '');
    if (!h.startsWith('Bearer ')) throw new UnauthorizedException('ابتدا وارد سامانه شوید');
    try { return this.jwt.verify(h.slice(7)); } catch { throw new UnauthorizedException('نشست معتبر نیست'); }
  }
  @Get('health') health() { return {status:'ok', service:'kobara-api'}; }

  @Get('organizations') async organizations(@Req() req:any) {
    const a=await this.actor(req);
    if(a.role==='SUPER_ADMIN') return (await this.db.query('SELECT * FROM organizations ORDER BY created_at DESC')).rows;
    if(a.organizationId) return (await this.db.query('SELECT * FROM organizations WHERE id=$1',[a.organizationId])).rows;
    return [];
  }
  @Post('organizations') async createOrg(@Req() req:any,@Body() b:any) {
    const a=await this.actor(req);
    if(!['SUPER_ADMIN','OPS'].includes(a.role)) throw new UnauthorizedException('دسترسی مجاز نیست');
    return (await this.db.query('INSERT INTO organizations(name,national_id,phone) VALUES($1,$2,$3) RETURNING *',[b.name,b.nationalId||null,b.phone||null])).rows[0];
  }
  @Get('branches') async branches(@Req() req:any) {
    const a=await this.actor(req);
    return (await this.db.query('SELECT * FROM branches WHERE organization_id=$1 ORDER BY created_at DESC',[a.organizationId])).rows;
  }
  @Post('branches') async createBranch(@Req() req:any,@Body() b:any) {
    const a=await this.actor(req);
    if(!a.organizationId) throw new UnauthorizedException('حساب به سازمان متصل نیست');
    return (await this.db.query('INSERT INTO branches(organization_id,name,address,phone,latitude,longitude) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[a.organizationId,b.name,b.address||null,b.phone||null,b.latitude||null,b.longitude||null])).rows[0];
  }
  @Get('orders') async orders(@Req() req:any,@Query('status') status?:string) {
    const a=await this.actor(req);
    const params:any[]=[a.organizationId];
    let sql='SELECT * FROM orders WHERE organization_id=$1';
    if(status){params.push(status);sql+=' AND status=$2';}
    sql+=' ORDER BY created_at DESC LIMIT 500';
    return (await this.db.query(sql,params)).rows;
  }
  @Post('orders') async createOrder(@Req() req:any,@Body() b:any) {
    const a=await this.actor(req);
    if(!a.organizationId) throw new UnauthorizedException('حساب به سازمان متصل نیست');
    const tracking='KB'+randomBytes(5).toString('hex').toUpperCase();
    const r=await this.db.query(
      `INSERT INTO orders(tracking_code,organization_id,branch_id,created_by,sender_name,sender_mobile,receiver_name,receiver_mobile,origin_address,origin_lat,origin_lng,destination_address,destination_lat,destination_lng,parcel_size,weight_gram,vehicle_type,declared_value,price,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'SUBMITTED') RETURNING *`,
      [tracking,a.organizationId,b.branchId||null,a.sub,b.senderName||null,b.senderMobile||null,b.receiverName,b.receiverMobile,b.originAddress,b.originLat||null,b.originLng||null,b.destinationAddress,b.destinationLat||null,b.destinationLng||null,b.parcelSize||'MEDIUM',b.weightGram||null,b.vehicleType||'MOTORCYCLE',b.declaredValue||0,b.price||0]);
    await this.db.query(`INSERT INTO order_status_history(order_id,new_status,changed_by) VALUES($1,'SUBMITTED',$2)`,[r.rows[0].id,a.sub]);
    return r.rows[0];
  }
  @Post('orders/bulk') async bulk(@Req() req:any,@Body() b:any) {
    const a=await this.actor(req);
    if(!a.organizationId || !Array.isArray(b.orders) || b.orders.length>500) throw new UnauthorizedException('درخواست نامعتبر یا بیش از سقف ۵۰۰ سفارش');
    const results=[];
    for(const o of b.orders) {
      const tracking='KB'+randomBytes(5).toString('hex').toUpperCase();
      const r=await this.db.query(
       `INSERT INTO orders(tracking_code,organization_id,created_by,receiver_name,receiver_mobile,origin_address,destination_address,parcel_size,vehicle_type)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,tracking_code,status`,
       [tracking,a.organizationId,a.sub,o.receiverName,o.receiverMobile,o.originAddress,o.destinationAddress,o.parcelSize||'MEDIUM',o.vehicleType||'MOTORCYCLE']);
      results.push(r.rows[0]);
    }
    return {created:results.length,orders:results};
  }
  @Patch('orders/:id/status') async status(@Req() req:any,@Param('id') id:string,@Body() b:any) {
    const a=await this.actor(req);
    const allowed=['CONFIRMED','AWAITING_ASSIGNMENT','DRIVER_ARRIVING','PICKED_UP','IN_TRANSIT','DELIVERED','DELIVERY_FAILED','RETURN_REQUESTED','RETURNING','RETURNED','CANCELLED'];
    if(!allowed.includes(b.status)) throw new UnauthorizedException('وضعیت نامعتبر است');
    const old=await this.db.query('SELECT status FROM orders WHERE id=$1 AND organization_id=$2',[id,a.organizationId]);
    if(!old.rows[0]) throw new UnauthorizedException('سفارش یافت نشد');
    const r=await this.db.query('UPDATE orders SET status=$1,updated_at=now() WHERE id=$2 RETURNING *',[b.status,id]);
    await this.db.query('INSERT INTO order_status_history(order_id,old_status,new_status,changed_by,note) VALUES($1,$2,$3,$4,$5)',[id,old.rows[0].status,b.status,a.sub,b.note||null]);
    return r.rows[0];
  }
  @Get('drivers') async drivers(@Req() req:any) {
    const a=await this.actor(req);
    if(!['SUPER_ADMIN','OPS','ORG_ADMIN','BRANCH_OPERATOR'].includes(a.role)) throw new UnauthorizedException('دسترسی مجاز نیست');
    return (await this.db.query(`SELECT d.*,u.full_name,u.mobile FROM drivers d LEFT JOIN users u ON u.id=d.user_id ORDER BY d.created_at DESC LIMIT 500`)).rows;
  }
  @Post('drivers') async createDriver(@Req() req:any,@Body() b:any) {
    const a=await this.actor(req);
    if(!['SUPER_ADMIN','OPS'].includes(a.role)) throw new UnauthorizedException('دسترسی مجاز نیست');
    return (await this.db.query('INSERT INTO drivers(vehicle_type,vehicle_plate,is_verified) VALUES($1,$2,false) RETURNING *',[b.vehicleType||'MOTORCYCLE',b.vehiclePlate||null])).rows[0];
  }
  @Post('dispatch/:orderId') async dispatch(@Req() req:any,@Param('orderId') id:string) {
    const a=await this.actor(req);
    if(!['SUPER_ADMIN','OPS','ORG_ADMIN'].includes(a.role)) throw new UnauthorizedException('دسترسی مجاز نیست');
    const order=(await this.db.query('SELECT * FROM orders WHERE id=$1 AND ($2::uuid IS NULL OR organization_id=$2)',[id,a.organizationId||null])).rows[0];
    if(!order) throw new UnauthorizedException('سفارش یافت نشد');
    const d=(await this.db.query(`SELECT * FROM drivers WHERE is_online=true AND is_verified=true AND vehicle_type=$1 ORDER BY rating DESC LIMIT 1`,[order.vehicle_type])).rows[0];
    if(!d) return {assigned:false,message:'راننده واجد شرایط آنلاین وجود ندارد'};
    await this.db.query('UPDATE orders SET assigned_driver_id=$1,status=$2,updated_at=now() WHERE id=$3',[d.id,'ASSIGNED',id]);
    await this.db.query(`INSERT INTO order_status_history(order_id,old_status,new_status,changed_by,note) VALUES($1,$2,'ASSIGNED',$3,'تخصیص اولیه')`,[id,order.status,a.sub]);
    return {assigned:true,driverId:d.id,orderId:id};
  }
  @Get('maps/reverse-geocode') async reverse(@Query('lat') lat:string,@Query('lng') lng:string) {
    return this.maps.reverseGeocode(Number(lat),Number(lng));
  }
}
