<?php
declare(strict_types=1);
require __DIR__ . '/private/bootstrap.php';
require __DIR__ . '/private/xlsx.php';

require_method('GET');
if (!current_admin()) {
    http_response_code(401);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Not authorised. Please log in on the admin page first.';
    exit;
}

$rows = fetch_rows(read_filters());

$columns = [
    ['title' => 'Ref', 'width' => 14],
    ['title' => 'Submitted At', 'width' => 18],
    ['title' => 'Department', 'width' => 20],
    ['title' => 'Head of Department', 'width' => 22],
    ['title' => 'Request Date', 'width' => 13],
    ['title' => 'Line', 'width' => 6, 'type' => 'number'],
    ['title' => 'Details (Item/Service)', 'width' => 30, 'type' => 'wrap'],
    ['title' => 'Specification / Scope', 'width' => 40, 'type' => 'wrap'],
    ['title' => 'UOM', 'width' => 9],
    ['title' => 'Qty', 'width' => 10, 'type' => 'number'],
    ['title' => 'Needed Month', 'width' => 13],
    ['title' => 'Renewal Date', 'width' => 13],
    ['title' => 'Currency', 'width' => 9],
    ['title' => 'Est. Unit Cost', 'width' => 16, 'type' => 'number'],
    ['title' => 'VAT %', 'width' => 8, 'type' => 'number'],
    ['title' => 'VAT Amount', 'width' => 16, 'type' => 'number'],
    ['title' => 'Est. Total', 'width' => 18, 'type' => 'number'],
    ['title' => 'Priority', 'width' => 10],
    ['title' => 'Reason / Project', 'width' => 40, 'type' => 'wrap'],
];

$data = array_map(function ($r) {
    return [
        $r['ref'], $r['submitted_at'], $r['department'], $r['hod_name'], $r['request_date'],
        $r['line_no'], $r['details'], $r['specification'], $r['uom'], $r['qty'], $r['needed_month'],
        $r['renewal_date'], $r['currency'], $r['unit_cost'], $r['vat_pct'], $r['vat_amount'], $r['total'],
        $r['priority'], $r['reason'],
    ];
}, $rows);

xlsx_download('procurement-requests-' . date('Y-m-d') . '.xlsx', 'Procurement Requests', $columns, $data);
