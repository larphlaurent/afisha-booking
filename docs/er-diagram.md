# ER-диаграмма

SQLite, схема - `backend/Afisha.Api/Data/AppDbContext.cs` (миграция `InitialCreate`).

```mermaid
erDiagram
    Venue ||--o{ Event : "проводит"
    Event ||--o{ Session : "сеансы"
    Session ||--o{ Booking : "брони"
    Booking ||--|{ BookingSeat : "места"
    Session ||--o{ BookingSeat : "занятые места"

    Venue {
        int Id PK
        string Name
        string Address
        int Rows
        int SeatsPerRow
    }

    Event {
        int Id PK
        string Title
        string Genre
        string Description
        int DurationMinutes
        int AgeRating
        int VenueId FK
        datetime CreatedAt
    }

    Session {
        int Id PK
        int EventId FK
        datetime StartsAt
    }

    Booking {
        int Id PK
        string Code UK
        int SessionId FK
        string CustomerName
        string Email
        string Phone
        string Status
        datetime CreatedAt
        datetime CancelledAt
    }

    BookingSeat {
        int Id PK
        int BookingId FK
        int SessionId FK
        int Row
        int Number
        bool IsActive
    }

    AdminUser {
        int Id PK
        string Username UK
        string PasswordHash
    }
```

## Таблицы

- `Venues` - площадки и размер зала (`Rows` * `SeatsPerRow`).
- `Events` - мероприятия: название, жанр, описание, длительность, возрастной рейтинг (0/6/12/16/18), площадка.
- `Sessions` - сеансы; `StartsAt` - местное время площадки.
- `Bookings` - брони: код `AF-XXXXXXXX`, контакты, статус `Active`/`Cancelled`, время создания и отмены (UTC).
- `BookingSeats` - места брони (ряд, номер); после отмены `IsActive = false`, история сохраняется.
- `AdminUsers` - администраторы: логин и PBKDF2-хеш пароля.

## Связи и ограничения

- `Venue -> Event` - `RESTRICT`: площадку с мероприятиями удалить нельзя.
- `Event -> Session -> Booking -> BookingSeat` и `Session -> BookingSeat` - `CASCADE`.
- `Bookings.Code` и `AdminUsers.Username` - уникальные.
- Двойное бронирование исключает частичный уникальный индекс `UNIQUE (SessionId, Row, Number) WHERE IsActive = 1`
  на `BookingSeats`.