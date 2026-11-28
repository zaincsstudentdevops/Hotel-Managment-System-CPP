# Project Inspection Report

## Inspection scope

The existing PPTX, README, project source and prior report were inspected before redesign. Only the three required presentation files in `presentation/` were updated, and no original C++ source, database, frontend or README file was modified.

## Presentation redesign

The final deck contains 30 slides in the requested sequence:

- 1–3: Opening
- 4–7: Member 1 introduction
- 8–12: Member 2 array and linked lists
- 13–18: Member 3 stack and queue
- 19–23: Member 4 algorithms and database
- 24–28: Member 5 frontend and conclusion
- 29–30: Closing

## Team names

No team names were found in the project files or prior presentation/report. The redesigned deck uses clearly marked `[Name]` placeholders for all five members.

## Confirmed data structures

### Array

- `Hotel::rooms[50]`
- `int roomCount`
- Linear room lookup through `findRoomIndex`
- Capacity limit of 50
- Verified complexity:
  - search/display: O(n)
  - add at `roomCount` after validation: O(1)

### Customer linked list

- `CustomerLinkedList`
- Node contains `Customer data` and `Node* next`
- Search by ID/name, append, delete and display
- Search, append and deletion in the current implementation involve traversal and are O(n)

### Reservation linked list

- `ReservationLinkedList`
- Node contains `Reservation data` and `Node* next`
- Search, overlap checking and deletion traverse the list
- `Reservation::overlapsWith` is:
  - `checkInDate < requestedCheckOut`
  - `checkOutDate > requestedCheckIn`
- Cancelled reservations are excluded

### Stack

- `ActionStack`
- `top` points to the newest node
- Linked-node push, pop and peek
- Push/pop/peek: O(1)
- Display: O(n)

### Queue

- `WaitingQueue`
- `front` and `rear` pointers
- Enqueue, dequeue and peek
- Enqueue/dequeue/peek: O(1)
- Display/size: O(n)

## Genuine screenshots

Genuine local dashboard screenshots were captured from the running application on `http://127.0.0.1:8080`:

- `Presentation_Assets/dashboard-live.png`
- `Presentation_Assets/customers-live.png`
- `Presentation_Assets/rooms-live.png`
- `Presentation_Assets/reservations-live.png`
- `Presentation_Assets/payments-live.png`
- `Presentation_Assets/waiting-live.png`

No screenshots are invented. The existing hotel/room photographs remain decorative assets and are not presented as application screenshots.

## Verified implementation

- Original console entry point: `main.cpp`
- Shared backend: `HotelBackend`
- Fixed room array: `Hotel`
- Customer and reservation singly linked lists
- Action stack
- Waiting queue
- MariaDB persistence through six tables
- C++ HTTP API through cpp-httplib
- Web frontend in `frontend/`

## Confirmed limitations

- Maximum 50 rooms in the fixed array
- No authentication or role system
- Waiting notifications are in-process console/API messages, not email or SMS
- No automatic today-date enforcement
- Each process keeps an independent in-memory snapshot

## Quality and safety

- The PPTX was regenerated and saved at `presentation/Hotel_Management_DS_Presentation.pptx`.
- The speaker notes were updated at `presentation/Presentation_Speaker_Notes.docx`.
- All slide scripts are also embedded in the PowerPoint notes pages.
- No Git operations were performed.
