# Pulse Gym System

A small gym management dashboard powered by plain JavaScript, Express, and MySQL.

## Requirements

- Node.js 18+
- MySQL 8+

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create the database and tables:

```bash
mysql -u root -p < schema.sql
```

3. Create your local environment file:

```bash
cp .env.example .env
```

Update `.env` with your MySQL username, password, and database settings.

4. Start the server:

```bash
npm start
```

Open <http://localhost:3000> in your browser.

## API

- `GET /api/health` checks the MySQL connection.
- `GET /api/dashboard` returns dashboard statistics, attendance, and activity.
- `GET /api/members` returns members.
- `GET /api/classes` returns scheduled classes.
- `POST /api/members` creates a member and activity record. Body: `{ "fullName": "Taylor Reed", "email": "taylor@example.com" }`.
- `POST /api/check-ins` records a check-in. Body: `{ "memberId": 1, "location": "Main entrance" }`.

## Dashboard modules

Overview loads dashboard data, Members supports search and member creation, Schedule loads classes, Billing shows invoice actions, Reports shows operational metrics, and Settings provides editable workspace controls.
