<?php
declare(strict_types=1);
require __DIR__ . '/private/bootstrap.php';

require_method('POST');
$in = read_json_body(4096);
$email = trim((string)($in['email'] ?? ''));
$password = (string)($in['password'] ?? '');

$pdo = db();
$ip = client_ip();
$window = time() - config('login_window_minutes') * 60;
$pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < ?')->execute([$window]);
$st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ?');
$st->execute([$ip]);
if ((int)$st->fetchColumn() >= config('login_max_attempts')) {
    json_response(['error' => 'Too many failed attempts. Try again in ' . config('login_window_minutes') . ' minutes.'], 429);
}

$hash = setting('admin_password_hash');
if (!$hash) {
    json_response(['error' => 'Admin password has not been set up yet.'], 503);
}

$emailOk = strcasecmp($email, config('admin_email')) === 0;
$passOk = password_verify($password, $hash); // always run, so timing does not reveal the email

if (!$emailOk || !$passOk) {
    $pdo->prepare('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)')->execute([$ip, time()]);
    usleep(400000);
    json_response(['error' => 'Invalid email or password.'], 401);
}

$pdo->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
start_session();
session_regenerate_id(true);
$_SESSION['admin'] = config('admin_email');
json_response(['email' => config('admin_email')]);
