# Presevi Backend + Admin Panel

Express API and admin panel to manage products (images, features, description, PDF), enquiries, and reports.

## Quick start

```bash
cd backend
npm install
npm start
```

Open:

- Admin panel: http://localhost:5050/admin/
- Login: the `ADMIN_USERNAME` / `ADMIN_PASSWORD` set in `.env`
- Public products API: http://localhost:5050/api/public/products

Create a `.env` file in `backend/` with these keys:

```
PORT=5050
JWT_SECRET=
ADMIN_USERNAME=
ADMIN_PASSWORD=
FRONTEND_ORIGIN=
```

## What the admin can do

- **Overview** – product counts, new enquiries, category breakdown
- **Products** – create / edit / delete; manage description, features, models, gallery images, PDF
- **Uploads** – image and PDF upload (stored under `uploads/`)
- **Enquiries** – inbox for contact / product / cart enquiries; status + notes
- **Reports** – 14-day trend and top enquired products

## Re-seed products from the website catalogue

```bash
npm run seed
```

This reads `../frontend/products-data.js` into `data/products.json`.

## Frontend sync

When you create / edit / delete a product in admin, the backend rewrites
`../frontend/products-data.js` automatically.

Uploaded images/PDFs are copied to `../frontend/assests/uploads/...` so the
static site can show them after a normal browser refresh.

## API cheat sheet

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/api/auth/login` | no | Admin login |
| GET | `/api/public/products` | no | Active catalogue |
| POST | `/api/public/enquiries` | no | Submit enquiry |
| GET/POST/PUT/DELETE | `/api/products` | yes | Product CRUD |
| GET/PATCH/DELETE | `/api/enquiries` | yes | Enquiry inbox |
| POST | `/api/upload/image` / `pdf` / `images` | yes | Media upload |
| GET | `/api/reports/overview` | yes | Dashboard stats |
