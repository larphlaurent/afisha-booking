using System.Globalization;
using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Route("api/events")]
public class EventsController(AppDbContext db) : AppControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<EventListItemDto>>> GetEvents(
        [FromQuery] string? dateFrom,
        [FromQuery] string? dateTo,
        [FromQuery] string? genre,
        [FromQuery] int? ageRating,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 12,
        CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>();
        if (page < 1)
            errors["page"] = ["Номер страницы должен быть не меньше 1."];
        if (pageSize is < 1 or > 50)
            errors["pageSize"] = ["Размер страницы должен быть от 1 до 50."];

        DateOnly? from = null;
        DateOnly? to = null;
        if (!string.IsNullOrWhiteSpace(dateFrom))
        {
            if (DateOnly.TryParseExact(dateFrom, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
                from = parsed;
            else
                errors["dateFrom"] = ["Ожидается дата в формате ГГГГ-ММ-ДД."];
        }
        if (!string.IsNullOrWhiteSpace(dateTo))
        {
            if (DateOnly.TryParseExact(dateTo, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
                to = parsed;
            else
                errors["dateTo"] = ["Ожидается дата в формате ГГГГ-ММ-ДД."];
        }
        if (from.HasValue && to.HasValue && from > to)
            errors["dateTo"] = ["Дата окончания не может быть раньше даты начала."];
        if (ageRating.HasValue && !EventRules.AgeRatings.Contains(ageRating.Value))
            errors["ageRating"] = ["Возрастной рейтинг должен быть одним из: 0, 6, 12, 16, 18."];

        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var now = DateTime.Now;
        DateTime? fromDateTime = from?.ToDateTime(TimeOnly.MinValue);
        DateTime? toDateTimeExclusive = to?.AddDays(1).ToDateTime(TimeOnly.MinValue);

        var query = db.Events.AsNoTracking()
            .Where(e => e.Sessions.Any(s =>
                s.StartsAt >= now
                && (fromDateTime == null || s.StartsAt >= fromDateTime)
                && (toDateTimeExclusive == null || s.StartsAt < toDateTimeExclusive)));

        if (!string.IsNullOrWhiteSpace(genre))
        {
            var genreFilter = genre.Trim();
            query = query.Where(e => e.Genre == genreFilter);
        }
        if (ageRating.HasValue)
        {
            var ratingFilter = ageRating.Value;
            query = query.Where(e => e.AgeRating == ratingFilter);
        }

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Select(e => new
            {
                e.Id,
                e.Title,
                e.Genre,
                e.AgeRating,
                e.DurationMinutes,
                e.VenueId,
                VenueName = e.Venue.Name,
                VenueAddress = e.Venue.Address,
                NextSessionAt = e.Sessions
                    .Where(s => s.StartsAt >= now
                        && (fromDateTime == null || s.StartsAt >= fromDateTime)
                        && (toDateTimeExclusive == null || s.StartsAt < toDateTimeExclusive))
                    .Min(s => (DateTime?)s.StartsAt),
                UpcomingSessionsCount = e.Sessions.Count(s => s.StartsAt >= now
                    && (fromDateTime == null || s.StartsAt >= fromDateTime)
                    && (toDateTimeExclusive == null || s.StartsAt < toDateTimeExclusive))
            })
            .OrderBy(x => x.NextSessionAt)
            .ThenBy(x => x.Title)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new EventListItemDto(
                x.Id, x.Title, x.Genre, x.AgeRating, x.DurationMinutes,
                x.VenueId, x.VenueName, x.VenueAddress, x.NextSessionAt, x.UpcomingSessionsCount))
            .ToListAsync(ct);

        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return Ok(new PagedResult<EventListItemDto>(items, page, pageSize, totalCount, totalPages));
    }

    [HttpGet("filters")]
    public async Task<ActionResult<FiltersDto>> GetFilters(CancellationToken ct)
    {
        var genres = await db.Events.AsNoTracking()
            .Select(e => e.Genre)
            .Distinct()
            .OrderBy(g => g)
            .ToListAsync(ct);
        return Ok(new FiltersDto(genres, EventRules.AgeRatings));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<EventDetailsDto>> GetEvent(int id, CancellationToken ct)
    {
        var ev = await db.Events.AsNoTracking()
            .Include(e => e.Venue)
            .FirstOrDefaultAsync(e => e.Id == id, ct);
        if (ev is null)
            return NotFoundProblem("Мероприятие не найдено.");

        var now = DateTime.Now;
        var sessions = await db.Sessions.AsNoTracking()
            .Where(s => s.EventId == id && s.StartsAt >= now)
            .OrderBy(s => s.StartsAt)
            .Select(s => new
            {
                s.Id,
                s.StartsAt,
                Booked = db.BookingSeats.Count(bs => bs.SessionId == s.Id && bs.IsActive)
            })
            .ToListAsync(ct);

        var totalSeats = ev.Venue.Rows * ev.Venue.SeatsPerRow;
        var sessionDtos = sessions
            .Select(s => new SessionPublicDto(s.Id, s.StartsAt, totalSeats, Math.Max(0, totalSeats - s.Booked)))
            .ToList();

        return Ok(new EventDetailsDto(
            ev.Id,
            ev.Title,
            ev.Genre,
            ev.Description,
            ev.AgeRating,
            ev.DurationMinutes,
            new VenueDto(ev.Venue.Id, ev.Venue.Name, ev.Venue.Address, ev.Venue.Rows, ev.Venue.SeatsPerRow),
            sessionDtos));
    }
}