<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
        'path' => '/',
    ]);
    session_start();
}

function getCurrentUser(PDO $pdo): ?array
{
    $userId = (int) ($_SESSION['user_id'] ?? 0);
    if (!$userId || $userId <= 0) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT id, username, full_name, student_no, role, qr_token FROM users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();

    if ($user && $user['role'] === 'student' && empty($user['qr_token'])) {
        $token = bin2hex(random_bytes(32));
        $update = $pdo->prepare('UPDATE users SET qr_token = :qr_token WHERE id = :id AND qr_token IS NULL');
        $update->execute([':qr_token' => $token, ':id' => $userId]);
        if ($update->rowCount() === 1) {
            $user['qr_token'] = $token;
        } else {
            $refresh = $pdo->prepare('SELECT qr_token FROM users WHERE id = :id LIMIT 1');
            $refresh->execute([':id' => $userId]);
            $user['qr_token'] = $refresh->fetchColumn();
        }
    }

    if ($user && $user['role'] !== 'student') {
        unset($user['qr_token']);
    }

    return $user ?: null;
}

function requireAuth(PDO $pdo): array
{
    $user = getCurrentUser($pdo);
    if (!$user) {
        jsonResponse(401, [
            'ok' => false,
            'error' => 'Authentication required. Please log in.',
        ]);
        exit;
    }
    return $user;
}

function requireRole(array $user, array $allowedRoles): void
{
    if (!in_array($user['role'], $allowedRoles, true)) {
        jsonResponse(403, [
            'ok' => false,
            'error' => 'Forbidden: your role (' . $user['role'] . ') is not allowed to perform this action.',
        ]);
        exit;
    }
}