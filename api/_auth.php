<?php

declare(strict_types=1);

require_once __DIR__ . '/_db.php';

// Keeps logins in the database, because Vercel doesn't keep session files
class DbSessionHandler implements SessionHandlerInterface
{
    public function open(string $path, string $name): bool
    {
        return true;
    }
    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        $stmt = getDB()->prepare('SELECT data FROM sessions WHERE id = ? AND updated_at > ?');
        $stmt->execute([$id, time() - 86400]);
        return (string) ($stmt->fetchColumn() ?: '');
    }

    public function write(string $id, string $data): bool
    {
        $stmt = getDB()->prepare('REPLACE INTO sessions (id, data, updated_at) VALUES (?, ?, ?)');
        return $stmt->execute([$id, $data, time()]);
    }

    public function destroy(string $id): bool
    {
        return getDB()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$id]);
    }

    public function gc(int $max_lifetime): int|false
    {
        $stmt = getDB()->prepare('DELETE FROM sessions WHERE updated_at < ?');
        $stmt->execute([time() - 86400]);
        return $stmt->rowCount();
    }
}

if (session_status() === PHP_SESSION_NONE) {
    session_set_save_handler(new DbSessionHandler(), true);
    session_set_cookie_params([
        'httponly' => true,
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https',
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
