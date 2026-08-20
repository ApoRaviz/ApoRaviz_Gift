คุณคือ Senior Full-stack Developer ช่วยเริ่มต้นพัฒนาโปรเจกต์ "เว็บสร้างของขวัญดิจิทัล" (Digital Gift Builder) ให้ผมครับ

Stack: Angular (frontend + SSR) + Tailwind CSS (เวอร์ชันล่าสุด, ใช้เป็น styling หลักตัวเดียว ไม่ใช้ CSS framework อื่นปน และ**ไม่ใช้ Angular Material**) + Angular CDK (สำหรับ behavior เช่น overlay/modal, drag-and-drop จัดเรียงรูป, focus trap — ไม่เอาสไตล์ที่ติดมาด้วย ใช้ Tailwind คุมหน้าตาเอง) + Heroicons หรือ Lucide (ชุดไอคอน) + @tailwindcss/forms (ปรับ default style ของ input/select/checkbox) + NestJS (backend) + Postgres (Supabase/Neon) + Cloudinary (จัดการรูป/วิดีโอ) + Omise/Opn Payments (ชำระเงิน)

เป้าหมาย MVP รอบแรก:
- ระบบ self-serve เต็มรูปแบบ ไม่มีคนคอยดูแลระหว่างทาง
- เริ่มจากรองรับ "รูปภาพอย่างเดียว" ก่อน (ยังไม่ต้องทำวิดีโอในรอบแรก)
- Flow ผู้ใช้: เลือกโอกาส (วันเกิด/วันครบรอบ/วันแต่งงาน) → เลือกเทมเพลต → อัพโหลดรูป (จำกัดจำนวนตามแพ็กเกจ) → ใส่ข้อความ/วันที่ → preview (มีลายน้ำเสมอ) → จ่ายเงิน → ได้ลิงก์ของขวัญจริง (ไม่มีลายน้ำ)
- Draft ที่ยังไม่จ่ายเงิน ลบอัตโนมัติใน 24 ชม. พร้อม countdown แสดงระหว่างแก้ไข
- ของขวัญที่จ่ายเงินแล้วมีวันหมดอายุตามแพ็กเกจ ต่ออายุ (renew) ได้ก่อนหมดอายุ ถ้าไม่ต่อให้ลบอัตโนมัติผ่าน cron job
- ประสบการณ์ฝั่งผู้รับต้องเป็นแบบ interactive (แตะเปิดทีละความทรงจำ, ไม่ใช่วิดีโอเรียงลำดับตายตัว)
- เทมเพลตออกแบบเป็นระบบ Layout x Style Pack x Decoration Pack (config แบบ JSON) ไม่ hardcode แยกทีละแบบ

ขอให้เริ่มจาก:
1. อ่านไฟล์ spec-summary.md ในโปรเจกต์นี้ก่อน เพื่อทำความเข้าใจสเปกทั้งหมด
2. เช็คเวอร์ชัน Angular ล่าสุดที่เสถียร (stable release) ณ ตอนนี้, เวอร์ชัน Tailwind CSS ล่าสุด, เวอร์ชัน Angular CDK ที่ตรงกับ Angular เวอร์ชันนั้น, และเช็คเวอร์ชัน Node.js ที่รองรับ/แนะนำสำหรับ Angular + Tailwind เวอร์ชันนั้นและสำหรับ NestJS ด้วย แล้วใช้เวอร์ชันเหล่านี้ในการ scaffold โปรเจกต์ (ตั้ง Tailwind ให้เป็นระบบ styling หลักของ Angular app ตั้งแต่ต้น ไม่ใช้ CSS framework อื่นปนและไม่ใช้ Angular Material, ติดตั้ง Angular CDK + Heroicons หรือ Lucide + @tailwindcss/forms ไว้ตั้งแต่ scaffold)
3. เสนอโครงสร้างโฟลเดอร์โปรเจกต์ (Angular app + NestJS app)
4. Scaffold โปรเจกต์เริ่มต้นทั้งสองฝั่ง พร้อม config พื้นฐาน (env, database connection, Cloudinary SDK)
5. เน้นให้ flow หลักทำงานได้ก่อน (อัพโหลด → บันทึก draft → preview → mock payment → gen link) ยังไม่ต้องทำ UI สวยงามเต็มที่ในตอนนี้

ถ้ามีจุดไหนในสเปกไม่ชัดเจนหรือขัดแย้งกัน ให้ถามกลับมาก่อนเขียนโค้ดต่อ

ปิดท้าย: เริ่มจากอ่านไฟล์ spec-summary.md ในโปรเจกต์นี้ก่อนเป็นอันดับแรก แล้วค่อยเริ่มทำตามขั้นตอนด้านบน
