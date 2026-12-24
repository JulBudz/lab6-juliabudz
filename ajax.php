<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET' && $method !== 'POST') {
    header('Allow: GET, POST');
    respond(['message' => 'Метод не поддерживается'], 405);
}

$type = $_POST['type'] ?? $_GET['type'] ?? ($method === 'GET' ? 'nickname' : null);
if ($type !== 'nickname' && $type !== 'news') {
    respond(['message' => 'Укажите type=nickname или type=news'], 400);
}

$source = require __DIR__ . '/data.php';
$rows = $source[$type];
if ($method === 'GET' || !array_intersect(['q', 'page', 'id'], array_keys($_POST))) {
    respond($rows);
}

if (array_key_exists('id', $_POST)) {
    $id = filter_var($_POST['id'], FILTER_VALIDATE_INT);
    if ($type !== 'news' || $id === false || $id < 1 || !isset($rows[$id - 1])) {
        respond(['message' => 'Новость не найдена'], 404);
    }
    respond(['id' => $id] + $rows[$id - 1] + ['details' => $source['details'][$id - 1]]);
}

$query = $_POST['q'] ?? '';
$page = filter_var($_POST['page'] ?? 1, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!is_string($query) || strlen($query) > 400 || $page === false) {
    respond(['message' => 'Некорректный запрос или номер страницы'], 400);
}
$query = preg_quote(trim($query), '~');
$matches = [];
foreach ($rows as $index => $row) {
    $item = $type === 'news' ? ['id' => $index + 1] + $row : $row;
    $searchable = $type === 'news' ? $row['title'] . ' ' . $row['body'] . ' ' . $source['details'][$index] : $row;
    if ($query === '' || preg_match('~' . $query . '~iu', $searchable) === 1) {
        $matches[] = $item;
    }
}
$limit = $type === 'news' ? 5 : 10;
$total = count($matches);
$pages = max(1, (int) ceil($total / $limit));
$page = min($page, $pages);
respond([
    'items' => array_slice($matches, ($page - 1) * $limit, $limit),
    'page' => $page,
    'pages' => $pages,
    'total' => $total,
]);
