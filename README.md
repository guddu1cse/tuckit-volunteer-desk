# Tuckit Volunteer Desk

A minimal, mobile-first mini dashboard built for on-ground volunteers to look up active locker bookings by visitor mobile number and force-open lockers using the existing Tuckit Admin staging backend APIs.

## Features

- **Admin Credential Login & Logout**: Authenticates against `/api/v1/admin/auth/login` and `/api/v1/admin/auth/logout` using existing admin dashboard credentials and `Admin-Session-Token`.
- **Mobile-First Lookup**: Enter a visitor's mobile number (numeric keypad optimized for smartphones) to view all active bookings (`status=CONFIRMED` on `/api/v1/admin/bookings/search`).
- **Force Open Locker**: One-tap **Force Open Locker** action on each active booking card with a quick confirmation sheet and optional remark, calling `/api/v1/admin/lockers/force-open`.
- **Staging Backend Only**: Configured to use `https://d1vjqm9so2wovt.cloudfront.net`.

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
