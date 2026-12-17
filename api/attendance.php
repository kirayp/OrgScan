<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_auth.php';

$pdo = getDB();
$user = requireAuth($pdo);

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $eventId = (int) ($_GET['event_id'] ?? 0);
        $sql = 'SELECT a.*, u.full_name, u.student_no, e.event_name, e.event_date
                FROM attendance a
                JOIN users u ON u.id = a.student_id
                JOIN events e ON e.id = a.event_id';
        $params = [];

        if ($user['role'] === 'student') {
            $sql .= ' WHERE a.student_id = :student_id';
            $params[':student_id'] = (int) $user['id'];
            if ($eventId > 0) {
                $sql .= ' AND a.event_id = :event_id';
                $params[':event_id'] = $eventId;
            }
        } elseif ($eventId > 0) {
            $sql .= ' WHERE a.event_id = :event_id';
            $params[':event_id'] = $eventId;
        }

        $sql .= ' ORDER BY e.event_date DESC, a.check_in_time DESC, u.full_name ASC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(200, ['ok' => true, 'data' => $stmt->fetchAll()]);

    case 'POST':
        requireRole($user, ['officer']);
        $input = getJsonInput();
        $eventId = (int) ($input['event_id'] ?? 0);
        $qrToken = trim((string) ($input['qr_token'] ?? ''));
        $studentNo = trim((string) ($input['student_no'] ?? ''));
        $hasQrToken = $qrToken !== '';
        $hasStudentNo = $studentNo !== '';
        if ($eventId <= 0 || $hasQrToken === $hasStudentNo) {
            jsonResponse(422, ['ok' => false, 'error' => 'An event and exactly one student QR code or student number are required.']);
        }
        if ($hasQrToken && (strlen($qrToken) !== 64 || !ctype_xdigit($qrToken))) {
            jsonResponse(422, ['ok' => false, 'error' => 'A valid student QR code is required.']);
        }
        if ($hasStudentNo && strlen($studentNo) > 30) {
            jsonResponse(422, ['ok' => false, 'error' => 'Student number must be 30 characters or fewer.']);
        }

        $eventQuery = $pdo->prepare('SELECT event_date, start_time, end_time FROM events WHERE id = :id LIMIT 1');
        $eventQuery->execute([':id' => $eventId]);
        $event = $eventQuery->fetch();
        if (!$event) {
            jsonResponse(404, ['ok' => false, 'error' => 'Event not found.']);
        }

        if ($hasQrToken) {
            $studentQuery = $pdo->prepare(
                "SELECT id, full_name, student_no FROM users WHERE qr_token = :qr_token AND role = 'student' LIMIT 1"
            );
            $studentQuery->execute([':qr_token' => $qrToken]);
        } else {
            $studentQuery = $pdo->prepare(
                "SELECT id, full_name, student_no FROM users
                 WHERE student_no = :student_no AND role = 'student' LIMIT 2"
            );
            $studentQuery->execute([':student_no' => $studentNo]);
        }
        $students = $studentQuery->fetchAll();
        if (count($students) > 1) {
            jsonResponse(409, ['ok' => false, 'error' => 'More than one student matches that student number. Contact an administrator.']);
        }
        $student = $students[0] ?? false;
        if (!$student) {
            jsonResponse(404, ['ok' => false, 'error' => $hasQrToken
                ? 'This QR code is not linked to a student account.'
                : 'No student account was found with that student number.']);
        }

        $timezone = new DateTimeZone(date_default_timezone_get());
        $now = new DateTimeImmutable('now', $timezone);
        $startsAt = new DateTimeImmutable($event['event_date'] . ' ' . $event['start_time'], $timezone);
        $endsAt = new DateTimeImmutable($event['event_date'] . ' ' . $event['end_time'], $timezone);
        if ($now < $startsAt || $now > $endsAt) {
            jsonResponse(422, [
                'ok' => false,
                'error' => 'Check-in is only available during the event’s scheduled time.',
            ]);
        }

        $lateThreshold = $startsAt->modify('+15 minutes');
        $status = $now > $lateThreshold ? 'late' : 'present';
        try {
            $insert = $pdo->prepare(
                'INSERT INTO attendance (event_id, student_id, check_in_time, status)
                 VALUES (:event_id, :student_id, :check_in_time, :status)'
            );
            $insert->execute([
                ':event_id' => $eventId,
                ':student_id' => (int) $student['id'],
                ':check_in_time' => $now->format('Y-m-d H:i:s'),
                ':status' => $status,
            ]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000' && (int) ($e->errorInfo[1] ?? 0) === 1062) {
                jsonResponse(409, ['ok' => false, 'error' => 'This student has already checked in for this event.']);
            }
            throw $e;
        }

        jsonResponse(201, [
            'ok' => true,
            'message' => 'Check-in recorded.',
            'status' => $status,
            'student' => [
                'full_name' => $student['full_name'],
                'student_no' => $student['student_no'],
            ],
        ]);

    case 'PUT':
        requireRole($user, ['officer']);
        $input = getJsonInput();
        $id = (int) ($input['id'] ?? ($_GET['id'] ?? 0));
        $status = trim((string) ($input['status'] ?? ''));
        if ($id <= 0 || !in_array($status, ['present', 'late', 'absent'], true)) {
            jsonResponse(422, ['ok' => false, 'error' => 'A valid attendance id and status are required.']);
        }
        $stmt = $pdo->prepare('UPDATE attendance SET status = :status WHERE id = :id');
        $stmt->execute([':status' => $status, ':id' => $id]);
        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT id FROM attendance WHERE id = :id');
            $exists->execute([':id' => $id]);
            if (!$exists->fetch()) {
                jsonResponse(404, ['ok' => false, 'error' => 'Attendance record not found.']);
            }
        }
        jsonResponse(200, ['ok' => true]);

    case 'DELETE':
        requireRole($user, ['officer']);
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(422, ['ok' => false, 'error' => 'Attendance id is required.']);
        }
        $stmt = $pdo->prepare('DELETE FROM attendance WHERE id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            jsonResponse(404, ['ok' => false, 'error' => 'Attendance record not found.']);
        }
        jsonResponse(200, ['ok' => true]);

    default:
        jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed.']);
}
