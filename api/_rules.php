<?php
declare(strict_types=1);

function validateEventPayload(array $data): array
{
    $required = ['event_name', 'event_date', 'start_time', 'end_time', 'venue'];
    foreach ($required as $field) {
        if (!isset($data[$field]) || trim((string) $data[$field]) === '') {
            return [
                'ok' => false,
                'status' => 422,
                'error' => "Missing required field: {$field}.",
            ];
        }
    }

    $eventDate = trim((string) $data['event_date']);
    $startTime = trim((string) $data['start_time']);
    $endTime = trim((string) $data['end_time']);
    $eventName = trim((string) $data['event_name']);
    $venue = trim((string) $data['venue']);
    $description = isset($data['description']) ? trim((string) $data['description']) : null;

    if (
        strlen($eventName) > 150
        || strlen($venue) > 150
        || ($description !== null && strlen($description) > 65535)
        || !preg_match('/^\d{2}:\d{2}$/', $startTime)
        || !preg_match('/^\d{2}:\d{2}$/', $endTime)
    ) {
        return [
            'ok' => false,
            'status' => 422,
            'error' => 'Event details exceed the allowed length or use an invalid time format.',
        ];
    }

    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $eventDate);
    $start = DateTimeImmutable::createFromFormat('!H:i', substr($startTime, 0, 5));
    $startErrors = DateTimeImmutable::getLastErrors();
    $end = DateTimeImmutable::createFromFormat('!H:i', substr($endTime, 0, 5));
    $endErrors = DateTimeImmutable::getLastErrors();

    if (
        !$date
        || $date->format('Y-m-d') !== $eventDate
        || !$start
        || !$end
        || ($startErrors && ($startErrors['warning_count'] || $startErrors['error_count']))
        || ($endErrors && ($endErrors['warning_count'] || $endErrors['error_count']))
    ) {
        return [
            'ok' => false,
            'status' => 422,
            'error' => 'Invalid date or time format.',
        ];
    }

    if ($end <= $start) {
        return [
            'ok' => false,
            'status' => 422,
            'error' => 'Event end_time must be later than start_time.',
        ];
    }

    return [
        'ok' => true,
        'data' => [
            'event_name' => $eventName,
            'description' => $description,
            'event_date' => $eventDate,
            'start_time' => $start->format('H:i:s'),
            'end_time' => $end->format('H:i:s'),
            'venue' => $venue,
        ],
    ];
}

function calculateAbsentFineAmount(): float
{
    return 50.00;
}