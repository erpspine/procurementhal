<?php
declare(strict_types=1);
require __DIR__ . '/private/bootstrap.php';

require_method('GET');
require_admin();

$rows = fetch_rows(read_filters());
$departments = db()->query('SELECT DISTINCT department FROM requests ORDER BY department')->fetchAll(PDO::FETCH_COLUMN);

json_response(['rows' => $rows, 'departments' => $departments]);
