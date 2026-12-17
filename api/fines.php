<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_auth.php';
require_once __DIR__ . '/_rules.php';

$pdo = getDB();
$user = requireAuth($pdo);

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $sql = 'SELECT f.*, u.full_name, u.student_no, e.event_name, e.event_date
                FROM fines f
                JOIN users u ON u.id = f.student_id
                JOIN events e ON e.id = f.event_id';
        $params = [];
        if ($user['role'] === 'student') {
            $sql .= ' WHERE f.student_id = :student_id';
            $params[':student_id'] = (int) $user['id'];
            if (!empty($_GET['event_id'])) {
                $sql .= ' AND f.event_id = :event_id';
                $params[':event_id'] = (int) $_GET['event_id'];
            }
        } elseif (!empty($_GET['event_id'])) {
            $sql .= ' WHERE f.event_id = :event_id';
            $params[':event_id'] = (int) $_GET['event_id'];
        }
        $sql .= ' ORDER BY e.event_date DESC, f.id DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse(200, ['ok' => true, 'data' => $stmt->fetchAll()]);

    case 'POST':
        requireRole($user, ['officer']);
        $eventId = (int) (getJsonInput()['event_id'] ?? 0);
        if ($eventId <= 0) {
            jsonResponse(422, ['ok' => false, 'error' => 'Event id is required.']);
        }

        $eventQuery = $pdo->prepare(
            'SELECT event_name, event_date, end_time FROM events WHERE id = :id LIMIT 1'
        );
        $eventQuery->execute([':id' => $eventId]);
        $event = $eventQuery->fetch();
        if (!$event) {
            jsonResponse(404, ['ok' => false, 'error' => 'Event not found.']);
        }
        $timezone = new DateTimeZone(date_default_timezone_get());
        $endsAt = new DateTimeImmutable($event['event_date'] . ' ' . $event['end_time'], $timezone);
        if (new DateTimeImmutable('now', $timezone) <= $endsAt) {
            jsonResponse(422, ['ok' => false, 'error' => 'Absence fines can only be processed after the event ends.']);
        }

        $pdo->beginTransaction();
        try {
            $absences = $pdo->prepare(
                "INSERT INTO attendance (event_id, student_id, check_in_time, status)
                 SELECT ?, u.id, NULL, 'absent'
                 FROM users u
                 WHERE u.role = 'student'
                   AND NOT EXISTS (
                       SELECT 1 FROM attendance a
                       WHERE a.event_id = ? AND a.student_id = u.id
                   )"
            );
            $absences->execute([$eventId, $eventId]);

            $absentQuery = $pdo->prepare(
                "SELECT student_id FROM attendance WHERE event_id = :event_id AND status = 'absent'"
            );
            $absentQuery->execute([':event_id' => $eventId]);
            $fineInsert = $pdo->prepare(
                "INSERT INTO fines (student_id, event_id, amount, reason, payment_status)
                 VALUES (:student_id, :event_id, :amount, :reason, 'unpaid')
                 ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)"
            );
            $reason = 'Absent from ' . $event['event_name'];
            $amount = calculateAbsentFineAmount();
            $created = 0;
            foreach ($absentQuery->fetchAll() as $absence) {
                $fineInsert->execute([
                    ':student_id' => (int) $absence['student_id'],
                    ':event_id' => $eventId,
                    ':amount' => $amount,
                    ':reason' => $reason,
                ]);
                $created += $fineInsert->rowCount();
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        jsonResponse(201, ['ok' => true, 'created' => $created]);

    case 'PUT':
        requireRole($user, ['officer']);
        $input = getJsonInput();
        $id = (int) ($input['id'] ?? ($_GET['id'] ?? 0));
        $paymentStatus = trim((string) ($input['payment_status'] ?? ''));
        if ($id <= 0 || !in_array($paymentStatus, ['unpaid', 'paid', 'waived'], true)) {
            jsonResponse(422, ['ok' => false, 'error' => 'A valid fine id and payment status are required.']);
        }
        $stmt = $pdo->prepare('UPDATE fines SET payment_status = :payment_status WHERE id = :id');
        $stmt->execute([':payment_status' => $paymentStatus, ':id' => $id]);
        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT id FROM fines WHERE id = :id');
            $exists->execute([':id' => $id]);
            if (!$exists->fetch()) {
                jsonResponse(404, ['ok' => false, 'error' => 'Fine record not found.']);
            }
        }
        jsonResponse(200, ['ok' => true]);

    case 'DELETE':
        requireRole($user, ['officer']);
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(422, ['ok' => false, 'error' => 'Fine id is required.']);
        }
        $stmt = $pdo->prepare('DELETE FROM fines WHERE id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            jsonResponse(404, ['ok' => false, 'error' => 'Fine record not found.']);
        }
        jsonResponse(200, ['ok' => true]);

    default:
        jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed.']);
}
