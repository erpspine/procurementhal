<?php
// Server configuration. This folder is blocked from web access by .htaccess.
return [
    // The only account allowed to view / download submissions.
    'admin_email' => 'sri@hanspul.co.tz',

    // SQLite database file (created automatically).
    'db_path' => __DIR__ . '/data/procurement.sqlite',

    // Admin is logged out after this many minutes of inactivity.
    'session_idle_minutes' => 120,

    'timezone' => 'Africa/Dar_es_Salaam',

    // Failed logins allowed per IP within the window before temporary lockout.
    'login_max_attempts' => 5,
    'login_window_minutes' => 15,
];
