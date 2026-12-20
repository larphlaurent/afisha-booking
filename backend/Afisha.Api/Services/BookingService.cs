using System.Data;
using System.Security.Cryptography;
using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Models;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Services;

public enum BookingOutcome
{
    Created,
    SessionNotFound,
    SessionInPast,
    InvalidSeats,
    SeatsTaken,
    Busy
}

public record BookingResult(
    BookingOutcome Outcome,
    BookingDto? Booking = null,
    IReadOnlyList<SeatPosition>? Conflicts = null);

public enum CancelOutcome
{
    Cancelled,
    NotFound,
    AlreadyCancelled
}

public record CancelResult(CancelOutcome Outcome, AdminBookingDto? Booking = null);

/// <summary>
/// Бронирование и отмена броней.
/// Конкурентный доступ: транзакция SQLite с BEGIN IMMEDIATE (IsolationLevel.Serializable)
/// сериализует писателей, а уникальный частичный индекс UX_BookingSeats_ActiveSeat
/// гарантирует, что два активных бронирования не займут одно место даже при гонке.
/// </summary>
public class BookingService(AppDbContext db, ILogger<BookingService> logger)
{
    public const int MaxSeatsPerBooking = 5;

    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int CodeLength = 8;

    public async Task<BookingResult> CreateAsync(CreateBookingRequest request, CancellationToken ct)
    {
        var seats = request.Seats!.Select(s => (s.Row, s.Number)).ToList();

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var session = await db.Sessions
            .Include(s => s.Event).ThenInclude(e => e.Venue)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId, ct);
        if (session is null)
            return new BookingResult(BookingOutcome.SessionNotFound);

        if (session.StartsAt <= DateTime.Now)
            return new BookingResult(BookingOutcome.SessionInPast);

        var venue = session.Event.Venue;
        if (seats.Any(s => s.Row < 1 || s.Row > venue.Rows || s.Number < 1 || s.Number > venue.SeatsPerRow))
            return new BookingResult(BookingOutcome.InvalidSeats);

        // Внутри транзакции с немедленной блокировкой записи читаем занятые места
        // и проверяем конфликт до вставки.
        var taken = await db.BookingSeats
            .Where(bs => bs.SessionId == session.Id && bs.IsActive)
            .Select(bs => new { bs.Row, bs.Number })
            .ToListAsync(ct);
        var takenSet = taken.Select(t => (t.Row, t.Number)).ToHashSet();
        var conflicts = seats.Where(takenSet.Contains).Select(s => new SeatPosition(s.Row, s.Number)).ToList();
        if (conflicts.Count > 0)
            return new BookingResult(BookingOutcome.SeatsTaken, Conflicts: conflicts);

        var booking = new Booking
        {
            Code = await GenerateUniqueCodeAsync(ct),
            SessionId = session.Id,
            CustomerName = request.CustomerName!.Trim(),
            Email = request.Email!.Trim(),
            Phone = request.Phone!.Trim(),
            Status = BookingStatus.Active,
            CreatedAt = DateTime.UtcNow,
            Seats = seats
                .OrderBy(s => s.Row).ThenBy(s => s.Number)
                .Select(s => new BookingSeat
                {
                    SessionId = session.Id,
                    Row = s.Row,
                    Number = s.Number,
                    IsActive = true
                })
                .ToList()
        };

        db.Bookings.Add(booking);
        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            await transaction.RollbackAsync(ct);
            logger.LogInformation("Unique constraint hit while booking session {SessionId}", session.Id);
            return new BookingResult(BookingOutcome.SeatsTaken, Conflicts: seats.Select(s => new SeatPosition(s.Row, s.Number)).ToList());
        }
        catch (SqliteException ex) when (ex.SqliteErrorCode == 5) // SQLITE_BUSY
        {
            logger.LogWarning(ex, "SQLite is busy while booking session {SessionId}", session.Id);
            return new BookingResult(BookingOutcome.Busy);
        }

        return new BookingResult(BookingOutcome.Created, MapBooking(booking, session, venue));
    }

    public async Task<CancelResult> CancelAsync(int bookingId, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var booking = await db.Bookings
            .Include(b => b.Seats)
            .Include(b => b.Session).ThenInclude(s => s.Event).ThenInclude(e => e.Venue)
            .FirstOrDefaultAsync(b => b.Id == bookingId, ct);

        if (booking is null)
            return new CancelResult(CancelOutcome.NotFound);
        if (booking.Status == BookingStatus.Cancelled)
            return new CancelResult(CancelOutcome.AlreadyCancelled);

        booking.Status = BookingStatus.Cancelled;
        booking.CancelledAt = DateTime.UtcNow;
        foreach (var seat in booking.Seats)
            seat.IsActive = false;

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return new CancelResult(CancelOutcome.Cancelled, MapAdminBooking(booking));
    }

    public static BookingDto MapBooking(Booking booking, Session session, Venue venue)
    {
        return new BookingDto(
            booking.Code,
            booking.Status.ToString(),
            DateTime.SpecifyKind(booking.CreatedAt, DateTimeKind.Utc),
            booking.CancelledAt is { } cancelledAt ? DateTime.SpecifyKind(cancelledAt, DateTimeKind.Utc) : null,
            booking.CustomerName,
            booking.Email,
            booking.Phone,
            booking.Seats.Count,
            booking.Seats.OrderBy(s => s.Row).ThenBy(s => s.Number).Select(s => new SeatRefDto(s.Row, s.Number)).ToList(),
            new SessionInfoDto(
                session.Id,
                session.EventId,
                session.Event.Title,
                session.StartsAt,
                venue.Name,
                venue.Address));
    }

    public static AdminBookingDto MapAdminBooking(Booking booking)
    {
        var session = booking.Session;
        var venue = session.Event.Venue;
        return new AdminBookingDto(
            booking.Id,
            booking.Code,
            booking.Status.ToString(),
            DateTime.SpecifyKind(booking.CreatedAt, DateTimeKind.Utc),
            booking.CancelledAt is { } cancelledAt ? DateTime.SpecifyKind(cancelledAt, DateTimeKind.Utc) : null,
            booking.CustomerName,
            booking.Email,
            booking.Phone,
            booking.Seats.Count,
            booking.Seats.OrderBy(s => s.Row).ThenBy(s => s.Number).Select(s => new SeatRefDto(s.Row, s.Number)).ToList(),
            session.EventId,
            session.Event.Title,
            session.Id,
            session.StartsAt,
            venue.Name);
    }

    private async Task<string> GenerateUniqueCodeAsync(CancellationToken ct)
    {
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var chars = new char[CodeLength];
            for (var i = 0; i < CodeLength; i++)
                chars[i] = CodeAlphabet[RandomNumberGenerator.GetInt32(CodeAlphabet.Length)];
            var code = $"AF-{new string(chars)}";
            if (!await db.Bookings.AnyAsync(b => b.Code == code, ct))
                return code;
        }
        throw new InvalidOperationException("Не удалось сгенерировать уникальный код брони");
    }

    private static bool IsUniqueViolation(DbUpdateException ex)
    {
        for (Exception? e = ex; e is not null; e = e.InnerException)
        {
            if (e is SqliteException { SqliteErrorCode: 19 }) // SQLITE_CONSTRAINT
                return true;
        }
        return false;
    }
}