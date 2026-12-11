# پیوند — فرانت‌اند بازار فریلنسری

این برنامه شامل صفحه فرود عمومی، انتخاب مسیر کارفرما/فریلنسر، احراز هویت، مدیریت پروژه و پیشنهاد، پروفایل و فضای همکاری است. فضای همکاری گفتگو، تحویل کار، درخواست اصلاح، تأیید نهایی و امتیازدهی را پوشش می‌دهد. پرداخت خارج از محدوده این رابط است. اطلاعات داخل تصویر تبلیغاتی همکاری همچنان نمایشی است، نه داده واقعی بازار.

## مسیر شروع همکاری

`/` → `/role-selection/` → `/register/` → `/login/?registered=1` → `/welcome/`

- صفحه فرود از برند، تصویر همکاری و Button موجود استفاده می‌کند؛ استایل‌ها در CSS Module محدود به همین صفحات هستند.
- لینک‌های نقش‌محور `?role=employer` و `?role=freelancer` انتخاب اولیه را مشخص می‌کنند. Continue بدون انتخاب غیرفعال است؛ کارت‌ها با کلیدهای جهت‌دار و Space نیز انتخاب می‌شوند.
- انتخاب در کوکی HttpOnly با نام `peyvand_onboarding`، SameSite=Lax و اعتبار ۲۴ ساعت حفظ می‌شود. این فقط ترجیح شروع کار در همین مرورگر است، نه نقش حساب یا مجوز؛ backend فقط UserTypeهای Regular/Admin دارد. در production HTTPS با FRONTEND_ORIGIN صحیح، کوکی Secure است.
- ثبت‌نام طبق قرارداد موجود فقط fullName، email و password می‌فرستد و نشست ایجاد نمی‌کند؛ موفقیت آن به صفحه ورود هدایت می‌شود. ورود همچنان از نشست Django و CSRF موجود استفاده می‌کند. مسیر /welcome/ پس از تأیید نشست، فریلنسر را به /projects/ و کارفرما یا انتخاب نامشخص را به /my/projects/ می‌فرستد. انتخاب مسیر مجوز حساب را تغییر نمی‌دهد.
- دسته‌بندی‌ها فقط برای نشست تأییدشده از GET /api/categories/ دریافت می‌شوند. ناشناس‌ها پیام ورود و خطاها حالت تلاش مجدد دارند؛ هیچ فهرست ساختگی جایگزین داده واقعی نمی‌شود. نمایش عمومی دسته‌بندی‌های واقعی به قرارداد عمومی جداگانه در backend نیاز دارد.
- لینک مستقیم /register/ همچنان کار می‌کند؛ انتخاب مسیر اجباری برای حساب‌های قبلی نیست.

## مدیریت پروژه و پیشنهاد

- `/my/projects/`: خلاصه واقعی، پروژه‌های من، فیلتر عنوان/وضعیت، مرتب‌سازی محلی و انتشار پیش‌نویس.
- `/my/projects/new/` و `/my/projects/[id]/edit/`: فرم مشترک با اطلاعات مرجع واقعی، اعتبارسنجی، بازبینی، ذخیره و انتشار.
- `/projects/` و `/projects/[id]/`: کشف با جستجو/دسته‌بندی/صفحه‌بندی واقعی؛ جزئیات، پیشنهادهای دریافتی برای مالک و ارسال پیشنهاد برای کاربر واجد شرایط.
- `/my/proposals/`: وضعیت پیشنهادهای ارسال‌شده و انصراف تأییدشده از پیشنهاد در انتظار.
- `/workspaces/` و `/workspaces/[id]/`: همکاری‌های پذیرفته‌شده، گفتگو، تاریخچه تحویل، اصلاح و تکمیل و نظر.
- `/profile/` و `/users/[id]/`: ویرایش پروفایل خود و مشاهده پروفایل بدون ایمیل دیگر کاربران، امتیازها و سابقه واقعی.
- کشف پروژه‌ها جستجوی زنده، پیشنهاد جستجو، مهارت، دسته‌بندی، نوع قیمت‌گذاری، بازه مبلغ و مرتب‌سازی سمت سرور دارد.
- درخواست‌های بازار کار از پل محدود `/api/marketplace/...` به endpointهای موجود Django می‌روند؛ احراز هویت و CSRF قبلی حفظ شده‌اند. داده ساختگی یا fallback محلی وجود ندارد.
- راهنمای معماری، قراردادها، محدودیت‌های backend و مرز بررسی‌ها در `PROJECT_MANAGEMENT.md` آمده است. واحد پول، پرداخت و حذف پروژه در قرارداد تعریف نشده‌اند.
- صفحات جدید بر اساس قرارداد backend در `origin/feature/workspace-messaging-reviews` (commit `0ae7117`) ساخته شده‌اند. checkout فعلی Frontend هنوز این backend و migration همراه آن را ندارد؛ برای استفاده واقعی، backend به‌روز و دیتابیس سازگار لازم است. این تغییر فرانت‌اند هیچ merge یا migration دیتابیس اجرا نمی‌کند.

## اجرا

پیش‌نیاز: Node.js سازگار با Next.js 16 و npm؛ نسخه‌های مستقیم در package.json ثابت و وابستگی‌ها در package-lock.json قفل شده‌اند.

از پوشه frontend:

    npm ci
    npm run dev

نشانی: http://127.0.0.1:3000/

Django را طبق backend/README.md روی 127.0.0.1:8000 اجرا کنید. دیتابیس یک فایل SQLite است که با `python manage.py migrate` ساخته می‌شود؛ `python manage.py seed_dev` حساب‌ها و داده‌های آزمایشی را اضافه می‌کند.

برای تغییر مقصد، متغیرهای فرایند Next.js را تنظیم کنید؛ ساخت فایل .env لازم نیست:

    DJANGO_API_ORIGIN=http://127.0.0.1:8000
    FRONTEND_ORIGIN=http://127.0.0.1:3000

در PowerShell از $env:DJANGO_API_ORIGIN و $env:FRONTEND_ORIGIN استفاده کنید. FRONTEND_ORIGIN باید دقیقاً مبدأ عمومی مرورگر، شامل پروتکل و پورت و بدون اسلش پایانی باشد. در توسعه از مخلوط‌کردن localhost و 127.0.0.1 پرهیز کنید.

ساخت و اجرای production:

    npm run build
    npm run start

## معماری و قرارداد احراز هویت

- app/login و app/welcome صفحات Server Component هستند؛ هویت با GET /api/auth/me/ در Django و cache: no-store تأیید می‌شود. وجود کوکی به‌تنهایی نشانه ورود نیست.
- Welcome و layout فضای کار به تأیید Django نیاز دارند. نبود یا انقضای نشست به /login/?expired=1 هدایت می‌شود. خطای backend با وضعیت مستقل و دکمه تلاش مجدد نمایش داده می‌شود؛ اطلاعات هویت در این حالت رندر نمی‌شود.
- lib/auth/server.ts فقط سرور است. lib/api/auth.ts درخواست‌های مرورگر و خطاهای فارسی را مدیریت می‌کند. lib/auth/schema.ts قرارداد فرم Zod است.
- POST /api/auth/login/ با JSON شامل email و password؛ GET /api/auth/me/ با پاسخ { email, name }؛ POST /api/auth/logout/ بدون تغییر به Django می‌رسند.
- Route Handler در app/api/auth/[action] فقط عملیات مشخص ورود، خروج، ثبت‌نام، بازیابی رمز، me و csrf را می‌پذیرد؛ یک پراکسی عمومی یا redirect آزاد نیست.
- GET /api/auth/csrf/ فقط یک سازگارکننده فرانت‌اند است؛ GET صفحه موجود /login/ در Django را اجرا می‌کند تا ensure_csrf_cookie کوکی صادر کند. endpoint یا سیستم احراز هویت جدیدی در Django اضافه نشده است.
- پیش از عملیات نوشتن، مرورگر کوکی CSRF را می‌گیرد و X-CSRFToken می‌فرستد. پراکسی ابتدا Origin عمومی را دقیق بررسی و درخواست cross-site را رد می‌کند؛ سپس Origin/Referer را برای hop داخلی Django نگاشت می‌کند. CsrfViewMiddleware همچنان کوکی و توکن را بررسی می‌کند. هیچ csrf_exempt یا CORS باز وجود ندارد.
- Set-Cookieها جداگانه و بدون حذف HttpOnly، Secure، SameSite، انقضا یا مسیر عبور می‌کنند. کوکی‌ها در تنظیمات فعلی Django host-only و Path=/ هستند. اگر تنظیمات backend تغییر کرد، همین قرارداد دامنه/مسیر باید بازبینی شود؛ برای رفع مشکل cookie flagها را حذف نکنید.
- درخواست‌های مرورگر same-origin هستند؛ نشانی داخلی Django هیچ‌گاه در NEXT_PUBLIC یا باندل مرورگر قرار نمی‌گیرد. پاسخ‌ها private, no-store هستند؛ اعتبارسنجی هویت نیز بدون کش است.
- ورود توکن یا رمز در localStorage/sessionStorage ذخیره نمی‌کند. خروج نشست Django را با endpoint موجود باطل می‌کند. موفقیت ورود/خروج با navigation کامل انجام می‌شود تا کش قبلی کاربر باقی نماند.
- SessionGuard هنگام focus، visibility/pageshow و هر ۶۰ ثانیه در تب فعال، انقضای نشست را بررسی می‌کند. اختلال شبکه به اشتباه به‌عنوان خروج تفسیر نمی‌شود.

## استقرار امن

Next.js را پشت HTTPS با FRONTEND_ORIGIN ثابت و صحیح قرار دهید؛ Host عمومی معتبر باید در reverse proxy محدود شود. Django نباید مستقیماً از اینترنت قابل دسترس باشد. DJANGO_API_ORIGIN باید مبدأ خصوصی و مورد اعتماد باشد؛ برای ارتباط بین میزبان‌ها HTTPS یا شبکه خصوصی کنترل‌شده لازم است.

در production، DJANGO_DEBUG=false و کوکی‌های Secure فعلی Django را حفظ کنید. در توسعه HTTP، فقط تنظیم DEBUG مستند خود backend تعیین می‌کند کوکی Secure صادر شود یا نه؛ فرانت‌اند هرگز آن را ضعیف نمی‌کند. SECRET_KEY و فایل دیتابیس فقط در محیط backend قرار می‌گیرند. از ارسال/ثبت رمز عبور در logها و استفاده از سرور fixture در production خودداری کنید.

Rate limiting ورود و بازیابی رمز در backend پیاده‌سازی شده است و پس از عبور از سقف مجاز، پاسخ 429 برمی‌گردد.

## رابط و طراحی

Next.js App Router، TypeScript، Tailwind v4، primitiveهای open-code شادکن Button/Input با Radix Slot، Lucide، Motion، React Hook Form و Zod استفاده شده‌اند. Vazirmatn Variable از پکیج محلی bundle می‌شود و به Google Fonts یا CDN زمان اجرا نیاز ندارد. components.json برای ادامه توسعه shadcn آماده است.

DESIGN.md منبع قواعد ظاهری است. رنگ‌ها و نقش‌های سطح/خطا/تصویر/سایه در :root فایل app/globals.css متمرکزند. RTL در ریشه، زبان fa، ویژگی‌های logical CSS، label و aria-describedby، focus قابل دیدن، skip link، خطای متنی و prefers-reduced-motion رعایت شده‌اند. تصویر داستان در عرض کمتر از ۱۰۲۴ حذف می‌شود تا فرم اولویت داشته باشد.

## بررسی‌ها

    npm test
    npm run typecheck
    npm run lint
    npm run build
    npm audit --omit=dev

تست‌های مرورگری مستقل از SQL Server:

۱. از frontend در ترمینالی با Python و وابستگی‌های requirements.txt اجرا کنید:

    python tests/django_fixture.py

۲. در ترمینال دیگر، پس از build، متغیرهای فرایند را تنظیم کنید:

    DJANGO_API_ORIGIN=http://127.0.0.1:8001
    FRONTEND_ORIGIN=http://127.0.0.1:3001

و اجرا کنید:

    npm run start -- --port 3001

۳. در ترمینال سوم:

    npm run test:browser

Playwright از Chrome نصب‌شده استفاده می‌کند. تست fixture از CSRF واقعی و نشست پایگاه‌داده‌ای واقعی Django استفاده می‌کند، اما provider هویت آن فقط داخل فرایند تست جایگزین شده و SQLite موقت خارج از مخزن دارد. این تست‌ها اثبات اتصال/احراز هویت SQL Server نیستند و production هیچ import یا وابستگی اجرایی به fixture ندارد. پس از تست هر دو فرایند تست را متوقف کنید. حساب fixture فقط در فایل تست تعریف شده است.

برای ذخیره اسکرین‌شات‌ها EVIDENCE_DIR را به مسیر پوشه دلخواه خارج از مخزن تنظیم کنید. مقادیر test به داده‌های واقعی کاربران دسترسی ندارند.

نتایج اجرا و محدودیت‌های واقعی محیط در VERIFICATION.md ثبت شده‌اند. تست‌های موجود backend/accounts/tests.py نیز با SQLite و جایگزینی احراز هویت اجرا می‌شوند و نباید به‌عنوان SQL Server end-to-end گزارش شوند.
