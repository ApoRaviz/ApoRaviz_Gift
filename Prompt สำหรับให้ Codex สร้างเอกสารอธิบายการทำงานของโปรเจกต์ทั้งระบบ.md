# Prompt สำหรับให้ Codex สร้างเอกสารอธิบายการทำงานของโปรเจกต์ทั้งระบบ

ช่วยวิเคราะห์โปรเจกต์นี้จาก source code จริงทั้งหมด โดยยังไม่แก้ไข source code ใด ๆ

เป้าหมายคือสร้าง "เอกสารสำหรับอ่านทำความเข้าใจโปรเจกต์ทั้งระบบแบบ No Black Box"

ฉันไม่ได้ต้องการแค่รายการหน้า หรือ Flow ของ UI เท่านั้น แต่ต้องการรู้ว่าโค้ดแต่ละส่วนที่มีอยู่ในโปรเจกต์สร้างขึ้นมาเพื่ออะไร ใช้ตรงไหน เชื่อมกับอะไร และทำงานใน Flow ใดของระบบ

ให้สร้างไฟล์เอกสาร Markdown ไว้ในโฟลเดอร์:

docs/system-guide/

โดยแยกเอกสารออกเป็นหลายไฟล์เพื่อให้อ่านง่าย

---

# 1. SYSTEM_OVERVIEW.md

อธิบายภาพรวม Architecture ของระบบ

เช่น:

User
→ Frontend
→ Backend API
→ Service
→ Prisma
→ PostgreSQL

ถ้ามี External Service เช่น:

- Cloudinary
- Microsoft API
- Email Service
- Storage
- Third-party API

ให้อธิบายด้วยว่าเชื่อมเข้ามาตรงไหน

ระบุ Technology Stack ที่ตรวจพบจริงจาก source code

และสร้าง Mermaid Diagram แสดงภาพรวมระบบ

---

# 2. SCREEN_AND_ROUTE_FLOW.md

รวบรวมหน้าทั้งหมดของระบบ

แต่ละหน้าให้ระบุ:

- ชื่อหน้า
- Route / URL
- Component
- File path
- หน้าที่ของหน้า
- ผู้ใช้ทำอะไรได้บ้าง
- Action / Button สำคัญ
- ต้อง Login หรือไม่
- Permission ที่เกี่ยวข้อง
- API ที่หน้าเรียก
- สามารถ Navigate ไปหน้าใดต่อ

จากนั้นสร้าง Screen Navigation Flow

ตัวอย่าง:

Login
→ Dashboard
→ Create Gift
→ Upload Image
→ Preview
→ Publish

---

# 3. FRONTEND_FLOW.md

อธิบายโครงสร้าง Frontend จาก source code จริง

ให้ไล่ Flow เช่น:

Route
→ Component
→ Event
→ Method
→ Service
→ HttpClient
→ API

สำหรับแต่ละ Feature ให้ระบุ:

- File path
- Class
- Function / Method
- Parameter
- Return value
- Observable / Promise ถ้ามี
- State ที่ถูกแก้ไข
- Navigation ที่เกิดขึ้น

ถ้ามีสิ่งเหล่านี้ให้มีหัวข้ออธิบายด้วย:

- Service
- Dependency Injection
- Observable
- RxJS
- Signal
- Interceptor
- Guard
- Resolver
- Environment
- Config

อธิบายว่า "มีไว้ทำอะไร" และ "ถูกใช้ที่ไหนในโปรเจกต์นี้"

---

# 4. BACKEND_FLOW.md

อธิบาย Backend จาก source code จริง

ให้ไล่:

HTTP Request
→ Middleware
→ Guard
→ Interceptor
→ Controller
→ DTO / Validation
→ Service
→ Prisma / Repository
→ Database
→ Response

สำหรับแต่ละส่วนให้ระบุ:

- File path
- Class
- Method
- รับข้อมูลอะไร
- ทำอะไรกับข้อมูล
- ส่งต่อให้ใคร
- คืนค่าอะไร

ถ้ามี:

- Module
- Controller
- Service
- Provider
- Middleware
- Guard
- Interceptor
- Pipe
- Exception Filter
- Decorator
- DTO

ให้สร้างหัวข้ออธิบายว่าแต่ละตัวทำหน้าที่อะไรในโปรเจกต์นี้ และยกตัวอย่างจากโค้ดจริง

---

# 5. DATABASE_AND_PRISMA.md

อธิบาย Prisma และ Database แบบละเอียด

ฉันต้องการรู้ตั้งแต่:

Application
→ Prisma Client
→ DATABASE_URL
→ PostgreSQL

อธิบายว่า:

- Prisma คืออะไรในบริบทของโปรเจกต์นี้
- Prisma Client ถูกสร้างและถูกเรียกจากที่ไหน
- PrismaService ถ้ามี ทำงานอย่างไร
- schema.prisma อยู่ที่ไหน
- Model แต่ละตัวคืออะไร
- Model เชื่อมกันอย่างไร
- relation คืออะไร
- migration คืออะไร
- seed คืออะไร
- DATABASE_URL ถูกอ่านจากไหน
- Query สำคัญมีอะไรบ้าง
- create / find / update / delete ถูกเรียกจาก Feature ใด

สร้าง Database Relationship Diagram ด้วย Mermaid หากทำได้

สำหรับแต่ละ Model/Table ให้ระบุว่า Feature ไหนใช้งาน

---

# 6. AUTHENTICATION_AND_SECURITY.md

อธิบาย Authentication / Authorization ทั้งหมด

เช่น:

Login
→ Credential
→ Backend
→ Verify
→ Token
→ Frontend
→ Request
→ Guard
→ User

ให้ตรวจจาก implementation จริงว่าใช้:

- JWT
- Session
- Token
- Cookie
- Edit Token
- API Key
- Signature
- Permission
- Role

หรือวิธีอื่น

และอธิบายทีละตัวว่า:

1. มันคืออะไร
2. ถูกสร้างที่ไหน
3. ถูกสร้างโดย Function ไหน
4. ข้อมูลอะไรถูกใช้สร้าง
5. เก็บไว้ที่ไหน
6. Frontend ได้มันมาอย่างไร
7. ส่งกลับ Backend อย่างไร
8. Backend ตรวจสอบอย่างไร
9. อายุเท่าไร ถ้ามี expiration
10. ถ้าไม่ผ่านเกิดอะไรขึ้น

---

# 7. SIGNATURE_AND_UPLOAD_FLOW.md

สำคัญมาก:

ตรวจสอบ source code ทั้งหมดว่ามีคำว่า:

- signature
- sign
- signed
- signed upload
- timestamp
- public_id
- upload
- cloudinary
- api_secret
- api_key

หรือกลไกใกล้เคียงหรือไม่

ถ้ามี ให้เขียนเอกสารอธิบายแบบ No Black Box ว่า Signature ในโปรเจกต์นี้คืออะไร

ห้ามอธิบายเฉพาะทฤษฎี

ต้องอ้างอิง implementation จริงด้วย

อธิบาย Flow เช่น:

Angular ขอสิทธิ์ Upload
→ NestJS ตรวจสอบสิทธิ์
→ NestJS สร้าง Signature
→ ส่ง Signature ให้ Angular
→ Angular Upload ตรงไป Cloudinary
→ Cloudinary ตรวจ Signature
→ Cloudinary คืน public_id
→ Angular ส่ง public_id กลับ Backend
→ Backend Verify
→ Prisma บันทึก Database

ถ้า Flow จริงไม่ใช่แบบนี้ ให้ใช้ Flow จริงจาก source code

สำหรับทุก Step ให้ระบุ:

- File
- Function
- Input
- Output
- ใครเรียกใคร
- ทำไมต้องมีขั้นตอนนี้
- ถ้าเอาขั้นตอนนี้ออกจะเกิดอะไรขึ้น

และสร้าง Mermaid Sequence Diagram

---

# 8. CONFIG_AND_ENVIRONMENT.md

รวบรวม Configuration ที่สำคัญทั้งหมด

เช่น:

.env
.env.example
DATABASE_URL
Cloudinary config
API URL
CORS
Port
JWT Secret
API Key
API Secret
Cloud Name

สำหรับแต่ละตัวอธิบาย:

- ใช้ทำอะไร
- ถูกอ่านที่ไฟล์ไหน
- Function/Class ไหนใช้
- Frontend หรือ Backend ใช้
- เป็น Public หรือ Secret
- ห้าม expose ตัวไหนไป Frontend
- ถ้าค่าไม่มี ระบบส่วนไหนจะพัง

ห้ามแสดง Secret จริงในเอกสาร

ให้แสดงเฉพาะชื่อ Environment Variable

---

# 9. FEATURE_FLOWS.md

หา Business Flow สำคัญทั้งหมดจาก source code จริง

ไม่จำกัดเฉพาะตัวอย่างที่ให้

เช่น:

- Create
- Edit
- Delete
- Upload
- Publish
- Preview
- Search
- Login
- Share
- Draft
- Image Management

สำหรับแต่ละ Flow ให้แสดง:

User Action
→ Frontend
→ Service
→ HTTP
→ Backend
→ Validation
→ Database / External Service
→ Response
→ UI

ระบุ File / Class / Function จริงในทุก Step

---

# 10. ERROR_HANDLING_FLOW.md

อธิบาย Error Handling ของระบบ

หา implementation จริงของ:

- Validation Error
- Authentication Error
- Authorization Error
- API Error
- Prisma Error
- Database Error
- Upload Error
- Cloudinary Error
- Not Found
- Conflict
- Exception Filter

อธิบายว่า:

Error เกิด
→ ถูก throw ที่ไหน
→ ใคร catch
→ Backend ตอบ status code อะไร
→ Frontend ได้อะไร
→ UI จัดการอย่างไร

---

# 11. IMPORTANT_TECHNICAL_CONCEPTS.md

สำคัญ:

ตรวจ source code แล้วหา Concept / Technology / Pattern ที่ผู้พัฒนาโปรเจกต์นี้ควรรู้เพื่อเข้าใจโค้ด

ตัวอย่างเช่น:

- Prisma
- Dependency Injection
- DTO
- Guard
- Middleware
- Interceptor
- Observable
- Promise
- Callback
- CORS
- Preflight
- Signature
- Signed Upload
- Hash
- Token
- JWT
- Environment Variables
- Transaction
- Migration
- Seed
- REST API

ไม่จำเป็นต้องมีครบทุกตัว

ให้เอาเฉพาะสิ่งที่มีจริงหรือเกี่ยวข้องกับ source code

สำหรับแต่ละ Concept ให้อธิบาย:

### คืออะไร

อธิบายแบบภาษาง่าย

### ทำไมโปรเจกต์นี้ถึงใช้

### อยู่ตรงไหน

File path / Class / Function

### ใครเรียกมัน

### มันเรียกใครต่อ

### Input

### Output

### ตัวอย่างจาก Source Code

### Flow

A
→ B
→ C

### ถ้าไม่มีมันจะเกิดอะไรขึ้น

---

# 12. CODE_MAP.md

สร้างแผนที่ Source Code

ตัวอย่าง:

frontend/
  src/
    app/
      pages/
      services/
      guards/

backend/
  src/
    auth/
    gift/
    upload/
    common/

prisma/
  schema.prisma

แต่ไม่ต้อง List ทุกไฟล์แบบไม่มีประโยชน์

ให้เลือกไฟล์สำคัญและอธิบายว่า:

- ไฟล์นี้ทำอะไร
- ใครเรียก
- เกี่ยวข้องกับ Flow ไหน

---

# 13. REQUEST_LIFECYCLE.md

เลือก API สำคัญอย่างน้อย 3-5 ตัวจากระบบ

แล้วอธิบาย Lifecycle แบบละเอียดมาก

ตัวอย่าง:

POST /api/gifts

User
↓
Angular Component
↓
saveGift()
↓
GiftService
↓
HttpClient.post()
↓
HTTP
↓
NestJS
↓
Middleware
↓
Guard
↓
Controller
↓
DTO
↓
Service
↓
Prisma
↓
PostgreSQL
↓
Prisma Result
↓
Service
↓
Controller
↓
JSON Response
↓
Angular HttpClient
↓
Observable
↓
subscribe()
↓
Component
↓
UI

สำหรับแต่ละขั้นให้บอกว่า "ข้อมูลหน้าตาอย่างไร" เท่าที่สามารถตรวจจาก Type / DTO / Interface จริงได้

---

# 14. UNKNOWN_OR_UNUSED_CODE.md

ตรวจหา Code ที่ดูเหมือน:

- ถูกสร้างไว้แต่ยังไม่ได้ใช้
- ไม่มี Caller
- ไม่มี Route ถึง
- Service ถูกสร้างแต่ไม่ได้ Inject
- Function ไม่มีที่เรียก
- Environment Variable ไม่มีคนใช้
- Signature function ถูกสร้างแต่ไม่พบ Caller
- DTO ถูกสร้างแต่ไม่ถูกใช้
- Dead Code
- Placeholder
- TODO

ห้ามสรุปว่าไม่ได้ใช้จากชื่อไฟล์

ต้อง Search Reference จริงก่อน

สำหรับแต่ละรายการให้ระบุ:

- File
- Symbol
- พบ Reference ที่ไหนบ้าง
- สถานะ:
  - Used
  - Possibly unused
  - Unused
  - Unable to determine

หัวข้อนี้สำคัญ เพราะฉันต้องการรู้ว่ามีของที่ AI สร้างไว้แต่ระบบจริงไม่ได้ใช้หรือไม่

---

# 15. END_TO_END_SYSTEM_FLOW.md

สร้างเอกสารสุดท้ายที่รวม Flow ใหญ่ของระบบ

ตั้งแต่:

ผู้ใช้เปิด Web
→ Angular bootstrap
→ Routing
→ หน้า
→ Action
→ API
→ NestJS
→ Prisma
→ PostgreSQL / External Services
→ Response
→ UI

ให้เป็นเหมือน "เรื่องราวการทำงานของโปรแกรม"

เขียนให้คนที่เปิดโปรเจกต์นี้ครั้งแรกสามารถอ่านแล้วเข้าใจว่าระบบทำงานอย่างไร

---

# Documentation Rules

เอกสารทั้งหมดต้อง:

- สร้างจาก source code จริง
- ห้ามเดาจากชื่อไฟล์เพียงอย่างเดียว
- Search reference / caller ก่อนสรุป
- ระบุ File path
- ระบุ Class
- ระบุ Function / Method
- อธิบาย Input / Output เมื่อทราบ
- ใช้ Mermaid Diagram เมื่อช่วยให้เข้าใจง่าย
- ใช้ภาษาที่อ่านง่าย
- อธิบายศัพท์ Technical ตอนพบครั้งแรก
- ไม่ต้องเรียงเนื้อหาจากง่ายไปยาก
- ให้เน้นความถูกต้องตาม implementation จริง

ถ้าสิ่งใดตรวจสอบไม่ได้ ให้เขียน:

`Unable to determine from current source code`

ถ้าพบว่า Code มีอยู่แต่ยังไม่พบการใช้งาน ให้เขียน:

`Possibly unused`

ห้ามสร้าง Flow ขึ้นเองเพื่อเติมช่องว่าง

---

# Output

ให้สร้าง Folder:

docs/system-guide/

และสร้างไฟล์:

- SYSTEM_OVERVIEW.md
- SCREEN_AND_ROUTE_FLOW.md
- FRONTEND_FLOW.md
- BACKEND_FLOW.md
- DATABASE_AND_PRISMA.md
- AUTHENTICATION_AND_SECURITY.md
- SIGNATURE_AND_UPLOAD_FLOW.md
- CONFIG_AND_ENVIRONMENT.md
- FEATURE_FLOWS.md
- ERROR_HANDLING_FLOW.md
- IMPORTANT_TECHNICAL_CONCEPTS.md
- CODE_MAP.md
- REQUEST_LIFECYCLE.md
- UNKNOWN_OR_UNUSED_CODE.md
- END_TO_END_SYSTEM_FLOW.md

หลังสร้างเสร็จ:

1. ห้ามแก้ไข source code ของ Application
2. แก้ไขได้เฉพาะไฟล์ใน `docs/system-guide/`
3. สรุปว่าพบ Main Flow อะไรบ้าง
4. สรุปว่ามี Code ที่ Possibly unused หรือไม่
5. บอกว่าเอกสารแต่ละไฟล์ควรอ่านเมื่อต้องการเข้าใจเรื่องอะไร