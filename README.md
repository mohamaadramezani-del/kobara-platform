# پلتفرم لجستیک سازمانی — نسخه اجرایی اولیه

این مخزن یک MVP مستقل برای مدیریت مرسولات سازمانی است. شامل:
- API با NestJS و PostgreSQL
- رابط وب فارسی و راست‌چین با React
- ورود با موبایل یا کد ملی و رمز عبور
- ثبت سفارش و مشاهده سفارش‌ها
- مدل اولیه سازمان، شعبه، راننده، سفارش و رویدادها
- اتصال نقشه نشان از طریق adapter سمت سرور
- Docker Compose برای اجرای محلی

## پیش‌نیازها
- Docker و Docker Compose
- Node.js 20+ و npm (برای اجرای توسعه‌ای بدون Docker)

## اجرای سریع
1. فایل `.env.example` را به `.env` کپی کنید.
2. مقدار `JWT_SECRET` را با یک رشته تصادفی طولانی جایگزین کنید.
3. اجرا:
   ```bash
   docker compose up --build
   ```
4. API: `http://localhost:3000/api`
5. وب‌اپ: `http://localhost:8080`

در اولین اجرا، جدول‌ها با `database/init.sql` ساخته می‌شوند.
برای ایجاد کاربر مدیر اولیه از endpoint ثبت‌نام استفاده کنید؛ نقش پیش‌فرض `ORG_ADMIN` است. نقش `SUPER_ADMIN` را فقط از طریق SQL و در محیط امن به حساب مالک اختصاص دهید.

## متغیرهای محیطی
- `DATABASE_URL`: اتصال PostgreSQL
- `JWT_SECRET`: کلید امضای توکن
- `NESHAN_API_KEY`: کلید سرویس نشان
- `SMS_PROVIDER_URL` و `SMS_PROVIDER_TOKEN`: اتصال‌دهنده پیامک (اختیاری؛ تا زمان تنظیم، کد بازیابی فقط در محیط توسعه در لاگ سرور چاپ می‌شود)
- `CORS_ORIGIN`: آدرس وب‌اپ

## مسیرهای اصلی API
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `GET /api/organizations`
- `POST /api/organizations`
- `GET /api/branches`
- `POST /api/branches`
- `GET /api/orders`
- `POST /api/orders`
- `POST /api/orders/bulk`
- `PATCH /api/orders/:id/status`
- `GET /api/drivers`
- `POST /api/drivers`
- `POST /api/dispatch/:orderId`
- `GET /api/maps/reverse-geocode?lat=...&lng=...`
- `GET /api/health`

## نکات امنیتی و عملیاتی
- این نسخه MVP است و پیش از بهره‌برداری تجاری باید تست امنیتی مستقل، تست بار، بازبینی حقوقی/حریم خصوصی، تنظیم پیامک واقعی، سیاست نگهداری داده و مانیتورینگ انجام شود.
- ارسال پیامک واقعی تا زمان اتصال ارائه‌دهنده پیامک فعال نیست.
- API نشان فقط وقتی فعال می‌شود که کلید معتبر و مجوز سرویس مربوطه داشته باشید.
- ردیابی پس‌زمینه مرورگر موبایل قابل تضمین نیست؛ PWA موقعیت را در زمان فعال بودن صفحه و با رضایت راننده ارسال می‌کند.
- پرداخت آنلاین و تسویه بانکی در این MVP به صورت ماژول توسعه‌پذیر و مدل داده اولیه هستند؛ اتصال درگاه واقعی پیاده‌سازی نشده است.
- برای تولید، از HTTPS، بکاپ خارج از سرور، محدودیت دسترسی شبکه دیتابیس، مدیریت اسرار و مانیتورینگ استفاده کنید.

## نقش‌ها
`SUPER_ADMIN`, `OPS`, `ORG_ADMIN`, `BRANCH_OPERATOR`, `DRIVER`, `FINANCE`, `SUPPORT`

## مالکیت
تمام کدهای اختصاصی این مخزن برای مالک پروژه تولید شده‌اند. کتابخانه‌های ثالث تحت مجوزهای خودشان هستند.
