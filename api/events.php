<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_auth.php';
require_once __DIR__ . '/_rules.php';

$pdo = getDB();
$user = requireAuth($pdo);

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $id = (int) ($_GET['id'] ?? 0);
        if ($id > 0) {
            $stmt = $pdo->prepare(
                'SELECT e.*, COUNT(a.id) AS attendee_count
                 FROM events e LEFT JOIN attendance a ON a.event_id = e.id
                 WHERE e.id = :id GROUP BY e.id LIMIT 1'
            );
            $stmt->execute([':id' => $id]);
            $event = $stmt->fetch();
            if (!$event) {
                jsonResponse(404, ['ok' => false, 'error' => 'Event not found.']);
            }
            jsonResponse(200, ['ok' => true, 'data' => $event]);
        }

        $stmt = $pdo->query(
            'SELECT e.*, COUNT(a.id) AS attendee_count
             FROM events e LEFT JOIN attendance a ON a.event_id = e.id
             GROUP BY e.id ORDER BY e.event_date DESC, e.start_time ASC'
        );
        jsonResponse(200, ['ok' => true, 'data' => $stmt->fetchAll()]);

    case 'POST':
        requireRole($user, ['officer']);
        $validated = validateEventPayload(getJsonInput());
        if (!$validated['ok']) {
            jsonResponse($validated['status'], ['ok' => false, 'error' => $validated['error']]);
        }

        $d = $validated['data'];
        $stmt = $pdo->prepare(
            'INSERT INTO events (event_name, description, event_date, start_time, end_time, venue, created_by)
             VALUES (:event_name, :description, :event_date, :start_time, :end_time, :venue, :created_by)'
        );
        $stmt->execute([
            ':event_name' => $d['event_name'],
            ':description' => $d['description'],
            ':event_date' => $d['event_date'],
            ':start_time' => $d['start_time'],
            ':end_time' => $d['end_time'],
            ':venue' => $d['venue'],
            ':created_by' => (int) $user['id'],
        ]);
        jsonResponse(201, ['ok' => true, 'data' => ['id' => (int) $pdo->lastInsertId()]]);

    case 'PUT':
        requireRole($user, ['officer']);
        $input = getJsonInput();
        $id = (int) ($input['id'] ?? ($_GET['id'] ?? 0));
        if ($id <= 0) {
            jsonResponse(422, ['ok' => false, 'error' => 'Event id is required for update.']);
        }
        $validated = validateEventPayload($input);
        if (!$validated['ok']) {
            jsonResponse($validated['status'], ['ok' => false, 'error' => $validated['error']]);
        }

        $d = $validated['data'];
        $stmt = $pdo->prepare(
            'UPDATE events SET event_name = :event_name, description = :description,
                 event_date = :event_date, start_time = :start_time, end_time = :end_time, venue = :venue
             WHERE id = :id'
        );
        $stmt->execute([
            ':event_name' => $d['event_name'],
            ':description' => $d['description'],
            ':event_date' => $d['event_date'],
            ':start_time' => $d['start_time'],
            ':end_time' => $d['end_time'],
            ':venue' => $d['venue'],
            ':id' => $id,
        ]);
        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT id FROM events WHERE id = :id');
            $exists->execute([':id' => $id]);
            if (!$exists->fetch()) {
                jsonResponse(404, ['ok' => false, 'error' => 'Event not found.']);
            }
        }
        jsonResponse(200, ['ok' => true]);

    case 'DELETE':
        requireRole($user, ['officer']);
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(422, ['ok' => false, 'error' => 'Event id is required.']);
        }
        $stmt = $pdo->prepare('DELETE FROM events WHERE id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            jsonResponse(404, ['ok' => false, 'error' => 'Event not found.']);
        }
        jsonResponse(200, ['ok' => true]);

    default:
        jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed.']);
}
