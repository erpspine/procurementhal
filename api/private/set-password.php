<?php
// Usage (from the project folder):  C:\xampp2\php\php.exe api\private\set-password.php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';

$email = config('admin_email');
echo "Set the admin password for $email\n(min 10 characters)\n\n";

function prompt(string $label): string
{
    echo $label;
    return rtrim((string)fgets(STDIN), "\r\n");
}

$pw = prompt('New password: ');
if (strlen($pw) < 10) {
    fwrite(STDERR, "Password must be at least 10 characters.\n");
    exit(1);
}
if (prompt('Confirm password: ') !== $pw) {
    fwrite(STDERR, "Passwords do not match.\n");
    exit(1);
}

set_setting('admin_password_hash', password_hash($pw, PASSWORD_DEFAULT));
echo "\nPassword saved. Log in at /procurement/#/admin with $email\n";
