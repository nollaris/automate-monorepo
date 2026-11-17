# Docker Structure & Workflows

โฟลเดอร์ `docker/` แยกการจัดการ Docker ออกเป็น 3 รูปแบบการใช้งานหลัก:

```text
docker/
├── api/
│   ├── Dockerfile                 # FastAPI + Playwright image (context: ./apps/api)
│   └── Dockerfile.dockerignore
├── web/
│   ├── Dockerfile                 # Next.js standalone image (context: repo root .)
│   └── Dockerfile.dockerignore
├── compose/
│   ├── compose.build.yml          # Build จาก source code ด้วย Docker Compose
│   └── compose.image.yml          # รันจาก pre-built image ด้วย Docker Compose (self-contained)
└── README.md
```

---

## 1. Build Image แล้วนำไปใช้งาน (Standalone Build & Deploy)

เหมาะสำหรับการ build image เพื่อ push ขึ้น Container Registry หรือ export เป็นไฟล์ `.tar` ไปรันบนเครื่องอื่น

```bash
# Build API image (context คือ ./apps/api)
docker build -f docker/api/Dockerfile -t automate-api:latest ./apps/api

# Build Web image (context คือ monorepo root .)
docker build -f docker/web/Dockerfile -t automate-web:latest .
```

หรือใช้ npm/pnpm script:
```bash
pnpm docker:build:api
pnpm docker:build:web
```

### ตัวอย่างการนำไปใช้งาน (Push / Save & Load)
```bash
# กรณีใช้ Registry
docker tag automate-api:latest registry.example.com/automate-api:1.0.0
docker tag automate-web:latest registry.example.com/automate-web:1.0.0
docker push registry.example.com/automate-api:1.0.0
docker push registry.example.com/automate-web:1.0.0

# กรณี Offline / Export เป็นไฟล์
docker save -o automate-images.tar automate-api:latest automate-web:latest
# บนเครื่องปลายทาง:
docker load -i automate-images.tar
```

---

## 2. สั่ง Build ผ่าน Docker Compose (Build from Source)

เหมาะสำหรับการพัฒนาหรือทดสอบทั้ง stack จาก source code โดยตรง

```bash
# รันจาก root (ใช้ docker-compose.yml ที่ include compose.build.yml ไว้แล้ว)
docker compose up --build -d

# หรือระบุไฟล์โดยตรง
docker compose -f docker/compose/compose.build.yml up --build -d

# หยุดการทำงาน
docker compose down
```

---

## 3. ใช้ Pre-built Image กับ Docker Compose (Deploy without Source)

`docker/compose/compose.image.yml` เป็นไฟล์แบบ self-contained ไม่มี `build:` เหมาะสำหรับเครื่องปลายทางที่ pull หรือ load image ไว้แล้ว

### กรณีรันบน Server ปลายทาง (วาง `compose.image.yml` คู่กับ `.env`)
กำหนดค่าใน `.env`:
```dotenv
API_IMAGE=automate-api
WEB_IMAGE=automate-web
IMAGE_TAG=latest
```
จากนั้นรัน:
```bash
docker compose -f compose.image.yml up -d
```

### กรณีรันจาก Monorepo Root
ระบุ `ENV_FILE=../../.env` (หรือใส่ `ENV_FILE=../../.env` ใน `.env` ที่ root) เพื่อให้ `env_file` ใน container ชี้กลับมาที่ `.env` ที่ root:
```bash
docker compose --env-file .env -f docker/compose/compose.image.yml up -d
```
