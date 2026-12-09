# Hostel and room management

## Access rules

- Students can read active hostels and rooms that currently have available beds.
- Admins and superadmins can list all hostels and rooms, including inactive hostels and rooms under maintenance.
- Only admins and superadmins can create, edit, activate/deactivate hostels, create/edit rooms, change room status or delete an eligible room.

## Availability calculation

For each room, the API returns:
- `capacity`: configured bed capacity.
- `occupied`: count of allocations with `status = 'active'`.
- `available_beds`: `capacity - occupied` when the room is available; otherwise zero.

The count is calculated from the allocations table. There is no separate cached availability number that can drift out of sync with the allocation records.

## Operational safeguards

- A room's capacity cannot be reduced below its current active occupant count.
- An occupied room cannot be moved into maintenance.
- A room with allocation history cannot be deleted; it must be retained for audit and historical records.
- Creating a room requires an active hostel and a unique room number within that hostel.
- Room edits and maintenance changes acquire a row lock on the room record. The future booking transaction must acquire the same lock before counting occupants and creating an allocation. This serializes capacity changes against bookings.
- Hostel deactivation hides it from student discovery but does not delete the hostel or affect historical allocations.

## API filters

`GET /api/rooms?hostel_id=12` filters by hostel.  
`GET /api/rooms?status=maintenance` filters by room status (administrative views).  
`GET /api/rooms?available_only=true` returns only rooms with free beds.
