# HAL Procurement Request Form

Mobile-friendly procurement request form for Hanspaul Group, filled in by Heads of Department.
Submissions are stored on the server and can be viewed and downloaded as Excel by the admin.

- **Frontend:** React + Vite (`src/`)
- **Backend:** plain PHP 7.4+ with SQLite (`api/`), runs on XAMPP/Apache. No database server needed.

## Pages

| URL | Who | What |
| --- | --- | --- |
| `/procurement/` | Heads of Department | Request form: department, HOD, and any number of items/services |
| `/procurement/#/admin` | Admin only | Log in, filter submissions, download Excel |

## Setup (XAMPP)

1. Clone into `htdocs/procurement` and install dependencies:
   ```sh
   npm install
   npm run build
   ```
2. Start **Apache** from the XAMPP Control Panel (`mod_rewrite` and `AllowOverride All` are on by default).
3. Make sure PHP has the `pdo_sqlite` and `zip` extensions enabled (default in XAMPP).
4. Set the admin password:
   ```sh
   C:\xampp\php\php.exe api\private\set-password.php
   ```
5. Check that `http://localhost/procurement/api/private/config.php` returns **403 Forbidden**.
   If it does not, Apache is ignoring `.htaccess` and the database would be exposed.
6. Open `http://<server>/procurement/`.

## Configuration

`api/private/config.php` sets the admin email, database location, timezone, session timeout
and login lockout. The SQLite database is created automatically in `api/private/data/`
(git-ignored). Back up that folder to keep the submissions.

## Development

```sh
npm run dev      # http://localhost:5173, API calls are proxied to Apache
npm run lint
```

To point the dev proxy at a different PHP server: `API_TARGET=http://localhost:8090 npm run dev`
(for example with `php -S localhost:8090 -t C:\xampp\htdocs`).

## Security notes

- Only the configured admin email can log in. 5 failed attempts lock that IP out for 15 minutes.
- `api/private/` (config, database, helpers) is blocked from the web by `.htaccess`.
- The server checks every submission again and recalculates the totals.
- Use HTTPS if the app is reachable from outside the office network.
