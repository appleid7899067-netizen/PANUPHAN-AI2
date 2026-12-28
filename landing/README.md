# PANUPHAN AI landing page (static)

หน้า landing ภาษาไทยของ PANUPHAN AI แบบ static ไม่มี build step —
การโหลดจากภายนอกมีเพียงฟอนต์ Kanit จาก Google Fonts CDN
(ถ้าโหลดไม่ได้จะ fall back เป็นฟอนต์ระบบภาษาไทยโดยอัตโนมัติ)
ย้ายมาจากโปรเจกต์ v0 แยกต่างหาก
(`untitled-one-olive.vercel.app`) ให้ดูแลใน repo เดียวกับตัวแอพ
copy, ลิงก์ และภาพหน้าจอจะได้ตรวจรีวิวพร้อมกัน และแก้ข้อมูลอย่างเวอร์ชัน
หรือลิงก์ GitHub ให้ตรงกับแอพที่ deploy จริงได้เสมอ

## โครงสร้าง

```
landing/
├── index.html          # ทั้งหน้า (HTML/CSS/JS อยู่ในไฟล์เดียว)
├── images/
│   ├── favicon.svg
│   ├── panuphan-cockpit.webp   # โปสเตอร์เปิดตัว PANUPHAN AI × OpenHands
│   ├── screen-home.png
│   ├── screen-templates.png
│   └── screen-skills.png
└── README.md
```

## รันในเครื่อง (พรีวิว)

```bash
# จาก root ของ repo
npx sirv-cli landing --port 4174 --host 0.0.0.0
# แล้วเปิด http://localhost:4174/#screens
```

หรือเปิด `landing/index.html` ตรง ๆ ด้วยเบราว์เซอร์ก็ได้ (path รูปเป็น
relative ทั้งหมด)

## Deploy บน Vercel

สร้างโปรเจกต์ใหม่จาก repo นี้โดยตั้ง **Root Directory = `landing`** —
Vercel จะเสิร์ฟโฟลเดอร์นี้เป็น static site โดยไม่ต้อง build:

- Repository: `appleid7899067-netizen/PANUPHAN-AI2`
- Root Directory: `landing`
- Framework preset: Other (static) — ไม่ต้องตั้ง build/install/output command

โปรเจกต์เดิม `untitled` (ต้นฉบับจาก v0) ไม่ได้ผูกกับ GitHub repo นี้
เมื่อโปรเจกต์ใหม่พร้อมแล้ว ให้ย้ายโดเมน/ลิงก์มาใช้ตัวนี้ แล้วจึงปิด
โปรเจกต์ v0 เดิม เพื่อให้เหลือแหล่งต้นฉบับเดียว (อย่าลบจนกว่าจะเช็ค
ว่าโดเมนใหม่ชี้ถูกแล้ว)

หมายเหตุ: ตัวแอพหลัก (`panuphan-ai2.vercel.app`) deploy จาก root ของ
repo นี้คนละโปรเจกต์ Vercel กัน — landing เป็นอีกโปรเจกต์หนึ่งที่ชี้
ปุ่ม "เข้าแอพ" กลับไปแอพหลัก

## ภาพหน้าจอมาจากไหน

ภาพทุกไฟล์ committed อยู่ใน `landing/images/` (คัดลอกจากไฟล์ที่มีอยู่ใน
repo นี้แล้ว เพื่อให้ deploy ได้โดยไม่พึ่งต้นทางภายนอก):

| ไฟล์ใน landing                  | ต้นฉบับใน repo                                       | คืออะไร                                   |
| ------------------------------ | -------------------------------------------------- | ---------------------------------------- |
| `images/panuphan-cockpit.webp` | `src/assets/branding/panuphan-cockpit.webp`        | โปสเตอร์เปิดตัวทีม PANUPHAN AI × OpenHands   |
| `images/screen-home.png`       | `.github/pr-assets/issue-19512-01-by-tag-menu.png` | หน้าแรกของแอพ เมนูงาน + โหมด Code/Automate |
| `images/screen-templates.png`  | `.github/pr-assets/pr-16676-02-templates.png`      | หน้า Templates ระบบอัตโนมัติ                 |
| `images/screen-skills.png`     | `.github/pr-assets/pr-16860-01-skills-default.png` | หน้า Skills ในแคตตาล็อก                    |

ข้อจำกัดที่บันทึกไว้: ภาพหน้าจอภาษาไทยของต้นฉบับ v0 (`screen-*.jpg`
ในโปรเจกต์ `untitled`) ไม่ได้อยู่ใน repo นี้และถ่ายโอน binary มาที่นี่
ไม่ได้ ภาพด้านบนจึงเป็นหน้าจอจริงของแอพตัวเดียวกันจาก repo (อินเทอร์เฟซ
ภาษาอังกฤษ/ธีมเริ่มต้น) ถ้าถ่ายภาพหน้าจอ UI ภาษาไทยชุดใหม่ได้ ให้วางทับ
ไฟล์ชื่อเดิมใน `landing/images/` ได้เลย ไม่ต้องแก้ HTML

## ข้อมูลที่ต้อง sync กับตัวแอพ

- **เวอร์ชันแอพ** ใน `index.html` (hero badge + รายการเช็กลิสต์ท้ายหน้า)
  ต้องตรงกับ `version` ใน `package.json` ของ repo root —
  เทสต์ `__tests__/deployment/landing-static.test.ts` จะจับไว้ให้
- **ลิงก์แอพ** ต้องชี้ `https://panuphan-ai2.vercel.app/`
- **ลิงก์ GitHub** ต้องชี้ repo ปัจจุบัน
  `appleid7899067-netizen/PANUPHAN-AI2` (ไม่ใช่ repo เก่า `PANUPHAN-AI`)
