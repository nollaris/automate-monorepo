# Docker Structure & Workflows

โฟลเดอร์ `.docker/` แยกการจัดการ Docker ออกเป็น 3 รูปแบบการใช้งานหลัก โดยทั้ง Docker images และ Compose files รองรับการโหลดค่าจาก **Environment Variables (`ENV VAR`) โดยตรง** ไม่จำเป็นต้องพึ่งไฟล์ `.env` บนเครื่องปลายทาง:

```text
.docker/
├── api/
│   ├── Dockerfile                 # FastAPI + Playwright image (context: ./apps/api)
│   └── Dockerfile.dockerignore
├── web/
│   ├── Dockerfile                 # Next.js standalone image (context: repo root .)
│   └── Dockerfile.dockerignore
├── compose/
│   ├── compose.build.yml          # Build จาก source code ด้วย Docker Compose
│   └── compose.image.yml          # Production stack จาก pre-built image (unexposed DB, 127.0.0.1 web)
└── README.md
```

---

## 1. Build Image แล้วนำไปใช้งานแบบ Standalone (ENV VAR เท่านั้น)

เหมาะสำหรับการ build image เพื่อ push ขึ้น Container Registry, รันผ่าน `docker run -e ...`, Kubernetes, ECS หรือ export เป็น `.tar`

```bash
# Build API image (context คือ ./apps/api)
pnpm docker:build:api

# Build Web image (context คือ monorepo root .)
pnpm docker:build:web
```

### รัน Container ด้วย `docker run` โดยส่ง ENV VAR ตรงๆ (ไม่ต้องใช้ Docker Compose)
```bash
# API container
docker run -d --name automate-api \
  -e SECRET_KEY="$(openssl rand -hex 32)" \
  -e DATABASE_HOST="your-db-host" \
  -e DATABASE_PORT="5432" \
  -e DATABASE_USER="automate" \
  -e DATABASE_PASSWORD="strong-password" \
  -e DATABASE_NAME="automate" \
  -e COOKIE_SECURE="true" \
  -e NEXT_PUBLIC_URL="https://automate.example.com" \
  --shm-size=1g \
  automate-api:latest

# Web container
docker run -d --name automate-web \
  -p 127.0.0.1:3000:3000 \
  -e API_URL="http://automate-api:8000" \
  -e NEXT_PUBLIC_URL="https://automate.example.com" \
  automate-web:latest
```

---

## 2. สั่ง Build ผ่าน Docker Compose (Build from Source)

เหมาะสำหรับการพัฒนาหรือทดสอบทั้ง stack จาก source code โดยตรง (`postgres` bind เฉพาะ `127.0.0.1:5432`)

```bash
# รันจาก root (ใช้ docker-compose.yml ที่ include compose.build.yml ไว้แล้ว)
docker compose up --build -d

# หยุดการทำงาน
docker compose down
```

---

## 3. Production Deployment ด้วย `compose.image.yml`

`.docker/compose/compose.image.yml` ออกแบบมาสำหรับ Production:
- **ไม่ต้องมีไฟล์ `.env` ก็รันได้:** ส่งค่าผ่าน OS/CI/Portainer Environment Variables ได้โดยตรง (หรือจะวาง `.env` คู่กันไว้ก็ได้)
- **PostgreSQL Unexposed:** ไม่เปิด port `5432` ออกมาที่ host (ติดต่อได้เฉพาะภายใน `automate-network`)
- **Reverse Proxy Ready:** `web` bind เฉพาะ `127.0.0.1:3000` สำหรับ HAProxy/Nginx บนเครื่องเดียวกัน และตั้ง `COOKIE_SECURE=true` เป็นค่าเริ่มต้น
- **Log Rotation & Hardening:** เปิด `init: true`, `no-new-privileges:true`, และจำกัดขนาด log (`10m` x 5 ไฟล์)

```bash
# กรณีส่ง ENV VAR จาก shell / CI / Portainer โดยตรง (ไม่ต้องมีไฟล์ .env)
export SECRET_KEY="$(openssl rand -hex 32)"
export DATABASE_PASSWORD="strong-db-password"
export NEXT_PUBLIC_URL="https://automate.example.com"
docker compose -f compose.image.yml up -d

# หรือกรณีวางไฟล์ .env คู่กับ compose.image.yml
docker compose -f compose.image.yml up -d

# หรือกรณีรันจาก Monorepo Root
pnpm docker:up:image
```
