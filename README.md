# Araiya Wellness — Full-Stack Inventory & Production Management System

> Production-ready skincare and wellness manufacturing operating system powered by **Node.js**, **Express.js**, **MySQL 8.0**, and a glassmorphic **Vanilla JavaScript** frontend.

---

## Key Features

1. **Real MySQL 8.0 Relational Database:**
   - 25 normalized tables with foreign keys, indexes, unique constraints, and atomic transactions.
   - Fully compatible with **MySQL Workbench**.
   - Database schema located at `database/schema.sql`.

2. **98-Product Master CSV Import:**
   - Automatically parses and imports the complete master CSV containing 98 products across 18+ skincare categories into MySQL.
   - Preserves all production schedules, label statuses, packaging specifications, and packaging statuses.
   - Converts blank cells to `NULL` without data hallucination.
   - Seeding command: `npm run seed` or `node backend/scripts/importProducts.js`.

3. **Transaction-Based Inventory Engine:**
   - Implements the mathematical stock formula:
     $$\text{Current Stock} = \text{Stock IN} + \text{Returns IN} + \text{Transfers IN} - \text{Stock OUT} - \text{Consumption} - \text{Wastage} - \text{Transfers OUT}$$
   - Every stock movement records an immutable entry in `inventory_transactions`.

4. **Product + Production Dynamic Connection:**
   - When scheduling a production batch, selecting any of the 98 formulations dynamically queries MySQL and autofills packaging, packaging status, label specifications, and label status.

5. **Bidirectional Traceability:**
   - **Reverse Lineage:** Finished Good / Batch Number $\to$ Production Batch $\to$ Consumed Material Lots $\to$ Suppliers.
   - **Forward Lineage:** Material Lot Number $\to$ Downstream Production Batches $\to$ Warehouse Finished Goods.

6. **Role-Based Access Control (RBAC):**
   - Cryptographic password hashing using **bcrypt**.
   - 24-hour stateless **JWT** tokens.
   - Roles: `Founder`, `Store Manager`, `Formulation Chemist`, and `System Admin`.

7. **Executive Dashboard & 9 Real Reports:**
   - Real-time KPI calculations: Total Products (98), Total Inventory Units, Low Stock Alerts, Critical Stock, Active Batches, Completed Batches, Wastage Units, Pending Labels, Pending Packaging, and Production Ready Products.
   - 9 analytical reports with date range filtering, print layout, and instant CSV export.

8. **Append-Only Compliance Audit Log:**
   - Every database state change is captured with user ID, action type, entity ID, JSON diffs, and client IP address.

---

## Technology Stack

- **Frontend:** HTML5, Modern CSS3 (Glassmorphism, CSS Transitions, Dark/Light Themes), Vanilla JavaScript ES6+, Modular Architecture, Plus Jakarta Sans & JetBrains Mono typography.
- **Backend:** Node.js (v20+), Express.js REST API, dotenv, CORS, morgan.
- **Database:** MySQL 8.0 Community Server, `mysql2/promise` connection pooling, ACID multi-statement transactions.
- **Security:** bcrypt password hashing, JSON Web Tokens (JWT), parameterized SQL queries (SQL injection protection).

---

## Directory Structure

```
inventory-management/
├── frontend/                      # Vanilla JS Single Page Application
│   ├── index.html                 # Semantic UI Layout & Modal Dialogs
│   ├── styles.css                 # Glassmorphism Design System & Animations
│   ├── app.js                     # Application Bootstrapper & Parallax Engine
│   └── js/
│       ├── api.js                 # Centralized REST API Service Layer
│       ├── router.js              # Client-Side Hash Router
│       ├── ui.js                  # Toast Notifications, Skeletons, Modals
│       ├── auth.js                # Role Management & Permissions
│       ├── dashboard.js           # Live Dashboard KPIs & Charts
│       ├── products.js            # 98-Product Master Catalog Controller
│       ├── inventory.js           # Stock Movements & Ledger Controller
│       ├── production.js          # Batch Scheduling & Recipe Consumption
│       ├── suppliers.js           # Supplier Directory & Purchase Orders
│       ├── traceability.js        # Forward & Reverse Lineage Visualizer
│       └── reports.js             # 9 Dynamic Reports & CSV Exporter
│
├── backend/                       # Express.js REST API Engine
│   ├── server.js                  # HTTP Server & MySQL Connection Bootstrapper
│   ├── app.js                     # Express App, Middleware & Route Mounting
│   ├── package.json               # Backend Node Dependencies
│   ├── .env                       # Environment Variables (Active)
│   ├── .env.example               # Environment Configuration Template
│   ├── config/
│   │   └── db.js                  # MySQL2 Pool & Transaction Helper
│   ├── routes/                    # REST API Endpoints (/api/*)
│   ├── controllers/               # Express Controllers
│   ├── services/                  # Business Logic & Inventory Calculation
│   ├── middleware/                # Auth, Roles, Validation, Error Handling
│   ├── utils/                     # Response, Pagination & CSV Parsers
│   └── scripts/
│       └── importProducts.js      # 98-Product CSV Importer Script
│
├── database/
│   ├── schema.sql                 # MySQL 8.0 DDL Schema (25 Tables)
│   └── setupDb.js                 # Automated Database Initialization Runner
│
├── seeds/
│   └── products.csv               # 98 Master Products CSV Source
│
├── API.md                         # Complete REST API Documentation
├── README.md                      # Setup & Architectural Documentation
└── package.json                   # Root Workspace Scripts
```

---

## Quickstart & Installation

### 1. Prerequisites
- MySQL 8.0 Server running on `localhost:3306`
- Node.js v18+ or v20+ and npm

### 2. Configure Environment
Create `backend/.env` from `backend/.env.example` and set your local values:
```ini
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=YOUR_DATABASE_USER
DB_PASSWORD=YOUR_DATABASE_PASSWORD
DB_NAME=araiya_inventory

JWT_SECRET=YOUR_LONG_RANDOM_SECRET
```

### 3. Initialize Database & Seed 98 Products
Run the automated database setup script:
```bash
npm run setup-db
```
This executes `database/schema.sql` to create all 25 tables and runs `importProducts.js` to populate all 98 CSV records.

### 4. Start the Application
```bash
npm start
```
Open your browser and navigate to:
**`http://localhost:3000`**

The Express server serves the frontend SPA statically while providing the `/api/*` REST API.

---

## Demo Accounts & Roles

| Role | Allowed Capabilities |
| :--- | :--- |
| **Founder / Exec** | Dashboard, Master Products, Inventory, Batches, Traceability, Reports, Audit Log |
| **Store Manager** | Stock IN, Stock OUT, Transfers, Returns, Wastage, Suppliers, Purchase Orders |
| **Formulation Chemist** | Production Batches, Material Consumption, QA Signoff, Traceability |
| **System Admin** | Full Superuser Access, User Creation, System Parameters |

Provision local demo accounts with private credentials. Do not reuse demo credentials in production.

---

## Verification & Testing

Verify that the application is fully functional:
1. **Health Check:** `curl http://localhost:3000/api/health`
2. **Product Count:** `curl http://localhost:3000/api/products?limit=1` $\implies$ `total: 98`
3. **Dashboard Metrics:** `curl http://localhost:3000/api/dashboard/summary` $\implies$ Live MySQL KPIs
4. **Interactive Browser Testing:** Navigate through the sidebar routes to test the glassmorphic animations, dark/light theme toggle, formulation search, batch creation with dynamic packaging autofill, and CSV report export.
