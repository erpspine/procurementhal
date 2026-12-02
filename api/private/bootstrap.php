<?php
declare(strict_types=1);

$GLOBALS['config'] = require __DIR__ . '/config.php';
date_default_timezone_set($GLOBALS['config']['timezone']);

function config(string $key)
{
    return $GLOBALS['config'][$key];
}

if (PHP_SAPI !== 'cli') {
    set_exception_handler(function (Throwable $e) {
        error_log('[procurement] ' . $e);
        json_response(['error' => 'Server error. Please try again.'], 500);
    });
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $path = config('db_path');
    if (!is_dir(dirname($path))) {
        mkdir(dirname($path), 0770, true);
    }
    $pdo = new PDO('sqlite:' . $path);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ref TEXT UNIQUE,
            department TEXT NOT NULL,
            hod_name TEXT NOT NULL,
            request_date TEXT NOT NULL,
            submitted_at TEXT NOT NULL,
            ip TEXT
        );
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, attempted_at INTEGER NOT NULL);
    SQL);
    $pdo->exec(items_ddl('IF NOT EXISTS items'));
    migrate_items_nullable($pdo);
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_items_request ON items(request_id)');
    return $pdo;
}

// Specification, UOM, qty and cost are optional, so they (and the derived totals) may be NULL.
function items_ddl(string $name): string
{
    return "CREATE TABLE $name (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
        line_no INTEGER NOT NULL,
        details TEXT NOT NULL,
        specification TEXT,
        uom TEXT,
        qty REAL,
        needed_month TEXT NOT NULL,
        renewal_date TEXT,
        currency TEXT NOT NULL,
        unit_cost REAL,
        vat_pct REAL NOT NULL,
        vat_amount REAL,
        total REAL,
        priority TEXT NOT NULL,
        reason TEXT NOT NULL
    )";
}

// Databases created by the first version had NOT NULL on those columns: rebuild the table once.
function migrate_items_nullable(PDO $pdo): void
{
    foreach ($pdo->query('PRAGMA table_info(items)')->fetchAll() as $col) {
        if ($col['name'] === 'unit_cost' && (int)$col['notnull'] === 1) {
            $pdo->beginTransaction();
            $pdo->exec(items_ddl('items_new'));
            $pdo->exec('INSERT INTO items_new SELECT id, request_id, line_no, details, specification, uom, qty, needed_month,
                renewal_date, currency, unit_cost, vat_pct, vat_amount, total, priority, reason FROM items');
            $pdo->exec('DROP TABLE items');
            $pdo->exec('ALTER TABLE items_new RENAME TO items');
            $pdo->commit();
            return;
        }
    }
}

function setting(string $key): ?string
{
    $st = db()->prepare('SELECT value FROM settings WHERE key = ?');
    $st->execute([$key]);
    $v = $st->fetchColumn();
    return $v === false ? null : $v;
}

function set_setting(string $key, string $value): void
{
    db()->prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        ->execute([$key, $value]);
}

function json_response($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function require_method(string $method): void
{
    if ($_SERVER['REQUEST_METHOD'] !== $method) {
        header('Allow: ' . $method);
        json_response(['error' => 'Method not allowed'], 405);
    }
}

function read_json_body(int $maxBytes = 1048576): array
{
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($ct, 'application/json') !== 0) {
        json_response(['error' => 'Expected JSON'], 415);
    }
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false || strlen($raw) > $maxBytes) {
        json_response(['error' => 'Request too large'], 413);
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_response(['error' => 'Invalid JSON'], 400);
    }
    return $data;
}

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

// ---------- Sessions / admin auth ----------

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('PROCADMIN');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();

    $idle = config('session_idle_minutes') * 60;
    if (isset($_SESSION['last_seen']) && time() - $_SESSION['last_seen'] > $idle) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
    $_SESSION['last_seen'] = time();
}

function current_admin(): ?string
{
    start_session();
    $email = $_SESSION['admin'] ?? null;
    // Session is only valid for the currently configured admin email.
    if ($email && strcasecmp($email, config('admin_email')) === 0) {
        return $email;
    }
    return null;
}

function require_admin(): string
{
    $email = current_admin();
    if (!$email) {
        json_response(['error' => 'Not authorised'], 401);
    }
    return $email;
}

// ---------- Queries shared by list + export ----------

function read_filters(): array
{
    $f = [];
    foreach (['from', 'to'] as $k) {
        $v = $_GET[$k] ?? '';
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
            $f[$k] = $v;
        }
    }
    $dept = trim((string)($_GET['department'] ?? ''));
    if ($dept !== '') {
        $f['department'] = $dept;
    }
    return $f;
}

function fetch_rows(array $f): array
{
    $where = [];
    $params = [];
    if (isset($f['from'])) {
        $where[] = 'substr(r.submitted_at, 1, 10) >= ?';
        $params[] = $f['from'];
    }
    if (isset($f['to'])) {
        $where[] = 'substr(r.submitted_at, 1, 10) <= ?';
        $params[] = $f['to'];
    }
    if (isset($f['department'])) {
        $where[] = 'r.department = ?';
        $params[] = $f['department'];
    }
    $sql = 'SELECT r.ref, r.submitted_at, r.department, r.hod_name, r.request_date,
                   i.line_no, i.details, i.specification, i.uom, i.qty, i.needed_month, i.renewal_date,
                   i.currency, i.unit_cost, i.vat_pct, i.vat_amount, i.total, i.priority, i.reason
            FROM requests r JOIN items i ON i.request_id = r.id'
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
        . ' ORDER BY r.id DESC, i.line_no ASC';
    $st = db()->prepare($sql);
    $st->execute($params);
    $rows = $st->fetchAll();
    foreach ($rows as &$r) {
        $r['line_no'] = (int)$r['line_no'];
        foreach (['qty', 'unit_cost', 'vat_pct', 'vat_amount', 'total'] as $k) {
            $r[$k] = $r[$k] === null ? null : (float)$r[$k];
        }
    }
    return $rows;
}
