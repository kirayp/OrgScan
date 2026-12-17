<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_auth.php';

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $user = getCurrentUser(getDB());
        jsonResponse(200, ['ok' => true, 'authenticated' => $user !== null, 'user' => $user]);

    case 'POST':
        $input = getJsonInput();
        $username = trim((string) ($input['username'] ?? ''));
        $password = (string) ($input['password'] ?? '');

        if ($username === '' || $password === '') {
            jsonResponse(422, ['ok' => false, 'error' => 'Username and password are required.']);
        }

        $stmt = getDB()->prepare(
            'SELECT id, username, full_name, student_no, role, qr_token, password_hash
             FROM users WHERE username = :username LIMIT 1'
        );
        $stmt->execute([':username' => $username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            jsonResponse(401, ['ok' => false, 'error' => 'Incorrect username or password.']);
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        jsonResponse(200, ['ok' => true, 'user' => getCurrentUser(getDB())]);

    case 'DELETE':
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        jsonResponse(200, ['ok' => true]);

    default:
        jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed.']);
}
