<?php
declare(strict_types=1);
require __DIR__ . '/private/bootstrap.php';

require_method('POST');
$in = read_json_body();

const CURRENCIES = ['TZS', 'USD', 'EUR', 'KES', 'GBP'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const MAX_ITEMS = 100;

$errors = [];

$str = function ($v, int $max) {
    return is_string($v) ? trim($v) : (is_numeric($v) ? (string)$v : '');
};
$required = function (string $field, string $value, int $max) use (&$errors) {
    if ($value === '') {
        $errors[$field] = 'Required';
    } elseif (mb_strlen($value) > $max) {
        $errors[$field] = "Max $max characters";
    }
};
$optional = function (string $field, string $value, int $max) use (&$errors) {
    if (mb_strlen($value) > $max) {
        $errors[$field] = "Max $max characters";
    }
};

$department = $str($in['department'] ?? '', 120);
$hodName = $str($in['hodName'] ?? '', 120);
$requestDate = $str($in['requestDate'] ?? '', 10);
$required('department', $department, 120);
$required('hodName', $hodName, 120);
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $requestDate)) {
    $errors['requestDate'] = 'Invalid date';
}

$itemsIn = $in['items'] ?? null;
if (!is_array($itemsIn) || count($itemsIn) === 0) {
    $errors['items'] = 'At least one item is required';
    $itemsIn = [];
} elseif (count($itemsIn) > MAX_ITEMS) {
    $errors['items'] = 'Too many items (max ' . MAX_ITEMS . ')';
    $itemsIn = [];
}

$items = [];
foreach (array_values($itemsIn) as $i => $it) {
    if (!is_array($it)) {
        $errors["items.$i"] = 'Invalid item';
        continue;
    }
    $p = "items.$i.";
    $row = [
        'details' => $str($it['details'] ?? '', 255),
        'specification' => $str($it['specification'] ?? '', 2000),
        'uom' => $str($it['uom'] ?? '', 40),
        'needed_month' => $str($it['neededMonth'] ?? '', 7),
        'renewal_date' => $str($it['renewalDate'] ?? '', 10),
        'currency' => $str($it['currency'] ?? '', 3),
        'priority' => $str($it['priority'] ?? '', 10),
        'reason' => $str($it['reason'] ?? '', 2000),
    ];
    $required($p . 'details', $row['details'], 255);
    $optional($p . 'specification', $row['specification'], 2000);
    $optional($p . 'uom', $row['uom'], 40);
    $required($p . 'reason', $row['reason'], 2000);
    if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $row['needed_month'])) {
        $errors[$p . 'neededMonth'] = 'Invalid month';
    }
    if ($row['renewal_date'] !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $row['renewal_date'])) {
        $errors[$p . 'renewalDate'] = 'Invalid date';
    }
    if (!in_array($row['currency'], CURRENCIES, true)) {
        $errors[$p . 'currency'] = 'Invalid currency';
    }
    if (!in_array($row['priority'], PRIORITIES, true)) {
        $errors[$p . 'priority'] = 'Invalid priority';
    }

    // accept "450,000" as well as 450000
    $plain = function ($v) {
        return is_string($v) ? str_replace([',', ' '], '', $v) : $v;
    };
    $blank = function ($v) {
        return $v === null || $v === '';
    };
    // Qty and cost are optional (prices are not always known)
    $qty = $plain($it['qty'] ?? null);
    $cost = $plain($it['estCost'] ?? null);
    $vat = $plain($it['vat'] ?? '');
    $vat = $blank($vat) ? 0 : $vat;
    if (!$blank($qty) && (!is_numeric($qty) || $qty <= 0 || $qty > 1e9)) {
        $errors[$p . 'qty'] = 'Must be > 0';
    }
    if (!$blank($cost) && (!is_numeric($cost) || $cost < 0 || $cost > 1e13)) {
        $errors[$p . 'estCost'] = 'Invalid amount';
    }
    if (!is_numeric($vat) || $vat < 0 || $vat > 100) {
        $errors[$p . 'vat'] = '0–100';
    }

    // totals are recalculated here, never trusted from the browser.
    // No cost -> not priced (VAT amount and total stay empty). Blank qty counts as 1.
    $row['qty'] = $blank($qty) || !is_numeric($qty) ? null : (float)$qty;
    $row['unit_cost'] = $blank($cost) || !is_numeric($cost) ? null : (float)$cost;
    $row['vat_pct'] = is_numeric($vat) ? (float)$vat : 0.0;
    $row['vat_amount'] = null;
    $row['total'] = null;
    if ($row['unit_cost'] !== null) {
        $subtotal = round(($row['qty'] ?? 1) * $row['unit_cost'], 2);
        $row['vat_amount'] = round($subtotal * $row['vat_pct'] / 100, 2);
        $row['total'] = round($subtotal + $row['vat_amount'], 2);
    }
    $row['renewal_date'] = $row['renewal_date'] ?: null;
    $items[] = $row;
}

if ($errors) {
    json_response(['error' => 'Please correct the highlighted fields.', 'errors' => $errors], 422);
}

$pdo = db();
$pdo->beginTransaction();
$submittedAt = date('Y-m-d H:i:s');
$pdo->prepare('INSERT INTO requests (department, hod_name, request_date, submitted_at, ip) VALUES (?, ?, ?, ?, ?)')
    ->execute([$department, $hodName, $requestDate, $submittedAt, client_ip()]);
$id = (int)$pdo->lastInsertId();
$ref = sprintf('PR-%s-%04d', date('Y'), $id);
$pdo->prepare('UPDATE requests SET ref = ? WHERE id = ?')->execute([$ref, $id]);

$ins = $pdo->prepare('INSERT INTO items (request_id, line_no, details, specification, uom, qty, needed_month, renewal_date,
        currency, unit_cost, vat_pct, vat_amount, total, priority, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
foreach ($items as $n => $r) {
    $ins->execute([$id, $n + 1, $r['details'], $r['specification'], $r['uom'], $r['qty'], $r['needed_month'],
        $r['renewal_date'], $r['currency'], $r['unit_cost'], $r['vat_pct'], $r['vat_amount'], $r['total'],
        $r['priority'], $r['reason']]);
}
$pdo->commit();

json_response(['ref' => $ref, 'submittedAt' => $submittedAt], 201);
