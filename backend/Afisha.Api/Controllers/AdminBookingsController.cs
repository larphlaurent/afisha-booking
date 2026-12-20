using System.Globalization;
using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Models;
using Afisha.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/admin/bookings")]
public class AdminBookingsController(AppDbContext db, BookingService bookingService) : AppControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<AdminBookingDto>>> GetAll(
        [FromQuery] int? eventId,
        [FromQuery] int? sessionId,
        [FromQuery] string? date,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>();
        if (page < 1)
            errors["page"] = ["Номер страницы должен быть не меньше 1."];
        if (pageSize is < 1 or > 100)
            errors["pageSize"] = ["Размер страницы должен быть от 1 до 100."];

        DateOnly? parsedDate = null;
        if (!string.IsNullOrWhiteSpace(date))
        {
            if (DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
                parsedDate = d;
            else
                errors["date"] = ["Ожидается дата в формате ГГГГ-ММ-ДД."];
        }

        BookingStatus? parsedStatus = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (Enum.TryParse<BookingStatus>(status, ignoreCase: true, out var s) && Enum.IsDefined(s))
                parsedStatus = s;
            else
                errors["status"] = ["Статус должен быть active или cancelled."];
        }

        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var query = db.Bookings.AsNoTracking().AsQueryable();
        if (eventId.HasValue)
            query = query.Where(b => b.Session.EventId == eventId.Value);
        if (sessionId.HasValue)
            query = query.Where(b => b.SessionId == sessionId.Value);
        if (parsedDate.HasValue)
        {
            var dayStart = parsedDate.Value.ToDateTime(TimeOnly.MinValue);
            var dayEnd = dayStart.AddDays(1);
            query = query.Where(b => b.Session.StartsAt >= dayStart && b.Session.StartsAt < dayEnd);
        }
        if (parsedStatus.HasValue)
        {
            var statusFilter = parsedStatus.Value;
            query = query.Where(b => b.Status == statusFilter);
        }

        var totalCount = await query.CountAsync(ct);
        var bookings = await query
            .Include(b => b.Seats)
            .Include(b => b.Session).ThenInclude(s => s.Event).ThenInclude(e => e.Venue)
            .AsSplitQuery()
            .OrderByDescending(b => b.CreatedAt)
            .ThenByDescending(b => b.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = bookings.Select(BookingService.MapAdminBooking).ToList();
        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return Ok(new PagedResult<AdminBookingDto>(items, page, pageSize, totalCount, totalPages));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<AdminBookingDto>> Cancel(int id, CancellationToken ct)
    {
        var result = await bookingService.CancelAsync(id, ct);
        switch (result.Outcome)
        {
            case CancelOutcome.Cancelled:
                return Ok(result.Booking);
            case CancelOutcome.NotFound:
                return NotFoundProblem("Бронирование не найдено.");
            case CancelOutcome.AlreadyCancelled:
                return ConflictProblem("Бронирование уже отменено.");
            default:
                return ConflictProblem("Не удалось отменить бронирование.");
        }
    }
}