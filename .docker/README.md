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
│   └── compose.build.yaml         # Build จาก source code ด้วย Docker Compose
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

เหมาะสำหรับการพัฒนาหรือทดสอบทั้ง stack จาก source code โดยตรง (`postgres` bind เฉพาะ `127.0.0.1:${POSTGRES_HOST_PORT:-5432}:5432` ซึ่งแยกจากพอร์ตภายใน `5432` ที่ `api` ใช้เชื่อมต่อ)

```bash
# รันจาก root (ใช้ .docker/compose/compose.build.yaml)
pnpm docker:up
# หรือ: docker compose -f .docker/compose/compose.build.yaml up --build -d

# หยุดการทำงาน
pnpm docker:down
```

---

## 3. Production Deployment ด้วย `docker-compose.yaml`

`docker-compose.yaml` ที่ root ออกแบบมาสำหรับ Production และ Portainer Stack (ใช้ prebuilt images ไม่ต้องมี toolchain บนเครื่องปลายทาง):

- **ไม่ต้องมีไฟล์ `.env` ก็รันได้:** ส่งค่าผ่าน OS/CI/Portainer Environment Variables ได้โดยตรง (หรือจะวาง `.env` คู่กันไว้ก็ได้)
- **Stack-scoped & Multi-stack Ready:** ไม่มี `container_name` ตายตัวและใช้ default network ของแต่ละ Stack (`postgres`, `api`, `web` ติดต่อกันด้วย service DNS name) ส่วน volume ของ PostgreSQL ใช้ `POSTGRES_VOLUME_NAME` (ค่าเริ่มต้น `automate-postgres-data` เพื่อรักษาข้อมูลเดิม และกำหนดชื่อเฉพาะได้เมื่อรันหลาย Stack)
- **PostgreSQL Unexposed:** ไม่เปิด port `5432` ออกมาที่ host
- **Reverse Proxy Ready:** `web` bind เฉพาะ `${WEB_BIND_IP:-127.0.0.1}:${WEB_PORT:-3000}:3000` สำหรับ HAProxy/Nginx บนเครื่องเดียวกัน (ปรับ `WEB_BIND_IP` ได้หากใช้ ingress รูปแบบอื่น) และตั้ง `COOKIE_SECURE=true` เป็นค่าเริ่มต้น
- **Image Pinning & Rollback:** กำหนด `IMAGE_REGISTRY` (ถ้ามี), `API_IMAGE`, `WEB_IMAGE` และ `IMAGE_TAG` แบบ immutable tag (เช่น `1.0.0`) เพื่ออัปเดตหรือ rollback โดยข้อมูลใน volume ยังอยู่ครบ
- **Log Rotation & Hardening:** เปิด `init: true`, `no-new-privileges:true`, และจำกัดขนาด log (`10m` x 5 ไฟล์)

```bash
# กรณีส่ง ENV VAR จาก shell / CI / Portainer โดยตรง (ไม่ต้องมีไฟล์ .env)
export SECRET_KEY="$(openssl rand -hex 32)"
export DATABASE_PASSWORD="strong-db-password"
export ADMIN_PASSWORD="strong-initial-password"
export NEXT_PUBLIC_URL="https://automate.example.com"
export FORWARDED_ALLOW_IPS="127.0.0.1"
export IMAGE_TAG="1.0.0"
docker compose up -d

# หรือกรณีวางไฟล์ .env คู่กับ docker-compose.yaml
docker compose up -d

# หรือกรณีรันผ่าน pnpm script จาก Monorepo Root (รองรับทั้ง env ที่ inject และ .env)
pnpm docker:up:image
```
