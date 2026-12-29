-- Состав рейсов и общее число занятых ячеек
SELECT t.id, t.destination, t.vehicleId, COUNT(c.id) AS cargo_count,
       COALESCE(SUM(c.size), 0) AS occupied
FROM trips AS t
LEFT JOIN cargo AS c ON c.tripId = t.id
GROUP BY t.id, t.destination, t.vehicleId
ORDER BY t.id;

-- После переноса офисной мебели меняется tripId, но сохраняется ID груза
SELECT c.id, c.name, c.size, c.tripId, t.destination
FROM cargo AS c
JOIN trips AS t ON t.id = c.tripId
ORDER BY c.id;
