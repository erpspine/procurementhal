<?php
declare(strict_types=1);
require __DIR__ . '/private/bootstrap.php';

require_method('GET');
json_response(['email' => require_admin()]);
